"""Service helpers for Hospital iPad Kiosk authentication, token issuing, and shared result grading."""

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Any

from fastapi import Header, HTTPException, Depends, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.models import KioskClaimToken, KioskDevice, Profile, Session, TestResult, User
from app.services.rules import classify_va_eye, color_needs_attention, logmar_to_decimal, logmar_to_snellen


def hash_kiosk_secret(raw_value: str) -> str:
    """Return a SHA-256 hex digest for kiosk API keys and admin PINs."""
    return hashlib.sha256(raw_value.encode("utf-8")).hexdigest()


def verify_kiosk_secret(raw_value: str, expected_hash: str) -> bool:
    """Constant-time verification of a kiosk secret against its SHA-256 hash."""
    if not raw_value or not expected_hash:
        return False
    return hmac.compare_digest(hash_kiosk_secret(raw_value), expected_hash)


def derive_claim_pin(token: str, device_key_hash: str) -> str:
    """A six-digit confirmation PIN, separate from the QR payload and short code."""
    digest = hmac.new(device_key_hash.encode("ascii"), token.encode("ascii"), hashlib.sha256).digest()
    return f"{int.from_bytes(digest[:8], 'big') % 1_000_000:06d}"


async def ensure_seed_kiosk(db: AsyncSession) -> KioskDevice:
    """Ensure a ready-to-use default kiosk exists in non-production environments (or when explicitly enabled)."""
    cfg = get_settings()
    existing = (
        await db.execute(select(KioskDevice).where(KioskDevice.device_code == cfg.kiosk_default_device_code))
    ).scalar_one_or_none()
    if existing:
        # Upgrade legacy 600mm bench default cleanly to calibrated iPad A16 1.5m distance
        if existing.distance_mm == 600 and cfg.environment != "test":
            existing.distance_mm = cfg.kiosk_default_distance_mm
            existing.px_per_mm = cfg.kiosk_default_px_per_mm
            await db.commit()
            await db.refresh(existing)
        return existing

    # Seed automatically in dev/test, or in prod only if explicit custom device key env was configured
    if cfg.environment == "production" and cfg.kiosk_default_device_key == "okl-kiosk-dev-key-2026":
        any_dev = (await db.execute(select(KioskDevice).limit(1))).scalar_one_or_none()
        if any_dev:
            return any_dev

    device = KioskDevice(
        device_code=cfg.kiosk_default_device_code,
        api_key_hash=hash_kiosk_secret(cfg.kiosk_default_device_key),
        admin_pin_hash=hash_kiosk_secret(cfg.kiosk_default_admin_pin),
        clinic_name="Okulist AI Markaziy Klinika",
        default_lang="uz-latn",
        px_per_mm=cfg.kiosk_default_px_per_mm,
        distance_mm=cfg.kiosk_default_distance_mm,
        is_active=True,
    )
    db.add(device)
    await db.commit()
    await db.refresh(device)
    return device


async def get_current_kiosk(
    x_kiosk_id: str | None = Header(default=None, alias="X-Kiosk-Id"),
    x_kiosk_key: str | None = Header(default=None, alias="X-Kiosk-Key"),
    db: AsyncSession = Depends(get_db),
) -> KioskDevice:
    """Authenticate an iPad kiosk using X-Kiosk-Id + X-Kiosk-Key headers."""
    if not x_kiosk_id or not x_kiosk_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Kiosk authentication headers (X-Kiosk-Id, X-Kiosk-Key)",
        )

    device = (
        await db.execute(
            select(KioskDevice).where(
                (KioskDevice.device_code == x_kiosk_id.strip()) | (KioskDevice.id == x_kiosk_id.strip())
            )
        )
    ).scalar_one_or_none()
    if not device or not device.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or inactive kiosk device")

    if not verify_kiosk_secret(x_kiosk_key.strip(), device.api_key_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid kiosk API key")

    return device


async def get_kiosk_staging_profile(db: AsyncSession, device: KioskDevice) -> Profile:
    """Return or create the isolated anonymous staging profile assigned to a kiosk before QR claim."""
    staging_key = f"kiosk_staging:{device.device_code}"
    user = (await db.execute(select(User).where(User.web_client_id == staging_key))).scalar_one_or_none()
    if not user:
        user = User(
            web_client_id=staging_key,
            role="patient",
            lang=device.default_lang,
            consent_at=datetime.now(timezone.utc),
        )
        db.add(user)
        await db.flush()

    profile = (
        await db.execute(select(Profile).where(Profile.user_id == user.id).order_by(Profile.created_at.asc()).limit(1))
    ).scalar_one_or_none()
    if not profile:
        profile = Profile(
            user_id=user.id,
            display_name="Kiosk tashrifchisi",
        )
        db.add(profile)
        await db.flush()
    return profile


async def count_kiosk_sessions(db: AsyncSession, kiosk_device_id: str) -> tuple[int, int]:
    """Return (today_completed_count, total_completed_count) for a kiosk."""
    now = datetime.now(timezone.utc)
    day_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)

    total_count = int(
        (
            await db.execute(
                select(func.count(Session.id)).where(
                    Session.kiosk_device_id == kiosk_device_id,
                    Session.finished_at.is_not(None),
                )
            )
        ).scalar_one()
        or 0
    )
    today_count = int(
        (
            await db.execute(
                select(func.count(Session.id)).where(
                    Session.kiosk_device_id == kiosk_device_id,
                    Session.finished_at.is_not(None),
                    Session.finished_at >= day_start,
                )
            )
        ).scalar_one()
        or 0
    )
    return today_count, total_count


def normalize_result_score_and_severity(
    test_code: str,
    payload: dict[str, Any],
    raw_score: dict[str, Any] | None,
) -> tuple[dict[str, Any], str | None]:
    """Normalize clinical score metrics and assign conservative severity badge."""
    score = dict(raw_score or {})
    severity: str | None = None
    if test_code in ("va", "va_letters") and "logmar" in score and score["logmar"] is not None:
        logmar = float(score["logmar"])
        score["logmar"] = round(logmar, 2)
        score["decimal"] = logmar_to_decimal(logmar)
        score["snellen"] = logmar_to_snellen(logmar)
        severity = classify_va_eye(logmar)
    elif test_code == "amsler":
        severity = "red" if payload.get("has_anomaly") else "green"
    elif test_code == "astig":
        severity = "yellow" if payload.get("unequal_lines") else "green"
    elif test_code == "color":
        control_ok = payload.get("controlPassed", True)
        severity = "invalid" if not control_ok else ("yellow" if color_needs_attention(payload, score) else "green")
    elif test_code == "near":
        severity = "yellow" if payload.get("difficulty") else "green"
    return score, severity


async def upsert_session_test_result(
    db: AsyncSession,
    sess: Session,
    test_code: str,
    eye: str,
    distance_mm: int | None,
    payload: dict[str, Any],
    raw_score: dict[str, Any] | None,
) -> TestResult:
    """Create or update a normalized TestResult row for a session."""
    score, severity = normalize_result_score_and_severity(test_code, payload, raw_score)
    record = (
        await db.execute(
            select(TestResult).where(
                TestResult.session_id == sess.id,
                TestResult.test_code == test_code,
                TestResult.eye == eye,
            )
        )
    ).scalar_one_or_none()
    if record:
        record.distance_mm = distance_mm or sess.distance_mm
        record.payload = payload
        record.score = score
        record.severity = severity
    else:
        record = TestResult(
            session_id=sess.id,
            test_code=test_code,
            eye=eye,
            distance_mm=distance_mm or sess.distance_mm,
            payload=payload,
            score=score,
            severity=severity,
        )
        db.add(record)
    await db.commit()
    await db.refresh(record)
    return record


async def issue_unique_claim_token(
    db: AsyncSession,
    sess: Session,
    device: KioskDevice,
    patient_label: str | None = None,
    uses_glasses: bool | None = None,
) -> KioskClaimToken:
    """Return existing claim token for a session or generate a fresh single-use QR/short-code token."""
    existing = (
        await db.execute(select(KioskClaimToken).where(KioskClaimToken.session_id == sess.id))
    ).scalar_one_or_none()
    if existing:
        return existing

    token = secrets.token_urlsafe(18)
    short_code = f"K-{secrets.randbelow(900000) + 100000}"
    for _ in range(8):
        dup = (
            await db.execute(
                select(KioskClaimToken.id).where(KioskClaimToken.short_code == short_code)
            )
        ).scalar_one_or_none()
        if not dup:
            break
        short_code = f"K-{secrets.randbelow(900000) + 100000}"

    claim = KioskClaimToken(
        token=token,
        short_code=short_code,
        session_id=sess.id,
        kiosk_device_id=device.id,
        patient_label=patient_label.strip()[:80] if patient_label and patient_label.strip() else None,
        uses_glasses=uses_glasses,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
    )
    db.add(claim)
    await db.commit()
    await db.refresh(claim)
    return claim
