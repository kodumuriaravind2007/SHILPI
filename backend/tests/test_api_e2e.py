"""
Comprehensive End-to-End API Integration Tests for SHILPI Change Orders & Acceptance Criteria 1-17.
"""
import os
import sys
import pytest
import pytest_asyncio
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
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture(scope="module")
async def seeded_client():
    await seed()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.mark.asyncio
async def test_health_and_voice_status_without_keys(seeded_client: AsyncClient):
    r1 = await seeded_client.get("/api/health")
    assert r1.status_code == 200
    assert r1.json()["status"] == "ok"
    assert r1.json()["product"] == "SHILPI"

    r2 = await seeded_client.get("/api/voice/status")
    assert r2.status_code == 200
    assert r2.json()["browser_stt_fallback"] is True
    assert r2.json()["browser_tts_fallback"] is True


@pytest.mark.asyncio
async def test_voice_ambiguity_schema_and_blocking(seeded_client: AsyncClient):
    sup_h = await _login(seeded_client, "supervisor@demo.com")

    # 1. Ambiguous price (15000 vs 50000) in English, Hindi, Telugu, Tamil
    for transcript, lang in [
        ("Add two drawers in guest bedroom fifteen thousand", "en"),
        ("Guest bedroom mein do drawer pandrah hazaar", "hi"),
        ("Guest bedroom lo rendu drawers padihenu vela", "te"),
        ("Guest bedroom il irandu drawers padhinainthu aayiram", "ta"),
    ]:
        res = await seeded_client.post(
            "/api/voice/extract",
            json={"transcript": transcript, "language": lang},
            headers=sup_h,
        )
        assert res.status_code == 200
        body = res.json()
        assert body["requires_clarification"] is True
        assert body["ambiguous_price"] is not None
        assert body["ambiguous_price"]["options"] == [15000, 50000]
        assert body["ambiguous_price"]["prompt"]
        # Ambiguous price MUST NOT silently return ready readback_preview
        assert body["readback_preview"] is None

    # 2. Ambiguous quantity (15 vs 50)
    qty_res = await seeded_client.post(
        "/api/voice/extract",
        json={"transcript": "Add 15 lights in living room ₹8,000", "language": "en"},
        headers=sup_h,
    )
    assert qty_res.status_code == 200
    qbody = qty_res.json()
    assert qbody["requires_clarification"] is True
    assert qbody["ambiguous_quantity"]["options"] == [15, 50]
    assert qbody["readback_preview"] is None

    # 3. Readback endpoint refuses ready_for_confirmation until ambiguity_resolved=True
    rb_blocked = await seeded_client.post(
        "/api/voice/readback",
        json={"item": "drawers", "quantity": 2, "room": "guest bedroom", "total_price": 15000, "language": "en"},
        headers=sup_h,
    )
    assert rb_blocked.status_code == 200
    assert rb_blocked.json()["requires_clarification"] is True
    assert rb_blocked.json()["ready_for_confirmation"] is False
    assert rb_blocked.json()["ambiguous_price"]["options"] == [15000, 50000]

    rb_ok = await seeded_client.post(
        "/api/voice/readback",
        json={
            "item": "drawers", "quantity": 2, "room": "guest bedroom",
            "total_price": 15000, "language": "en", "ambiguity_resolved": True,
        },
        headers=sup_h,
    )
    assert rb_ok.status_code == 200
    assert rb_ok.json()["requires_clarification"] is False
    assert rb_ok.json()["ready_for_confirmation"] is True
    assert "₹15,000" in rb_ok.json()["readback_text"]


@pytest.mark.asyncio
async def test_rbac_enforcement_and_mandatory_validation(seeded_client: AsyncClient):
    sup_h = await _login(seeded_client, "supervisor@demo.com")
    hw_h = await _login(seeded_client, "homeowner@demo.com")
    owner_h = await _login(seeded_client, "owner@demo.com")

    # Dashboard RBAC
    assert (await seeded_client.get("/api/dashboard/stats?site_id=1", headers=sup_h)).status_code == 403
    assert (await seeded_client.get("/api/dashboard/stats?site_id=1", headers=hw_h)).status_code == 403
    assert (await seeded_client.get("/api/dashboard/sites", headers=owner_h)).json()[0]["name"] == "Banjara Hills 3BHK"

    # Homeowner cannot create priced change order or start work
    assert (await seeded_client.post(
        "/api/changes/",
        json={"item": "shelf", "quantity": 1, "room": "kitchen", "total_price": 4000},
        headers=hw_h,
    )).status_code == 403

    orders = (await seeded_client.get("/api/changes/site/1", headers=sup_h)).json()
    awaiting = next(o for o in orders if o["status"] == "awaiting_approval")

    # Supervisor and studio owner cannot approve/reject
    assert (await seeded_client.post(f"/api/changes/{awaiting['id']}/approve", headers=sup_h)).status_code == 403
    assert (await seeded_client.post(f"/api/changes/{awaiting['id']}/approve", headers=owner_h)).status_code == 403
    assert (await seeded_client.post(f"/api/changes/{awaiting['id']}/reject", headers=owner_h)).status_code == 403

    # Studio owner cannot edit change order
    assert (await seeded_client.patch(
        f"/api/changes/{awaiting['id']}",
        json={"expected_version": 1, "total_price": 9000},
        headers=owner_h,
    )).status_code == 403

    # Homeowner approval MUST require expected_version and expected_total_price
    missing_fields = await seeded_client.post(
        f"/api/changes/{awaiting['id']}/approve",
        json={"expected_version": 1},
        headers=hw_h,
    )
    assert missing_fields.status_code == 422


@pytest.mark.asyncio
async def test_full_hackathon_demo_sequence(seeded_client: AsyncClient):
    sup_h = await _login(seeded_client, "supervisor@demo.com")
    hw_h = await _login(seeded_client, "homeowner@demo.com")
    owner_h = await _login(seeded_client, "owner@demo.com")

    # 0. Verify initial seeded dashboard: 50% (1 of 2 started extras)
    dash0 = (await seeded_client.get("/api/dashboard/stats?site_id=1", headers=owner_h)).json()
    assert dash0["total_extras"] == 2
    assert dash0["started_extras"] == 2
    assert dash0["approved_before_start_count"] == 1
    assert dash0["approved_before_start_pct"] == 50

    # 1. Supervisor creates DRAFT (unconfirmed) -> Homeowner inbox must NOT see it!
    draft_res = await seeded_client.post(
        "/api/changes/",
        json={
            "item": "drawers",
            "quantity": 2,
            "room": "guest bedroom",
            "finish": "same finish",
            "total_price": 8000.0,
            "client_request_id": "demo-drawers-001",
            "confirmed_text": "Add two drawers in the guest bedroom, same finish. Total: ₹8,000.",
        },
        headers=sup_h,
    )
    assert draft_res.status_code == 201
    co = draft_res.json()
    assert co["status"] == "draft"

    # Idempotency check: retrying same client_request_id returns same change order, no duplicate!
    dup_res = await seeded_client.post(
        "/api/changes/",
        json={
            "item": "drawers",
            "quantity": 2,
            "room": "guest bedroom",
            "finish": "same finish",
            "total_price": 8000.0,
            "client_request_id": "demo-drawers-001",
        },
        headers=sup_h,
    )
    assert dup_res.status_code == 201
    assert dup_res.json()["id"] == co["id"]

    # Homeowner inbox does NOT see the draft
    hw_orders = (await seeded_client.get("/api/changes/site/1", headers=hw_h)).json()
    assert all(o["id"] != co["id"] for o in hw_orders)

    # 2. Supervisor explicitly confirms & sends -> Homeowner sees awaiting_approval
    send_res = await seeded_client.post(
        f"/api/changes/{co['id']}/send",
        json={"expected_version": 1, "confirmed_text": "Add two drawers in guest bedroom, same finish. Total: ₹8,000."},
        headers=sup_h,
    )
    assert send_res.status_code == 200
    assert send_res.json()["status"] == "awaiting_approval"

    # Duplicate send retry is idempotent
    send_res2 = await seeded_client.post(
        f"/api/changes/{co['id']}/send",
        json={"expected_version": 1},
        headers=sup_h,
    )
    assert send_res2.status_code == 200

    # 3. Homeowner approves ₹8,000 (v1)
    apr1 = await seeded_client.post(
        f"/api/changes/{co['id']}/approve",
        json={"expected_version": 1, "expected_total_price": 8000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    assert apr1.status_code == 200
    assert apr1.json()["status"] == "approved"
    assert apr1.json()["approved_total_price"] == 8000.0

    # 4. Before work starts, supervisor changes price to ₹9,000 -> clearance & confirmation immediately disappear!
    patch_res = await seeded_client.patch(
        f"/api/changes/{co['id']}",
        json={"expected_version": 1, "total_price": 9000.0},
        headers=sup_h,
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["status"] == "reapproval_needed"
    assert patched["version"] == 2
    assert patched["approved_total_price"] is None
    assert patched["approved_version"] is None
    assert patched["confirmed_text"] is None

    # History records 8000.0 -> 9000.0 and previous approval snapshot is preserved
    hist = (await seeded_client.get(f"/api/changes/{co['id']}/history", headers=sup_h)).json()
    assert any(h["field_name"] == "total_price" and float(h["old_value"]) == 8000.0 and float(h["new_value"]) == 9000.0 for h in hist)
    aprs = (await seeded_client.get(f"/api/changes/{co['id']}/approvals", headers=sup_h)).json()
    assert len(aprs) == 1 and aprs[0]["total_price_at_decision"] == 8000.0
    assert aprs[0]["snapshot"]["total_price"] == 8000.0

    # Old client screen (v1, ₹8,000) MUST NEVER approve revised price!
    stale_apr = await seeded_client.post(
        f"/api/changes/{co['id']}/approve",
        json={"expected_version": 1, "expected_total_price": 8000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    assert stale_apr.status_code == 409

    # Old expected price with v2 MUST ALSO fail with 409!
    stale_price = await seeded_client.post(
        f"/api/changes/{co['id']}/approve",
        json={"expected_version": 2, "expected_total_price": 8000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    assert stale_price.status_code == 409

    # Supervisor CANNOT re-send v2 without fresh confirmation text matching ₹9,000!
    bad_send_missing = await seeded_client.post(
        f"/api/changes/{co['id']}/send",
        json={"expected_version": 2},
        headers=sup_h,
    )
    assert bad_send_missing.status_code == 400

    bad_send_stale_text = await seeded_client.post(
        f"/api/changes/{co['id']}/send",
        json={"expected_version": 2, "confirmed_text": "Two drawers for ₹8,000"},
        headers=sup_h,
    )
    assert bad_send_stale_text.status_code == 400

    # 5. Supervisor confirms v2 revision -> Homeowner approves ₹9,000 (v2)
    resend = await seeded_client.post(
        f"/api/changes/{co['id']}/send",
        json={"expected_version": 2, "confirmed_text": "Add two drawers in guest bedroom, same finish. Total: ₹9,000."},
        headers=sup_h,
    )
    assert resend.status_code == 200
    assert resend.json()["status"] == "awaiting_approval"

    apr2 = await seeded_client.post(
        f"/api/changes/{co['id']}/approve",
        json={"expected_version": 2, "expected_total_price": 9000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    assert apr2.status_code == 200
    assert apr2.json()["approved_total_price"] == 9000.0
    assert apr2.json()["approved_version"] == 2

    # 6. Supervisor taps Work Started -> Dashboard becomes 67% (2 of 3)
    start_res = await seeded_client.post(
        f"/api/changes/{co['id']}/start-work",
        json={"expected_version": 2, "force": False},
        headers=sup_h,
    )
    assert start_res.status_code == 200
    assert start_res.json()["work_started_had_approval"] is True

    # 7. Started change order is IMMUTABLE (PATCH must fail with 409!)
    locked_patch = await seeded_client.patch(
        f"/api/changes/{co['id']}",
        json={"expected_version": 2, "total_price": 12000.0},
        headers=sup_h,
    )
    assert locked_patch.status_code == 409

    # Follow-up change order linked via parent_change_order_id works cleanly
    followup = await seeded_client.post(
        "/api/changes/",
        json={
            "item": "soft-close channels",
            "quantity": 2,
            "room": "guest bedroom",
            "total_price": 2500.0,
            "parent_change_order_id": co["id"],
            "client_request_id": "followup-drawers-001",
        },
        headers=sup_h,
    )
    assert followup.status_code == 201
    assert followup.json()["parent_change_order_id"] == co["id"]

    dash1 = (await seeded_client.get("/api/dashboard/stats?site_id=1", headers=owner_h)).json()
    assert dash1["total_extras"] == 3  # draft follow-up not counted until sent!
    assert dash1["started_extras"] == 3
    assert dash1["approved_before_start_count"] == 2
    assert dash1["approved_before_start_pct"] == 67
    assert "67%" in dash1["pct_label"]


@pytest.mark.asyncio
async def test_all_scope_fields_invalidate_approval(seeded_client: AsyncClient):
    """Verify editing room, finish, quantity, item, description, specs, or price ALL withdraw approval."""
    sup_h = await _login(seeded_client, "supervisor@demo.com")
    hw_h = await _login(seeded_client, "homeowner@demo.com")

    cr = await seeded_client.post(
        "/api/changes/",
        json={
            "item": "cabinet",
            "quantity": 1,
            "room": "kitchen",
            "finish": "matte",
            "description": "Upper storage cabinet",
            "total_price": 12000.0,
            "specs": {"wood_type": "BWR"},
            "client_request_id": "scope-invalidation-test",
        },
        headers=sup_h,
    )
    assert cr.status_code == 201
    cid = cr.json()["id"]
    ver = cr.json()["version"]

    # Send & approve v1, then edit EACH scope field one by one
    edits = [
        {"room": "dining room"},
        {"finish": "glossy"},
        {"quantity": 2},
        {"item": "tall cabinet"},
        {"description": "Upper and lower storage"},
        {"specs": {"wood_type": "BWP Marine"}},
        {"total_price": 14000.0},
    ]

    for patch_body in edits:
        sent = await seeded_client.post(
            f"/api/changes/{cid}/send",
            json={"expected_version": ver, "confirmed_text": f"Confirmed cabinet scope at ₹{14000 if 'total_price' in patch_body else 12000}"},
            headers=sup_h,
        )
        # Ensure we use current order price in confirmed_text
        cur_price = sent.json()["total_price"] if sent.status_code == 200 else 12000
        if sent.status_code != 200:
            sent = await seeded_client.post(
                f"/api/changes/{cid}/send",
                json={"expected_version": ver, "confirmed_text": f"Confirmed work item at ₹{int(cur_price)}"},
                headers=sup_h,
            )
        assert sent.status_code == 200, sent.text

        apr = await seeded_client.post(
            f"/api/changes/{cid}/approve",
            json={"expected_version": ver, "expected_total_price": sent.json()["total_price"], "step1_confirmed": True},
            headers=hw_h,
        )
        assert apr.status_code == 200, apr.text
        assert apr.json()["status"] == "approved"

        # Now mutate the single scope field
        upd = await seeded_client.patch(
            f"/api/changes/{cid}",
            json={"expected_version": ver, **patch_body},
            headers=sup_h,
        )
        assert upd.status_code == 200, upd.text
        u = upd.json()
        assert u["status"] == "reapproval_needed", f"Field {patch_body} did not invalidate approval!"
        assert u["version"] == ver + 1
        assert u["approved_total_price"] is None
        assert u["approved_version"] is None
        assert u["confirmed_text"] is None
        ver = u["version"]


@pytest.mark.asyncio
async def test_rejection_and_unapproved_start_immutability(seeded_client: AsyncClient):
    sup_h = await _login(seeded_client, "supervisor@demo.com")
    hw_h = await _login(seeded_client, "homeowner@demo.com")
    owner_h = await _login(seeded_client, "owner@demo.com")

    cr = await seeded_client.post(
        "/api/changes/",
        json={"item": "shelves", "quantity": 3, "room": "study room", "total_price": 5000.0, "client_request_id": "reject-test-001"},
        headers=sup_h,
    )
    cid = cr.json()["id"]

    # Cannot start unapproved work without force=True
    unapproved_start = await seeded_client.post(
        f"/api/changes/{cid}/start-work",
        json={"expected_version": 1, "force": False},
        headers=sup_h,
    )
    assert unapproved_start.status_code == 400

    await seeded_client.post(
        f"/api/changes/{cid}/send",
        json={"expected_version": 1, "confirmed_text": "3 shelves in study room for ₹5,000"},
        headers=sup_h,
    )
    rej = await seeded_client.post(
        f"/api/changes/{cid}/reject",
        json={"expected_version": 1, "expected_total_price": 5000.0},
        headers=hw_h,
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"

    # Seeded ceiling fan (started WITHOUT approval) gets approved AFTER start ->
    # work_started_had_approval MUST remain False!
    orders = (await seeded_client.get("/api/changes/site/1", headers=hw_h)).json()
    fan = next(o for o in orders if o["item"] == "ceiling fans")
    assert fan["work_started_had_approval"] is False
    fan_apr = await seeded_client.post(
        f"/api/changes/{fan['id']}/approve",
        json={"expected_version": 1, "expected_total_price": 8000.0, "step1_confirmed": True},
        headers=hw_h,
    )
    assert fan_apr.status_code == 200
    assert fan_apr.json()["work_started_had_approval"] is False

    dash = (await seeded_client.get("/api/dashboard/stats?site_id=1", headers=owner_h)).json()
    assert dash["approved_before_start_count"] == 2
    assert dash["started_extras"] == 3


@pytest.mark.asyncio
async def test_custom_carpentry_and_voice_evidence(seeded_client: AsyncClient):
    sup_h = await _login(seeded_client, "supervisor@demo.com")
    hw_h = await _login(seeded_client, "homeowner@demo.com")

    # 1. Homeowner saves optional acoustic reference sample with explicit consent
    enrolled_sig = [0.5, 0.4, 0.3, 0.2, 0.1, 0.2, 0.3, 0.4, 0.25, 0.15, 0.1, 0.05]
    enr = await seeded_client.post(
        "/api/auth/voice-enroll",
        json={
            "voice_signature": enrolled_sig,
            "phrase": "My name is Priya Sharma and I confirm approvals by voice",
            "consent_given": True,
        },
        headers=hw_h,
    )
    assert enr.status_code == 200
    assert enr.json()["voice_enrolled"] is True

    # 2. Homeowner configures custom Almirah
    req = await seeded_client.post(
        "/api/changes/custom-request",
        json={
            "item": "almirah",
            "quantity": 1,
            "room": "master bedroom",
            "specs": {
                "shape": "3-Door Sliding",
                "wood_type": "BWP Marine Plywood",
                "coating": "Matte Acrylic",
                "metal_type": "Brushed Brass Metal",
            },
        },
        headers=hw_h,
    )
    assert req.status_code == 201
    cid = req.json()["id"]
    assert req.json()["total_price"] == 0.0

    # Cannot send unpriced build request
    bad_send = await seeded_client.post(
        f"/api/changes/{cid}/send",
        json={"expected_version": 1, "confirmed_text": "1 almirah for ₹0"},
        headers=sup_h,
    )
    assert bad_send.status_code == 400

    # 3. Supervisor prices it at ₹45,000 (version increments 1 -> 2) and confirms & sends v2
    priced = await seeded_client.patch(
        f"/api/changes/{cid}",
        json={"expected_version": 1, "total_price": 45000.0},
        headers=sup_h,
    )
    assert priced.status_code == 200
    ver = priced.json()["version"]
    assert ver == 2

    sent = await seeded_client.post(
        f"/api/changes/{cid}/send",
        json={"expected_version": ver, "confirmed_text": "1 almirah master bedroom ₹45,000"},
        headers=sup_h,
    )
    assert sent.status_code == 200

    # 4. Mismatched acoustic sample rejected (403) when submitted against reference
    impostor_sig = [0.01, 0.01, 0.01, 0.01, 0.9, 0.8, 0.01, 0.01, 0.01, 0.01, 0.85, 0.9]
    bad_voice = await seeded_client.post(
        f"/api/changes/{cid}/approve",
        json={
            "expected_version": ver,
            "expected_total_price": 45000.0,
            "step1_confirmed": True,
            "voice_consent_given": True,
            "voice_transcript": "I want to buy this with Brushed Brass Metal",
            "voice_signature": impostor_sig,
        },
        headers=hw_h,
    )
    assert bad_voice.status_code == 403

    # 5. Blank voice transcript rejected (400)
    blank_voice = await seeded_client.post(
        f"/api/changes/{cid}/approve",
        json={
            "expected_version": ver,
            "expected_total_price": 45000.0,
            "step1_confirmed": True,
            "voice_transcript": "",
        },
        headers=hw_h,
    )
    assert blank_voice.status_code == 400

    # 6. Matching acoustic sample + Step 1 + spoken evidence succeeds and honestly reports non-biometric status
    good_sig = [0.49, 0.41, 0.31, 0.19, 0.11, 0.2, 0.29, 0.41, 0.24, 0.16, 0.1, 0.05]
    ok_apr = await seeded_client.post(
        f"/api/changes/{cid}/approve",
        json={
            "expected_version": ver,
            "expected_total_price": 45000.0,
            "step1_confirmed": True,
            "voice_consent_given": True,
            "voice_transcript": "I want to buy this with Brushed Brass Metal",
            "voice_signature": good_sig,
            "audio_proof_base64": "data:audio/webm;base64,GkXfo59ChoEB",
        },
        headers=hw_h,
    )
    assert ok_apr.status_code == 200
    assert ok_apr.json()["status"] == "approved"

    aprs = (await seeded_client.get(f"/api/changes/{cid}/approvals", headers=sup_h)).json()
    assert len(aprs) == 1
    assert aprs[0]["voice_match_score"] > 0.95
    assert aprs[0]["identity_verified_by_biometrics"] is False
    assert aprs[0]["approval_method"] == "authenticated_account_with_voice_evidence"
    assert aprs[0]["audio_proof_base64"].startswith("data:audio/webm")


@pytest.mark.asyncio
async def test_render_spa_static_mounting(tmp_path):
    from fastapi import FastAPI
    from app.config import settings
    from app.main import _mount_static_frontend

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html><title>SHILPI</title></html>", encoding="utf-8")
    (tmp_path / "favicon.svg").write_text("<svg></svg>", encoding="utf-8")
    (tmp_path / "assets" / "app.js").write_text("console.log('shilpi')", encoding="utf-8")

    orig_dir = settings.STATIC_DIR
    settings.STATIC_DIR = str(tmp_path)
    try:
        spa_app = FastAPI()

        @spa_app.get("/api/health")
        async def _health():
            return {"status": "ok", "product": "SHILPI"}

        _mount_static_frontend(spa_app)
        async with AsyncClient(transport=ASGITransport(app=spa_app), base_url="http://test") as c:
            assert (await c.get("/")).status_code == 200
            assert "SHILPI" in (await c.get("/")).text
            assert (await c.get("/login")).status_code == 200
            assert "SHILPI" in (await c.get("/login")).text
            svg_res = await c.get("/favicon.svg")
            assert svg_res.status_code == 200
            assert "svg" in svg_res.headers["content-type"]
            assert (await c.get("/assets/app.js")).status_code == 200
            assert (await c.get("/api/health")).json()["product"] == "SHILPI"
            assert (await c.get("/api/nonexistent")).status_code == 404
    finally:
        settings.STATIC_DIR = orig_dir
