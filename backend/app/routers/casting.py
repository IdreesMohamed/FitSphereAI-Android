from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["Casting & Wearables"])


class CastSessionHub:
    """In-memory pub/sub relay for real-time Smart TV & Wear OS/Watch casting."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, session_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._rooms[session_id].add(ws)

    def disconnect(self, session_id: str, ws: WebSocket) -> None:
        room = self._rooms.get(session_id)
        if not room:
            return
        room.discard(ws)
        if not room:
            self._rooms.pop(session_id, None)

    async def broadcast(self, session_id: str, sender: WebSocket, payload: dict[str, Any]) -> None:
        room = list(self._rooms.get(session_id, ()))
        dead: list[WebSocket] = []
        for client in room:
            if client is sender:
                continue
            try:
                await client.send_json(payload)
            except Exception:
                dead.append(client)
        for d in dead:
            self.disconnect(session_id, d)


hub = CastSessionHub()


@router.websocket("/ws/cast/{session_id}")
async def cast_session_ws(websocket: WebSocket, session_id: str) -> None:
    """
    Lightweight WebSocket emitter relaying real-time Rep Count, Form Score,
    and wearable haptic pulse cues between phone/web and Smart TV / Watch targets.
    Zero raw video or biometric pixels ever traverse this channel.
    """
    await hub.connect(session_id, websocket)
    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            if not isinstance(data, dict):
                continue
            safe_payload = {
                "type": str(data.get("type", "HUD_UPDATE"))[:32],
                "exercise": str(data.get("exercise", "Squats"))[:64],
                "reps": int(data.get("reps", 0)),
                "formScore": float(data.get("formScore", 100.0)),
                "phase": str(data.get("phase", "Setup"))[:32],
                "hapticPattern": data.get("hapticPattern"),
                "timestampMs": int(data.get("timestampMs", int(datetime.now(timezone.utc).timestamp() * 1000))),
            }
            await hub.broadcast(session_id, websocket, safe_payload)
    except WebSocketDisconnect:
        hub.disconnect(session_id, websocket)
    except Exception:
        hub.disconnect(session_id, websocket)
