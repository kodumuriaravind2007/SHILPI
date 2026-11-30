"""
WebSocket connection manager with role-aware real-time broadcasting.
Prevents leaking unconfirmed supervisor drafts to homeowners or studio owners.
"""
from typing import Dict, List, Tuple
from fastapi import WebSocket
import json
import logging

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        # site_id -> list of (WebSocket, role, user_id)
        self.active: Dict[int, List[Tuple[WebSocket, str, int]]] = {}

    async def connect(self, ws: WebSocket, site_id: int, role: str, user_id: int):
        await ws.accept()
        if site_id not in self.active:
            self.active[site_id] = []
        self.active[site_id].append((ws, role, user_id))
        logger.info(f"WS connected: site={site_id}, role={role}, total={len(self.active[site_id])}")

    def disconnect(self, ws: WebSocket, site_id: int):
        if site_id in self.active:
            self.active[site_id] = [item for item in self.active[site_id] if item[0] != ws]

    async def broadcast(self, site_id: int, data: dict, roles: tuple[str, ...] | None = None):
        """Broadcast to connections on site_id, optionally restricted by role."""
        if site_id not in self.active:
            return
        payload_str = json.dumps(data)
        dead = []
        for ws, role, uid in list(self.active[site_id]):
            if roles is not None and role not in roles:
                continue
            try:
                await ws.send_text(payload_str)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws, site_id)


manager = ConnectionManager()
