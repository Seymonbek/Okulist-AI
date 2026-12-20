export type LangCode = 'uz-latn' | 'ru'
export type EyeCode = 'OD' | 'OS'
export type LetterAlphabet = 'sivtsev' | 'latin'
/** Tekshirish usuli: harflar (ovoz), Landolt halqalari (ovoz), halqalar (qo'l ishorasi) */
export type TestMethod = 'letters' | 'rings_voice' | 'rings_gesture'
/** Landolt halqasining ochiq tomoni */
export type RingDirection = 'up' | 'down' | 'left' | 'right'
export type SivtsevLetter = 'Ш' | 'Б' | 'М' | 'Н' | 'К' | 'Ы'
export type OptotypeLetter = 'A' | 'O' | 'U' | 'K' | 'L' | 'T' | 'Z' | 'R' | 'N' | 'D' | SivtsevLetter
export type SeverityLevel = 'green' | 'yellow' | 'red' | 'emergency' | 'incomplete' | 'invalid'

export interface KioskBootstrapConfig {
  device_id: string
  device_code: string
  clinic_name: string
  px_per_mm: number
  distance_mm: number
  default_lang: LangCode
  today_count: number
  bot_username: string
  api_version: string
}

export interface KioskCredentials {
  apiBaseUrl: string
  kioskId: string
  kioskKey: string
}

export interface RowTrialRecord {
  logMar: number
  decimal: number
  snellen: string
  shown: number
  correct: number
  passed: boolean
  avgReactionMs: number
}

export interface EyeTestResultPayload {
  eye: EyeCode
  mode: 'letters' | 'landolt'
  finalLogMar: number
  decimal: number
  snellen: string
  totalTrials: number
  steps: RowTrialRecord[]
}

export interface ColorPlateRecord {
  digit: string
  answered: string | null
  correct: boolean
  axis: 'control' | 'protan_deutan' | 'tritan'
  isControl?: boolean
}

export interface ColorTestResultPayload {
  controlPassed: boolean
  correct: number
  total: number
  errors: number
  plates: ColorPlateRecord[]
}

export interface KioskClaimInfo {
  token: string
  short_code: string
  pin: string
  qr_url: string
  bot_username: string
  expires_at: string
}

export interface KioskFinishResponse {
  session_id: string
  clinic_name: string
  overall: SeverityLevel
  status: string
  disclaimer: string
  summary_text: string
  ai_explanation?: string
  ai_source?: string
  doctor_review_required: boolean
  eye_metrics: Record<
    string,
    {
      logmar?: number
      decimal?: number
      snellen?: string
      severity?: string
    }
  >
  cards: Array<{
    id: string
    severity: string
    what_detected: string
    what_it_could_mean: string
    actions: string[]
    timeframe: string
    specialist: string
  }>
  finished_at: string
  claim: KioskClaimInfo
}
