"""Shared by the API and the bot (each registers the same table on its own Base)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class UsageEvent(Base):
    """Non-clinical activity. No test answers, photos, Telegram IDs or claim codes."""

    __tablename__ = "usage_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source: Mapped[str] = mapped_column(String(16), index=True)
    kind: Mapped[str] = mapped_column(String(24))
    # Only bot starts need account deduplication. Demo and photo runs stay unlinked.
    user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)


async def record_usage(
    db: AsyncSession,
    *,
    event_id: str,
    source: str,
    kind: str,
    at: datetime,
    finished: bool = False,
    user_id: str | None = None,
) -> None:
    """Replays are harmless, including a delayed start arriving after completion."""
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    stmt = insert(UsageEvent).values(
        id=event_id, source=source, kind=kind, user_id=user_id,
        started_at=at, finished_at=at if finished else None,
    )
    if finished and source == "demo":
        stmt = stmt.on_conflict_do_update(
            index_elements=["id"], set_={"finished_at": at},
            where=(UsageEvent.source == "demo") & (UsageEvent.kind == kind)
            & UsageEvent.finished_at.is_(None),
        )
    else:
        stmt = stmt.on_conflict_do_nothing(index_elements=["id"])
    await db.execute(stmt)
