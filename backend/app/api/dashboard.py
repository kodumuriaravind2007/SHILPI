"""
Dashboard API for Studio Owner & authorized site lookup.
Computes all KPIs strictly from stored ChangeOrder records using exact integer paise math.
Materials purchases never affect change-order compliance percentages.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.user import User, UserRole
from app.models.change_order import ChangeOrder, ChangeStatus, ApprovalRecord, ChangeHistory, Site
from app.models.materials import MaterialsOrder
from app.api.auth import get_current_user
from app.utils.money import paise_to_float, to_paise

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/sites")
async def get_authorized_sites(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return strictly the sites this authenticated user is authorized to access."""
    if current_user.role == UserRole.STUDIO_OWNER:
        res = await db.execute(
            select(Site).where(Site.studio_owner_id == current_user.id, Site.is_active == True).order_by(Site.id)
        )
        sites = res.scalars().all()
    elif current_user.site_id:
        site = await db.get(Site, current_user.site_id)
        sites = [site] if (site and site.is_active) else []
    else:
        sites = []

    return [
        {
            "id": s.id,
            "name": s.name,
            "address": s.address,
            "is_active": s.is_active,
        }
        for s in sites
    ]


@router.get("/stats")
async def get_dashboard_stats(
    site_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only the studio owner can access the owner dashboard")

    site = await db.get(Site, site_id)
    if not site or not site.is_active:
        raise HTTPException(status_code=404, detail="Site not found")
    if site.studio_owner_id is not None and site.studio_owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied for this studio site")

    # Confirmed/distinct extras (drafts stay private until confirmed; materials orders are separate!)
    result = await db.execute(
        select(ChangeOrder).where(
            ChangeOrder.site_id == site_id,
            ChangeOrder.status != ChangeStatus.DRAFT,
        )
    )
    all_changes = result.scalars().all()

    total_extras = len(all_changes)
    pending = sum(1 for c in all_changes if c.status == ChangeStatus.AWAITING_APPROVAL)
    started = [c for c in all_changes if c.work_started_at is not None]
    approved_before_start = sum(1 for c in started if c.work_started_had_approval is True)
    started_without_approval = len(started) - approved_before_start

    pct = round(100.0 * approved_before_start / len(started)) if started else 0

    total_value_paise = sum(
        int(c.total_price_paise if c.total_price_paise is not None else to_paise(c.total_price))
        for c in all_changes
    )
    approved_value_paise = sum(
        int(c.approved_total_price_paise if c.approved_total_price_paise is not None else to_paise(c.approved_total_price or 0))
        for c in all_changes
        if c.status == ChangeStatus.APPROVED
    )

    mat_res = await db.execute(
        select(MaterialsOrder).where(MaterialsOrder.site_id == site_id)
    )
    mat_orders = mat_res.scalars().all()
    materials_orders_total_paise = sum(int(m.total_paise or 0) for m in mat_orders)

    return {
        "site_id": site_id,
        "site_name": site.name,
        "site_address": site.address,
        "total_extras": total_extras,
        "pending_approvals": pending,
        "started_extras": len(started),
        "approved_before_start_count": approved_before_start,
        "started_without_approval_count": started_without_approval,
        "approved_before_start_pct": pct,
        "pct_label": (
            f"{pct}% · {approved_before_start} of {len(started)} started extras"
            if started else "No work started yet."
        ),
        "total_value": paise_to_float(total_value_paise),
        "total_value_paise": total_value_paise,
        "approved_value": paise_to_float(approved_value_paise),
        "approved_value_paise": approved_value_paise,
        "materials_orders_count": len(mat_orders),
        "materials_orders_value": paise_to_float(materials_orders_total_paise),
        "by_status": {
            st.value: sum(1 for c in all_changes if c.status == st)
            for st in ChangeStatus
            if st != ChangeStatus.DRAFT
        },
    }


@router.get("/activity")
async def get_site_activity(
    site_id: int,
    limit: int = 30,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Real chronological site timeline derived strictly from stored DB events."""
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only the studio owner can access site activity")

    site = await db.get(Site, site_id)
    if not site or not site.is_active:
        raise HTTPException(status_code=404, detail="Site not found")
    if site.studio_owner_id is not None and site.studio_owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied for this studio site")

    events = []

    co_res = await db.execute(
        select(ChangeOrder)
        .where(ChangeOrder.site_id == site_id, ChangeOrder.status != ChangeStatus.DRAFT)
        .options(selectinload(ChangeOrder.supervisor), selectinload(ChangeOrder.homeowner))
    )
    cos = co_res.scalars().all()
    co_map = {c.id: c for c in cos}

    for c in cos:
        if c.sent_at:
            events.append({
                "id": f"co-sent-{c.id}",
                "type": "sent",
                "title": f"Quote sent for #CO-{c.id} ({c.item})",
                "detail": f"{c.room} · v{c.version}",
                "actor": c.supervisor.name if c.supervisor else "Supervisor",
                "change_order_id": c.id,
                "timestamp": c.sent_at.isoformat(),
            })
        if c.work_started_at:
            events.append({
                "id": f"co-start-{c.id}",
                "type": "work_started_approved" if c.work_started_had_approval else "work_started_unapproved",
                "title": (
                    f"Work started with prior approval (#CO-{c.id})"
                    if c.work_started_had_approval
                    else f"Work started WITHOUT approval (#CO-{c.id})"
                ),
                "detail": f"{c.item} in {c.room}",
                "actor": c.supervisor.name if c.supervisor else "Supervisor",
                "change_order_id": c.id,
                "timestamp": c.work_started_at.isoformat(),
            })

    if co_map:
        apr_res = await db.execute(
            select(ApprovalRecord)
            .where(ApprovalRecord.change_order_id.in_(list(co_map.keys())))
            .options(selectinload(ApprovalRecord.approver))
        )
        for a in apr_res.scalars().all():
            co = co_map[a.change_order_id]
            events.append({
                "id": f"apr-{a.id}",
                "type": f"homeowner_{a.action}",
                "title": f"Homeowner {a.action} #CO-{co.id} (v{a.version_at_decision})",
                "detail": f"{co.item} · ₹{int(round(float(a.total_price_at_decision))):,}",
                "actor": a.approver.name if a.approver else "Homeowner",
                "change_order_id": co.id,
                "timestamp": a.server_timestamp.isoformat(),
            })

        hist_res = await db.execute(
            select(ChangeHistory)
            .where(ChangeHistory.change_order_id.in_(list(co_map.keys())))
            .options(selectinload(ChangeHistory.changed_by_user))
        )
        for h in hist_res.scalars().all():
            if h.field_name in ("work_started", "approval", "sent_for_approval"):
                continue
            co = co_map[h.change_order_id]
            events.append({
                "id": f"hist-{h.id}",
                "type": "revision",
                "title": f"{h.field_name.replace('_', ' ').title()} updated on #CO-{co.id}",
                "detail": f"{h.old_value or '—'} → {h.new_value or '—'}",
                "actor": h.changed_by_user.name if h.changed_by_user else "Supervisor",
                "change_order_id": co.id,
                "timestamp": h.created_at.isoformat(),
            })

    mat_res = await db.execute(
        select(MaterialsOrder)
        .where(MaterialsOrder.site_id == site_id)
        .options(selectinload(MaterialsOrder.homeowner))
    )
    for m in mat_res.scalars().all():
        events.append({
            "id": f"mat-{m.id}",
            "type": "materials_order",
            "title": f"Materials order {m.order_number} placed",
            "detail": f"{m.wardrobe_name or m.room or 'Site materials'} · ₹{m.total_paise // 100:,}",
            "actor": m.homeowner.name if m.homeowner else "Homeowner",
            "materials_order_id": m.id,
            "timestamp": m.created_at.isoformat(),
        })

    events.sort(key=lambda e: e["timestamp"], reverse=True)
    return events[: max(1, min(limit, 100))]
