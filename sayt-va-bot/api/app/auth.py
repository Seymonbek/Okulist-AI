"""Telegram WebApp initData HMAC verification and JWT session utilities."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.db import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class TelegramUserInfo:
    telegram_id: int
    first_name: str | None = None
    username: str | None = None
    language_code: str | None = None


def verify_telegram_init_data(
    init_data: str,
    bot_token: str,
    max_age_seconds: int = 86400,
    now_ts: int | None = None,
) -> TelegramUserInfo:
    """Validate Telegram Mini App initData using HMAC-SHA256.

    Algorithm per Telegram Mini Apps docs:
    1. Parse query string pairs, extract and remove `hash`.
    2. Sort remaining key=value pairs alphabetically and join with '\\n'.
    3. secret_key = HMAC_SHA256(key=b"WebAppData", msg=bot_token.encode()).
    4. expected_hash = HMAC_SHA256(key=secret_key, msg=data_check_string.encode()).hexdigest().
    5. Compare with constant-time `hmac.compare_digest` and check `auth_date`.
    """
    if not bot_token:
        raise ValueError("TELEGRAM_BOT_TOKEN is not configured")
    if not init_data or not init_data.strip():
        raise ValueError("Empty initData")

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise ValueError("Missing hash in initData")

    auth_date_raw = pairs.get("auth_date")
    if not auth_date_raw or not auth_date_raw.isdigit():
        raise ValueError("Missing or invalid auth_date")

    current_ts = int(time.time()) if now_ts is None else now_ts
    auth_ts = int(auth_date_raw)
    if current_ts - auth_ts > max_age_seconds or auth_ts - current_ts > 300:
        raise ValueError("initData expired")

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(
        secret_key, data_check_string.encode("utf-8"), hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(expected_hash, received_hash):
        raise ValueError("Invalid initData signature")

    user_raw = pairs.get("user")
    if not user_raw:
        raise ValueError("Missing user payload in initData")
    user_obj = json.loads(user_raw)
    tg_id = user_obj.get("id")
    if not isinstance(tg_id, int):
        raise ValueError("Invalid Telegram user id")

    return TelegramUserInfo(
        telegram_id=tg_id,
        first_name=user_obj.get("first_name"),
        username=user_obj.get("username"),
        language_code=user_obj.get("language_code"),
    )


def create_access_token(user_id: str, telegram_id: int | None, settings: Settings) -> str:
    """Create a signed JWT for authenticated Mini App or OTP API calls."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "telegram_id": telegram_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.jwt_expire_hours)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str, settings: Settings) -> dict:
    """Decode and validate a JWT access token."""
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token",
        ) from exc


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Resolve the current authenticated User from Bearer JWT."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
        )

    payload = decode_access_token(credentials.credentials, settings)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token payload",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


async def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User | None:
    """Resolve authenticated User if a valid Bearer JWT is provided, otherwise None."""
    if not credentials or credentials.scheme.lower() != "bearer":
        return None
    try:
        payload = decode_access_token(credentials.credentials, settings)
        user_id = payload.get("sub")
        if not user_id:
            return None
        result = await db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()
    except HTTPException:
        return None

