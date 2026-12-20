"""Admin counters and an anonymous timeline, shared by the panel and its filters."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, literal, or_, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Session, UsageEvent

ADMIN_TZ = timezone(timedelta(hours=5), "Asia/Tashkent")

# The seeded "example result" creates multiple synthetic database rows.
REAL_SESSION = or_(Session.app_version.is_(None), Session.app_version != "0.3.0-demo")
COMPLETED = Session.finished_at.is_not(None) & Session.status.notin_(("incomplete", "invalid"))
SESSION_SOURCE = case(
    (Session.kiosk_device_id.is_not(None), "kiosk"),
    else_=func.coalesce(Session.client_source, "web_miniapp"),
)


def start_of_period(now: datetime, days: int) -> datetime:
    first = now.astimezone(ADMIN_TZ).date() - timedelta(days=days - 1)
    return datetime.combine(first, datetime.min.time(), ADMIN_TZ).astimezone(timezone.utc)


async def activity_counts(db: AsyncSession, period: datetime, today: datetime) -> dict[str, int]:
    bot = UsageEvent.source == "bot"
    demo = UsageEvent.source == "demo"
    scan = UsageEvent.source.in_(("web", "miniapp")) & (UsageEvent.kind == "eye_photo")
    started = UsageEvent.started_at
    finished = UsageEvent.finished_at
    counts = await db.execute(select(
        func.count().filter(bot, started >= period).label("bot_starts"),
        func.count().filter(bot, started >= today).label("bot_today"),
        func.count(func.distinct(UsageEvent.user_id)).filter(bot, started >= period).label("bot_users"),
        func.count().filter(bot, UsageEvent.kind == "claim", started >= period).label("bot_claims"),
        func.count().filter(demo, started >= period).label("demo_started"),
        func.count().filter(demo, finished >= period).label("demo_completed"),
        func.count().filter(demo, finished >= today).label("demo_today"),
        func.count().filter(scan, finished >= period).label("eye_scans"),
        func.count().filter(scan, finished >= today).label("eye_today"),
    ).where(or_(started >= period, finished >= period)))
    return dict(counts.mappings().one())


async def activity_page(
    db: AsyncSession, *, days: int, source: str, state: str, offset: int, limit: int,
) -> dict:
    """One row per run. Stable tie-breakers stay inside SQL, never in the response."""
    sessions = select(
        Session.id.label("key"),
        SESSION_SOURCE.label("source"),
        Session.session_kind.label("kind"),
        case(
            (Session.status.in_(("invalid", "incomplete")), Session.status),
            (COMPLETED, "completed"),
            else_="started",
        ).label("state"),
        Session.overall.label("overall"),
        func.coalesce(Session.finished_at, Session.started_at).label("at"),
    ).where(REAL_SESSION)
    events = select(
        UsageEvent.id, UsageEvent.source, UsageEvent.kind,
        case(
            (UsageEvent.source == "bot", "received"),
            (UsageEvent.finished_at.is_not(None), "completed"),
            else_="started",
        ),
        literal(None, type_=Session.overall.type),
        func.coalesce(UsageEvent.finished_at, UsageEvent.started_at),
    )
    rows = union_all(sessions, events).subquery()
    c = rows.c
    filters = []
    if days:
        filters.append(c.at >= start_of_period(datetime.now(timezone.utc), days))
    if source != "all":
        filters.append(c.source == source)
    if state != "all":
        filters.append(c.state == state)
    total = await db.scalar(select(func.count()).select_from(rows).where(*filters))
    page = await db.execute(
        select(c.source, c.kind, c.state, c.overall, c.at)
        .where(*filters).order_by(c.at.desc(), c.key.desc()).offset(offset).limit(limit)
    )
    items = []
    for row in page.mappings():
        at = row["at"]
        items.append({**row, "at": at if at.tzinfo else at.replace(tzinfo=timezone.utc)})
    return {"total": total, "items": items}
