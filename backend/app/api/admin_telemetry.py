"""
Admin backups and real telemetry/error-tracking endpoints.
"""
import json
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User, UserRole
from app.models.telemetry import AnalyticsEvent, ErrorLog
from app.api.auth import get_current_user, oauth2_scheme
from app.services.auth_service import decode_token
from app.services.backup_service import (
    create_sqlite_backup, list_sqlite_backups, resolve_safe_backup_path
)

router = APIRouter(tags=["admin_telemetry"])
limiter = Limiter(key_func=get_remote_address)


class AnalyticsEventIn(BaseModel):
    event_name: str = Field(..., min_length=1, max_length=80)
    path: Optional[str] = Field(default=None, max_length=200)
    metadata: Optional[Dict[str, Any]] = None


class ErrorLogIn(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    path: Optional[str] = Field(default=None, max_length=200)
    stack_trace: Optional[str] = Field(default=None, max_length=4000)
    severity: str = Field(default="error", max_length=20)


async def _optional_user_claims(request: Request) -> tuple[Optional[int], Optional[int], Optional[str]]:
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        payload = decode_token(auth.split(" ", 1)[1].strip())
        if payload:
            return payload.get("uid"), payload.get("site_id"), payload.get("role")
    return None, None, None


@router.post("/telemetry/event", status_code=202)
@limiter.limit("120/minute")
async def record_event(
    request: Request,
    payload: AnalyticsEventIn,
    db: AsyncSession = Depends(get_db),
):
    uid, site_id, role = await _optional_user_claims(request)
    ev = AnalyticsEvent(
        user_id=uid,
        site_id=site_id,
        role=role,
        event_name=payload.event_name.strip()[:80],
        path=payload.path,
        metadata_json=json.dumps(payload.metadata)[:2000] if payload.metadata else None,
    )
    db.add(ev)
    await db.commit()
    return {"recorded": True}


@router.post("/telemetry/error", status_code=202)
@limiter.limit("60/minute")
async def record_client_error(
    request: Request,
    payload: ErrorLogIn,
    db: AsyncSession = Depends(get_db),
):
    uid, _, _ = await _optional_user_claims(request)
    err = ErrorLog(
        source="frontend",
        severity=payload.severity[:20],
        user_id=uid,
        path=payload.path,
        message=payload.message.strip()[:1000],
        stack_trace=payload.stack_trace[:4000] if payload.stack_trace else None,
    )
    db.add(err)
    await db.commit()
    return {"recorded": True}


@router.get("/telemetry/summary")
async def get_telemetry_summary(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can view telemetry diagnostics")

    total_events = (await db.execute(select(func.count(AnalyticsEvent.id)))).scalar() or 0
    total_errors = (await db.execute(select(func.count(ErrorLog.id)))).scalar() or 0

    top_events_res = await db.execute(
        select(AnalyticsEvent.event_name, func.count(AnalyticsEvent.id))
        .group_by(AnalyticsEvent.event_name)
        .order_by(func.count(AnalyticsEvent.id).desc())
        .limit(8)
    )
    top_events = [{"event_name": name, "count": cnt} for name, cnt in top_events_res.all()]

    recent_err_res = await db.execute(
        select(ErrorLog).order_by(ErrorLog.created_at.desc()).limit(10)
    )
    recent_errors = [
        {
            "id": e.id,
            "source": e.source,
            "severity": e.severity,
            "path": e.path,
            "message": e.message,
            "created_at": e.created_at.isoformat(),
        }
        for e in recent_err_res.scalars().all()
    ]

    return {
        "total_events": total_events,
        "total_errors": total_errors,
        "top_events": top_events,
        "recent_errors": recent_errors,
    }


@router.get("/admin/backups")
async def list_backups(current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can manage database backups")
    return {"backups": list_sqlite_backups()}


@router.post("/admin/backups", status_code=201)
async def trigger_backup(current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can create database backups")
    info = create_sqlite_backup()
    return {"backup": info}


@router.get("/admin/backups/{filename}/download")
async def download_backup(filename: str, current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.STUDIO_OWNER:
        raise HTTPException(status_code=403, detail="Only studio owners can download database backups")
    target = resolve_safe_backup_path(filename)
    if not target:
        raise HTTPException(status_code=404, detail="Backup file not found")
    return FileResponse(path=str(target), media_type="application/octet-stream", filename=target.name)
