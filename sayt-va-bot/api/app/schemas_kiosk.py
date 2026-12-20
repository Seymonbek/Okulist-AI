"""Pydantic schemas for Hospital iPad Kiosk device endpoints."""

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field

from app.schemas import CalibrationMethod, EyeCode, InputMode, LangCode, SessionKind, TestResultOut


class KioskDeviceRegisterRequest(BaseModel):
    device_code: str = Field(min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")
    clinic_name: str = Field(min_length=2, max_length=160)
    api_key: str | None = Field(default=None, min_length=8, max_length=128)
    admin_pin: str = Field(default="2026", min_length=4, max_length=16)
    default_lang: LangCode = "uz-latn"
    px_per_mm: float = Field(default=5.20, ge=1.0, le=30.0)
    distance_mm: int = Field(default=1500, ge=300, le=3000)


class KioskDeviceRegisterResponse(BaseModel):
    id: str
    device_code: str
    clinic_name: str
    api_key: str
    px_per_mm: float
    distance_mm: int
    default_lang: LangCode


class KioskBootstrapResponse(BaseModel):
    device_id: str
    device_code: str
    clinic_name: str
    px_per_mm: float
    distance_mm: int
    default_lang: LangCode
    today_count: int
    bot_username: str
    api_version: str


class KioskAdminVerifyResponse(BaseModel):
    ok: bool
    device_code: str
    clinic_name: str
    today_count: int
    total_count: int


class KioskCalibrationUpdateRequest(BaseModel):
    px_per_mm: float | None = Field(default=None, ge=1.0, le=30.0)
    distance_mm: int | None = Field(default=None, ge=300, le=3000)
    clinic_name: str | None = Field(default=None, min_length=2, max_length=160)
    default_lang: LangCode | None = None


class KioskSessionCreateRequest(BaseModel):
    patient_name: str | None = Field(default=None, max_length=80)
    uses_glasses: bool | None = None
    lang: LangCode = "uz-latn"
    session_kind: SessionKind = "combined"
    calibration_method: CalibrationMethod = "card_manual"
    lighting_ok: bool | None = True
    distance_mm: int | None = Field(default=None, ge=300, le=3000)
    px_per_mm: float | None = Field(default=None, ge=1.0, le=30.0)
    input_mode: InputMode = "mixed"
    app_version: str | None = Field(default="kiosk-1.0.0", max_length=32)


class KioskSessionCreateResponse(BaseModel):
    session_id: str
    device_code: str
    clinic_name: str
    distance_mm: int
    px_per_mm: float
    started_at: datetime


class KioskTestResultSaveRequest(BaseModel):
    test_code: str = Field(max_length=32)
    eye: EyeCode = "OU"
    distance_mm: int | None = Field(default=None, ge=300, le=3000)
    payload: dict[str, Any]
    score: dict[str, Any] | None = None


class KioskTestResultOut(TestResultOut):
    pass


class KioskFinishRequest(BaseModel):
    lang: LangCode = "uz-latn"
    emergency_flags: list[str] = Field(default_factory=list)
    letters_incomplete: bool = False


class KioskClaimInfo(BaseModel):
    token: str
    short_code: str
    pin: str
    qr_url: str
    bot_username: str
    expires_at: datetime


class KioskFinishResponse(BaseModel):
    session_id: str
    clinic_name: str
    overall: str
    status: str
    disclaimer: str
    summary_text: str
    ai_explanation: str = ""
    ai_source: str = "local"
    doctor_review_required: bool
    eye_metrics: dict[str, Any]
    cards: list[dict[str, Any]]
    finished_at: datetime
    claim: KioskClaimInfo


class KioskClaimStatusResponse(BaseModel):
    token: str
    short_code: str
    claimed: bool
    delivered: bool
    claimed_at: datetime | None = None
    expires_at: datetime
