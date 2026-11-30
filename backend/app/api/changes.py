"""
Change Order API routes.
Full lifecycle: draft -> awaiting_approval -> approved/rejected -> reapproval_needed -> work started.
Includes transaction-safe optimistic concurrency, exact paise money math, immutable started records,
approval snapshots, authenticated evidence uploads, and linked materials installation quotes.
"""
import io
import json
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Request, status
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, field_validator
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import get_db
from app.models.user import User, UserRole
from app.models.change_order import (
    ChangeOrder, ChangeStatus, ApprovalRecord, ChangeHistory, ChangeEvidence, Site
)
from app.models.materials import MaterialsOrder
from app.api.auth import get_current_user
from app.services.ws_manager import manager
from app.services.voice_service import (
    verify_speaker_voiceprint, approval_voice_phrase_valid
)
from app.utils.money import (
    to_paise, paise_to_decimal, paise_to_float, format_inr_paise
)

router = APIRouter(prefix="/changes", tags=["changes"])
limiter = Limiter(key_func=get_remote_address)

CRITICAL_SCOPE_FIELDS = {
    "item", "quantity", "room", "finish", "total_price", "description", "specs", "unit_price"
}
ALLOWED_EVIDENCE_TYPES = {"before_photo", "design_reference", "site_photo", "completion_photo"}
ALLOWED_IMAGE_FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png"), "WEBP": ("image/webp", ".webp")}
MAX_EVIDENCE_BYTES = 5 * 1024 * 1024


# ---------- Schemas ----------

class ChangeOrderCreate(BaseModel):
    item: str = Field(..., min_length=1, max_length=200)
    quantity: int = Field(..., ge=1, le=10000)
    room: str = Field(..., min_length=1, max_length=100)
    finish: Optional[str] = Field(default=None, max_length=100)
    total_price: float = Field(..., gt=0, le=100_000_000)
    description: Optional[str] = Field(default=None, max_length=1000)
    voice_transcript: Optional[str] = Field(default=None, max_length=2000)
    confirmed_text: Optional[str] = Field(default=None, max_length=2000)
    client_request_id: Optional[str] = Field(default=None, max_length=64)
    parent_change_order_id: Optional[int] = None
    linked_materials_order_id: Optional[int] = None
    specs: Optional[Dict[str, Any]] = None

    @field_validator("item", "room", mode="before")
    @classmethod
    def strip_required(cls, v: str) -> str:
        val = (v or "").strip()
        if not val:
            raise ValueError("Field cannot be empty")
        return val


class HomeownerCustomBuildCreate(BaseModel):
    item: str = Field(..., min_length=1, max_length=200)
    quantity: int = Field(default=1, ge=1, le=1000)
    room: str = Field(..., min_length=1, max_length=100)
    finish: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1000)
    specs: Dict[str, Any]


class ChangeOrderUpdate(BaseModel):
    expected_version: Optional[int] = None
    item: Optional[str] = Field(default=None, min_length=1, max_length=200)
    quantity: Optional[int] = Field(default=None, ge=1, le=10000)
    room: Optional[str] = Field(default=None, min_length=1, max_length=100)
    finish: Optional[str] = Field(default=None, max_length=100)
    total_price: Optional[float] = Field(default=None, gt=0, le=100_000_000)
    description: Optional[str] = Field(default=None, max_length=1000)
    specs: Optional[Dict[str, Any]] = None


class SendRequest(BaseModel):
    expected_version: Optional[int] = None
    confirmed_text: Optional[str] = Field(default=None, max_length=2000)


class ApprovalRequest(BaseModel):
    expected_version: Optional[int] = None
    expected_total_price: Optional[float] = None
    step1_confirmed: bool = False
    voice_consent_given: bool = False
    voice_evidence_declined: bool = False
    voice_transcript: Optional[str] = Field(default=None, max_length=500)
    voice_signature: Optional[List[float]] = Field(default=None, max_length=64)
    audio_proof_base64: Optional[str] = Field(default=None, max_length=2_000_000)


class StartWorkRequest(BaseModel):
    expected_version: Optional[int] = None
    force: bool = False


class DeclineRequestPayload(BaseModel):
    reason: Optional[str] = Field(default="Declined by site supervisor", max_length=300)


class ChangeOrderOut(BaseModel):
    id: int
    site_id: int
    site_name: Optional[str] = None
    supervisor_id: int
    homeowner_id: int
    client_request_id: Optional[str] = None
    parent_change_order_id: Optional[int] = None
    linked_materials_order_id: Optional[int] = None
    linked_materials_order_number: Optional[str] = None
    linked_materials_total: Optional[float] = None
    item: str
    quantity: int
    room: str
    finish: Optional[str]
    total_price: float
    total_price_paise: int = 0
    description: Optional[str] = None
    specs: Optional[Dict[str, Any]] = None
    requested_by_role: str = "supervisor"
    status: str
    version: int
    confirmed_text: Optional[str]
    supervisor_confirmed_at: Optional[datetime] = None
    supervisor_confirmed_version: Optional[int] = None
    voice_transcript: Optional[str]
    approved_total_price: Optional[float]
    approved_total_price_paise: Optional[int] = None
    approved_at: Optional[datetime]
    approved_version: Optional[int]
    work_started_at: Optional[datetime]
    work_started_had_approval: Optional[bool]
    work_started_override: Optional[bool] = False
    created_at: datetime
    updated_at: datetime
    sent_at: Optional[datetime]
    supervisor_name: Optional[str] = None
    homeowner_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# ---------- Helpers ----------

async def _verify_site_access(user: User, site_id: int, db: AsyncSession) -> Site:
    site = await db.get(Site, site_id)
    if not site or not site.is_active:
        raise HTTPException(status_code=404, detail="Site not found")
    if user.role in (UserRole.SUPERVISOR, UserRole.HOMEOWNER):
        if user.site_id != site_id:
            raise HTTPException(status_code=403, detail="Access denied for this site")
    elif user.role == UserRole.STUDIO_OWNER:
        if site.studio_owner_id is not None and site.studio_owner_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied for this studio site")
    return site


async def _record_history(
    db: AsyncSession, change_id: int, user_id: int,
    field: str, old_val, new_val
):
    record = ChangeHistory(
        change_order_id=change_id,
        changed_by_id=user_id,
        field_name=field,
        old_value=str(old_val) if old_val is not None else None,
        new_value=str(new_val) if new_val is not None else None,
    )
    db.add(record)


def _parse_specs(specs_json: Optional[str]) -> Optional[Dict[str, Any]]:
    if not specs_json:
        return None
    try:
        return json.loads(specs_json)
    except Exception:
        return None


def _canonical_specs(specs: Optional[Dict[str, Any]]) -> Optional[str]:
    if specs is None:
        return None
    return json.dumps(specs, sort_keys=True, separators=(",", ":"))


def _confirmation_matches_order(confirmed_text: str, co: ChangeOrder) -> bool:
    txt = (confirmed_text or "").strip()
    if len(txt) < 8:
        return False
    price_paise = int(co.total_price_paise or to_paise(co.total_price))
    if price_paise <= 0:
        return False
    rupees_int = str(price_paise // 100)
    formatted = format_inr_paise(price_paise)
    formatted_no_symbol = formatted.replace("₹", "")
    # Require explicit read-back text that reflects the exact current price
    return (
        rupees_int in txt
        or formatted in txt
        or formatted_no_symbol in txt
    )


def _build_snapshot(co: ChangeOrder, approver: User, action: str, now: datetime, mat_order_num: Optional[str] = None) -> str:
    price_paise = int(co.total_price_paise or to_paise(co.total_price))
    return json.dumps({
        "change_order_id": co.id,
        "site_id": co.site_id,
        "site_name": co.site.name if co.site else None,
        "version": co.version,
        "item": co.item,
        "quantity": co.quantity,
        "room": co.room,
        "finish": co.finish,
        "description": co.description,
        "specs": _parse_specs(co.specs_json),
        "total_price": paise_to_float(price_paise),
        "total_price_paise": price_paise,
        "confirmed_text": co.confirmed_text,
        "linked_materials_order_id": co.linked_materials_order_id,
        "linked_materials_order_number": mat_order_num,
        "approver_id": approver.id,
        "approver_name": approver.name,
        "action": action,
        "server_timestamp": now.isoformat(),
    })


def _serialize(co: ChangeOrder) -> dict:
    price_paise = int(co.total_price_paise if co.total_price_paise is not None else to_paise(co.total_price))
    apr_paise = (
        int(co.approved_total_price_paise)
        if co.approved_total_price_paise is not None
        else (to_paise(co.approved_total_price) if co.approved_total_price is not None else None)
    )
    mat_order = getattr(co, "linked_materials_order", None)
    return {
        "id": co.id,
        "site_id": co.site_id,
        "site_name": co.site.name if getattr(co, "site", None) else None,
        "supervisor_id": co.supervisor_id,
        "homeowner_id": co.homeowner_id,
        "client_request_id": co.client_request_id,
        "parent_change_order_id": co.parent_change_order_id,
        "linked_materials_order_id": co.linked_materials_order_id,
        "linked_materials_order_number": mat_order.order_number if mat_order else None,
        "linked_materials_total": paise_to_float(mat_order.total_paise) if mat_order else None,
        "item": co.item,
        "quantity": co.quantity,
        "room": co.room,
        "finish": co.finish,
        "total_price": paise_to_float(price_paise),
        "total_price_paise": price_paise,
        "description": co.description,
        "specs": _parse_specs(co.specs_json),
        "requested_by_role": co.requested_by_role or "supervisor",
        "status": co.status.value,
        "version": co.version,
        "confirmed_text": co.confirmed_text,
        "supervisor_confirmed_at": co.supervisor_confirmed_at.isoformat() if co.supervisor_confirmed_at else None,
        "supervisor_confirmed_version": co.supervisor_confirmed_version,
        "voice_transcript": co.voice_transcript,
        "approved_total_price": paise_to_float(apr_paise) if apr_paise is not None else None,
        "approved_total_price_paise": apr_paise,
        "approved_at": co.approved_at.isoformat() if co.approved_at else None,
        "approved_version": co.approved_version,
        "work_started_at": co.work_started_at.isoformat() if co.work_started_at else None,
        "work_started_had_approval": co.work_started_had_approval,
        "work_started_override": co.work_started_override,
        "created_at": co.created_at.isoformat(),
        "updated_at": co.updated_at.isoformat(),
        "sent_at": co.sent_at.isoformat() if co.sent_at else None,
        "supervisor_name": co.supervisor.name if co.supervisor else None,
        "homeowner_name": co.homeowner.name if co.homeowner else None,
    }


def _enrich_out(co: ChangeOrder) -> ChangeOrderOut:
    data = _serialize(co)
    data["created_at"] = co.created_at
    data["updated_at"] = co.updated_at
    data["approved_at"] = co.approved_at
    data["work_started_at"] = co.work_started_at
    data["sent_at"] = co.sent_at
    data["supervisor_confirmed_at"] = co.supervisor_confirmed_at
    return ChangeOrderOut(**data)


async def _load_change_full(db: AsyncSession, change_id: int) -> Optional[ChangeOrder]:
    res = await db.execute(
        select(ChangeOrder)
        .where(ChangeOrder.id == change_id)
        .options(
            selectinload(ChangeOrder.supervisor),
            selectinload(ChangeOrder.homeowner),
            selectinload(ChangeOrder.site),
            selectinload(ChangeOrder.linked_materials_order),
        )
    )
    return res.scalar_one_or_none()


# ---------- Routes ----------

@router.post("/", response_model=ChangeOrderOut, status_code=201)
async def create_change(
    payload: ChangeOrderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.SUPERVISOR:
        raise HTTPException(status_code=403, detail="Only supervisors can create priced change orders")

    await _verify_site_access(current_user, current_user.site_id, db)

    if payload.client_request_id:
        existing_res = await db.execute(
            select(ChangeOrder)
            .where(
                ChangeOrder.site_id == current_user.site_id,
                ChangeOrder.client_request_id == payload.client_request_id,
            )
            .options(
                selectinload(ChangeOrder.supervisor),
                selectinload(ChangeOrder.homeowner),
                selectinload(ChangeOrder.site),
                selectinload(ChangeOrder.linked_materials_order),
            )
        )
        existing = existing_res.scalar_one_or_none()
        if existing:
            return _enrich_out(existing)

    if payload.parent_change_order_id:
        parent_co = await db.get(ChangeOrder, payload.parent_change_order_id)
        if not parent_co or parent_co.site_id != current_user.site_id:
            raise HTTPException(status_code=404, detail="Parent change order not found for this site")

    if payload.linked_materials_order_id:
        mat_order = await db.get(MaterialsOrder, payload.linked_materials_order_id)
        if not mat_order or mat_order.site_id != current_user.site_id:
            raise HTTPException(status_code=404, detail="Linked materials order not found for this site")

    hw_res = await db.execute(
        select(User).where(User.site_id == current_user.site_id, User.role == UserRole.HOMEOWNER, User.is_active == True)
    )
    homeowner = hw_res.scalar_one_or_none()
    if not homeowner:
        raise HTTPException(status_code=404, detail="No homeowner assigned to this site")

    price_paise = to_paise(payload.total_price)
    if price_paise <= 0:
        raise HTTPException(status_code=400, detail="Total price must be greater than ₹0")

    now = datetime.now(timezone.utc)
    confirmed_txt = payload.confirmed_text.strip() if payload.confirmed_text else None
    co = ChangeOrder(
        site_id=current_user.site_id,
        supervisor_id=current_user.id,
        homeowner_id=homeowner.id,
        client_request_id=payload.client_request_id,
        parent_change_order_id=payload.parent_change_order_id,
        linked_materials_order_id=payload.linked_materials_order_id,
        item=payload.item,
        quantity=payload.quantity,
        room=payload.room,
        finish=payload.finish.strip() if payload.finish else None,
        total_price=paise_to_decimal(price_paise),
        total_price_paise=price_paise,
        description=payload.description.strip() if payload.description else None,
        specs_json=_canonical_specs(payload.specs),
        requested_by_role="supervisor",
        voice_transcript=payload.voice_transcript,
        confirmed_text=confirmed_txt,
        status=ChangeStatus.DRAFT,
        version=1,
    )
    if confirmed_txt and _confirmation_matches_order(confirmed_txt, co):
        co.supervisor_confirmed_at = now
        co.supervisor_confirmed_version = 1

    db.add(co)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        if payload.client_request_id:
            existing_res = await db.execute(
                select(ChangeOrder)
                .where(
                    ChangeOrder.site_id == current_user.site_id,
                    ChangeOrder.client_request_id == payload.client_request_id,
                )
                .options(
                    selectinload(ChangeOrder.supervisor),
                    selectinload(ChangeOrder.homeowner),
                    selectinload(ChangeOrder.site),
                    selectinload(ChangeOrder.linked_materials_order),
                )
            )
            existing = existing_res.scalar_one_or_none()
            if existing:
                return _enrich_out(existing)
        raise HTTPException(status_code=409, detail="Duplicate change order")

    co = await _load_change_full(db, co.id)
    if payload.parent_change_order_id:
        await _record_history(
            db, co.id, current_user.id, "parent_change_order_id", None, str(payload.parent_change_order_id)
        )
        await db.commit()

    await manager.broadcast(
        current_user.site_id,
        {"type": "change_created", "change": _serialize(co)},
        roles=(UserRole.SUPERVISOR.value,),
    )
    return _enrich_out(co)


@router.post("/custom-request", response_model=ChangeOrderOut, status_code=201)
async def create_custom_build_request(
    payload: HomeownerCustomBuildCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Allow a homeowner to configure a custom carpentry build (wood, coating, shape, handle/metal)
    and send it to the supervisor as an unpriced draft quote request.
    """
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only homeowners can submit custom design requests here")

    await _verify_site_access(current_user, current_user.site_id, db)

    sup_res = await db.execute(
        select(User).where(User.site_id == current_user.site_id, User.role == UserRole.SUPERVISOR, User.is_active == True)
    )
    supervisor = sup_res.scalar_one_or_none()
    if not supervisor:
        raise HTTPException(status_code=404, detail="No supervisor assigned to this site")

    coating = payload.specs.get("coating")
    wood = payload.specs.get("wood_type")
    derived_finish = payload.finish or (f"{coating} on {wood}" if coating and wood else coating or wood)

    co = ChangeOrder(
        site_id=current_user.site_id,
        supervisor_id=supervisor.id,
        homeowner_id=current_user.id,
        item=payload.item.strip(),
        quantity=payload.quantity,
        room=payload.room.strip(),
        finish=derived_finish.strip() if derived_finish else None,
        total_price=Decimal("0.00"),
        total_price_paise=0,
        description=payload.description.strip() if payload.description else None,
        specs_json=_canonical_specs(payload.specs),
        requested_by_role="homeowner",
        status=ChangeStatus.DRAFT,
        version=1,
    )
    db.add(co)
    await db.commit()
    co = await _load_change_full(db, co.id)

    await manager.broadcast(
        current_user.site_id,
        {"type": "custom_request_created", "change": _serialize(co)},
        roles=(UserRole.SUPERVISOR.value, UserRole.HOMEOWNER.value),
    )
    return _enrich_out(co)


@router.post("/{change_id}/send", response_model=ChangeOrderOut)
async def send_to_homeowner(
    change_id: int,
    payload: Optional[SendRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.SUPERVISOR:
        raise HTTPException(status_code=403, detail="Only supervisors can send change orders")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.supervisor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your change order")

    if payload is None or payload.expected_version is None:
        raise HTTPException(status_code=422, detail="expected_version is required to send a change order")

    if payload.expected_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Version conflict: expected v{payload.expected_version}, current is v{co.version}. Please confirm latest version.",
        )

    if int(co.total_price_paise or 0) <= 0:
        raise HTTPException(status_code=400, detail="Set a valid price (> ₹0) before sending to homeowner")

    if co.status == ChangeStatus.AWAITING_APPROVAL:
        return _enrich_out(co)

    if co.status not in (ChangeStatus.DRAFT, ChangeStatus.REAPPROVAL_NEEDED):
        raise HTTPException(status_code=400, detail=f"Cannot send from status: {co.status.value}")

    if co.work_started_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Work has already started on this change order and it cannot be re-sent.",
        )

    candidate_confirmed = (payload.confirmed_text or co.confirmed_text or "").strip()
    if not _confirmation_matches_order(candidate_confirmed, co):
        raise HTTPException(
            status_code=400,
            detail="Supervisor read-back confirmation matching the exact current price and version is required before sending.",
        )

    now = datetime.now(timezone.utc)
    res = await db.execute(
        update(ChangeOrder)
        .where(
            ChangeOrder.id == co.id,
            ChangeOrder.version == payload.expected_version,
            ChangeOrder.status.in_([ChangeStatus.DRAFT, ChangeStatus.REAPPROVAL_NEEDED]),
            ChangeOrder.work_started_at.is_(None),
        )
        .values(
            confirmed_text=candidate_confirmed,
            supervisor_confirmed_at=now,
            supervisor_confirmed_version=co.version,
            status=ChangeStatus.AWAITING_APPROVAL,
            sent_at=now,
            updated_at=now,
        )
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Change order was modified concurrently. Please refresh and confirm again.",
        )

    await _record_history(
        db, co.id, current_user.id, "sent_for_approval",
        f"v{co.version} ({co.status.value})",
        f"v{co.version} ({format_inr_paise(co.total_price_paise)})"
    )
    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "change_sent", "change": _serialize(co)})
    return _enrich_out(co)


@router.patch("/{change_id}", response_model=ChangeOrderOut)
async def update_change(
    change_id: int,
    payload: Optional[ChangeOrderUpdate] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.SUPERVISOR:
        raise HTTPException(status_code=403, detail="Only supervisors can edit change orders")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.supervisor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your change order")

    if co.work_started_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Work has already started on this change order. Scope and price are immutable; create a follow-up change order instead.",
        )

    if payload is None or payload.expected_version is None:
        raise HTTPException(status_code=422, detail="expected_version is required when updating a change order")

    if payload.expected_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Version conflict: expected v{payload.expected_version}, current is v{co.version}. Refresh before editing.",
        )

    updates = payload.model_dump(exclude_none=True)
    updates.pop("expected_version", None)

    new_values: Dict[str, Any] = {}
    changed_fields: list[tuple[str, Any, Any]] = []

    if "specs" in updates:
        new_specs_obj = updates.pop("specs")
        new_specs_str = _canonical_specs(new_specs_obj)
        old_specs_str = _canonical_specs(_parse_specs(co.specs_json))
        if old_specs_str != new_specs_str:
            changed_fields.append(("specs", co.specs_json, new_specs_str))
            new_values["specs_json"] = new_specs_str

    if "total_price" in updates:
        new_price_val = updates.pop("total_price")
        new_paise = to_paise(new_price_val)
        if new_paise <= 0:
            raise HTTPException(status_code=400, detail="Total price must be greater than ₹0")
        old_paise = int(co.total_price_paise if co.total_price_paise is not None else to_paise(co.total_price))
        if new_paise != old_paise:
            changed_fields.append(("total_price", paise_to_float(old_paise), paise_to_float(new_paise)))
            new_values["total_price"] = paise_to_decimal(new_paise)
            new_values["total_price_paise"] = new_paise

    for field, value in updates.items():
        if field not in CRITICAL_SCOPE_FIELDS:
            continue
        if isinstance(value, str):
            value = value.strip()
            if field in ("item", "room") and not value:
                raise HTTPException(status_code=422, detail=f"{field} cannot be empty")
            if field in ("finish", "description") and value == "":
                value = None
        old_val = getattr(co, field, None)
        if old_val != value:
            changed_fields.append((field, old_val, value))
            new_values[field] = value

    if not changed_fields:
        return _enrich_out(co)

    prev_status = co.status
    new_version = co.version + 1
    now = datetime.now(timezone.utc)

    # Every scope-affecting edit invalidates prior supervisor confirmation and homeowner approval
    new_values["version"] = new_version
    new_values["confirmed_text"] = None
    new_values["supervisor_confirmed_at"] = None
    new_values["supervisor_confirmed_version"] = None
    new_values["approved_total_price"] = None
    new_values["approved_total_price_paise"] = None
    new_values["approved_at"] = None
    new_values["approved_version"] = None
    new_values["updated_at"] = now

    if prev_status in (ChangeStatus.APPROVED, ChangeStatus.AWAITING_APPROVAL, ChangeStatus.REJECTED):
        new_values["status"] = ChangeStatus.REAPPROVAL_NEEDED
        changed_fields.append(("status", prev_status.value, ChangeStatus.REAPPROVAL_NEEDED.value))

    res = await db.execute(
        update(ChangeOrder)
        .where(
            ChangeOrder.id == co.id,
            ChangeOrder.version == payload.expected_version,
            ChangeOrder.work_started_at.is_(None),
        )
        .values(**new_values)
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Concurrent modification detected. Refresh and try again.",
        )

    for f_name, o_val, n_val in changed_fields:
        await _record_history(db, co.id, current_user.id, f_name, o_val, n_val)

    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "change_updated", "change": _serialize(co)})
    return _enrich_out(co)


@router.post("/{change_id}/approve", response_model=ChangeOrderOut)
async def approve_change(
    change_id: int,
    payload: Optional[ApprovalRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    ONLY the assigned homeowner can approve.
    Requires mandatory expected_version and expected_total_price with transaction-safe concurrency guard.
    Authenticated homeowner session is the primary authorization; optional voice evidence is stored honestly.
    """
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only the assigned homeowner can approve change orders")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.homeowner_id != current_user.id:
        raise HTTPException(status_code=403, detail="You are not the assigned homeowner for this change")

    if payload is None or payload.expected_version is None or payload.expected_total_price is None:
        raise HTTPException(
            status_code=422,
            detail="expected_version and expected_total_price are required for homeowner approval",
        )

    if payload.expected_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This request was revised (v{co.version}). An old screen cannot approve a revised scope or price.",
        )

    expected_paise = to_paise(payload.expected_total_price)
    current_paise = int(co.total_price_paise if co.total_price_paise is not None else to_paise(co.total_price))
    if expected_paise != current_paise:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Price has changed since your screen loaded. Refreshing latest request.",
        )

    if co.status != ChangeStatus.AWAITING_APPROVAL:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot approve from status: {co.status.value}. This version may have been revised or already decided.",
        )

    if co.supervisor_confirmed_version is not None and co.supervisor_confirmed_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Supervisor confirmation for this version is no longer valid.",
        )

    # Optional voice evidence validation (only when homeowner chose to submit voice evidence)
    voice_match_score: Optional[float] = None
    approval_method = "authenticated_account"
    if payload.voice_transcript is not None:
        if not payload.step1_confirmed:
            raise HTTPException(status_code=400, detail="Step 1 confirmation is required before recording voice evidence.")
        if not approval_voice_phrase_valid(payload.voice_transcript):
            raise HTTPException(
                status_code=400,
                detail="Please clearly say 'I want to buy this' or 'Approve' to record valid spoken evidence.",
            )
        approval_method = "authenticated_account_with_voice_evidence"

    if payload.audio_proof_base64:
        if not payload.audio_proof_base64.startswith("data:audio/"):
            raise HTTPException(status_code=400, detail="Invalid audio proof payload")
        approval_method = "authenticated_account_with_voice_evidence"

    if payload.voice_signature and current_user.voice_profile_json:
        try:
            enrolled_sig = json.loads(current_user.voice_profile_json)
            voice_match_score = verify_speaker_voiceprint(enrolled_sig, payload.voice_signature)
            if voice_match_score < 0.70:
                raise HTTPException(
                    status_code=403,
                    detail=f"Acoustic voice sample mismatch ({int(voice_match_score * 100)}%). Retry recording or use standard authenticated confirmation.",
                )
        except HTTPException:
            raise
        except Exception:
            voice_match_score = None

    now = datetime.now(timezone.utc)
    res = await db.execute(
        update(ChangeOrder)
        .where(
            ChangeOrder.id == co.id,
            ChangeOrder.version == payload.expected_version,
            ChangeOrder.total_price_paise == expected_paise,
            ChangeOrder.status == ChangeStatus.AWAITING_APPROVAL,
        )
        .values(
            status=ChangeStatus.APPROVED,
            approved_total_price=paise_to_decimal(current_paise),
            approved_total_price_paise=current_paise,
            approved_at=now,
            approved_version=co.version,
            updated_at=now,
        )
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Concurrent update detected while approving. Refreshing latest request.",
        )

    mat_order_num = co.linked_materials_order.order_number if co.linked_materials_order else None
    record = ApprovalRecord(
        change_order_id=co.id,
        approver_id=current_user.id,
        action="approved",
        version_at_decision=co.version,
        total_price_at_decision=paise_to_decimal(current_paise),
        total_price_paise_at_decision=current_paise,
        confirmed_text_at_decision=co.confirmed_text,
        snapshot_json=_build_snapshot(co, current_user, "approved", now, mat_order_num),
        approval_method=approval_method,
        voice_consent_given=bool(payload.voice_consent_given),
        step1_confirmed_at=now if payload.step1_confirmed else None,
        voice_transcript=payload.voice_transcript.strip() if payload.voice_transcript else None,
        voice_match_score=voice_match_score,
        audio_proof_base64=payload.audio_proof_base64 if payload.audio_proof_base64 else None,
        decided_at=now,
        server_timestamp=now,
    )
    db.add(record)
    await _record_history(
        db, co.id, current_user.id, "approval",
        None, f"approved v{co.version} ({format_inr_paise(current_paise)})"
    )
    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "change_approved", "change": _serialize(co)})
    return _enrich_out(co)


@router.post("/{change_id}/reject", response_model=ChangeOrderOut)
async def reject_change(
    change_id: int,
    payload: Optional[ApprovalRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.HOMEOWNER:
        raise HTTPException(status_code=403, detail="Only the assigned homeowner can reject change orders")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.homeowner_id != current_user.id:
        raise HTTPException(status_code=403, detail="You are not the assigned homeowner for this change")

    if payload is None or payload.expected_version is None or payload.expected_total_price is None:
        raise HTTPException(
            status_code=422,
            detail="expected_version and expected_total_price are required when rejecting a change order",
        )

    if payload.expected_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This request was revised (v{co.version}). Refresh before deciding.",
        )

    expected_paise = to_paise(payload.expected_total_price)
    current_paise = int(co.total_price_paise if co.total_price_paise is not None else to_paise(co.total_price))
    if expected_paise != current_paise:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Price changed since your screen loaded. Refresh before deciding.",
        )

    if co.status != ChangeStatus.AWAITING_APPROVAL:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot reject from status: {co.status.value}",
        )

    now = datetime.now(timezone.utc)
    res = await db.execute(
        update(ChangeOrder)
        .where(
            ChangeOrder.id == co.id,
            ChangeOrder.version == payload.expected_version,
            ChangeOrder.total_price_paise == expected_paise,
            ChangeOrder.status == ChangeStatus.AWAITING_APPROVAL,
        )
        .values(status=ChangeStatus.REJECTED, updated_at=now)
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Concurrent update detected. Refresh and try again.")

    mat_order_num = co.linked_materials_order.order_number if co.linked_materials_order else None
    record = ApprovalRecord(
        change_order_id=co.id,
        approver_id=current_user.id,
        action="rejected",
        version_at_decision=co.version,
        total_price_at_decision=paise_to_decimal(current_paise),
        total_price_paise_at_decision=current_paise,
        confirmed_text_at_decision=co.confirmed_text,
        snapshot_json=_build_snapshot(co, current_user, "rejected", now, mat_order_num),
        approval_method="authenticated_account",
        decided_at=now,
        server_timestamp=now,
    )
    db.add(record)
    await _record_history(
        db, co.id, current_user.id, "approval",
        None, f"rejected v{co.version} ({format_inr_paise(current_paise)})"
    )
    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "change_rejected", "change": _serialize(co)})
    return _enrich_out(co)


@router.post("/{change_id}/decline-request", response_model=ChangeOrderOut)
async def decline_client_request(
    change_id: int,
    payload: Optional[DeclineRequestPayload] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Supervisor declines an incoming homeowner custom build request."""
    if current_user.role != UserRole.SUPERVISOR:
        raise HTTPException(status_code=403, detail="Only supervisors can decline client build requests")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.supervisor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your change order")
    if co.requested_by_role != "homeowner" or co.status != ChangeStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Only pending client build requests can be declined")

    reason = payload.reason.strip() if (payload and payload.reason) else "Declined by site supervisor"
    await _record_history(db, co.id, current_user.id, "status", co.status.value, f"rejected ({reason})")
    co.status = ChangeStatus.REJECTED
    co.description = f"{co.description or ''}\n[Supervisor note: {reason}]".strip()
    co.updated_at = datetime.now(timezone.utc)
    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "change_rejected", "change": _serialize(co)})
    return _enrich_out(co)


@router.post("/{change_id}/start-work", response_model=ChangeOrderOut)
async def start_work(
    change_id: int,
    payload: Optional[StartWorkRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.SUPERVISOR:
        raise HTTPException(status_code=403, detail="Only supervisors can mark work started")

    co = await _load_change_full(db, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    if co.supervisor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your change order")
    if co.work_started_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Work start has already been recorded for this extra")

    if payload and payload.expected_version is not None and payload.expected_version != co.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Version conflict: expected v{payload.expected_version}, current is v{co.version}. Refresh before starting work.",
        )

    force = payload.force if payload else False

    had_valid_approval = (
        co.status == ChangeStatus.APPROVED
        and int(co.total_price_paise or 0) > 0
        and co.approved_total_price_paise is not None
        and co.approved_version == co.version
        and int(co.approved_total_price_paise) == int(co.total_price_paise)
    )

    if not had_valid_approval and not force:
        raise HTTPException(
            status_code=400,
            detail="Work not approved. Confirm force=true after warning to record unapproved work start."
        )

    now = datetime.now(timezone.utc)
    res = await db.execute(
        update(ChangeOrder)
        .where(
            ChangeOrder.id == co.id,
            ChangeOrder.version == co.version,
            ChangeOrder.work_started_at.is_(None),
        )
        .values(
            work_started_at=now,
            work_started_by_id=current_user.id,
            work_started_override=not had_valid_approval,
            work_started_had_approval=had_valid_approval,
            updated_at=now,
        )
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Work start already recorded or version changed.")

    await _record_history(
        db, co.id, current_user.id, "work_started", None,
        "approved_before_start" if had_valid_approval else "started_without_approval"
    )
    await db.commit()
    co = await _load_change_full(db, change_id)

    await manager.broadcast(co.site_id, {"type": "work_started", "change": _serialize(co)})
    return _enrich_out(co)


@router.get("/site/{site_id}", response_model=List[ChangeOrderOut])
async def list_changes_for_site(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _verify_site_access(current_user, site_id, db)

    stmt = select(ChangeOrder).where(ChangeOrder.site_id == site_id).options(
        selectinload(ChangeOrder.supervisor),
        selectinload(ChangeOrder.homeowner),
        selectinload(ChangeOrder.site),
        selectinload(ChangeOrder.linked_materials_order),
    ).order_by(ChangeOrder.created_at.desc())

    if current_user.role == UserRole.HOMEOWNER:
        stmt = stmt.where(
            ChangeOrder.homeowner_id == current_user.id,
            or_(
                ChangeOrder.status != ChangeStatus.DRAFT,
                ChangeOrder.requested_by_role == "homeowner",
            ),
        )
    elif current_user.role == UserRole.STUDIO_OWNER:
        stmt = stmt.where(ChangeOrder.status != ChangeStatus.DRAFT)

    result = await db.execute(stmt)
    orders = result.scalars().all()
    return [_enrich_out(o) for o in orders]


@router.get("/{change_id}/history")
async def get_change_history(
    change_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    co = await db.get(ChangeOrder, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    await _verify_site_access(current_user, co.site_id, db)
    if current_user.role == UserRole.HOMEOWNER and (
        co.homeowner_id != current_user.id
        or (co.status == ChangeStatus.DRAFT and co.requested_by_role != "homeowner")
    ):
        raise HTTPException(status_code=404, detail="Change order not found")

    result = await db.execute(
        select(ChangeHistory)
        .where(ChangeHistory.change_order_id == change_id)
        .options(selectinload(ChangeHistory.changed_by_user))
        .order_by(ChangeHistory.created_at)
    )
    history = result.scalars().all()
    return [
        {
            "id": h.id,
            "field_name": h.field_name,
            "old_value": h.old_value,
            "new_value": h.new_value,
            "changed_by": h.changed_by_user.name if h.changed_by_user else None,
            "created_at": h.created_at.isoformat(),
        }
        for h in history
    ]


@router.get("/{change_id}/approvals")
async def get_approval_records(
    change_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    co = await db.get(ChangeOrder, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    await _verify_site_access(current_user, co.site_id, db)
    if current_user.role == UserRole.HOMEOWNER and (
        co.homeowner_id != current_user.id
        or (co.status == ChangeStatus.DRAFT and co.requested_by_role != "homeowner")
    ):
        raise HTTPException(status_code=404, detail="Change order not found")

    result = await db.execute(
        select(ApprovalRecord)
        .where(ApprovalRecord.change_order_id == change_id)
        .options(selectinload(ApprovalRecord.approver))
        .order_by(ApprovalRecord.decided_at)
    )
    records = result.scalars().all()
    out = []
    for r in records:
        p = int(r.total_price_paise_at_decision if r.total_price_paise_at_decision is not None else to_paise(r.total_price_at_decision))
        snap = None
        if r.snapshot_json:
            try:
                snap = json.loads(r.snapshot_json)
            except Exception:
                snap = None
        out.append({
            "id": r.id,
            "action": r.action,
            "approver": r.approver.name if r.approver else None,
            "version_at_decision": r.version_at_decision,
            "total_price_at_decision": paise_to_float(p),
            "total_price_paise_at_decision": p,
            "confirmed_text_at_decision": r.confirmed_text_at_decision,
            "snapshot": snap,
            "approval_method": r.approval_method or "authenticated_account",
            "voice_consent_given": bool(r.voice_consent_given),
            "identity_verified_by_biometrics": False,
            "step1_confirmed_at": r.step1_confirmed_at.isoformat() if r.step1_confirmed_at else None,
            "voice_transcript": r.voice_transcript,
            "voice_match_score": r.voice_match_score,
            "audio_proof_base64": r.audio_proof_base64,
            "decided_at": r.decided_at.isoformat(),
            "server_timestamp": r.server_timestamp.isoformat(),
        })
    return out


# ---------- Authenticated Site Evidence Endpoints ----------

@router.post("/{change_id}/evidence", status_code=201)
@limiter.limit("20/minute")
async def upload_evidence(
    request: Request,
    change_id: int,
    file: UploadFile = File(...),
    evidence_type: str = Form(default="site_photo"),
    caption: Optional[str] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role not in (UserRole.SUPERVISOR, UserRole.HOMEOWNER):
        raise HTTPException(status_code=403, detail="Only supervisor or homeowner can attach site evidence")

    co = await db.get(ChangeOrder, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    await _verify_site_access(current_user, co.site_id, db)

    if current_user.role == UserRole.HOMEOWNER and (
        co.homeowner_id != current_user.id
        or (co.status == ChangeStatus.DRAFT and co.requested_by_role != "homeowner")
    ):
        raise HTTPException(status_code=403, detail="Not permitted on this draft change order")

    ev_type = evidence_type.strip().lower()
    if ev_type not in ALLOWED_EVIDENCE_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid evidence_type. Choose from: {', '.join(sorted(ALLOWED_EVIDENCE_TYPES))}")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(raw_bytes) > MAX_EVIDENCE_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 5 MB)")

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.verify()
        fmt = img.format
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file")

    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, and WEBP images are allowed")

    mime_type, ext = ALLOWED_IMAGE_FORMATS[fmt]
    ev_dir = (Path(settings.UPLOAD_DIR) / "evidence").resolve()
    ev_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"co-{co.id}-v{co.version}-{uuid.uuid4().hex[:12]}{ext}"
    dest = (ev_dir / stored_name).resolve()
    if dest.parent != ev_dir:
        raise HTTPException(status_code=400, detail="Invalid storage path")
    dest.write_bytes(raw_bytes)

    ev = ChangeEvidence(
        change_order_id=co.id,
        uploaded_by_id=current_user.id,
        version_at_upload=co.version,
        evidence_type=ev_type,
        file_name=(file.filename or stored_name)[:200],
        stored_path=stored_name,
        mime_type=mime_type,
        file_size=len(raw_bytes),
        caption=caption.strip()[:300] if caption else None,
    )
    db.add(ev)
    await _record_history(db, co.id, current_user.id, "evidence_added", None, f"{ev_type} (v{co.version})")
    await db.commit()
    await db.refresh(ev)

    return {
        "id": ev.id,
        "change_order_id": ev.change_order_id,
        "version_at_upload": ev.version_at_upload,
        "evidence_type": ev.evidence_type,
        "file_name": ev.file_name,
        "mime_type": ev.mime_type,
        "file_size": ev.file_size,
        "caption": ev.caption,
        "uploaded_by": current_user.name,
        "created_at": ev.created_at.isoformat(),
        "url": f"/api/changes/{co.id}/evidence/{ev.id}/file",
    }


@router.get("/{change_id}/evidence")
async def list_evidence(
    change_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    co = await db.get(ChangeOrder, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    await _verify_site_access(current_user, co.site_id, db)
    if current_user.role == UserRole.HOMEOWNER and (
        co.homeowner_id != current_user.id
        or (co.status == ChangeStatus.DRAFT and co.requested_by_role != "homeowner")
    ):
        raise HTTPException(status_code=404, detail="Change order not found")

    res = await db.execute(
        select(ChangeEvidence)
        .where(ChangeEvidence.change_order_id == change_id)
        .options(selectinload(ChangeEvidence.uploaded_by))
        .order_by(ChangeEvidence.created_at.desc())
    )
    items = res.scalars().all()
    return [
        {
            "id": e.id,
            "change_order_id": e.change_order_id,
            "version_at_upload": e.version_at_upload,
            "evidence_type": e.evidence_type,
            "file_name": e.file_name,
            "mime_type": e.mime_type,
            "file_size": e.file_size,
            "caption": e.caption,
            "uploaded_by": e.uploaded_by.name if e.uploaded_by else None,
            "created_at": e.created_at.isoformat(),
            "url": f"/api/changes/{change_id}/evidence/{e.id}/file",
        }
        for e in items
    ]


@router.get("/{change_id}/evidence/{evidence_id}/file")
async def get_evidence_file(
    change_id: int,
    evidence_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    co = await db.get(ChangeOrder, change_id)
    if not co:
        raise HTTPException(status_code=404, detail="Change order not found")
    await _verify_site_access(current_user, co.site_id, db)
    if current_user.role == UserRole.HOMEOWNER and (
        co.homeowner_id != current_user.id
        or (co.status == ChangeStatus.DRAFT and co.requested_by_role != "homeowner")
    ):
        raise HTTPException(status_code=404, detail="Evidence not found")

    ev = await db.get(ChangeEvidence, evidence_id)
    if not ev or ev.change_order_id != change_id:
        raise HTTPException(status_code=404, detail="Evidence not found")

    ev_dir = (Path(settings.UPLOAD_DIR) / "evidence").resolve()
    target = (ev_dir / ev.stored_path).resolve()
    if target.parent != ev_dir or not target.exists():
        raise HTTPException(status_code=404, detail="Evidence file missing")

    return FileResponse(path=str(target), media_type=ev.mime_type, filename=ev.file_name)
