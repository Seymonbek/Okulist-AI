"""Application settings loaded from environment variables."""

from functools import lru_cache
import os
from typing import Literal
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


INSECURE_DEFAULT_SECRET = "dev-insecure-secret-change-in-prod"


class Settings(BaseSettings):
    """Runtime configuration for the KO'ZIM API."""

    app_name: str = "Okulist AI API"
    app_version: str = "0.3.0"
    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite+aiosqlite:///./kozim_dev.db"
    telegram_bot_token: str = ""
    jwt_secret: str = INSECURE_DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24
    init_data_max_age_seconds: int = 86400
    allow_dev_auth: bool = False
    otp_expire_minutes: int = 5
    link_code_expire_minutes: int = 10
    allowed_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174,"
        "http://localhost:5176,http://127.0.0.1:5176,"
        "http://localhost:4173,http://127.0.0.1:4173"
    )
    telegram_bot_username: str = "okulistAI_bot"
    kiosk_bootstrap_secret: str = ""
    kiosk_default_device_code: str = "kiosk-01"
    kiosk_default_device_key: str = "okl-kiosk-dev-key-2026"
    kiosk_default_admin_pin: str = "2026"
    kiosk_default_px_per_mm: float = 5.20
    kiosk_default_distance_mm: int = 1500
    staff_login_username: str = "tekshiruvchi"
    staff_login_password: str = ""
    staff_display_name: str = "Tekshiruvchi"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Okulist AI"
    whisper_model_size: str = "base"
    ai_api_key: str = Field(default="", repr=False, exclude=True)
    ai_provider: str = "gemini"
    ai_model: str = "gemini-3.5-flash-lite"
    # Separate scopes. A Groq credential is never sent to a Gemini endpoint.
    groq_api_key: str = Field(default="", repr=False, exclude=True)
    groq_model: str = "openai/gpt-oss-20b"
    groq_stt_api_key: str = Field(default="", repr=False, exclude=True)
    groq_stt_model: str = "whisper-large-v3-turbo"
    stt_gemini_model: str = "gemini-3.6-flash"
    stt_gemini_timeout_s: float = 4.5
    ai_api_url: str = ""
    # Ko'z rasmi bo'yicha AI ikkinchi fikri (sayt "Ko'z tahlili" bo'limi). Kalit faqat serverdagi .env da.
    # O'lchov (Sidney serveri, 2026-12-15): gemini-3.5-flash ~1.8 s, 2.5-flash 2–6 s.
    eye_vision_provider: str = "gemini"
    eye_vision_api_key: str = Field(default="", repr=False, exclude=True)
    eye_vision_model: str = "gemini-3.6-flash"
    eye_vision_fallback_model: str = "gemini-3.5-flash-lite"
    eye_vision_timeout_s: float = 12.0  # avval 20 s: Gemini osilib qolsa foydalanuvchi 20 s kutardi
    eye_vision_daily_limit: int = 500

    model_config = SettingsConfigDict(
        # OKULIST_NO_ENV_FILE=1 (testlarda) production .env qiymatlari o'qilmasin.
        env_file=None if os.environ.get("OKULIST_NO_ENV_FILE") else (".env", "../.env", "../.env.ai.local", ".env.ai.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    def validate_production_safety(self) -> None:
        """Fail closed if unsafe development settings are present in production."""
        if self.environment != "production":
            return
        if self.allow_dev_auth:
            raise RuntimeError("ALLOW_DEV_AUTH must be false in production")
        if self.jwt_secret == INSECURE_DEFAULT_SECRET or len(self.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET must be at least 32 characters and rotated in production")
        if not self.telegram_bot_token.strip():
            raise RuntimeError("TELEGRAM_BOT_TOKEN must be configured in production")
        if self.kiosk_default_device_key == "okl-kiosk-dev-key-2026":
            raise RuntimeError("KIOSK_DEFAULT_DEVICE_KEY must be rotated in production")
        if self.kiosk_default_admin_pin == "2026":
            raise RuntimeError("KIOSK_DEFAULT_ADMIN_PIN must be rotated in production")
        if not self.staff_login_password or len(self.staff_login_password) < 12:
            raise RuntimeError("STAFF_LOGIN_PASSWORD must be configured in production")


@lru_cache
def get_settings() -> Settings:
    return Settings()
