"""
Integration tests for:
  - Materials Shop (Scenarios A, B, C, D)
  - Offline retry & partial create/send recovery
  - Site isolation & Auth lifecycle (register, verify email, forgot/reset password, delete account)
  - Authenticated site evidence image upload
  - Database backups & Telemetry
"""
import io
import os
import sys
import pytest
import pytest_asyncio
from PIL import Image
from httpx import AsyncClient, ASGITransport

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.main import app
from seed import seed


async def _login(client: AsyncClient, email: str, password: str = "demo1234") -> dict:
    res = await client.post(
        "/api/auth/token",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest_asyncio.fixture(scope="module")
async def shop_client():
    await seed()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.mark.asyncio
async def test_materials_shop_search_and_scenarios_a_b_c_d(shop_client: AsyncClient):
    hw_h = await _login(shop_client, "homeowner@demo.com")
    sup_h = await _login(shop_client, "supervisor@demo.com")
    owner_h = await _login(shop_client, "owner@demo.com")

    # 1. Search recognizes wardrobe, almirah, almara
    for term in ["wardrobe", "almirah", "almara"]:
        sr = await shop_client.get(f"/api/materials/products?site_id=1&q={term}", headers=hw_h)
        assert sr.status_code == 200
        assert sr.json()["recognized_wardrobe_intent"] is True
        assert len(sr.json()["products"]) >= 10

    # Search for "matte black handle"
    h_res = await shop_client.get("/api/materials/products?site_id=1&q=matte+black+handle", headers=hw_h)
    assert h_res.status_code == 200
    handles = h_res.json()["products"]
    assert any(p["sku"] == "HND-BLK-160" and p["price"] == 150.0 for p in handles)
    handle_prod = next(p for p in handles if p["sku"] == "HND-BLK-160")

    # Fetch BWR Plywood ₹2,500
    p_res = await shop_client.get("/api/materials/products?site_id=1&category=plywood", headers=hw_h)
    bwr_ply = next(p for p in p_res.json()["products"] if p["sku"] == "PLY-BWR-18")
    assert bwr_ply["price"] == 2500.0

    # --- Scenario B: Individual purchase (2 plywood sheets @ ₹2,500 + 4 matte black handles @ ₹150 = ₹5,600) ---
    await shop_client.post(
        "/api/materials/cart/items",
        json={"site_id": 1, "product_id": bwr_ply["id"], "quantity": 2, "source_mode": "individual"},
        headers=hw_h,
    )
    cart_res = await shop_client.post(
        "/api/materials/cart/items",
        json={"site_id": 1, "product_id": handle_prod["id"], "quantity": 4, "source_mode": "individual"},
        headers=hw_h,
    )
    assert cart_res.status_code == 200
    cart = cart_res.json()
    assert cart["materials_subtotal"] == 5600.0
    assert cart["materials_subtotal_paise"] == 560000
    assert cart["installation_included"] is False

    # Checkout + Double-Tap Idempotency
    expected_lines = [
        {"product_id": i["product_id"], "quantity": i["quantity"], "expected_unit_price_paise": i["unit_price_paise"]}
        for i in cart["items"]
    ]
    co_payload = {
        "site_id": 1,
        "client_order_id": "scenario-b-order-001",
        "expected_items": expected_lines,
        "room": "guest bedroom",
        "delivery_address": "Plot 42, Banjara Hills, Hyderabad",
        "payment_method": "pay_later_demo",
    }
    ord1 = await shop_client.post("/api/materials/orders/checkout", json=co_payload, headers=hw_h)
    assert ord1.status_code == 201
    assert ord1.json()["idempotent_replay"] is False
    order_num = ord1.json()["order"]["order_number"]
    assert ord1.json()["order"]["total"] == 5600.0

    # Double-tap retry with SAME client_order_id creates ONLY ONE order
    ord1_retry = await shop_client.post("/api/materials/orders/checkout", json=co_payload, headers=hw_h)
    assert ord1_retry.status_code == 201
    assert ord1_retry.json()["idempotent_replay"] is True
    assert ord1_retry.json()["order"]["order_number"] == order_num

    # Homeowner & Studio Owner both see exact same order_number
    hw_orders = (await shop_client.get("/api/materials/orders?site_id=1", headers=hw_h)).json()
    owner_orders = (await shop_client.get("/api/materials/orders?site_id=1", headers=owner_h)).json()
    assert any(o["order_number"] == order_num for o in hw_orders)
    assert any(o["order_number"] == order_num for o in owner_orders)

    # --- Scenario C: Installation Quote Link ---
    # Materials purchase alone MUST NOT affect dashboard "Approved Before Work Began"
    dash_before = (await shop_client.get("/api/dashboard/stats?site_id=1", headers=owner_h)).json()
    assert dash_before["approved_before_start_pct"] == 50
    assert dash_before["total_extras"] == 2
    assert dash_before["materials_orders_count"] == 1

    order_id = ord1.json()["order"]["id"]
    req_inst = await shop_client.post(
        f"/api/materials/orders/{order_id}/request-installation",
        json={"room": "guest bedroom", "notes": "Install ordered sheets & handles"},
        headers=hw_h,
    )
    assert req_inst.status_code == 200
    linked_co = req_inst.json()["change_order"]
    assert linked_co["linked_materials_order_number"] == order_num
    assert linked_co["specs"]["installation_only"] is True
    assert linked_co["specs"]["materials_total_paise"] == 560000
    assert linked_co["total_price"] == 0.0

    # Supervisor quotes labour ₹4,000 -> confirms -> homeowner approves -> work starts
    priced = await shop_client.patch(
        f"/api/changes/{linked_co['id']}",
        json={"expected_version": linked_co["version"], "total_price": 4000.0},
        headers=sup_h,
    )
    assert priced.status_code == 200
    v2 = priced.json()["version"]
    await shop_client.post(
        f"/api/changes/{linked_co['id']}/send",
        json={"expected_version": v2, "confirmed_text": f"Installation quote for {order_num} in guest bedroom ₹4,000"},
        headers=sup_h,
    )
    await shop_client.post(
        f"/api/changes/{linked_co['id']}/approve",
        json={"expected_version": v2, "expected_total_price": 4000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    await shop_client.post(
        f"/api/changes/{linked_co['id']}/start-work",
        json={"expected_version": v2, "force": False},
        headers=sup_h,
    )
    dash_after = (await shop_client.get("/api/dashboard/stats?site_id=1", headers=owner_h)).json()
    assert dash_after["approved_before_start_pct"] == 67

    # --- Scenario A: Guided Wardrobe Bundle ---
    guide = (await shop_client.get("/api/materials/wardrobe-guide?site_id=1", headers=hw_h)).json()
    fin = next(f for f in guide["finishes"] if "plywood" in f["specs"].get("compatible_with", []))
    hng = guide["fittings"]["hinges"][0]
    chn = guide["fittings"]["drawer_channels"][0]

    bundle_res = await shop_client.post(
        "/api/materials/cart/wardrobe-bundle",
        json={
            "site_id": 1,
            "wardrobe_name": "Guest Bedroom Wardrobe",
            "room": "guest bedroom",
            "lines": [
                {"product_id": bwr_ply["id"], "quantity": 6},
                {"product_id": fin["id"], "quantity": 4},
                {"product_id": handle_prod["id"], "quantity": 4},
                {"product_id": hng["id"], "quantity": 6},
                {"product_id": chn["id"], "quantity": 2},
            ],
        },
        headers=hw_h,
    )
    assert bundle_res.status_code == 200
    bcart = bundle_res.json()
    assert len(bcart["items"]) == 5

    # --- Scenario D: Checkout Recovery (Price Changed + Unavailable Item) ---
    # 1. Price changed between cart add and checkout
    await shop_client.patch(
        f"/api/materials/products/{bwr_ply['id']}",
        json={"site_id": 1, "price_rupees": 2650.0},
        headers=owner_h,
    )
    stale_checkout = await shop_client.post(
        "/api/materials/orders/checkout",
        json={
            "site_id": 1,
            "client_order_id": "scenario-d-price-001",
            "expected_items": [
                {"product_id": i["product_id"], "quantity": i["quantity"], "expected_unit_price_paise": 250000 if i["product_id"] == bwr_ply["id"] else i["unit_price_paise"]}
                for i in bcart["items"]
            ],
            "confirm_price_updates": False,
        },
        headers=hw_h,
    )
    assert stale_checkout.status_code == 409
    assert stale_checkout.json()["detail"]["code"] == "PRICE_CHANGED"
    chg = stale_checkout.json()["detail"]["price_changes"][0]
    assert chg["old_price"] == 2500.0 and chg["new_price"] == 2650.0

    # 2. Item becomes unavailable while in cart -> returns 409 ITEM_UNAVAILABLE and preserves cart!
    await shop_client.patch(
        f"/api/materials/products/{chn['id']}",
        json={"site_id": 1, "in_stock": False, "stock_qty": 0},
        headers=owner_h,
    )
    oos_checkout = await shop_client.post(
        "/api/materials/orders/checkout",
        json={
            "site_id": 1,
            "client_order_id": "scenario-d-oos-001",
            "confirm_price_updates": True,
        },
        headers=hw_h,
    )
    assert oos_checkout.status_code == 409
    assert oos_checkout.json()["detail"]["code"] == "ITEM_UNAVAILABLE"
    assert oos_checkout.json()["detail"]["unavailable_items"][0]["product_id"] == chn["id"]

    # Cart still intact! Remove unavailable item and confirm updated prices -> succeeds!
    oos_cart_item = next(i for i in bcart["items"] if i["product_id"] == chn["id"])
    await shop_client.delete(f"/api/materials/cart/items/{oos_cart_item['id']}", headers=hw_h)

    ok_wardrobe_order = await shop_client.post(
        "/api/materials/orders/checkout",
        json={
            "site_id": 1,
            "client_order_id": "scenario-d-recovered-001",
            "confirm_price_updates": True,
        },
        headers=hw_h,
    )
    assert ok_wardrobe_order.status_code == 201
    assert ok_wardrobe_order.json()["order"]["wardrobe_name"] == "Guest Bedroom Wardrobe"

    # Reset demo catalogue cleanly back to defaults
    reset_res = await shop_client.post("/api/materials/reset-demo-catalogue?site_id=1", headers=owner_h)
    assert reset_res.status_code == 200


@pytest.mark.asyncio
async def test_offline_recovery_and_evidence_and_backups_and_auth_lifecycle(shop_client: AsyncClient):
    sup_h = await _login(shop_client, "supervisor@demo.com")
    owner_h = await _login(shop_client, "owner@demo.com")

    # 1. Partial offline retry recovery: create succeeds, send retries using same client_request_id
    c1 = await shop_client.post(
        "/api/changes/",
        json={
            "item": "study table",
            "quantity": 1,
            "room": "study room",
            "total_price": 7500.0,
            "client_request_id": "offline-retry-123",
            "confirmed_text": "1 study table in study room for ₹7,500",
        },
        headers=sup_h,
    )
    assert c1.status_code == 201
    # Retry create -> same ID
    c1_retry = await shop_client.post(
        "/api/changes/",
        json={
            "item": "study table",
            "quantity": 1,
            "room": "study room",
            "total_price": 7500.0,
            "client_request_id": "offline-retry-123",
        },
        headers=sup_h,
    )
    assert c1_retry.json()["id"] == c1.json()["id"]
    # Complete send
    s1 = await shop_client.post(
        f"/api/changes/{c1.json()['id']}/send",
        json={"expected_version": 1, "confirmed_text": "1 study table in study room for ₹7,500"},
        headers=sup_h,
    )
    assert s1.status_code == 200

    # 2. Authenticated site evidence upload (valid PNG) + reject invalid file
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), color=(35, 72, 58)).save(buf, format="PNG")
    buf.seek(0)
    ev_up = await shop_client.post(
        f"/api/changes/{c1.json()['id']}/evidence",
        files={"file": ("site-wall.png", buf.getvalue(), "image/png")},
        data={"evidence_type": "before_photo", "caption": "Wall before carpentry"},
        headers=sup_h,
    )
    assert ev_up.status_code == 201
    ev_url = ev_up.json()["url"]
    ev_get = await shop_client.get(ev_url.replace("/api", "/api"), headers=owner_h)
    assert ev_get.status_code == 200
    assert ev_get.headers["content-type"] == "image/png"

    bad_ev = await shop_client.post(
        f"/api/changes/{c1.json()['id']}/evidence",
        files={"file": ("malicious.txt", b"not an image", "text/plain")},
        data={"evidence_type": "site_photo"},
        headers=sup_h,
    )
    assert bad_ev.status_code == 400

    # 3. Database backups & telemetry
    bk_create = await shop_client.post("/api/admin/backups", headers=owner_h)
    assert bk_create.status_code == 201
    fname = bk_create.json()["backup"]["filename"]
    bk_list = await shop_client.get("/api/admin/backups", headers=owner_h)
    assert any(b["filename"] == fname for b in bk_list.json()["backups"])
    bk_dl = await shop_client.get(f"/api/admin/backups/{fname}/download", headers=owner_h)
    assert bk_dl.status_code == 200
    assert bk_dl.content[:15] == b"SQLite format 3"

    # Path traversal blocked
    assert (await shop_client.get("/api/admin/backups/..%2Fchangeorder.db/download", headers=owner_h)).status_code == 404

    ev_track = await shop_client.post(
        "/api/telemetry/event",
        json={"event_name": "test_event", "path": "/dashboard"},
        headers=owner_h,
    )
    assert ev_track.status_code == 202
    t_sum = await shop_client.get("/api/telemetry/summary", headers=owner_h)
    assert t_sum.status_code == 200
    assert t_sum.json()["total_events"] >= 1

    # 4. Auth lifecycle + strict Site Isolation for newly registered user
    reg = await shop_client.post(
        "/api/auth/register",
        json={
            "name": "Vikram Rao",
            "email": "vikram@newstudio.in",
            "password": "Password123!",
            "role": "studio_owner",
            "studio_site_name": "Jubilee Hills Villa",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["email_verified"] is False
    vikram_h = {"Authorization": f"Bearer {reg_data['access_token']}"}

    # Site isolation: Vikram MUST NOT access site_id=1 (Banjara Hills 3BHK)!
    assert (await shop_client.get("/api/changes/site/1", headers=vikram_h)).status_code == 403
    assert (await shop_client.get("/api/dashboard/stats?site_id=1", headers=vikram_h)).status_code == 403

    # Verify email
    v_res = await shop_client.post(
        "/api/auth/verify-email",
        json={"token": reg_data["dev_verification_token"]},
    )
    assert v_res.status_code == 200
    assert v_res.json()["email_verified"] is True

    # Forgot + Reset password
    fp = await shop_client.post("/api/auth/forgot-password", json={"email": "vikram@newstudio.in"})
    assert fp.status_code == 200
    rp = await shop_client.post(
        "/api/auth/reset-password",
        json={"token": fp.json()["dev_reset_token"], "new_password": "NewPassword456!"},
    )
    assert rp.status_code == 200
    new_vikram_h = await _login(shop_client, "vikram@newstudio.in", "NewPassword456!")

    # Delete account
    del_res = await shop_client.request(
        "DELETE",
        "/api/auth/me",
        json={"current_password": "NewPassword456!", "confirmation_text": "DELETE"},
        headers=new_vikram_h,
    )
    assert del_res.status_code == 200
    # Deleted user can no longer access API
    assert (await shop_client.get("/api/auth/me", headers=new_vikram_h)).status_code == 401
