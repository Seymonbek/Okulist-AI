"""Admin paneli: testlar ro'yxatini Excel (.xlsx) faylga yuklab olish (faqat platforma admini, anonim)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_db
from app.models import Session, TestResult, User
from app.security import record_access_audit, require_user_role
from app.services.admin_export_rows import HEADER, TASHKENT, WIDTHS, session_rows
from app.services.xlsx_export import build_xlsx

router = APIRouter(prefix="/api/admin", tags=["admin"])

EXPORT_LIMIT = 10000


@router.get("/sessions/export.xlsx")
async def export_sessions_xlsx(
    days: int = 30,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Tanlangan davrdagi barcha testlar (yangilari tepada) — Excel faylda, Toshkent vaqti bilan."""
    require_user_role(user, ("platform_admin",))
    if days not in (7, 30, 90, 365):
        raise HTTPException(status_code=422, detail="days 7, 30, 90 yoki 365 bo'lishi kerak")
    since = datetime.now(timezone.utc) - timedelta(days=days)
    sessions = (
        await db.execute(
            select(Session).where(Session.started_at >= since).order_by(Session.started_at.desc()).limit(EXPORT_LIMIT)
        )
    ).scalars().all()
    results: dict[str, list[TestResult]] = {}
    ids = [s.id for s in sessions]
    for start in range(0, len(ids), 500):
        chunk = ids[start:start + 500]
        for r in (await db.execute(select(TestResult).where(TestResult.session_id.in_(chunk)))).scalars().all():
            results.setdefault(r.session_id, []).append(r)

    content = build_xlsx("Testlar", HEADER, session_rows(list(sessions), results), WIDTHS)
    await record_access_audit(db, user.id, user.role, None, "export_sessions_xlsx", f"days={days}:rows={len(sessions)}")
    await db.commit()
    stamp = datetime.now(TASHKENT).strftime("%Y-%m-%d")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="okulist_testlar_{days}kun_{stamp}.xlsx"'},
    )
