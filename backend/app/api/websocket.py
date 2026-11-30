"""
WebSocket endpoint for real-time push.
Enforces JWT authentication and site/role access control.
"""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from app.database import AsyncSessionLocal
from app.models.user import UserRole
from app.models.change_order import Site
from app.services.ws_manager import manager
from app.services.auth_service import decode_token, get_user_by_email

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/{site_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    site_id: int,
    token: str = Query(default=None),
):
    if not token:
        await websocket.close(code=4001)
        return

    payload = decode_token(token)
    if not payload or not payload.get("sub"):
        await websocket.close(code=4001)
        return

    async with AsyncSessionLocal() as db:
        user = await get_user_by_email(db, payload["sub"])
        if not user or not user.is_active:
            await websocket.close(code=4001)
            return

        site = await db.get(Site, site_id)
        if not site or not site.is_active:
            await websocket.close(code=4004)
            return

        if user.role in (UserRole.SUPERVISOR, UserRole.HOMEOWNER) and user.site_id != site_id:
            await websocket.close(code=4003)
            return
        if user.role == UserRole.STUDIO_OWNER and site.studio_owner_id not in (None, user.id):
            await websocket.close(code=4003)
            return

        role_val = user.role.value
        uid = user.id

    await manager.connect(websocket, site_id, role_val, uid)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket, site_id)
