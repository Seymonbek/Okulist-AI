import type { LetterAlphabet, OptotypeLetter, RingDirection, SivtsevLetter } from '../types'

/**
 * Golovin–Sivtsev jadvali qatorlari (o'nlik ko'rish o'tkirligi): 0.1, 0.2 … 1.0.
 * Harf o'lchami burchak bo'yicha hisoblanadi, shuning uchun 5 m jadval 1.5 m masofaga aniq moslashadi.
 */
export const GOLOVIN_DECIMALS: number[] = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]

/** Har qator uchun logMAR (= -log10(o'nlik)), 3 xonagacha yaxlitlangan. */
export const LOGMAR_ROWS: number[] = GOLOVIN_DECIMALS.map((d) => Number((-Math.log10(d)).toFixed(3)))

export const OPTOTYPE_LETTERS: OptotypeLetter[] = ['A', 'O', 'U', 'K', 'L', 'T', 'Z', 'R', 'N', 'D']
/**
 * Golovin–Sivtsev harflari (ovozli test uchun 5 tasi).
 * Jadvaldagi «И» va «Ы» ataylab ko'rsatilmaydi: ikkalasi ham «i» deb aytiladi — bitta qisqa
 * unli, uni ovoz tanish tizimlari (Whisper, Gemini, brauzer) ko'pincha umuman eshitmaydi.
 * Lug'atda «Ы» qoladi (server bilan bir xil fayl), lekin ekranda chiqmaydi.
 */
export const SIVTSEV_LETTERS: SivtsevLetter[] = ['Ш', 'Б', 'М', 'Н', 'К']

export const MAX_TRIALS_PER_ROW = 5
/** Test 0.3 qatoridan boshlanadi: 0.1–0.2 qatorlarni deyarli hamma ko'radi, ular faqat vaqt oladi. */
export const START_ROW_INDEX = 2
export const TRIAL_TIMEOUT_SECONDS = 12

const ARC_MINUTE_RADIANS = Math.PI / (180 * 60)

export function logMarToDecimal(logMar: number): number {
  // Golovin qatori bo'lsa — aniq jadval qiymati (0.7, 0.8 …), aks holda hisoblanadi
  const idx = LOGMAR_ROWS.indexOf(logMar)
  if (idx >= 0) return GOLOVIN_DECIMALS[idx]
  return Number(Math.pow(10, -logMar).toFixed(2))
}

export function logMarToSnellen(logMar: number): string {
  const denom = Math.round(6 * Math.pow(10, logMar))
  return `6/${denom}`
}

/** Compute exact physical optotype height in CSS pixels for calibrated distance and pxPerMm. */
export function calcOptotypeHeightPx(
  logMar: number,
  distanceMm: number,
  pxPerMm: number,
): number {
  const marArcMin = Math.pow(10, logMar)
  const heightMm = 5 * distanceMm * Math.tan(marArcMin * ARC_MINUTE_RADIANS)
  return heightMm * pxPerMm
}

export function assessOptotypeRenderability(sizePx: number): {
  renderable: boolean
  reason?: string
} {
  if (!Number.isFinite(sizePx) || sizePx < 5) {
    return {
      renderable: false,
      reason: 'Ekran piksel zichligi bu qatorni aniq chizish uchun juda kichik.',
    }
  }
  return { renderable: true }
}

export function generateRowLetters(
  count: number = MAX_TRIALS_PER_ROW,
  excludePrev?: OptotypeLetter,
  alphabet: LetterAlphabet = 'latin',
): OptotypeLetter[] {
  const sourcePool: OptotypeLetter[] =
    alphabet === 'sivtsev' ? SIVTSEV_LETTERS : OPTOTYPE_LETTERS
  const out: OptotypeLetter[] = []
  let prev: OptotypeLetter | undefined = excludePrev
  for (let i = 0; i < count; i++) {
    const pool = prev ? sourcePool.filter((c) => c !== prev) : sourcePool
    const pick = pool[Math.floor(Math.random() * pool.length)]
    out.push(pick)
    prev = pick
  }
  return out
}

/**
 * Golovin zinapoyasi: har safar BITTA harf, jadvaldagidek kichrayib boradi.
 *
 * 1) Tushish: harf to'g'ri — keyingi (kichikroq) qator. Xato bo'lsa, o'sha qatorda yana bitta
 *    harf beriladi (ovoz noto'g'ri tanilishi yoki tasodifiy xato kechiriladi). Ikkinchisi ham
 *    xato bo'lsa — qator o'qilmadi.
 * 2) Tasdiqlash: oxirgi o'qilgan qatorda jami 2 ta to'g'ri javob bo'lishi kerak. Shu qatorda
 *    2 ta xato bo'lsa — bir qator kattaroqqa qaytiladi.
 *
 * Natija faqat 2 ta to'g'ri javobli qatordan olinadi. Bir ko'zga odatda 6–10 harf so'raladi,
 * ko'pi bilan MAX_LETTERS_PER_EYE. Qadam faqat pastga/yuqoriga bir tomonga yuradi — test doim tugaydi.
 */
export type GolovinPhase = 'descent' | 'confirm'

export interface RowTally {
  shown: number
  correct: number
}

export interface GolovinState {
  rowIdx: number
  phase: GolovinPhase
  /** Qator indeksi bo'yicha ko'rsatilgan / to'g'ri javoblar */
  tallies: Record<number, RowTally>
  totalShown: number
}

export interface GolovinStep {
  state: GolovinState
  finished: boolean
  /** finished=true bo'lganda: yakuniy logMAR */
  finalLogMar: number
  /** Shu javob bilan qator yopildimi (natija jadvaliga yoziladi) */
  rowClosed: { rowIdx: number; passed: boolean } | null
}

/** Jadvalning eng katta qatori (0.1) ham o'qilmadi: «0.1 dan past» (o'nlik ≈ 0.05). */
export const WORSE_THAN_CHART_LOGMAR = 1.3
export const MAX_LETTERS_PER_EYE = 18
/** Qatorni tasdiqlash qoidasi: shuncha to'g'ri — o'tdi, shuncha xato — o'tmadi. */
export interface ConfirmRule {
  correct: number
  wrong: number
}
/** Harflar (5 ta harf, tasodifan topish 1/5): 3 tadan 2 tasi. */
export const LETTER_RULE: ConfirmRule = { correct: 2, wrong: 2 }
/**
 * Landolt halqasi (4 yo'nalish, tasodifan topish 1/4): 4 tadan 3 tasi.
 * 2 to'g'ri yetarli bo'lsa, taxmin bilan qatordan o'tish ehtimoli ~16% bo'lardi; 3 talik qoida ~5%.
 */
export const RING_RULE: ConfirmRule = { correct: 3, wrong: 2 }

export function initialGolovin(startRow: number = START_ROW_INDEX): GolovinState {
  return { rowIdx: startRow, phase: 'descent', tallies: {}, totalShown: 0 }
}

function tallyOf(state: GolovinState, row: number): RowTally {
  return state.tallies[row] ?? { shown: 0, correct: 0 }
}

/** Harf limiti tugaganda: eng kichik ishonchli qator (2+ to'g'ri va xatodan ko'p). */
export function bestSupportedRow(state: GolovinState, rule: ConfirmRule = LETTER_RULE): number | null {
  let best: number | null = null
  for (const [k, t] of Object.entries(state.tallies)) {
    const row = Number(k)
    const wrong = t.shown - t.correct
    if (t.correct >= rule.correct && t.correct > wrong && (best === null || row > best)) best = row
  }
  if (best !== null) return best
  for (const [k, t] of Object.entries(state.tallies)) {
    const row = Number(k)
    if (t.correct > t.shown - t.correct && (best === null || row > best)) best = row
  }
  return best
}

export function advanceGolovin(
  state: GolovinState,
  correct: boolean,
  rule: ConfirmRule = LETTER_RULE,
): GolovinStep {
  const last = LOGMAR_ROWS.length - 1
  const r = state.rowIdx
  const prev = tallyOf(state, r)
  const tally: RowTally = { shown: prev.shown + 1, correct: prev.correct + (correct ? 1 : 0) }
  const wrong = tally.shown - tally.correct
  const base: GolovinState = {
    ...state,
    tallies: { ...state.tallies, [r]: tally },
    totalShown: state.totalShown + 1,
  }
  const go = (next: GolovinState, rowClosed: GolovinStep['rowClosed'] = null): GolovinStep => ({
    state: next,
    finished: false,
    finalLogMar: LOGMAR_ROWS[next.rowIdx],
    rowClosed,
  })
  const finish = (logMar: number, next: GolovinState, rowClosed: GolovinStep['rowClosed']): GolovinStep => ({
    state: next,
    finished: true,
    finalLogMar: logMar,
    rowClosed,
  })
  const failRow = (): GolovinStep => {
    const closed = { rowIdx: r, passed: false }
    if (r === 0) return finish(WORSE_THAN_CHART_LOGMAR, base, closed)
    const target = r - 1
    // Oldingi qator allaqachon tasdiqlangan bo'lsa — natija tayyor
    if (tallyOf(base, target).correct >= rule.correct) return finish(LOGMAR_ROWS[target], base, closed)
    return go({ ...base, rowIdx: target, phase: 'confirm' }, closed)
  }

  // Harf limiti: bemor charchamasin — mavjud javoblardan eng ishonchli qator olinadi
  if (base.totalShown >= MAX_LETTERS_PER_EYE) {
    const best = bestSupportedRow(base, rule)
    return finish(best === null ? WORSE_THAN_CHART_LOGMAR : LOGMAR_ROWS[best], base, null)
  }

  if (state.phase === 'descent') {
    if (correct) {
      if (r < last) return go({ ...base, rowIdx: r + 1 })
      // Eng kichik qator (1.0): tasdiqlash uchun yana bitta harf
      return go({ ...base, phase: 'confirm' })
    }
    // Birinchi xato — shu qatorda yana bitta imkoniyat
    if (wrong < rule.wrong) return go(base)
    return failRow()
  }

  // Tasdiqlash bosqichi
  if (tally.correct >= rule.correct) return finish(LOGMAR_ROWS[r], base, { rowIdx: r, passed: true })
  if (wrong >= rule.wrong) return failRow()
  return go(base)
}

/** Landolt halqasi yo'nalishlari (Golovin–Sivtsev jadvalining o'ng qismi: 4 yo'nalish). */
export const RING_DIRECTIONS: RingDirection[] = ['up', 'down', 'left', 'right']

/**
 * Keyingi halqa yo'nalishi. Takrorlanishi mumkin (tasodifan topish haqiqatan 1/4 qolsin),
 * faqat bir xil yo'nalish ketma-ket 3 marta chiqmaydi — bemor "test qotib qoldi" deb o'ylamasin.
 */
export function nextRingDirection(prev: RingDirection[] = [], rand: () => number = Math.random): RingDirection {
  const [a, b] = prev.slice(-2)
  const pool = a && a === b ? RING_DIRECTIONS.filter((d) => d !== a) : RING_DIRECTIONS
  return pool[Math.floor(rand() * pool.length)]
}
