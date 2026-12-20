"""Yarim qolgan sessiyalarni avtomatik yopish.

Foydalanuvchi testni boshlab, oxiriga yetmasa sessiya abadiy "in_progress" bo'lib qolardi:
statistika, pilot hisoboti va tugallanish foizi noto'g'ri chiqardi. 24 soatdan eski
bunday sessiyalar "incomplete" deb belgilanadi (natijalari o'chirilmaydi).
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import logging

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Session

logger = logging.getLogger("okulist.cleanup")

STALE_AFTER = timedelta(hours=24)
CLEANUP_INTERVAL_SECONDS = 3600


async def expire_stale_sessions(db: AsyncSession, now: datetime | None = None) -> int:
    cutoff = (now or datetime.now(timezone.utc)) - STALE_AFTER
    result = await db.execute(
        update(Session)
        .where(Session.status == "in_progress", Session.finished_at.is_(None), Session.started_at < cutoff)
        .values(status="incomplete")
    )
    await db.commit()
    count = result.rowcount or 0
    if count:
        logger.info("%d ta yarim qolgan sessiya 'incomplete' deb yopildi", count)
    return count


async def cleanup_loop(session_factory) -> None:
    while True:
        try:
            async with session_factory() as db:
                await expire_stale_sessions(db)
        except Exception:  # noqa: BLE001 - keyingi soatda qayta urinamiz
            logger.exception("Sessiyalarni tozalash xatosi")
        await asyncio.sleep(CLEANUP_INTERVAL_SECONDS)
