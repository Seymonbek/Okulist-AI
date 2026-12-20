import type {
  EyeCode,
  KioskBootstrapConfig,
  KioskCredentials,
  KioskFinishResponse,
  LangCode,
} from '../types'

const STORAGE_CREDS_KEY = 'okulist_kiosk_creds_v1'

function normalizeApiBaseUrl(value: string): string {
  const url = value.trim().replace(/\/+$/, '')
  // Old kiosk deployments saved the temporary Server 1 hostname locally.
  // Requests now use the kiosk's own /api reverse proxy.
  if (/^https?:\/\/3-26-70-60\.sslip\.io$/i.test(url)) return ''
  return url
}

export function getKioskCredentials(): KioskCredentials {
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const fallback: KioskCredentials = {
    apiBaseUrl: isLocal ? normalizeApiBaseUrl((import.meta.env.VITE_API_BASE_URL as string | undefined) || '') : '',
    kioskId: (import.meta.env.VITE_KIOSK_ID as string | undefined)?.trim() || 'kiosk-01',
    kioskKey: (import.meta.env.VITE_KIOSK_KEY as string | undefined)?.trim()
      || (isLocal ? 'okl-kiosk-dev-key-2026' : ''),
  }
  try {
    const raw = localStorage.getItem(STORAGE_CREDS_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<KioskCredentials>
    const storedKey = parsed.kioskKey?.trim()
    const resolvedKey =
      storedKey && (isLocal || storedKey !== 'okl-kiosk-dev-key-2026')
        ? storedKey
        : fallback.kioskKey
    return {
      apiBaseUrl: typeof parsed.apiBaseUrl === 'string' ? normalizeApiBaseUrl(parsed.apiBaseUrl) : fallback.apiBaseUrl,
      kioskId: parsed.kioskId?.trim() || fallback.kioskId,
      kioskKey: resolvedKey,
    }
  } catch {
    return fallback
  }
}

export function saveKioskCredentials(creds: KioskCredentials): void {
  localStorage.setItem(STORAGE_CREDS_KEY, JSON.stringify({
    apiBaseUrl: normalizeApiBaseUrl(creds.apiBaseUrl),
    kioskId: creds.kioskId.trim(),
    kioskKey: creds.kioskKey.trim(),
  }))
}

/** Standart so'rov chegarasi: internet uzilsa ekran abadiy kutib qolmasin. */
const DEFAULT_TIMEOUT_MS = 15000

async function kioskFetch<T>(
  path: string,
  options: RequestInit & { adminPin?: string; kioskCredentials?: KioskCredentials; timeoutMs?: number } = {},
): Promise<T> {
  const creds = options.kioskCredentials ?? getKioskCredentials()
  const { adminPin, kioskCredentials: _kioskCredentials, timeoutMs = DEFAULT_TIMEOUT_MS, ...requestOptions } = options
  const headers = new Headers(options.headers || {})
  headers.set('X-Kiosk-Id', creds.kioskId)
  headers.set('X-Kiosk-Key', creds.kioskKey)
  if (adminPin) {
    headers.set('X-Kiosk-Admin-Pin', adminPin)
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const url = `${creds.apiBaseUrl}${path}`
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(url, { ...requestOptions, headers, signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted) throw new Error('API timeout: server javob bermadi')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
  if (!res.ok) {
    let msg = `API ${res.status}`
    try {
      const errBody = (await res.json()) as { detail?: string }
      if (errBody?.detail) msg = errBody.detail
    } catch {
      // Ignore parse failure
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

export function bootstrapKiosk(): Promise<KioskBootstrapConfig> {
  return kioskFetch<KioskBootstrapConfig>('/api/kiosk/bootstrap', { method: 'POST' })
}

export function verifyKioskAdminPin(adminPin: string, credentials?: KioskCredentials): Promise<{
  ok: boolean
  device_code: string
  clinic_name: string
  today_count: number
  total_count: number
}> {
  return kioskFetch('/api/kiosk/admin/verify', { method: 'POST', adminPin, kioskCredentials: credentials })
}

export function updateKioskCalibration(
  adminPin: string,
  payload: {
    px_per_mm?: number
    distance_mm?: number
    clinic_name?: string
    default_lang?: LangCode
  },
): Promise<KioskBootstrapConfig> {
  return kioskFetch<KioskBootstrapConfig>('/api/kiosk/calibration', {
    method: 'PATCH',
    adminPin,
    body: JSON.stringify(payload),
  })
}

export function createKioskSession(payload: {
  patient_name: string | null
  uses_glasses: boolean | null
  lang: LangCode
  distance_mm: number
  px_per_mm: number
  lighting_ok: boolean
}): Promise<{
  session_id: string
  device_code: string
  clinic_name: string
  distance_mm: number
  px_per_mm: number
  started_at: string
}> {
  return kioskFetch('/api/kiosk/sessions', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      session_kind: 'combined',
      calibration_method: 'card_manual',
      input_mode: 'mixed',
      app_version: 'kiosk-1.0.0',
    }),
  })
}

export function saveKioskTestResult(
  sessionId: string,
  payload: {
    test_code: string
    eye: EyeCode | 'OU'
    distance_mm: number
    payload: Record<string, unknown>
    score?: Record<string, unknown>
  },
): Promise<unknown> {
  return kioskFetch(`/api/kiosk/sessions/${sessionId}/results`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function finishKioskSession(
  sessionId: string,
  payload: { lang: LangCode; emergency_flags: string[]; letters_incomplete: boolean },
): Promise<KioskFinishResponse> {
  return kioskFetch<KioskFinishResponse>(`/api/kiosk/sessions/${sessionId}/finish`, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 40000, // AI xulosa va PDF tayyorlash vaqt olishi mumkin
  })
}

export function pollKioskClaimStatus(token: string): Promise<{
  token: string
  short_code: string
  claimed: boolean
  delivered: boolean
  claimed_at: string | null
  expires_at: string
}> {
  return kioskFetch(`/api/kiosk/claim-status/${encodeURIComponent(token)}`, {
    method: 'GET',
  })
}

export function sendKioskSttChunk(formData: FormData): Promise<{
  label: string | null
  confidence: number
  raw_transcript: string
  engine: string
  latency_ms: number
}> {
  return kioskFetch('/api/kiosk/stt/command', {
    method: 'POST',
    body: formData,
    timeoutMs: 12000,
  })
}
