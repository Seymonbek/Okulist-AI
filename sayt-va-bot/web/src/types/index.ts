export type LangCode = 'uz-latn' | 'uz-cyrl' | 'ru'
export type EyeCode = 'OD' | 'OS'
export type Direction = 'up' | 'down' | 'right' | 'left'
export type LetterAlphabet = 'sivtsev' | 'latin'
export type SivtsevLetter = 'Ш' | 'Б' | 'М' | 'Н' | 'К' | 'Ы'
export type OptotypeLetter = 'A' | 'O' | 'U' | 'K' | 'L' | 'T' | 'Z' | 'R' | 'N' | 'D' | SivtsevLetter
export type TestMode = 'letters' | 'e_chart'
export type ScreeningSuite = 'quick' | 'full'
export type VocabType = 'letters' | 'sivtsev' | 'directions' | 'digits'
export type Severity = 'green' | 'yellow' | 'red' | 'emergency'
/** Sessiya yakuniy holati: server «invalid» (nazorat plastinasi) va «incomplete» ham qaytaradi. */
export type Overall = Severity | 'invalid' | 'incomplete'

export type SessionKind = 'letters' | 'e_chart' | 'color' | 'combined' | 'full'

export interface User {
  id: string
  telegram_id: number | null
  telegram_username?: string | null
  phone?: string | null
  phone_verified?: boolean
  email?: string | null
  email_verified?: boolean
  has_password?: boolean
  telegram_linked?: boolean
  role?: string
  partner_id?: string | null
  lang: LangCode
  consent_at: string | null
  voice_train_consent: boolean
  large_font: boolean
}

export interface LocationItem {
  id: string
  parent_id: string | null
  level: 'region' | 'district' | 'mahalla'
  code: string
  name_uz: string
  name_ru: string
  is_active: boolean
}

export interface ConsentItem {
  id: string
  profile_id: string
  consent_type: 'screening' | 'doctor_access' | 'external_ai' | 'guardian'
  version: string
  scope: string | null
  granted_at: string
  revoked_at: string | null
}

export type ExerciseCode = '20_20_20' | 'palming' | 'figure8' | 'near_far' | 'blink_reset' | 'typing'

export interface ExerciseLog {
  id: string
  profile_id: string
  exercise_code: ExerciseCode
  duration_seconds: number
  cycles_completed: number
  completed_at: string
}

export interface ExerciseSummary {
  today_count: number
  total_count: number
  total_minutes: number
  streak_days: number
  recent_logs: ExerciseLog[]
}

export interface MeOverview {
  user: User
  profiles: Profile[]
  sessions_count: number
  exercises_today: number
  exercises_total: number
  exercise_minutes_total: number
  streak_days: number
}

export interface Profile {
  id: string
  display_name: string | null
  birth_year: number | null
  uses_glasses: boolean | null
    gender?: 'female' | 'male' | 'undisclosed' | null
  region_id?: string | null
  district_id?: string | null
  mahalla_id?: string | null
  location_label?: string | null
  is_minor?: boolean
  guardian_name?: string | null
  created_at: string
}

export interface Session {
  id: string
  profile_id: string
  org_id: string | null
  started_at: string
  finished_at: string | null
  distance_mm: number | null
  px_per_mm: number | null
  input_mode: string
  overall: Severity | null
}

export interface EyeMetric {
  logmar: number
  decimal: number
  snellen: string
  severity: Severity
}

export interface AdviceCard {
  id: string
  severity: Severity
  what_detected: string
  what_it_could_mean: string
  actions: string[]
  timeframe: string
  specialist: string
}

export interface SessionEvaluation {
  session_id: string
  overall: Overall
  disclaimer: string
  summary_text: string
  ai_explanation?: string
  ai_source?: string
  doctor_review_required: boolean
  eye_metrics: Record<string, EyeMetric>
  cards: AdviceCard[]
  finished_at: string
}

export interface HistoryItem {
  id: string
  session_kind?: SessionKind
  status?: string
  rule_version?: string
  calibration_method?: string
  started_at: string
  finished_at: string | null
  overall: Severity | 'incomplete' | 'invalid' | null
  input_mode: string
  eye_metrics: Record<string, EyeMetric>
  color_summary?: { total?: number; errors?: number; controlPassed?: boolean } | null
  clinical_review?: {
    doctor_name: string
    review_status: string
    clinical_note: string
    updated_at: string
  } | null
}

export interface AiConversation {
  id: string
  profile_id: string
  purpose: string
  created_at: string
}

export interface AiMessage {
  id: string
  conversation_id: string
  role: 'user' | 'assistant' | 'system'
  body: string
  source_session_ids: string[]
  model_version: string
  safety_status: string
  created_at: string
}

export interface DoctorSummary {
  id: string
  user_id: string
  full_name: string
  specialty: string
  verification_status: string
  areas: string[]
}

export interface CareRelationship {
  id: string
  doctor_id: string
  doctor_name: string
  doctor_specialty: string
  profile_id: string
  status: string
  source: string
  created_at: string
  revoked_at: string | null
}

export interface DoctorPatientListItem {
  profile_id: string
  display_name: string
  location_label: string | null
  latest_session_id: string | null
  latest_overall: string | null
  latest_finished_at: string | null
  review_status: string | null
  tests_count: number
}

export interface DoctorPatientDetail {
  profile: Profile
  sessions: HistoryItem[]
  ai_draft_summary: string
}

export interface CareThread {
  id: string
  profile_id: string
  patient_name: string | null
  doctor_id: string
  doctor_name: string
  relationship_id: string
  status: string
  updated_at: string
}

export interface CareMessage {
  id: string
  thread_id: string
  sender_user_id: string
  sender_role: 'patient' | 'doctor'
  body: string
  ai_assisted: boolean
  read_at: string | null
  created_at: string
}

export interface AccessAuditItem {
  id: string
  actor_user_id: string | null
  actor_role: string
  action: string
  reason: string
  outcome: string
  created_at: string
}

export interface RowTrialRecord {
  logmar: number
  trials: {
    expected: string
    answer: string
    correct: boolean
    timedOut: boolean
    viaVoice?: boolean
  }[]
  correctCount: number
  passed: boolean
  skippedTooSmall?: boolean
}

export interface EyeTestResultPayload {
  eye: EyeCode
  mode: TestMode
  distance_mm: number
  px_per_mm: number
  best_logmar: number
  decimal: number
  snellen: string
  rows: RowTrialRecord[]
  /** Kamera ko'zni aniqlay olmagani uchun test ko'z nazoratisiz davom ettirilgan */
  eye_guard_bypassed?: boolean
}

export interface SttResponse {
  label: string | null
  confidence: number
  raw_transcript: string
  engine: string
  latency_ms: number
}

export interface Partner {
  id: string
  name: string
  kind: string
  region: string
  address: string
  phone: string | null
  working_hours: string | null
  price_tier: string | null
  is_paid_partner: boolean
}

export interface Referral {
  id: string
  session_id: string
  partner_id: string
  partner_name: string
  status: 'sent' | 'seen' | 'attended' | 'no_show' | 'cancelled'
  confirm_code: string
  patient_name: string | null
  contact_phone: string | null
  overall: Severity | null
  created_at: string
  attended_at: string | null
}

export interface Organization {
  id: string
  name: string
  type: 'school' | 'mahalla' | 'policlinic' | 'company'
  region: string
  invite_code: string
  created_at: string
}

export interface OrgAnalytics {
  org_id: string
  org_name: string
  total_tests: number
  privacy_locked: boolean
  privacy_min_group: number
  green_count: number
  yellow_count: number
  red_count: number
  emergency_count: number
  referred_count: number
  attended_count: number
  attendance_rate: number
}

export interface FunnelAnalytics {
  total_sessions: number
  completed_sessions: number
  completion_rate: number
  voice_trials_count: number
  voice_fallback_rate: number
  referrals_sent: number
  referrals_attended: number
  referral_attendance_rate: number
}

export interface DemoSeedResult {
  session_id: string
  org_id: string
  confirm_code: string
  evaluation: SessionEvaluation
}
