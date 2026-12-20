"""Ko'z rasmi bo'yicha AI ikkinchi fikri: /api/eye-scan/*"""

from __future__ import annotations

import base64
import binascii
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.auth import get_optional_current_user
from app.config import Settings, get_settings
from app.models import KioskDevice, User
from app.security import check_rate_limit
from app.services import eye_vision
from app.services.kiosk import get_current_kiosk

router = APIRouter(prefix="/api/eye-scan", tags=["eye-scan"])

MAX_IMAGE_BYTES = 350_000
_METRIC_KEYS = {"mrd1_od", "mrd1_os", "mrd2_od", "mrd2_os", "redness_od", "redness_os", "align_mm", "align_method"}

_daily = {"day": "", "count": 0}


class EyeScanAiRequest(BaseModel):
    od_image: str = Field(..., description="O'ng ko'z (OD) JPEG, base64", max_length=500_000)
    os_image: str = Field(..., description="Chap ko'z (OS) JPEG, base64", max_length=500_000)
    metrics: dict[str, float | str] = Field(default_factory=dict)
    consent: bool = False


def _decode_jpeg(b64: str) -> bytes:
    if "," in b64[:40]:
        b64 = b64.split(",", 1)[1]
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Rasm formati noto'g'ri") from None
    if len(raw) > MAX_IMAGE_BYTES or not raw.startswith(b"\xff\xd8"):
        raise HTTPException(status_code=422, detail="Rasm JPEG bo'lishi va 350 KB dan oshmasligi kerak")
    return raw


def _client_key(request: Request, user: User | None) -> str:
    if user is not None:
        return f"user:{user.id}"
    ip = request.headers.get("cf-connecting-ip") or (request.client.host if request.client else "?")
    return f"ip:{ip}"


def _take_daily_slot(limit: int) -> None:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if _daily["day"] != today:
        _daily["day"], _daily["count"] = today, 0
    if _daily["count"] >= limit:
        raise HTTPException(status_code=429, detail="Bugungi AI tahlil limiti tugadi. Ertaga qayta urinib ko'ring.")
    _daily["count"] += 1


@router.get("/status")
async def eye_scan_status(settings: Settings = Depends(get_settings)) -> dict:
    return {"ai_available": eye_vision.vision_available(settings)}


async def _run_ai(body: EyeScanAiRequest, rate_key: str, max_requests: int, settings: Settings) -> dict:
    if not body.consent:
        raise HTTPException(status_code=400, detail="Rasmni AI'ga yuborish uchun rozilik kerak")
    if not eye_vision.vision_available(settings):
        raise HTTPException(status_code=503, detail="AI tahlil hozir mavjud emas")
    od = _decode_jpeg(body.od_image)
    os_ = _decode_jpeg(body.os_image)
    check_rate_limit(f"eye_ai:{rate_key}", max_requests=max_requests, window_seconds=600)
    _take_daily_slot(settings.eye_vision_daily_limit)
    metrics = {k: v for k, v in body.metrics.items() if k in _METRIC_KEYS}
    t0 = time.monotonic()
    result = await run_in_threadpool(eye_vision.analyze_eyes, od, os_, metrics, settings)
    if result is None:
        raise HTTPException(status_code=503, detail="AI javob bermadi. Telefondagi tahlil natijasi ko'rsatildi.")
    return {**result, "elapsed_ms": int((time.monotonic() - t0) * 1000)}


@router.post("/kiosk-ai")
async def eye_scan_kiosk_ai(
    body: EyeScanAiRequest,
    device: KioskDevice = Depends(get_current_kiosk),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Klinika qurilmasi: kalit bilan, qurilma bo'yicha limit (Server 2 dan hamma so'rov bitta IP'dan keladi)."""
    return await _run_ai(body, f"kiosk:{device.id}", 30, settings)


@router.post("/ai")
async def eye_scan_ai(
    body: EyeScanAiRequest,
    request: Request,
    user: User | None = Depends(get_optional_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    return await _run_ai(body, _client_key(request, user), 6, settings)
