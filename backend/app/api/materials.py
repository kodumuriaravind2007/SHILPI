"""
Materials Shop API:
  - Product catalogue search (recognizes wardrobe / almirah / almara, filters by category/price/stock)
  - Guided Wardrobe builder options derived from live catalogue prices
  - Per-user persistent shopping cart (survives page refresh, strict homeowner isolation)
  - Transactional checkout with server-side price & availability verification + idempotency
  - Orders view shared between homeowner and studio owner for the authorized site
  - Linked installation quote request creating an unpriced ChangeOrder without double-charging materials
  - Studio owner catalogue management & demo reset
"""
import json
from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional, List, Dict, Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, delete, or_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.user import User, UserRole
from app.models.change_order import ChangeOrder, ChangeStatus, Site
from app.models.materials import (
    MaterialsProduct, MaterialsCartItem, MaterialsOrder, MaterialsOrderItem
)
from app.api.auth import get_current_user
from app.api.changes import _verify_site_access, _serialize as serialize_change
from app.services.catalog_seed import ensure_demo_catalog
from app.services.ws_manager import manager
from app.utils.money import paise_to_float, to_paise, format_inr_paise

router = APIRouter(prefix="/materials", tags=["materials"])

WARDROBE_SYNONYMS = {"wardrobe", "almirah", "almara", "almera", "almira", "cupboard", "closet"}


# ---------- Schemas ----------

class CartAddItemRequest(BaseModel):
    site_id: int
    product_id: int
    quantity: int = Field(..., ge=1, le=500)
    selected_variant: Optional[str] = Field(default=None, max_length=200)
    source_mode: str = Field(default="individual")
    wardrobe_config: Optional[Dict[str, Any]] = None


class WardrobeBundleLine(BaseModel):
    product_id: int
    quantity: int = Field(..., ge=1, le=500)
    selected_variant: Optional[str] = Field(default=None, max_length=200)


class WardrobeBundleAddRequest(BaseModel):
    site_id: int
    wardrobe_name: str = Field(..., min_length=1, max_length=150)
    room: str = Field(..., min_length=1, max_length=100)
    lines: List[WardrobeBundleLine] = Field(..., min_length=1)
    replace_existing_wardrobe_bundle: bool = False


class CartUpdateQtyRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=500)


class ExpectedCheckoutLine(BaseModel):
    product_id: int
    quantity: int = Field(..., ge=1)
    expected_unit_price_paise: int = Field(..., ge=0)


class CheckoutRequest(BaseModel):
    site_id: int
    client_order_id: str = Field(..., min_length=4, max_length=64)
    expected_items: Optional[List[ExpectedCheckoutLine]] = None
    confirm_price_updates: bool = False
    room: Optional[str] = Field(default=None, max_length=100)
    wardrobe_name: Optional[str] = Field(default=None, max_length=200)
    delivery_address: Optional[str] = Field(default=None, max_length=500)
    delivery_notes: Optional[str] = Field(default=None, max_length=500)
    payment_method: str = Field(default="pay_later_demo")


class InstallationQuoteRequest(BaseModel):
    room: Optional[str] = Field(default=None, max_length=100)
    notes: Optional[str] = Field(default=None, max_length=500)


class ProductAdminUpdate(BaseModel):
    site_id: int
    price_rupees: Optional[float] = Field(default=None, gt=0, le=10_000_000)
    in_stock: Optional[bool] = None
    stock_qty: Optional[int] = Field(default=None, ge=0, le=10000)


# ---------- Serializers ----------

def _parse_json(raw: Optional[str]) -> Optional[Dict[str, Any]]:
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def _serialize_product(p: MaterialsProduct) -> dict:
    return {
        "id": p.id,
        "site_id": p.site_id,
        "sku": p.sku,
        "name": p.name,
        "category": p.category,
        "selling_unit": p.selling_unit,
        "unit_label_short": p.unit_label_short,
        "spec_summary": p.spec_summary,
        "specs": _parse_json(p.specs_json) or {},
        "price": paise_to_float(p.price_paise),
        "price_paise": p.price_paise,
        "formatted_price": format_inr_paise(p.price_paise),
        "is_demo_price": p.is_demo_price,
        "in_stock": bool(p.in_stock and p.stock_qty > 0),
        "stock_qty": p.stock_qty,
        "image_url": p.image_url,
    }


def _serialize_order(order: MaterialsOrder, linked_co: Optional[ChangeOrder] = None) -> dict:
    return {
        "id": order.id,
        "order_number": order.order_number,
        "site_id": order.site_id,
        "site_name": order.site.name if getattr(order, "site", None) else None,
        "homeowner_id": order.homeowner_id,
        "homeowner_name": order.homeowner.name if getattr(order, "homeowner", None) else None,
        "client_order_id": order.client_order_id,
        "room": order.room,
        "wardrobe_name": order.wardrobe_name,
        "delivery_address": order.delivery_address,
        "delivery_notes": order.delivery_notes,
        "payment_method": order.payment_method,
        "payment_label": "Pay later — demo order",
        "installation_included": bool(order.installation_included),
        "materials_subtotal": paise_to_float(order.materials_subtotal_paise),
        "materials_subtotal_paise": order.materials_subtotal_paise,
        "delivery_charge": paise_to_float(order.delivery_charge_paise),
        "delivery_charge_paise": order.delivery_charge_paise,
        "total": paise_to_float(order.total_paise),
        "total_paise": order.total_paise,
        "status": order.status,
        "linked_change_order_id": order.linked_change_order_id,
        "linked_change_order_status": linked_co.status.value if linked_co else None,
        "linked_change_order_price": paise_to_float(linked_co.total_price_paise) if linked_co else None,
        "created_at": order.created_at.isoformat(),
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "product_name": it.product_name,
                "sku": it.sku,
                "category": it.category,
                "selling_unit": it.selling_unit,
                "spec_summary": it.spec_summary,
                "selected_variant": it.selected_variant,
                "quantity": it.quantity,
                "unit_price": paise_to_float(it.unit_price_paise),
                "unit_price_paise": it.unit_price_paise,
                "line_total": paise_to_float(it.line_total_paise),
                "line_total_paise": it.line_total_paise,
                "image_url": it.image_url,
                "source_mode": it.source_mode,
            }
            for it in order.items
        ],
    }


async def _build_cart_payload(db: AsyncSession, user_id: int, site_id: int) -> dict:
    res = await db.execute(
        select(MaterialsCartItem)
        .where(MaterialsCartItem.user_id == user_id, MaterialsCartItem.site_id == site_id)
        .options(selectinload(MaterialsCartItem.product))
        .order_by(MaterialsCartItem.created_at.asc())
    )
    rows = res.scalars().all()

    items_out = []
    subtotal_paise = 0
    has_price_changes = False
    has_unavailable = False

    for ci in rows:
        prod = ci.product
        live_paise = prod.price_paise
        line_paise = live_paise * ci.quantity
        subtotal_paise += line_paise
        available = bool(prod.is_active and prod.in_stock and prod.stock_qty >= ci.quantity)
        price_changed = (ci.unit_price_paise_snapshot != live_paise)
        if price_changed:
            has_price_changes = True
        if not available:
            has_unavailable = True

        items_out.append({
            "id": ci.id,
            "product_id": ci.product_id,
            "sku": prod.sku,
            "product_name": prod.name,
            "category": prod.category,
            "selling_unit": prod.selling_unit,
            "unit_label_short": prod.unit_label_short,
            "spec_summary": prod.spec_summary,
            "selected_variant": ci.selected_variant,
            "quantity": ci.quantity,
            "unit_price": paise_to_float(live_paise),
            "unit_price_paise": live_paise,
            "snapshot_unit_price_paise": ci.unit_price_paise_snapshot,
            "price_changed": price_changed,
            "line_total": paise_to_float(line_paise),
            "line_total_paise": line_paise,
            "available": available,
            "stock_qty": prod.stock_qty,
            "image_url": prod.image_url,
            "source_mode": ci.source_mode,
            "wardrobe_config": _parse_json(ci.wardrobe_config_json),
        })

    delivery_paise = 0
    total_paise = subtotal_paise + delivery_paise
    return {
        "site_id": site_id,
        "items": items_out,
        "item_count": sum(i["quantity"] for i in items_out),
        "materials_subtotal": paise_to_float(subtotal_paise),
        "materials_subtotal_paise": subtotal_paise,
        "delivery_charge": paise_to_float(delivery_paise),
        "delivery_charge_paise": delivery_paise,
        "total": paise_to_float(total_paise),
        "total_paise": total_paise,
        "installation_included": False,
        "has_price_changes": has_price_changes,
        "has_unavailable": has_unavailable,
    }


# ---------- Routes ----------

@router.get("/products")
async def list_products(
    site_id: int,
    q: Optional[str] = None,
    category: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    in_stock_only: bool = False,
    compatible_with: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _verify_site_access(current_user, site_id, db)

    # Ensure demo catalogue exists if this site has never seeded products yet
    count_res = await db.execute(select(func.count(MaterialsProduct.id)))
    if (count_res.scalar() or 0) == 0:
        await ensure_demo_catalog(db, site_id=site_id, reset_existing=False)

    stmt = select(MaterialsProduct).where(
        MaterialsProduct.is_active == True,
        or_(MaterialsProduct.site_id == site_id, MaterialsProduct.site_id.is_(None)),
    )
    if category and category != "all":
        stmt = stmt.where(MaterialsProduct.category == category)
    if in_stock_only:
        stmt = stmt.where(MaterialsProduct.in_stock == True, MaterialsProduct.stock_qty > 0)
    if min_price is not None:
        stmt = stmt.where(MaterialsProduct.price_paise >= to_paise(min_price))
    if max_price is not None:
        stmt = stmt.where(MaterialsProduct.price_paise <= to_paise(max_price))

    stmt = stmt.order_by(MaterialsProduct.id.asc())
    res = await db.execute(stmt)
    products = res.scalars().all()

    filtered = []
    q_norm = (q or "").strip().lower()
    q_tokens = [t for t in q_norm.split() if t]
    is_wardrobe_search = any(t in WARDROBE_SYNONYMS for t in q_tokens)

    for p in products:
        specs = _parse_json(p.specs_json) or {}
        if compatible_with:
            compat = specs.get("compatible_with")
            if isinstance(compat, list) and compatible_with not in compat:
                continue

        if q_tokens:
            haystack = " ".join([
                p.name or "",
                p.search_keywords or "",
                p.category or "",
                p.spec_summary or "",
                p.sku or "",
            ]).lower()
            if is_wardrobe_search:
                if not (all(t in haystack for t in q_tokens) or any(w in haystack for w in WARDROBE_SYNONYMS)):
                    continue
            else:
                if not all(t in haystack for t in q_tokens):
                    continue

        filtered.append(_serialize_product(p))

    return {
        "site_id": site_id,
        "query": q or "",
        "recognized_wardrobe_intent": is_wardrobe_search,
        "products": filtered,
    }


@router.get("/wardrobe-guide")
async def get_wardrobe_guide(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _verify_site_access(current_user, site_id, db)

    res = await db.execute(
        select(MaterialsProduct).where(
            MaterialsProduct.is_active == True,
            or_(MaterialsProduct.site_id == site_id, MaterialsProduct.site_id.is_(None)),
        ).order_by(MaterialsProduct.id.asc())
    )
    prods = [_serialize_product(p) for p in res.scalars().all()]
    by_cat: dict[str, list] = {}
    for p in prods:
        by_cat.setdefault(p["category"], []).append(p)

    return {
        "site_id": site_id,
        "rooms": ["guest bedroom", "master bedroom", "kids room", "study room", "dressing area"],
        "body_materials": {
            "plywood": by_cat.get("plywood", []),
            "solid_wood": by_cat.get("solid_wood", []),
        },
        "finishes": by_cat.get("finishes", []),
        "handles": by_cat.get("handles", []),
        "fittings": {
            "hinges": by_cat.get("hinges", []),
            "drawer_channels": by_cat.get("drawer_channels", []),
        },
    }


@router.patch("/products/{product_id}")
async def update_product_admin(
    product_id: int,
    payload: ProductAdminUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Studio Owner updates material demo price or availability for their authorized site."""
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can update catalogue pricing or availability")
    await _verify_site_access(current_user, payload.site_id, db)

    prod = await db.get(MaterialsProduct, product_id)
    if not prod or (prod.site_id is not None and prod.site_id != payload.site_id):
        raise HTTPException(status_code=404, detail="Product not found")

    if payload.price_rupees is not None:
        prod.price_paise = to_paise(payload.price_rupees)
    if payload.in_stock is not None:
        prod.in_stock = bool(payload.in_stock)
    if payload.stock_qty is not None:
        prod.stock_qty = int(payload.stock_qty)
        if prod.stock_qty == 0:
            prod.in_stock = False

    prod.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(prod)
    return _serialize_product(prod)


@router.post("/reset-demo-catalogue")
async def reset_demo_catalogue(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can reset the demo catalogue")
    await _verify_site_access(current_user, site_id, db)
    await ensure_demo_catalog(db, site_id=site_id, reset_existing=True)
    return {"reset": True, "site_id": site_id}


# ---------- Cart Routes (Homeowner only) ----------

@router.get("/cart")
async def get_cart(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners have a materials cart")
    await _verify_site_access(current_user, site_id, db)
    return await _build_cart_payload(db, current_user.id, site_id)


@router.post("/cart/items")
async def add_to_cart(
    payload: CartAddItemRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can add materials to cart")
    await _verify_site_access(current_user, payload.site_id, db)

    prod = await db.get(MaterialsProduct, payload.product_id)
    if not prod or not prod.is_active or (prod.site_id is not None and prod.site_id != payload.site_id):
        raise HTTPException(status_code=404, detail="Product not found")
    if not prod.in_stock or prod.stock_qty < payload.quantity:
        raise HTTPException(
            status_code=409,
            detail=f"{prod.name} is currently unavailable or has insufficient stock ({prod.stock_qty} available).",
        )

    existing_res = await db.execute(
        select(MaterialsCartItem).where(
            MaterialsCartItem.user_id == current_user.id,
            MaterialsCartItem.site_id == payload.site_id,
            MaterialsCartItem.product_id == prod.id,
            MaterialsCartItem.source_mode == payload.source_mode,
        )
    )
    existing = existing_res.scalar_one_or_none()
    if existing:
        new_qty = existing.quantity + payload.quantity
        if new_qty > prod.stock_qty:
            raise HTTPException(status_code=409, detail=f"Only {prod.stock_qty} units available for {prod.name}.")
        existing.quantity = new_qty
        existing.unit_price_paise_snapshot = prod.price_paise
        if payload.selected_variant:
            existing.selected_variant = payload.selected_variant
    else:
        db.add(MaterialsCartItem(
            user_id=current_user.id,
            site_id=payload.site_id,
            product_id=prod.id,
            quantity=payload.quantity,
            selected_variant=payload.selected_variant or prod.spec_summary,
            unit_price_paise_snapshot=prod.price_paise,
            source_mode=payload.source_mode,
            wardrobe_config_json=json.dumps(payload.wardrobe_config) if payload.wardrobe_config else None,
        ))
    await db.commit()
    return await _build_cart_payload(db, current_user.id, payload.site_id)


@router.post("/cart/wardrobe-bundle")
async def add_wardrobe_bundle_to_cart(
    payload: WardrobeBundleAddRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can add wardrobe materials to cart")
    await _verify_site_access(current_user, payload.site_id, db)

    if payload.replace_existing_wardrobe_bundle:
        await db.execute(
            delete(MaterialsCartItem).where(
                MaterialsCartItem.user_id == current_user.id,
                MaterialsCartItem.site_id == payload.site_id,
                MaterialsCartItem.source_mode == "guided_wardrobe",
            )
        )

    wardrobe_meta = json.dumps({"wardrobe_name": payload.wardrobe_name.strip(), "room": payload.room.strip()})

    for line in payload.lines:
        prod = await db.get(MaterialsProduct, line.product_id)
        if not prod or not prod.is_active or (prod.site_id is not None and prod.site_id != payload.site_id):
            raise HTTPException(status_code=404, detail=f"Product #{line.product_id} not found")
        if not prod.in_stock or prod.stock_qty < line.quantity:
            raise HTTPException(
                status_code=409,
                detail=f"{prod.name} is currently unavailable ({prod.stock_qty} in stock).",
            )
        db.add(MaterialsCartItem(
            user_id=current_user.id,
            site_id=payload.site_id,
            product_id=prod.id,
            quantity=line.quantity,
            selected_variant=line.selected_variant or f"{payload.wardrobe_name.strip()} ({payload.room.strip()})",
            unit_price_paise_snapshot=prod.price_paise,
            source_mode="guided_wardrobe",
            wardrobe_config_json=wardrobe_meta,
        ))

    await db.commit()
    return await _build_cart_payload(db, current_user.id, payload.site_id)


@router.patch("/cart/items/{cart_item_id}")
async def update_cart_item(
    cart_item_id: int,
    payload: CartUpdateQtyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can modify cart")
    ci = await db.get(MaterialsCartItem, cart_item_id)
    if not ci or ci.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Cart item not found")

    site_id = ci.site_id
    if payload.quantity == 0:
        await db.delete(ci)
    else:
        prod = await db.get(MaterialsProduct, ci.product_id)
        if not prod or not prod.in_stock or prod.stock_qty < payload.quantity:
            raise HTTPException(status_code=409, detail=f"Only {prod.stock_qty if prod else 0} units available.")
        ci.quantity = payload.quantity
        ci.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await _build_cart_payload(db, current_user.id, site_id)


@router.delete("/cart/items/{cart_item_id}")
async def delete_cart_item(
    cart_item_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can modify cart")
    ci = await db.get(MaterialsCartItem, cart_item_id)
    if not ci or ci.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Cart item not found")
    site_id = ci.site_id
    await db.delete(ci)
    await db.commit()
    return await _build_cart_payload(db, current_user.id, site_id)


# ---------- Checkout & Orders ----------

@router.post("/orders/checkout", status_code=201)
async def checkout_materials_order(
    payload: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can place materials orders")
    site = await _verify_site_access(current_user, payload.site_id, db)

    # 1. Idempotency: double tap or retry with same client_order_id returns the single saved order
    existing_res = await db.execute(
        select(MaterialsOrder)
        .where(
            MaterialsOrder.site_id == payload.site_id,
            MaterialsOrder.homeowner_id == current_user.id,
            MaterialsOrder.client_order_id == payload.client_order_id,
        )
        .options(
            selectinload(MaterialsOrder.items),
            selectinload(MaterialsOrder.homeowner),
            selectinload(MaterialsOrder.site),
        )
    )
    existing_order = existing_res.scalar_one_or_none()
    if existing_order:
        return {"order": _serialize_order(existing_order), "idempotent_replay": True}

    # 2. Load current homeowner cart
    cart_res = await db.execute(
        select(MaterialsCartItem)
        .where(MaterialsCartItem.user_id == current_user.id, MaterialsCartItem.site_id == payload.site_id)
        .options(selectinload(MaterialsCartItem.product))
        .order_by(MaterialsCartItem.id.asc())
    )
    cart_rows = cart_res.scalars().all()
    if not cart_rows:
        raise HTTPException(status_code=400, detail="Your materials cart is empty")

    # 3. Server-side availability check (keeps valid cart items untouched)
    unavailable_items = []
    for ci in cart_rows:
        prod = ci.product
        if not prod.is_active or not prod.in_stock or prod.stock_qty < ci.quantity:
            unavailable_items.append({
                "cart_item_id": ci.id,
                "product_id": prod.id,
                "product_name": prod.name,
                "requested_qty": ci.quantity,
                "available_qty": prod.stock_qty if (prod.is_active and prod.in_stock) else 0,
                "reason": "Out of stock" if (not prod.in_stock or prod.stock_qty == 0) else f"Only {prod.stock_qty} remaining",
            })

    if unavailable_items:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "ITEM_UNAVAILABLE",
                "message": "One or more items in your cart are unavailable. Remove or adjust them to continue with the remaining items.",
                "unavailable_items": unavailable_items,
            },
        )

    # 4. Server-side price recheck against client expectations & cart snapshot
    expected_map = {
        line.product_id: line.expected_unit_price_paise
        for line in (payload.expected_items or [])
    }
    price_changes = []
    for ci in cart_rows:
        prod = ci.product
        expected_p = expected_map.get(prod.id, ci.unit_price_paise_snapshot)
        if expected_p != prod.price_paise or ci.unit_price_paise_snapshot != prod.price_paise:
            price_changes.append({
                "product_id": prod.id,
                "product_name": prod.name,
                "quantity": ci.quantity,
                "old_price": paise_to_float(expected_p),
                "old_price_paise": expected_p,
                "new_price": paise_to_float(prod.price_paise),
                "new_price_paise": prod.price_paise,
            })

    if price_changes and not payload.confirm_price_updates:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "PRICE_CHANGED",
                "message": "Catalogue pricing changed since items were added to your cart. Review and confirm updated prices before placing order.",
                "price_changes": price_changes,
            },
        )

    # 5. Compute exact totals on server and persist order atomically
    subtotal_paise = sum(ci.product.price_paise * ci.quantity for ci in cart_rows)
    delivery_paise = 0
    total_paise = subtotal_paise + delivery_paise

    # Derive room / wardrobe metadata from guided bundle if present
    derived_room = payload.room
    derived_wardrobe = payload.wardrobe_name
    for ci in cart_rows:
        wcfg = _parse_json(ci.wardrobe_config_json)
        if wcfg:
            derived_room = derived_room or wcfg.get("room")
            derived_wardrobe = derived_wardrobe or wcfg.get("wardrobe_name")

    seq_res = await db.execute(select(func.coalesce(func.max(MaterialsOrder.id), 0)))
    next_num = 1001 + int(seq_res.scalar() or 0)
    order_number = f"MS-{next_num}"

    order = MaterialsOrder(
        order_number=order_number,
        site_id=payload.site_id,
        homeowner_id=current_user.id,
        client_order_id=payload.client_order_id,
        room=derived_room,
        wardrobe_name=derived_wardrobe,
        delivery_address=(payload.delivery_address or site.address or site.name).strip(),
        delivery_notes=payload.delivery_notes.strip() if payload.delivery_notes else None,
        payment_method="pay_later_demo",
        installation_included=False,
        materials_subtotal_paise=subtotal_paise,
        delivery_charge_paise=delivery_paise,
        total_paise=total_paise,
        status="placed_demo",
    )
    db.add(order)
    await db.flush()

    for ci in cart_rows:
        prod = ci.product
        line_paise = prod.price_paise * ci.quantity
        db.add(MaterialsOrderItem(
            order_id=order.id,
            product_id=prod.id,
            product_name=prod.name,
            sku=prod.sku,
            category=prod.category,
            selling_unit=prod.selling_unit,
            spec_summary=prod.spec_summary,
            selected_variant=ci.selected_variant,
            quantity=ci.quantity,
            unit_price_paise=prod.price_paise,
            line_total_paise=line_paise,
            image_url=prod.image_url,
            source_mode=ci.source_mode,
        ))
        prod.stock_qty = max(0, prod.stock_qty - ci.quantity)
        if prod.stock_qty == 0:
            prod.in_stock = False

    await db.execute(
        delete(MaterialsCartItem).where(
            MaterialsCartItem.user_id == current_user.id,
            MaterialsCartItem.site_id == payload.site_id,
        )
    )

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        existing_res = await db.execute(
            select(MaterialsOrder)
            .where(
                MaterialsOrder.site_id == payload.site_id,
                MaterialsOrder.homeowner_id == current_user.id,
                MaterialsOrder.client_order_id == payload.client_order_id,
            )
            .options(selectinload(MaterialsOrder.items), selectinload(MaterialsOrder.homeowner), selectinload(MaterialsOrder.site))
        )
        existing_order = existing_res.scalar_one_or_none()
        if existing_order:
            return {"order": _serialize_order(existing_order), "idempotent_replay": True}
        raise HTTPException(status_code=409, detail="Order already submitted")

    res = await db.execute(
        select(MaterialsOrder)
        .where(MaterialsOrder.id == order.id)
        .options(selectinload(MaterialsOrder.items), selectinload(MaterialsOrder.homeowner), selectinload(MaterialsOrder.site))
    )
    order = res.scalar_one()
    serialized = _serialize_order(order)

    await manager.broadcast(
        payload.site_id,
        {"type": "materials_order_placed", "order": serialized},
        roles=(UserRole.STUDIO_OWNER.value, UserRole.SUPERVISOR.value),
    )
    return {"order": serialized, "idempotent_replay": False}


@router.get("/orders")
async def list_materials_orders(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _verify_site_access(current_user, site_id, db)

    stmt = (
        select(MaterialsOrder)
        .where(MaterialsOrder.site_id == site_id)
        .options(
            selectinload(MaterialsOrder.items),
            selectinload(MaterialsOrder.homeowner),
            selectinload(MaterialsOrder.site),
        )
        .order_by(MaterialsOrder.created_at.desc())
    )
    if current_user.role == UserRole.HOMEOWNER:
        stmt = stmt.where(MaterialsOrder.homeowner_id == current_user.id)

    res = await db.execute(stmt)
    orders = res.scalars().all()

    linked_ids = [o.linked_change_order_id for o in orders if o.linked_change_order_id]
    co_map = {}
    if linked_ids:
        co_res = await db.execute(select(ChangeOrder).where(ChangeOrder.id.in_(linked_ids)))
        co_map = {c.id: c for c in co_res.scalars().all()}

    return [_serialize_order(o, co_map.get(o.linked_change_order_id)) for o in orders]


@router.post("/orders/{order_id}/request-installation")
async def request_installation_quote(
    order_id: int,
    payload: InstallationQuoteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Create a linked unpriced ChangeOrder requesting a site supervisor labour/installation quote
    for a placed materials order. Materials already paid/ordered are shown separately so the
    homeowner is never charged twice, and only homeowner approval of this quote clears installation.
    """
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can request installation quotes for their orders")

    res = await db.execute(
        select(MaterialsOrder)
        .where(MaterialsOrder.id == order_id)
        .options(selectinload(MaterialsOrder.items), selectinload(MaterialsOrder.site), selectinload(MaterialsOrder.homeowner))
    )
    order = res.scalar_one_or_none()
    if not order or order.homeowner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Materials order not found")
    await _verify_site_access(current_user, order.site_id, db)

    if order.linked_change_order_id:
        existing_co = await db.get(
            ChangeOrder,
            order.linked_change_order_id,
            options=[
                selectinload(ChangeOrder.supervisor),
                selectinload(ChangeOrder.homeowner),
                selectinload(ChangeOrder.site),
                selectinload(ChangeOrder.linked_materials_order),
            ],
        )
        if existing_co and existing_co.status != ChangeStatus.REJECTED:
            return {"change_order": serialize_change(existing_co), "already_requested": True}

    sup_res = await db.execute(
        select(User).where(User.site_id == order.site_id, User.role == UserRole.SUPERVISOR, User.is_active == True)
    )
    supervisor = sup_res.scalar_one_or_none()
    if not supervisor:
        raise HTTPException(status_code=404, detail="No supervisor assigned to this site")

    room = (payload.room or order.room or "guest bedroom").strip()
    ordered_summary = [
        {
            "product_name": it.product_name,
            "quantity": it.quantity,
            "selling_unit": it.selling_unit,
            "unit_price_paise": it.unit_price_paise,
            "line_total_paise": it.line_total_paise,
        }
        for it in order.items
    ]
    item_label = (
        f"Installation: {order.wardrobe_name}"
        if order.wardrobe_name
        else f"Installation for Materials Order {order.order_number}"
    )

    specs_payload = {
        "installation_only": True,
        "materials_order_id": order.id,
        "materials_order_number": order.order_number,
        "materials_total_paise": order.total_paise,
        "materials_total": paise_to_float(order.total_paise),
        "ordered_materials": ordered_summary,
        "notes": payload.notes.strip() if payload.notes else None,
    }
    desc_lines = [
        f"Installation & carpentry labour quote for Materials Order {order.order_number} ({format_inr_paise(order.total_paise)} materials already ordered separately)."
    ]
    if payload.notes:
        desc_lines.append(payload.notes.strip())

    co = ChangeOrder(
        site_id=order.site_id,
        supervisor_id=supervisor.id,
        homeowner_id=current_user.id,
        linked_materials_order_id=order.id,
        item=item_label[:200],
        quantity=1,
        room=room,
        finish="Labour & installation only (materials supplied from order)",
        total_price=Decimal("0.00"),
        total_price_paise=0,
        description="\n".join(desc_lines),
        specs_json=json.dumps(specs_payload),
        requested_by_role="homeowner",
        status=ChangeStatus.DRAFT,
        version=1,
    )
    db.add(co)
    await db.flush()
    order.linked_change_order_id = co.id
    await db.commit()

    co_res = await db.execute(
        select(ChangeOrder)
        .where(ChangeOrder.id == co.id)
        .options(
            selectinload(ChangeOrder.supervisor),
            selectinload(ChangeOrder.homeowner),
            selectinload(ChangeOrder.site),
            selectinload(ChangeOrder.linked_materials_order),
        )
    )
    co = co_res.scalar_one()
    serialized = serialize_change(co)

    await manager.broadcast(
        order.site_id,
        {"type": "custom_request_created", "change": serialized},
        roles=(UserRole.SUPERVISOR.value, UserRole.HOMEOWNER.value),
    )
    return {"change_order": serialized, "already_requested": False}
