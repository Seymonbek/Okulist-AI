import type {
  AccessAuditItem,
  AiConversation,
  AiMessage,
  CareMessage,
  CareRelationship,
  CareThread,
  ConsentItem,
  DemoSeedResult,
  DoctorPatientDetail,
  DoctorPatientListItem,
  DoctorSummary,
  ExerciseCode,
  ExerciseSummary,
  EyeTestResultPayload,
  FunnelAnalytics,
  HistoryItem,
  LangCode,
  LocationItem,
  MeOverview,
  OrgAnalytics,
  Organization,
  Partner,
  Profile,
  Referral,
  Session,
  SessionEvaluation,
  SessionKind,
  SttResponse,
  User,
  VocabType,
} from '../types'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''
const CLIENT_KEY_STORAGE = 'okulist_ai_client_key'
const TOKEN_STORAGE = 'okulist_ai_jwt'

let authToken: string | null =
  typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE) : null

export function setAuthToken(token: string | null): void {
  authToken = token
  if (typeof window !== 'undefined') {
    if (token) window.localStorage.setItem(TOKEN_STORAGE, token)
    else window.localStorage.removeItem(TOKEN_STORAGE)
  }
}

export function hasAuthToken(): boolean {
  return Boolean(authToken)
}

export function getOrCreateBrowserClientKey(): string {
  if (typeof window === 'undefined') return 'ssr-client'
  let existing = window.localStorage.getItem(CLIENT_KEY_STORAGE)
  if (!existing) {
    existing =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    window.localStorage.setItem(CLIENT_KEY_STORAGE, existing)
  }
  return existing
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`)
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  if (!res.ok) {
    const text = await res.text()
    let message = text
    try {
      const parsed = JSON.parse(text) as { detail?: string }
      if (typeof parsed?.detail === 'string' && parsed.detail) {
        message = parsed.detail
      }
    } catch {
      // plain text response
    }
    throw new Error(message || `HTTP ${res.status}`)
  }
  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

export async function authenticateTelegram(
  initData: string,
  lang: LangCode,
): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const clientKey = !initData.trim() ? getOrCreateBrowserClientKey() : undefined
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/telegram', {
    method: 'POST',
    body: JSON.stringify({ init_data: initData, lang, client_key: clientKey }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function requestOtp(phone: string): Promise<{
  status: string
  expires_in_seconds: number
  delivery_channel: string
  dev_preview_code?: string | null
}> {
  return request('/api/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
}

export async function verifyOtp(body: {
  phone: string
  code: string
  full_name?: string
  birth_year?: number
  password?: string
  lang: LangCode
}): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ ...body, consent_accepted: true }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function requestEmailOtp(
  email: string,
  lang: LangCode,
): Promise<{
  status: string
  expires_in_seconds: number
  delivery_channel: string
  dev_preview_code?: string | null
}> {
  return request('/api/auth/email-otp/request', {
    method: 'POST',
    body: JSON.stringify({ email, lang }),
  })
}

export async function verifyEmailOtp(body: {
  email: string
  code: string
  full_name?: string
  birth_year?: number
  password?: string
  lang: LangCode
}): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/email-otp/verify', {
    method: 'POST',
    body: JSON.stringify({ ...body, consent_accepted: true }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function passwordLogin(
  identifier: string,
  password: string,
  lang: LangCode,
): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/password-login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password, lang }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function changePassword(
  currentPassword: string | undefined,
  newPassword: string,
): Promise<{ status: string; has_password: boolean }> {
  return request('/api/auth/password/change', {
    method: 'POST',
    body: JSON.stringify({
      current_password: currentPassword || undefined,
      new_password: newPassword,
    }),
  })
}

export async function resetPasswordWithOtp(
  email: string,
  code: string,
  newPassword: string,
  lang: LangCode,
): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/password/reset', {
    method: 'POST',
    body: JSON.stringify({ email, code, new_password: newPassword, lang }),
  })
  setAuthToken(data.access_token)
  return data
}

export function logoutSession(): void {
  setAuthToken(null)
}

export async function loginByLinkCode(
  code: string,
  lang: LangCode,
  mergeCurrent = true,
): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/link-code', {
    method: 'POST',
    body: JSON.stringify({ code, lang, merge_current: mergeCurrent }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function getMeOverview(): Promise<MeOverview> {
  return request<MeOverview>('/api/me/overview')
}

export async function completeEyeExercise(body: {
  profile_id: string
  exercise_code: ExerciseCode
  duration_seconds: number
  cycles_completed?: number
  discomfort_reported?: boolean
}): Promise<ExerciseSummary> {
  return request<ExerciseSummary>('/api/exercises/complete', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function getEyeExercises(profileId: string): Promise<ExerciseSummary> {
  return request<ExerciseSummary>(`/api/exercises/${profileId}`)
}

export async function updateMe(patch: {
  lang?: LangCode
  large_font?: boolean
  consent_accepted?: boolean
  voice_train_consent?: boolean
}): Promise<User> {
  return request<User>('/api/me', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export async function deleteMe(): Promise<void> {
  await request<void>('/api/me', { method: 'DELETE' })
  setAuthToken(null)
}

export async function listProfiles(): Promise<Profile[]> {
  return request<Profile[]>('/api/profiles')
}

export async function createProfile(body: {
  display_name?: string
  birth_year?: number
  uses_glasses?: boolean
  gender?: 'female' | 'male' | 'undisclosed'
}): Promise<Profile> {
  return request<Profile>('/api/profiles', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function listLocations(
  level?: 'region' | 'district' | 'mahalla',
  parentId?: string,
): Promise<LocationItem[]> {
  const params = new URLSearchParams()
  if (level) params.set('level', level)
  if (parentId) params.set('parent_id', parentId)
  const qs = params.toString()
  return request<LocationItem[]>(`/api/locations${qs ? `?${qs}` : ''}`)
}

export async function listConsents(profileId: string): Promise<ConsentItem[]> {
  return request<ConsentItem[]>(`/api/consents/${profileId}`)
}

export async function grantConsent(
  profileId: string,
  consent_type: ConsentItem['consent_type'],
): Promise<ConsentItem> {
  return request<ConsentItem>(`/api/consents/${profileId}`, {
    method: 'POST',
    body: JSON.stringify({ consent_type, version: '1.0' }),
  })
}

export async function revokeConsent(
  profileId: string,
  consent_type: ConsentItem['consent_type'],
): Promise<void> {
  await request(`/api/consents/${profileId}/${consent_type}`, { method: 'DELETE' })
}

export async function exportMyData(): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>('/api/me/export')
}

export async function updateProfile(
  profileId: string,
  body: {
    display_name?: string
    birth_year?: number
    uses_glasses?: boolean
    gender?: 'female' | 'male' | 'undisclosed'
    region_id?: string | null
    district_id?: string | null
    mahalla_id?: string | null
    guardian_name?: string
    guardian_consent?: boolean
  },
): Promise<Profile> {
  return request<Profile>(`/api/profiles/${profileId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function createSession(body: {
  profile_id: string
  org_id?: string | null
  session_kind?: SessionKind
  calibration_method?: 'estimated' | 'card_manual'
  lighting_ok?: boolean
  distance_mm: number
  px_per_mm: number
  input_mode?: 'buttons' | 'voice' | 'mixed'
}): Promise<Session> {
  return request<Session>('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      input_mode: body.input_mode ?? 'voice',
      app_version: '0.3.0',
    }),
  })
}

export type SessionStep =
  | 'prep' | 'cover_left' | 'test_od' | 'cover_right' | 'test_os' | 'test_color'
  | 'test_astig' | 'test_amsler' | 'test_near' | 'results'

/** Bosqichni yozish: o'lchov uchun, xato bo'lsa jim o'tkazib yuboriladi (testni to'xtatmaydi). */
export function saveSessionProgress(sessionId: string, step: SessionStep): void {
  request(`/api/sessions/${sessionId}/progress`, {
    method: 'POST',
    body: JSON.stringify({ step }),
  }).catch(() => undefined)
}

export async function saveVAResult(
  sessionId: string,
  payload: EyeTestResultPayload,
): Promise<void> {
  await request(`/api/sessions/${sessionId}/results`, {
    method: 'POST',
    body: JSON.stringify({
      test_code: payload.mode === 'letters' ? 'va_letters' : 'va',
      eye: payload.eye,
      distance_mm: payload.distance_mm,
      payload,
      score: {
        logmar: payload.best_logmar,
        decimal: payload.decimal,
        snellen: payload.snellen,
      },
    }),
  })
}

export async function saveExtraResult(
  sessionId: string,
  testCode: 'color' | 'astig' | 'amsler' | 'near' | 'survey' | 'eye_photo',
  payload: Record<string, unknown>,
  score: Record<string, unknown> = {},
  distanceMm?: number,
): Promise<void> {
  await request(`/api/sessions/${sessionId}/results`, {
    method: 'POST',
    body: JSON.stringify({
      test_code: testCode,
      eye: 'OU',
      distance_mm: distanceMm,
      payload,
      score,
    }),
  })
}

export async function finishSession(
  sessionId: string,
  emergencyFlags: string[] = [],
): Promise<SessionEvaluation> {
  return request<SessionEvaluation>(`/api/sessions/${sessionId}/finish`, {
    method: 'POST',
    body: JSON.stringify({ emergency_flags: emergencyFlags }),
  })
}

export async function getHistory(profileId: string): Promise<HistoryItem[]> {
  return request<HistoryItem[]>(`/api/history/${profileId}`)
}

export async function sendSttCommand(
  audioBlob: Blob,
  vocab: VocabType,
  sessionId: string | null,
  expected?: string,
  allowCloudVoice = false,
): Promise<SttResponse> {
  const form = new FormData()
  form.append('audio', audioBlob, audioBlob.type === 'audio/wav' ? 'utterance.wav' : 'command.webm')
  form.append('vocab', vocab)
  if (allowCloudVoice && sessionId && (vocab === 'letters' || vocab === 'sivtsev')) {
    form.append('allow_cloud_voice', 'true')
  }
  if (sessionId) form.append('session_id', sessionId)
  if (expected) form.append('expected', expected)
  return request<SttResponse>('/api/stt/command', {
    method: 'POST',
    body: form,
  })
}

/** Admin paneli: tanlangan davrdagi barcha testlar Excel (.xlsx) faylda — sana va vaqti bilan (anonim). */
export async function downloadAdminSessionsXlsx(days: 7 | 30 | 90 | 365): Promise<void> {
  const headers = new Headers()
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`)
  const res = await fetch(`${API_BASE}/api/admin/sessions/export.xlsx?days=${days}`, { headers })
  if (!res.ok) throw new Error(res.status === 403 ? 'Faqat admin yuklab oladi' : `Excel yuklanmadi (${res.status})`)
  const blob = await res.blob()
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = match?.[1] ?? `okulist_testlar_${days}kun.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function downloadReportPdf(sessionId: string): Promise<void> {
  const headers = new Headers()
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`)
  const res = await fetch(`${API_BASE}/api/report/${sessionId}`, { headers })
  if (!res.ok) throw new Error(`PDF download failed (${res.status})`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `okulist_ai_hisobot_${sessionId.slice(0, 8)}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function sendReportToTelegram(sessionId: string): Promise<void> {
  await request<{ status: string }>(`/api/report/${sessionId}/send-telegram`, {
    method: 'POST',
  })
}

// --- M1, M2, M3, M6, M8 APIs ---

export async function listPartners(): Promise<Partner[]> {
  return request<Partner[]>('/api/partners')
}

export async function createReferral(body: {
  session_id: string
  partner_id: string
  consent_share: boolean
  patient_name?: string
  contact_phone?: string
}): Promise<Referral> {
  return request<Referral>('/api/referrals', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function listPartnerReferrals(): Promise<Referral[]> {
  return request<Referral[]>('/api/partner/referrals')
}

export async function confirmReferralByCode(
  confirm_code: string,
  status: 'seen' | 'attended' | 'no_show' = 'attended',
): Promise<Referral> {
  return request<Referral>('/api/referrals/confirm', {
    method: 'POST',
    body: JSON.stringify({ confirm_code, status }),
  })
}

export async function listOrgs(): Promise<Organization[]> {
  return request<Organization[]>('/api/orgs')
}

export async function createOrg(body: {
  name: string
  type: 'school' | 'mahalla' | 'policlinic' | 'company'
  region: string
}): Promise<Organization> {
  return request<Organization>('/api/orgs', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function getOrgAnalytics(orgId: string): Promise<OrgAnalytics> {
  return request<OrgAnalytics>(`/api/orgs/${orgId}/analytics`)
}

export async function downloadOrgCsv(orgId: string): Promise<void> {
  const headers = new Headers()
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`)
  const res = await fetch(`${API_BASE}/api/orgs/${orgId}/export.csv`, { headers })
  if (!res.ok) throw new Error(`CSV download failed (${res.status})`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `org_${orgId.slice(0, 8)}_hisobot.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function getFunnelAnalytics(): Promise<FunnelAnalytics> {
  return request<FunnelAnalytics>('/api/analytics/funnel')
}

export async function runJudgeDemoSeed(): Promise<DemoSeedResult> {
  return request<DemoSeedResult>('/api/demo/seed', { method: 'POST' })
}

// --- Faza 5-8: Patient AI Chat, Verified Doctors, Clinical Review, Care Chat ---

export async function listAiChats(profileId: string): Promise<AiConversation[]> {
  return request<AiConversation[]>(`/api/me/ai-chat?profile_id=${encodeURIComponent(profileId)}`)
}

export async function createAiChat(profile_id: string): Promise<AiConversation> {
  return request<AiConversation>('/api/me/ai-chat', {
    method: 'POST',
    body: JSON.stringify({ profile_id }),
  })
}

export async function getAiMessages(convId: string): Promise<AiMessage[]> {
  return request<AiMessage[]>(`/api/me/ai-chat/${convId}/messages`)
}

export async function sendAiMessage(convId: string, message: string): Promise<AiMessage> {
  return request<AiMessage>(`/api/me/ai-chat/${convId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  })
}

export async function listAvailableDoctors(regionId?: string): Promise<DoctorSummary[]> {
  const qs = regionId ? `?region_id=${encodeURIComponent(regionId)}` : ''
  return request<DoctorSummary[]>(`/api/doctors/available${qs}`)
}

export async function requestDoctorCare(
  profile_id: string,
  doctor_id: string,
): Promise<CareRelationship> {
  return request<CareRelationship>('/api/care/request', {
    method: 'POST',
    body: JSON.stringify({ profile_id, doctor_id, source: 'patient_request' }),
  })
}

export async function listCareRelationships(profileId: string): Promise<CareRelationship[]> {
  return request<CareRelationship[]>(`/api/care/relationships/${profileId}`)
}

export async function revokeCareRelationship(relationshipId: string): Promise<void> {
  await request(`/api/care/relationships/${relationshipId}`, { method: 'DELETE' })
}

export async function listAccessAudit(profileId: string): Promise<AccessAuditItem[]> {
  return request<AccessAuditItem[]>(`/api/me/access-audit/${profileId}`)
}

export async function getDoctorMe(): Promise<DoctorSummary> {
  return request<DoctorSummary>('/api/doctor/me')
}

export async function getDoctorAreaStats(): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>('/api/doctor/area-stats')
}

export async function listDoctorPatients(): Promise<DoctorPatientListItem[]> {
  return request<DoctorPatientListItem[]>('/api/doctor/patients')
}

export async function getDoctorPatientDetail(profileId: string): Promise<DoctorPatientDetail> {
  return request<DoctorPatientDetail>(`/api/doctor/patients/${profileId}`)
}

export async function upsertClinicalReview(
  sessionId: string,
  body: {
    review_status: 'reviewed' | 'retest_requested' | 'appointment_recommended' | 'closed'
    clinical_note: string
    approved_for_patient: boolean
  },
): Promise<Record<string, unknown>> {
  return request(`/api/doctor/sessions/${sessionId}/review`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function listCareThreads(): Promise<CareThread[]> {
  return request<CareThread[]>('/api/care/threads')
}

export async function listCareMessages(threadId: string): Promise<CareMessage[]> {
  return request<CareMessage[]>(`/api/care/threads/${threadId}/messages`)
}

export async function sendCareMessage(
  threadId: string,
  body: string,
  ai_assisted = false,
): Promise<CareMessage> {
  return request<CareMessage>(`/api/care/threads/${threadId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body, ai_assisted }),
  })
}

export interface AdminOverview {
  period_days: number
  timezone: string
  generated_at: string
  total_users: number
  total_profiles: number
  total_completed_sessions: number
  kiosk_sessions: number
  today_sessions: number
  awaiting_review: number
  period_sessions: number
  new_users_period: number
  screened_profiles_period: number
  started_sessions_period: number
  completion_rate: number
  breakdown: { green: number; yellow: number; red: number; emergency: number; unknown: number }
  sources: { kiosk: number; web_miniapp: number }
  gender: { female: number; male: number; undisclosed: number }
  age: { under_18: number; '18_39': number; '40_59': number; '60_plus': number; unknown: number }
  daily: Array<{ date: string; users: number; screenings: number }>
  kiosk_devices: Array<{
    id: string
    device_code: string
    display_name: string
    location_label: string | null
    status: string
    last_seen_at: string | null
    app_version: string | null
  }>
  recent_sessions: Array<{
    session_id: string
    display_name: string
    source: 'kiosk' | 'web_miniapp'
    overall: string | null
    finished_at: string | null
  }>
}

export async function staffLogin(
  username: string,
  password: string,
): Promise<{
  access_token: string
  user: User
  default_profile_id: string
}> {
  const data = await request<{
    access_token: string
    user: User
    default_profile_id: string
  }>('/api/auth/staff-login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  setAuthToken(data.access_token)
  return data
}

export async function getAdminOverview(days = 30): Promise<AdminOverview> {
  return request<AdminOverview>(`/api/admin/overview?days=${days}`)
}

export type AdminAssistantTopic = 'overview' | 'trend' | 'risk' | 'demographics' | 'devices'

export async function askAdminAssistant(topic: AdminAssistantTopic, days: number): Promise<{ answer: string; source: 'ai_aggregate' | 'local_aggregate' }> {
  return request('/api/admin/assistant', {
    method: 'POST',
    body: JSON.stringify({ topic, days }),
  })
}

export async function getEyeScanStatus(): Promise<{ ai_available: boolean }> {
  return request<{ ai_available: boolean }>('/api/eye-scan/status')
}

/** Ko'z rasmi bo'yicha AI ikkinchi fikri. Rasmlar serverda saqlanmaydi. */
export async function analyzeEyesWithAi(body: {
  od_image: string
  os_image: string
  metrics: Record<string, number | string>
  consent: true
}): Promise<import('./eyeAiMerge').EyeAiResult> {
  return request('/api/eye-scan/ai', { method: 'POST', body: JSON.stringify(body) })
}

export type ValidationKind = 'voice_letter' | 'eye_cover' | 'eye_scan'

/** Aniqlikni o'lchash sinovi natijalari (ishtirokchi anonim: P01, P02 …). */
export async function postValidationRecords(
  participant: string,
  items: { kind: ValidationKind; payload: Record<string, unknown> }[],
): Promise<{ saved: number }> {
  return request('/api/validation/records', { method: 'POST', body: JSON.stringify({ participant, items }) })
}

export interface ValidationRate {
  correct: number
  n: number
  pct: number | null
  ci95: [number, number] | null
}

export interface ValidationStats {
  voice_letter: { overall: ValidationRate; participants: number; no_answer: number; per_letter: Record<string, ValidationRate>; top_confusions: { pair: string; count: number }[] }
  eye_cover: { overall: ValidationRate; participants: number; per_state: Record<'left' | 'right' | 'none', ValidationRate>; false_cover: ValidationRate; wrong_side: ValidationRate }
  eye_scan: {
    participants: number
    n_scans: number
    phone: { sensitivity: ValidationRate; specificity: ValidationRate; accuracy: ValidationRate }
    ai: { sensitivity: ValidationRate; specificity: ValidationRate; accuracy: ValidationRate }
    signs: Record<string, Record<'phone' | 'ai', { sensitivity: ValidationRate; specificity: ValidationRate; accuracy: ValidationRate }>>
  }
}

export async function getValidationStats(): Promise<ValidationStats> {
  return request<ValidationStats>('/api/validation/stats')
}

export async function deleteValidationParticipant(participant: string): Promise<{ deleted: number }> {
  return request(`/api/validation/participant/${encodeURIComponent(participant)}`, { method: 'DELETE' })
}
