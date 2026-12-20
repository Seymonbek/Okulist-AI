"""Pydantic request and response schemas covering Faza 0-8 (see docs/RELEASE_GATE_AUDIT.md)."""

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


LangCode = Literal["uz-latn", "uz-cyrl", "ru"]
EyeCode = Literal["OD", "OS", "OU"]
InputMode = Literal["voice", "buttons", "mixed"]
SessionKind = Literal["letters", "e_chart", "color", "combined", "full"]
CalibrationMethod = Literal["estimated", "card_manual"]
ConsentType = Literal["screening", "doctor_access", "external_ai", "guardian"]
UserRole = Literal["patient", "partner_operator", "doctor", "clinic_admin", "platform_admin"]
ExerciseCode = Literal["20_20_20", "palming", "figure8", "near_far", "blink_reset", "typing"]


class AuthTelegramRequest(BaseModel):
    init_data: str = Field(default="", description="Raw Telegram WebApp.initData string")
    lang: LangCode = "uz-latn"
    client_key: str | None = Field(
        default=None, max_length=64, description="Dev-only per-browser key when ALLOW_DEV_AUTH=true"
    )
    dev_telegram_id: int | None = Field(
        default=None, description="Only accepted when ALLOW_DEV_AUTH=true and init_data is empty"
    )


class OtpRequest(BaseModel):
    phone: str = Field(min_length=7, max_length=32)


class OtpRequestResponse(BaseModel):
    status: str
    expires_in_seconds: int
    delivery_channel: str
    dev_preview_code: str | None = None


class OtpVerifyRequest(BaseModel):
    phone: str = Field(min_length=7, max_length=32)
    code: str = Field(min_length=4, max_length=12)
    full_name: str | None = Field(default=None, min_length=2, max_length=64)
    birth_year: int | None = Field(default=None, ge=1910, le=2028)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    lang: LangCode = "uz-latn"
    consent_accepted: bool = True


class EmailOtpRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    lang: LangCode = "uz-latn"


class EmailOtpVerifyRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    code: str = Field(min_length=4, max_length=12)
    full_name: str | None = Field(default=None, min_length=2, max_length=64)
    birth_year: int | None = Field(default=None, ge=1910, le=2028)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    lang: LangCode = "uz-latn"
    consent_accepted: bool = True


class PasswordLoginRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=128)
    lang: LangCode = "uz-latn"


class PasswordChangeRequest(BaseModel):
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class PasswordResetRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    code: str = Field(min_length=4, max_length=12)
    new_password: str = Field(min_length=6, max_length=128)
    lang: LangCode = "uz-latn"


class LinkCodeLoginRequest(BaseModel):
    code: str = Field(min_length=4, max_length=16)
    lang: LangCode = "uz-latn"
    merge_current: bool = True


class UserOut(BaseModel):
    id: str
    telegram_id: int | None = None
    telegram_username: str | None = None
    phone: str | None = None
    phone_verified: bool = False
    email: str | None = None
    email_verified: bool = False
    has_password: bool = False
    telegram_linked: bool = False
    role: str = "patient"
    partner_id: str | None = None
    lang: str
    consent_at: datetime | None
    voice_train_consent: bool
    large_font: bool


class AuthTelegramResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    default_profile_id: str


class UpdateMeRequest(BaseModel):
    lang: LangCode | None = None
    large_font: bool | None = None
    consent_accepted: bool | None = None
    voice_train_consent: bool | None = None


class LocationOut(BaseModel):
    id: str
    parent_id: str | None
    level: str
    code: str
    name_uz: str
    name_ru: str
    is_active: bool


class ProfileCreateRequest(BaseModel):
    display_name: str | None = Field(default=None, max_length=64)
    birth_year: int | None = Field(default=None, ge=1910, le=2028)
    uses_glasses: bool | None = None
    gender: Literal["female", "male", "undisclosed"] | None = None
    region_id: str | None = None
    district_id: str | None = None
    mahalla_id: str | None = None
    guardian_name: str | None = Field(default=None, max_length=128)
    guardian_consent: bool | None = None


class ProfileOut(BaseModel):
    id: str
    display_name: str | None
    birth_year: int | None
    uses_glasses: bool | None
    gender: Literal["female", "male", "undisclosed"] | None = None
    region_id: str | None = None
    district_id: str | None = None
    mahalla_id: str | None = None
    location_label: str | None = None
    is_minor: bool = False
    guardian_name: str | None = None
    created_at: datetime


class ConsentGrantRequest(BaseModel):
    consent_type: ConsentType
    version: str = "1.0"
    scope: str | None = None


class ConsentOut(BaseModel):
    id: str
    profile_id: str
    consent_type: str
    version: str
    scope: str | None
    granted_at: datetime
    revoked_at: datetime | None


class MeOverviewOut(BaseModel):
    user: UserOut
    profiles: list[ProfileOut]
    sessions_count: int
    exercises_today: int
    exercises_total: int
    exercise_minutes_total: int
    streak_days: int


class SessionCreateRequest(BaseModel):
    profile_id: str
    client_source: Literal["web", "miniapp"] | None = None
    org_id: str | None = None
    session_kind: SessionKind = "combined"
    calibration_method: CalibrationMethod = "estimated"
    lighting_ok: bool | None = None
    distance_mm: int = Field(default=1000, ge=250, le=4000)
    px_per_mm: float = Field(gt=0.5, le=40.0)
    input_mode: InputMode = "voice"
    app_version: str | None = "0.3.0"


class SessionOut(BaseModel):
    id: str
    profile_id: str
    org_id: str | None
    session_kind: str = "combined"
    status: str = "in_progress"
    rule_version: str = "1.2.0"
    clinical_review_status: str = "clinical_review_required"
    calibration_method: str = "estimated"
    lighting_ok: bool | None = None
    started_at: datetime
    finished_at: datetime | None
    distance_mm: int | None
    px_per_mm: float | None
    input_mode: str
    overall: str | None


SessionStep = Literal[
    "prep", "cover_left", "test_od", "cover_right", "test_os", "test_color",
    "test_astig", "test_amsler", "test_near", "results",
]


class SessionProgressRequest(BaseModel):
    step: SessionStep


class TestResultCreateRequest(BaseModel):
    test_code: Literal["va", "va_letters", "color", "astig", "amsler", "near", "survey", "eye_photo"]
    eye: EyeCode
    distance_mm: int | None = Field(default=None, ge=200, le=4000)
    payload: dict[str, Any]
    score: dict[str, Any] | None = None


class TestResultOut(BaseModel):
    id: str
    session_id: str
    test_code: str
    eye: str
    distance_mm: int | None
    payload: dict[str, Any]
    score: dict[str, Any] | None
    severity: str | None
    created_at: datetime


class FinishSessionRequest(BaseModel):
    emergency_flags: list[str] = Field(default_factory=list)


class AdviceCardOut(BaseModel):
    id: str
    severity: str
    what_detected: str
    what_it_could_mean: str
    actions: list[str]
    timeframe: str
    specialist: str


class SessionEvaluationOut(BaseModel):
    session_id: str
    session_kind: str = "combined"
    status: str = "completed"
    rule_version: str = "1.2.0"
    clinical_review_status: str = "clinical_review_required"
    overall: str
    disclaimer: str
    summary_text: str
    ai_explanation: str = ""
    ai_source: str = "rule_interpreter"
    doctor_review_required: bool
    eye_metrics: dict[str, Any]
    cards: list[AdviceCardOut]
    finished_at: datetime


class HistorySessionItem(BaseModel):
    id: str
    session_kind: str = "combined"
    status: str = "completed"
    rule_version: str = "1.2.0"
    calibration_method: str = "estimated"
    started_at: datetime
    finished_at: datetime | None
    overall: str | None
    input_mode: str
    eye_metrics: dict[str, Any]
    color_summary: dict[str, Any] | None = None
    clinical_review: dict[str, Any] | None = None


class SttCommandResponse(BaseModel):
    label: str | None
    confidence: float
    raw_transcript: str
    engine: str
    latency_ms: int


# --- M1, M2, M3, M6, M8 Schemas ---

class PartnerOut(BaseModel):
    id: str
    name: str
    kind: str
    region: str
    address: str
    phone: str | None
    working_hours: str | None
    price_tier: str | None
    is_paid_partner: bool


class ReferralCreateRequest(BaseModel):
    session_id: str
    partner_id: str
    consent_share: bool
    patient_name: str | None = Field(default=None, max_length=64)
    contact_phone: str | None = Field(default=None, max_length=32)


class ReferralOut(BaseModel):
    id: str
    session_id: str
    partner_id: str
    partner_name: str
    status: str
    confirm_code: str
    patient_name: str | None
    contact_phone: str | None
    overall: str | None
    created_at: datetime
    attended_at: datetime | None


class ReferralConfirmByCodeRequest(BaseModel):
    confirm_code: str = Field(min_length=4, max_length=24)
    status: Literal["seen", "attended", "no_show"] = "attended"


class OrganizationCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=96)
    type: Literal["school", "mahalla", "policlinic", "company"]
    region: str = Field(min_length=2, max_length=64)


class OrganizationOut(BaseModel):
    id: str
    name: str
    type: str
    region: str
    invite_code: str
    created_at: datetime


class OrgAnalyticsOut(BaseModel):
    org_id: str
    org_name: str
    total_tests: int
    privacy_locked: bool
    privacy_min_group: int = 10
    green_count: int = 0
    yellow_count: int = 0
    red_count: int = 0
    emergency_count: int = 0
    referred_count: int = 0
    attended_count: int = 0
    attendance_rate: float = 0.0


class FunnelAnalyticsOut(BaseModel):
    total_sessions: int
    completed_sessions: int
    completion_rate: float
    voice_trials_count: int
    voice_fallback_rate: float
    referrals_sent: int
    referrals_attended: int
    referral_attendance_rate: float
    # Tugallanmagan sessiyalar qaysi bosqichda to'xtagan: {"cover_left": 4, ...}
    drop_off_by_step: dict[str, int] = {}


class DemoSeedOut(BaseModel):
    session_id: str
    org_id: str
    confirm_code: str
    evaluation: SessionEvaluationOut


# --- Faza 3 Exercises ---

class ExerciseCatalogOut(BaseModel):
    code: str
    version: str
    clinical_status: str
    title_uz: str
    title_ru: str
    benefit_uz: str
    benefit_ru: str
    duration_seconds: int
    steps_uz: list[str]
    steps_ru: list[str]


class ExerciseCompleteRequest(BaseModel):
    profile_id: str
    exercise_code: ExerciseCode
    duration_seconds: int = Field(ge=5, le=1800)
    cycles_completed: int = Field(default=1, ge=1, le=50)
    discomfort_reported: bool = False


class ExerciseLogOut(BaseModel):
    id: str
    profile_id: str
    exercise_code: str
    exercise_version: str = "1.0"
    duration_seconds: int
    cycles_completed: int
    discomfort_reported: bool = False
    completed_at: datetime


class ExerciseSummaryOut(BaseModel):
    today_count: int
    total_count: int
    total_minutes: int
    streak_days: int
    recent_logs: list[ExerciseLogOut]


# --- Faza 5 Patient AI Chat ---

class AiChatCreateRequest(BaseModel):
    profile_id: str


class AiChatMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)


class AiMessageOut(BaseModel):
    id: str
    conversation_id: str
    role: str
    body: str
    source_session_ids: list[str]
    model_version: str
    safety_status: str
    created_at: datetime


class AiConversationOut(BaseModel):
    id: str
    profile_id: str
    purpose: str
    created_at: datetime


# --- Faza 6, 7, 8 Doctor Portal & Patient-Doctor Chat ---

class DoctorVerifyRequest(BaseModel):
    user_id: str
    full_name: str = Field(min_length=2, max_length=128)
    specialty: str = "Oftalmolog"
    license_reference: str = Field(min_length=3, max_length=64)
    verification_status: Literal["pending", "verified", "suspended"] = "verified"
    organization_id: str | None = None


class DoctorAreaAssignRequest(BaseModel):
    region_id: str
    district_id: str | None = None
    mahalla_id: str | None = None


class DoctorSummaryOut(BaseModel):
    id: str
    user_id: str
    full_name: str
    specialty: str
    verification_status: str
    areas: list[str] = []


class CareRequestCreate(BaseModel):
    profile_id: str
    doctor_id: str
    source: Literal["patient_request", "org_referral"] = "patient_request"


class CareRelationshipOut(BaseModel):
    id: str
    doctor_id: str
    doctor_name: str
    doctor_specialty: str
    profile_id: str
    status: str
    source: str
    created_at: datetime
    revoked_at: datetime | None


class DoctorPatientListItem(BaseModel):
    profile_id: str
    display_name: str
    location_label: str | None
    latest_session_id: str | None
    latest_overall: str | None
    latest_finished_at: datetime | None
    review_status: str | None = None
    tests_count: int = 0


class DoctorPatientDetailOut(BaseModel):
    profile: ProfileOut
    sessions: list[HistorySessionItem]
    ai_draft_summary: str


class ClinicalReviewUpsertRequest(BaseModel):
    review_status: Literal["reviewed", "retest_requested", "appointment_recommended", "closed"]
    clinical_note: str = Field(min_length=1, max_length=3000)
    approved_for_patient: bool = True


class ClinicalReviewOut(BaseModel):
    id: str
    session_id: str
    doctor_id: str
    doctor_name: str
    review_status: str
    clinical_note: str
    ai_draft_summary: str | None
    approved_for_patient: bool
    updated_at: datetime


class CareThreadCreateRequest(BaseModel):
    profile_id: str
    doctor_id: str


class CareThreadOut(BaseModel):
    id: str
    profile_id: str
    patient_name: str | None = None
    doctor_id: str
    doctor_name: str
    relationship_id: str
    status: str
    updated_at: datetime


class CareMessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=2000)
    ai_assisted: bool = False


class CareMessageOut(BaseModel):
    id: str
    thread_id: str
    sender_user_id: str
    sender_role: str
    body: str
    ai_assisted: bool
    read_at: datetime | None
    created_at: datetime


class AccessAuditOut(BaseModel):
    id: str
    actor_user_id: str | None
    actor_role: str
    action: str
    reason: str
    outcome: str
    created_at: datetime
