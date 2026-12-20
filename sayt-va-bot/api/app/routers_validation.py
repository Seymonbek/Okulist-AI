"""Aniqlikni o'lchash: /api/validation/* (natija yozish — faqat tizimga kirgan foydalanuvchi)."""

from __future__ import annotations

import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_db
from app.models import User, ValidationRecord
from app.security import check_rate_limit
from app.services.live_validation import build_stats

router = APIRouter(prefix="/api/validation", tags=["validation"])

_PARTICIPANT_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
_ALLOWED_KEYS = {
    "voice_letter": {"shown", "heard", "alphabet", "transcript_len", "latency_ms", "engine"},
    "eye_cover": {"instructed", "detected", "frames", "distance_cm"},
    "eye_scan": {"phone", "ai", "truth", "quality", "frames"},
}


class ValidationItem(BaseModel):
    kind: Literal["voice_letter", "eye_cover", "eye_scan"]
    payload: dict = Field(default_factory=dict)


class ValidationBatch(BaseModel):
    participant: str = Field(..., description="Anonim belgi, masalan P03 (ism emas)")
    items: list[ValidationItem] = Field(..., min_length=1, max_length=60)


@router.post("/records", status_code=201)
async def add_records(
    body: ValidationBatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if not _PARTICIPANT_RE.match(body.participant):
        raise HTTPException(status_code=422, detail="Ishtirokchi belgisi: faqat harf/raqam, masalan P03")
    check_rate_limit(f"validation:{user.id}", max_requests=60, window_seconds=600)
    for item in body.items:
        allowed = _ALLOWED_KEYS[item.kind]
        payload = {k: v for k, v in item.payload.items() if k in allowed}
        db.add(ValidationRecord(kind=item.kind, participant=body.participant.upper(), user_id=user.id, payload=payload))
    await db.commit()
    return {"saved": len(body.items)}


@router.get("/stats")
async def stats(db: AsyncSession = Depends(get_db)) -> dict:
    rows = (await db.execute(select(ValidationRecord.kind, ValidationRecord.participant, ValidationRecord.payload))).all()
    return build_stats((r[0], r[1], r[2]) for r in rows)


@router.delete("/participant/{participant}")
async def delete_participant(
    participant: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Xato kiritilgan sinovni o'chirish — faqat o'zi yozgan yozuvlar."""
    res = await db.execute(
        delete(ValidationRecord).where(
            ValidationRecord.participant == participant.upper(), ValidationRecord.user_id == user.id
        )
    )
    await db.commit()
    return {"deleted": res.rowcount or 0}
