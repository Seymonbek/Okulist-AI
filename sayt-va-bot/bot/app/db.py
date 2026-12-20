"""Shared PostgreSQL / SQLite database access for the Telegram Bot."""

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, JSON, Numeric, String, Text, event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.config import get_bot_settings


def normalize_database_url(raw_url: str) -> str:
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    return raw_url


class Base(DeclarativeBase):
    pass


def _uuid() -> str:
    return str(uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, unique=True, nullable=True, index=True)
    telegram_username: Mapped[str | None] = mapped_column(String(64), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True, index=True)
    phone_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True, index=True)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    web_client_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True, index=True)
    link_code: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    link_code_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    role: Mapped[str] = mapped_column(String(24), nullable=False, default="patient")
    partner_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    lang: Mapped[str] = mapped_column(String(16), nullable=False, default="uz-latn")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    voice_train_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    large_font: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    display_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    birth_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    uses_glasses: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    is_minor: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    profile_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    org_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    kiosk_device_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    session_kind: Mapped[str] = mapped_column(String(24), nullable=False, default="combined")
    calibration_method: Mapped[str] = mapped_column(String(24), nullable=False, default="estimated")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="in_progress")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    distance_mm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    px_per_mm: Mapped[float | None] = mapped_column(Numeric(10, 4), nullable=True)
    input_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="voice")
    overall: Mapped[str | None] = mapped_column(String(16), nullable=True)
    app_version: Mapped[str | None] = mapped_column(String(32), nullable=True)


class TestResult(Base):
    __tablename__ = "test_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_code: Mapped[str] = mapped_column(String(32), nullable=False)
    eye: Mapped[str] = mapped_column(String(8), nullable=False)
    distance_mm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    score: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    severity: Mapped[str | None] = mapped_column(String(16), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Partner(Base):
    __tablename__ = "partners"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    region: Mapped[str] = mapped_column(String(64), nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    working_hours: Mapped[str | None] = mapped_column(String(64), nullable=True)
    price_tier: Mapped[str | None] = mapped_column(String(48), nullable=True)
    is_paid_partner: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    telegram_chat_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Referral(Base):
    __tablename__ = "referrals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    partner_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("partners.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="sent")
    consent_share: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    patient_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    confirm_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    attended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Followup(Base):
    __tablename__ = "followups"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    profile_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class EyeExerciseLog(Base):
    __tablename__ = "eye_exercise_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    profile_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exercise_code: Mapped[str] = mapped_column(String(32), nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    cycles_completed: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class KioskDevice(Base):
    __tablename__ = "kiosk_devices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    device_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    api_key_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    admin_pin_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    clinic_name: Mapped[str] = mapped_column(String(160), nullable=False, default="Okulist AI Klinika")
    org_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    default_lang: Mapped[str] = mapped_column(String(16), nullable=False, default="uz-latn")
    px_per_mm: Mapped[float] = mapped_column(Numeric(10, 4), nullable=False, default=5.20)
    distance_mm: Mapped[int] = mapped_column(Integer, nullable=False, default=1500)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class KioskClaimToken(Base):
    __tablename__ = "kiosk_claim_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    short_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    kiosk_device_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("kiosk_devices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    uses_glasses: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    claimed_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    claimed_profile_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pin_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pdf_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


_settings = get_bot_settings()
_db_url = normalize_database_url(_settings.database_url)
_connect_args = {"check_same_thread": False, "timeout": 15} if _db_url.startswith("sqlite") else {}

engine = create_async_engine(_db_url, echo=False, connect_args=_connect_args, pool_pre_ping=True)

if _db_url.startswith("sqlite"):
    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def init_bot_db() -> None:
    is_sqlite = _db_url.startswith("sqlite")
    cols = [
        ("telegram_username", "VARCHAR(64)", "TEXT"),
        ("phone", "VARCHAR(32)", "TEXT"),
        ("phone_verified_at", "DATETIME", "TIMESTAMPTZ"),
        ("web_client_id", "VARCHAR(64)", "TEXT"),
        ("link_code", "VARCHAR(16)", "TEXT"),
        ("link_code_expires_at", "DATETIME", "TIMESTAMPTZ"),
        ("role", "VARCHAR(24) NOT NULL DEFAULT 'patient'", "TEXT NOT NULL DEFAULT 'patient'"),
        ("partner_id", "VARCHAR(36)", "UUID"),
    ]
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if is_sqlite:
            rows = (await conn.execute(text("PRAGMA table_info(users)"))).fetchall()
            existing = {r[1] for r in rows}
            for col, sq_t, _ in cols:
                if col not in existing:
                    await conn.execute(text(f"ALTER TABLE users ADD COLUMN {col} {sq_t}"))
            sess_cols = {r[1] for r in (await conn.execute(text("PRAGMA table_info(sessions)"))).fetchall()}
            if "kiosk_device_id" not in sess_cols:
                await conn.execute(text("ALTER TABLE sessions ADD COLUMN kiosk_device_id VARCHAR(36)"))
            if "status" not in sess_cols:
                await conn.execute(text("ALTER TABLE sessions ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'in_progress'"))
            claim_cols = {r[1] for r in (await conn.execute(text("PRAGMA table_info(kiosk_claim_tokens)"))).fetchall()}
            if "pin_attempts" not in claim_cols:
                await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN pin_attempts INTEGER NOT NULL DEFAULT 0"))
            if "pdf_sent_at" not in claim_cols:
                await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN pdf_sent_at DATETIME"))
        else:
            for col, _, pg_t in cols:
                await conn.execute(text(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col} {pg_t}"))
            await conn.execute(
                text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS kiosk_device_id VARCHAR(36)")
            )
            await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN IF NOT EXISTS pin_attempts INTEGER NOT NULL DEFAULT 0"))
            await conn.execute(text("ALTER TABLE kiosk_claim_tokens ADD COLUMN IF NOT EXISTS pdf_sent_at TIMESTAMPTZ"))
