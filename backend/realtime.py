"""Scoped WebSocket connection manager for real-time cross-dashboard pushes."""
from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from typing import Any

from fastapi import WebSocket


@dataclass
class ConnectedClient:
    websocket: WebSocket
    user_id: str
    role: str
    org_id: str | None
    institution_id: str | None


class RealtimeHub:
    def __init__(self) -> None:
        self._clients: list[ConnectedClient] = []
        self._lock = asyncio.Lock()

    async def connect(self, client: ConnectedClient) -> None:
        async with self._lock:
            self._clients.append(client)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._clients = [c for c in self._clients if c.websocket is not websocket]

    def count_active(self) -> int:
        return len(self._clients)

    async def broadcast(
        self,
        event_type: str,
        payload: dict[str, Any],
        *,
        org_id: str | None = None,
        institution_id: str | None = None,
        roles: tuple[str, ...] | None = None,
    ) -> None:
        message = json.dumps({"type": event_type, "payload": payload})
        async with self._lock:
            targets = list(self._clients)

        stale: list[WebSocket] = []
        for c in targets:
            # Admin sees all real-time events; scoped parties only see relevant events!
            should_send = c.role == "admin"
            if not should_send and roles and c.role in roles:
                should_send = True
            if not should_send and org_id and c.org_id == org_id:
                should_send = True
            if not should_send and institution_id and c.institution_id == institution_id:
                should_send = True
            if org_id is None and institution_id is None and roles is None:
                should_send = True

            if should_send:
                try:
                    await c.websocket.send_text(message)
                except Exception:
                    stale.append(c.websocket)

        if stale:
            async with self._lock:
                self._clients = [c for c in self._clients if c.websocket not in stale]


hub = RealtimeHub()
