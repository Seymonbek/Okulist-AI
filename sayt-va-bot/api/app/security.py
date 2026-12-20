"""Centralized security helpers: hashing, rate limiting, role/object authorization, and audit logging."""

from collections import defaultdict, deque
import hashlib
import hmac
import secrets
import time
from typing import Iterable

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.models import (
    AccessAudit,
    CareRelationship,
    Consent,
    DoctorAccount,
    Profile,
    User,
)

# Sliding-window in-memory rate limit buckets per key (suitable for single-node; use Redis in multi-worker prod)
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def hash_one_time_code(code: str, settings: Settings) -> str:
    """Hash an OTP or account link code with server secret so DB leaks cannot expose raw codes."""
    return hmac.new(
        settings.jwt_secret.encode("utf-8"),
        code.strip().upper().encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_one_time_code(raw_code: str, stored_hash: str, settings: Settings) -> bool:
    expected = hash_one_time_code(raw_code, settings)
    return hmac.compare_digest(expected, stored_hash)


def hash_password(raw_password: str) -> str:
    """Hash a user password using per-user salt and scrypt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        raw_password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(raw_password: str, stored_hash: str | None) -> bool:
    """Verify a password against stored scrypt hash in constant time."""
    if not stored_hash or not stored_hash.startswith("scrypt$"):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3:
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    computed = hashlib.scrypt(
        raw_password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=len(expected),
    )
    return hmac.compare_digest(computed, expected)


def check_rate_limit(bucket_key: str, max_requests: int, window_seconds: int) -> None:
    """Enforce a sliding window rate limit; raise 429 Too Many Requests when exceeded."""
    now = time.monotonic()
    q = _RATE_BUCKETS[bucket_key]
    cutoff = now - window_seconds
    while q and q[0] < cutoff:
        q.popleft()
    if len(q) >= max_requests:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Juda ko'p urinish. Biroz kutib qayta urinib ko'ring.",
        )
    q.append(now)


def require_user_role(user: User, allowed_roles: Iterable[str]) -> None:
    """Deny-by-default role check per OWASP authorization matrix."""
    if user.role not in set(allowed_roles):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu amal uchun yetarli huquq yo'q",
        )


async def record_access_audit(
    db: AsyncSession,
    actor_user_id: str | None,
    actor_role: str,
    profile_id: str | None,
    action: str,
    reason: str,
    outcome: str = "allowed",
) -> None:
    """Persist an immutable clinical/object access audit entry."""
    db.add(
        AccessAudit(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            profile_id=profile_id,
            action=action,
            reason=reason,
            outcome=outcome,
        )
    )
    await db.flush()


async def has_active_consent(
    db: AsyncSession,
    profile_id: str,
    consent_type: str,
) -> bool:
    row = (
        await db.execute(
            select(Consent)
            .where(
                Consent.profile_id == profile_id,
                Consent.consent_type == consent_type,
                Consent.revoked_at.is_(None),
            )
            .order_by(Consent.granted_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return row is not None


async def get_verified_doctor_for_user(db: AsyncSession, user: User) -> DoctorAccount:
    if user.role not in ("doctor", "clinic_admin", "platform_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faqat tasdiqlangan shifokorlar uchun",
        )
    doc = (
        await db.execute(select(DoctorAccount).where(DoctorAccount.user_id == user.id))
    ).scalar_one_or_none()
    if not doc or doc.verification_status != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shifokor hisobi admin tomonidan tasdiqlanmagan",
        )
    return doc


async def assert_doctor_can_access_profile(
    db: AsyncSession,
    doctor: DoctorAccount,
    profile_id: str,
    action: str,
    reason: str = "clinical_review",
) -> Profile:
    """Verify both active CareRelationship AND active doctor_access consent (or fail closed with audit)."""
    prof = (await db.execute(select(Profile).where(Profile.id == profile_id))).scalar_one_or_none()
    if not prof:
        await record_access_audit(db, doctor.user_id, "doctor", None, action, f"{reason}:not_found", "denied")
        await db.commit()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profil topilmadi")

    rel = (
        await db.execute(
            select(CareRelationship).where(
                CareRelationship.doctor_id == doctor.id,
                CareRelationship.profile_id == profile_id,
                CareRelationship.status == "active",
                CareRelationship.revoked_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    consent_ok = await has_active_consent(db, profile_id, "doctor_access")
    if not rel or not consent_ok:
        await record_access_audit(
            db,
            doctor.user_id,
            "doctor",
            profile_id,
            action,
            f"{reason}:no_relationship_or_revoked_consent",
            "denied",
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bemor roziligi yoki faol biriktirish mavjud emas",
        )

    await record_access_audit(db, doctor.user_id, "doctor", profile_id, action, reason, "allowed")
    return prof

