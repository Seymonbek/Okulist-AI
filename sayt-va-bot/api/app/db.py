"""Async SQLAlchemy database setup supporting PostgreSQL (asyncpg) and SQLite WAL."""

from collections.abc import AsyncGenerator
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for ORM models."""


def normalize_database_url(raw_url: str) -> str:
    """Ensure postgresql:// URLs use the asyncpg driver automatically."""
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    return raw_url


settings = get_settings()
db_url = normalize_database_url(settings.database_url)
is_sqlite = db_url.startswith("sqlite")

connect_args = {"check_same_thread": False, "timeout": 15} if is_sqlite else {}
engine = create_async_engine(
    db_url,
    echo=False,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if is_sqlite:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()


AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


_USER_MIGRATION_COLS: list[tuple[str, str, str]] = [
    ("telegram_username", "VARCHAR(64)", "TEXT"),
    ("phone", "VARCHAR(32)", "TEXT"),
    ("phone_verified_at", "DATETIME", "TIMESTAMPTZ"),
    ("email", "VARCHAR(160)", "TEXT"),
    ("email_verified_at", "DATETIME", "TIMESTAMPTZ"),
    ("password_hash", "VARCHAR(256)", "TEXT"),
    ("web_client_id", "VARCHAR(64)", "TEXT"),
    ("link_code", "VARCHAR(16)", "TEXT"),
    ("link_code_expires_at", "DATETIME", "TIMESTAMPTZ"),
    ("role", "VARCHAR(24) NOT NULL DEFAULT 'patient'", "TEXT NOT NULL DEFAULT 'patient'"),
    ("partner_id", "VARCHAR(36)", "UUID"),
]


async def _migrate_user_columns(conn) -> None:
    if is_sqlite:
        rows = (await conn.execute(text("PRAGMA table_info(users)"))).fetchall()
        existing = {row[1] for row in rows}
        for col, sqlite_type, _ in _USER_MIGRATION_COLS:
            if col not in existing:
                await conn.execute(text(f"ALTER TABLE users ADD COLUMN {col} {sqlite_type}"))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_phone ON users (phone)"))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email)"))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_web_client_id ON users (web_client_id)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_link_code ON users (link_code)"))

        # Safe column additions for test DBs / legacy SQLite DBs on sessions & profiles & eye_exercise_logs
        sess_cols = {r[1] for r in (await conn.execute(text("PRAGMA table_info(sessions)"))).fetchall()}
        for col, sq_t in [
            ("session_kind", "VARCHAR(24) NOT NULL DEFAULT 'combined'"),
            ("status", "VARCHAR(24) NOT NULL DEFAULT 'in_progress'"),
            ("rule_version", "VARCHAR(16) NOT NULL DEFAULT '1.2.0'"),
            ("clinical_review_status", "VARCHAR(32) NOT NULL DEFAULT 'clinical_review_required'"),
            ("calibration_method", "VARCHAR(24) NOT NULL DEFAULT 'estimated'"),
            ("lighting_ok", "BOOLEAN"),
            ("kiosk_device_id", "VARCHAR(36)"),
            ("last_step", "VARCHAR(32)"),
            ("client_source", "VARCHAR(16)"),
        ]:
            if col not in sess_cols:
                await conn.execute(text(f"ALTER TABLE sessions ADD COLUMN {col} {sq_t}"))

        claim_cols = {r[1] for r in (await conn.execute(text("PRAGMA table_info(kiosk_claim_tokens)"))).fetchall()}
        for col, sq_t in [
            ("pin_attempts", "INTEGER NOT NULL DEFAULT 0"),
            ("pdf_sent_at", "DATETIME"),
        ]:
            if col not in claim_cols:
                await conn.execute(text(f"ALTER TABLE kiosk_claim_tokens ADD COLUMN {col} {sq_t}"))

        prof_cols = {r[1] for r in (await conn.execute(text("PRAGMA table_info(profiles)"))).fetchall()}
        for col, sq_t in [
            ("gender", "VARCHAR(16)"),
            ("region_id", "VARCHAR(36)"),
            ("district_id", "VARCHAR(36)"),
            ("mahalla_id", "VARCHAR(36)"),
            ("location_updated_at", "DATETIME"),
            ("is_minor", "BOOLEAN NOT NULL DEFAULT 0"),
            ("guardian_user_id", "VARCHAR(36)"),
            ("guardian_name", "VARCHAR(128)"),
        ]:
            if col not in prof_cols:
                await conn.execute(text(f"ALTER TABLE profiles ADD COLUMN {col} {sq_t}"))
    else:
        for col, _, pg_type in _USER_MIGRATION_COLS:
            await conn.execute(text(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col} {pg_type}"))
        await conn.execute(
            text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS kiosk_device_id VARCHAR(36)")
        )
        await conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_step VARCHAR(32)"))
        await conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS client_source VARCHAR(16)"))
        await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN IF NOT EXISTS pin_attempts INTEGER NOT NULL DEFAULT 0"))
        await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN IF NOT EXISTS pdf_sent_at TIMESTAMPTZ"))
        await conn.execute(text("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(16)"))


async def init_db() -> None:
    """Create tables if they do not exist and apply lightweight column migrations."""
    from app import models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _migrate_user_columns(conn)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session."""
    async with AsyncSessionLocal() as session:
        yield session
