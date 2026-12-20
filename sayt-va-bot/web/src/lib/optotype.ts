import type { Direction, LetterAlphabet, OptotypeLetter, SivtsevLetter } from '../types'

/** Standard ISO/IEC 7810 ID-1 bank card width in mm */
export const BANK_CARD_WIDTH_MM = 85.6

/** Clean 8-step clinical logMAR progression covering all screening thresholds */
export const LOGMAR_ROWS = [1.0, 0.8, 0.6, 0.4, 0.3, 0.2, 0.1, 0.0] as const

export const START_ROW_INDEX = 1 // logMAR 0.8
/** Kompyuter ekranigacha masofa: 60–70 sm oralig'ining o'rtasi */
export const DESKTOP_DISTANCE_MM = 650
/** Kamera o'lchagan masofa shu oraliqda bo'lsa — to'g'ri o'tiribdi */
export const DESKTOP_DISTANCE_RANGE_CM: [number, number] = [55, 78]
export const MAX_TRIALS_PER_ROW = 3
export const PASS_THRESHOLD = 2
export const TRIAL_TIMEOUT_SECONDS = 10

export const ALL_DIRECTIONS: Direction[] = ['up', 'down', 'right', 'left']

/** Phonetically distinct letters for Uzbek/Russian voice recognition (Spec 4.2) */
export const OPTOTYPE_LETTERS: OptotypeLetter[] = [
  'A', 'O', 'U', 'K', 'L', 'T', 'Z', 'R', 'N', 'D',
]

/** Classic 6 Sivtsev-Golovin Cyrillic clinical optotypes */
// «Ы» ekranda ko'rsatilmaydi: «i» tovushini ovoz tanish tizimlari ko'pincha umuman eshitmaydi
// (qurilmada ham shunday). Lug'atda qoladi — aytilsa tanib olinadi.
export const SIVTSEV_LETTERS: SivtsevLetter[] = ['Ш', 'Б', 'М', 'Н', 'К']

export interface AutoViewingProfile {
  deviceKind: 'mobile' | 'tablet' | 'desktop'
  pxPerMm: number
  distanceMm: number
}

export interface ViewingEnv {
  /** Ekranning o'zi (oyna emas): CSS piksel */
  screenW: number
  screenH: number
  /** Sensorli ekran: (pointer: coarse) yoki maxTouchPoints > 1 (iPad + trackpad ham) */
  touch: boolean
}

function readViewingEnv(): ViewingEnv | null {
  if (typeof window === 'undefined') return null
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: coarse)').matches
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0
  return {
    screenW: window.screen?.width || window.innerWidth,
    screenH: window.screen?.height || window.innerHeight,
    touch: coarse || touchPoints > 1,
  }
}

/**
 * Qurilma turi OYNA kengligi bo'yicha emas, EKRAN va sensor bo'yicha aniqlanadi.
 * Sabab: Telegram Desktop mini ilovani ~390 px tor oynada ochadi — kenglik bo'yicha u
 * "telefon" (6.2 px/mm) deb olinib, monitorda (~3.8 px/mm) harflar 1.6 baravar katta chiqardi.
 * iPad Safari o'zini Mac deb tanishtiradi va trackpad ulansa "fine" pointer beradi —
 * maxTouchPoints bo'yicha planshet deb olinadi.
 */
export function detectOptimalViewingProfile(env: ViewingEnv | null = readViewingEnv()): AutoViewingProfile {
  // Kompyuterda odam ekrandan 60–70 sm (qo'l uzunligi) uzoqlikda o'tiradi — o'rtachasi 65 sm
  if (!env) return { deviceKind: 'desktop', pxPerMm: 3.78, distanceMm: DESKTOP_DISTANCE_MM }
  const shortSide = Math.min(env.screenW, env.screenH)
  if (env.touch && shortSide <= 600) {
    return { deviceKind: 'mobile', pxPerMm: 6.2, distanceMm: 600 }
  }
  if (env.touch) {
    // iPad 11"/13" (264 ppi, 2x): 132 CSS px/dyuym = 5.2 px/mm; iPad mini ~6.4 — kalibrlash tavsiya
    return { deviceKind: 'tablet', pxPerMm: 5.2, distanceMm: 700 }
  }
  return { deviceKind: 'desktop', pxPerMm: 3.78, distanceMm: DESKTOP_DISTANCE_MM }
}

export function calcPxPerMm(rectWidthCssPx: number): number {
  if (rectWidthCssPx <= 0) {
    throw new Error('rectWidthCssPx must be positive')
  }
  return rectWidthCssPx / BANK_CARD_WIDTH_MM
}

export function calcOptotypeHeightMm(logMar: number, distanceMm: number): number {
  if (distanceMm <= 0) {
    throw new Error('distanceMm must be positive')
  }
  const thetaArcmin = 5 * Math.pow(10, logMar)
  const halfAngleRad = ((thetaArcmin / 60) * (Math.PI / 180)) / 2
  return 2 * distanceMm * Math.tan(halfAngleRad)
}

export function calcOptotypeHeightPx(
  logMar: number,
  distanceMm: number,
  pxPerMm: number,
): number {
  return calcOptotypeHeightMm(logMar, distanceMm) * pxPerMm
}

export function assessOptotypeRenderability(heightPx: number): {
  usable: boolean
  lowDetailWarning: boolean
} {
  return {
    usable: heightPx >= 4,
    lowDetailWarning: heightPx < 7.5,
  }
}

export function logMarToDecimal(logMar: number): number {
  return Math.round(Math.pow(10, -logMar) * 100) / 100
}

export function logMarToSnellen(logMar: number): string {
  const denom = Math.round(6 * Math.pow(10, logMar))
  return `6/${denom}`
}

export function generateRowDirections(
  count: number = MAX_TRIALS_PER_ROW,
  rng: () => number = Math.random,
): Direction[] {
  const result: Direction[] = []
  for (let i = 0; i < count; i++) {
    const prev = i > 0 ? result[i - 1] : null
    const candidates = prev
      ? ALL_DIRECTIONS.filter((d) => d !== prev)
      : ALL_DIRECTIONS
    result.push(candidates[Math.floor(rng() * candidates.length)])
  }
  return result
}

export function generateRowLetters(
  count: number = MAX_TRIALS_PER_ROW,
  rng: () => number = Math.random,
  alphabet: LetterAlphabet = 'latin',
): OptotypeLetter[] {
  const poolSource: OptotypeLetter[] =
    alphabet === 'sivtsev' ? SIVTSEV_LETTERS : OPTOTYPE_LETTERS
  const result: OptotypeLetter[] = []
  for (let i = 0; i < count; i++) {
    const prev = i > 0 ? result[i - 1] : null
    const candidates = prev
      ? poolSource.filter((l) => l !== prev)
      : poolSource
    result.push(candidates[Math.floor(rng() * candidates.length)])
  }
  return result
}

/**
 * Evaluate mid-row status for fast 2-of-3 clinical progression:
 * - 2 correct -> immediate 'pass' (no 3rd question needed!)
 * - 2 wrong   -> immediate 'fail' (no 3rd question needed!)
 * - 1 correct + 1 wrong -> 'continue' (ask 3rd tie-breaker)
 */
export interface RowRule {
  /** Shuncha to'g'ri — qator o'tdi */
  correct: number
  /** Shuncha xato — qator o'tmadi */
  wrong: number
  /** Qatorda ko'pi bilan shuncha belgi */
  max: number
}

/** Harflar (5 ta harf, tasodifan topish 1/5): 3 tadan 2 tasi. */
export const LETTER_ROW_RULE: RowRule = { correct: PASS_THRESHOLD, wrong: PASS_THRESHOLD, max: MAX_TRIALS_PER_ROW }

/**
 * Landolt halqasi (4 yo'nalish, tasodifan topish 1/4): 4 tadan 3 tasi — qurilmadagi RING_RULE.
 * 2 to'g'ri yetarli bo'lsa, taxmin bilan qatordan o'tish ehtimoli ~16% bo'lardi; 3 talik qoida ~5%.
 */
export const RING_ROW_RULE: RowRule = { correct: 3, wrong: 2, max: 4 }

export function checkRowEarlyOutcome(
  trials: { correct: boolean }[],
  rule: RowRule = LETTER_ROW_RULE,
): 'pass' | 'fail' | 'continue' {
  const correctCount = trials.filter((t) => t.correct).length
  const wrongCount = trials.length - correctCount
  if (correctCount >= rule.correct) return 'pass'
  if (wrongCount >= rule.wrong) return 'fail'
  if (trials.length >= rule.max) {
    return correctCount >= rule.correct ? 'pass' : 'fail'
  }
  return 'continue'
}

export interface StaircaseDecision {
  done: boolean
  nextRowIndex: number | null
  bestLogMar: number
}

export function decideNextStaircaseStep(
  currentRowIndex: number,
  passed: boolean,
  completedRows: { logmar: number; passed: boolean }[],
): StaircaseDecision {
  const passedRows = completedRows.filter((r) => r.passed)
  const smallestPassed =
    passedRows.length > 0
      ? Math.min(...passedRows.map((r) => r.logmar))
      : 1.1

  if (passed) {
    const alreadyFailedSmaller = completedRows.some(
      (r) => !r.passed && r.logmar < LOGMAR_ROWS[currentRowIndex],
    )
    if (alreadyFailedSmaller) {
      return { done: true, nextRowIndex: null, bestLogMar: LOGMAR_ROWS[currentRowIndex] }
    }
    const nextIdx = currentRowIndex + 1
    if (nextIdx >= LOGMAR_ROWS.length) {
      return { done: true, nextRowIndex: null, bestLogMar: LOGMAR_ROWS[currentRowIndex] }
    }
    return { done: false, nextRowIndex: nextIdx, bestLogMar: smallestPassed }
  }

  if (currentRowIndex === START_ROW_INDEX && completedRows.length === 1) {
    return { done: false, nextRowIndex: 0, bestLogMar: 1.1 }
  }

  return {
    done: true,
    nextRowIndex: null,
    bestLogMar: smallestPassed,
  }
}

/**
 * Ikki bosqichli zinapoya (qurilmadagi bilan bir xil mantiq):
 * 1) Tez tushish — har qatorda BITTA harf; to'g'ri bo'lsa darhol kichikroq qator.
 * 2) Aniqlash — birinchi xatodan keyin to'liq qator (3 tadan 2 tasi). Natija faqat
 *    to'liq qatorlardan olinadi; har qator ko'pi bilan bir marta tekshiriladi — test doim tugaydi.
 */
export type StaircasePhase = 'descent' | 'full'

export interface StaircaseState {
  rowIdx: number
  phase: StaircasePhase
  passedRows: number[]
  failedRows: number[]
}

export interface StaircaseStep {
  state: StaircaseState
  finished: boolean
  finalLogMar: number
}

/** Eng katta qator ham o'qilmadi */
export const WORSE_THAN_CHART_LOGMAR = 1.1

export function initialStaircase(startRow: number = START_ROW_INDEX): StaircaseState {
  return { rowIdx: startRow, phase: 'descent', passedRows: [], failedRows: [] }
}

export function trialsForPhase(phase: StaircasePhase, rule: RowRule = LETTER_ROW_RULE): number {
  return phase === 'descent' ? 1 : rule.max
}

export function advanceStaircase(state: StaircaseState, rowPassed: boolean): StaircaseStep {
  const last = LOGMAR_ROWS.length - 1
  const r = state.rowIdx
  const cont = (next: StaircaseState): StaircaseStep => ({ state: next, finished: false, finalLogMar: LOGMAR_ROWS[next.rowIdx] })
  const finish = (logMar: number, next: StaircaseState): StaircaseStep => ({ state: next, finished: true, finalLogMar: logMar })

  if (state.phase === 'descent') {
    if (rowPassed && r < last) return cont({ ...state, rowIdx: r + 1 })
    return cont({ ...state, phase: 'full' })
  }
  if (rowPassed) {
    const next = { ...state, passedRows: [...state.passedRows, r] }
    if (r >= last || state.failedRows.includes(r + 1)) return finish(LOGMAR_ROWS[r], next)
    return cont({ ...next, rowIdx: r + 1 })
  }
  const next = { ...state, failedRows: [...state.failedRows, r] }
  if (r === 0) return finish(WORSE_THAN_CHART_LOGMAR, next)
  if (state.passedRows.includes(r - 1)) return finish(LOGMAR_ROWS[r - 1], next)
  return cont({ ...next, rowIdx: r - 1 })
}
