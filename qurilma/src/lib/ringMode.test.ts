import { describe, expect, it } from 'vitest'
import { DIRECTION_KEYS_FOR_TEST, matchDirectionCommand, normalizeServerDirection } from './directionMatcher'
import {
  GOLOVIN_DECIMALS,
  LETTER_RULE,
  LOGMAR_ROWS,
  MAX_LETTERS_PER_EYE,
  RING_DIRECTIONS,
  RING_RULE,
  START_ROW_INDEX,
  WORSE_THAN_CHART_LOGMAR,
  advanceGolovin,
  initialGolovin,
  nextRingDirection,
  type ConfirmRule,
  type GolovinState,
} from './optotype'

const dir = (raw: string) => {
  const m = matchDirectionCommand(raw)
  return m?.type === 'direction' ? m.direction : m?.type === 'control' ? m.command : null
}

describe("halqa testi: aytilgan so'z → yo'nalish", () => {
  it("o'zbekcha (lotin)", () => {
    expect(dir('tepa')).toBe('up')
    expect(dir('yuqoriga')).toBe('up')
    expect(dir('past')).toBe('down')
    expect(dir('pastga')).toBe('down')
    expect(dir("o'ng")).toBe('right')
    expect(dir('o‘ngga')).toBe('right')
    expect(dir('ong')).toBe('right')
    expect(dir('chap')).toBe('left')
    expect(dir('chapga')).toBe('left')
  })

  it("brauzer o'zbekchani kirillda yozganda", () => {
    expect(dir('Тепа.')).toBe('up')
    expect(dir('паст')).toBe('down')
    expect(dir('унг')).toBe('right')
    expect(dir('ўнг')).toBe('right')
    expect(dir('Чап')).toBe('left')
    expect(dir('юқори')).toBe('up')
  })

  it("ru-RU tizimi o'zbekchani ruscha so'zga aylantirganda", () => {
    expect(dir('Тёпа')).toBe('up')
    expect(dir('тебя')).toBe('up')
    expect(dir('Он')).toBe('right')
    expect(dir('пасть')).toBe('down')
    expect(dir('Чапа')).toBe('left')
  })

  it('ruscha', () => {
    expect(dir('Вверх')).toBe('up')
    expect(dir('вниз')).toBe('down')
    expect(dir('вправо')).toBe('right')
    expect(dir('налево')).toBe('left')
    expect(dir('справа')).toBe('right')
  })

  it("to'ldiruvchi so'zlar bilan", () => {
    expect(dir("o'ng tomonga")).toBe('right')
    expect(dir('chap tomon')).toBe('left')
    expect(dir('mana tepada')).toBe('up')
  })

  it("«ko'rinmayapti» va boshqa buyruqlar ishlaydi", () => {
    expect(dir("ko'rinmayapti")).toBe('CANNOT_SEE')
    expect(dir('bilmayman')).toBe('CANNOT_SEE')
    expect(dir('не вижу')).toBe('CANNOT_SEE')
  })

  it('"pass" bu yerda «ko\'rinmayapti» emas (Whisper "past" ni shunday yozadi)', () => {
    expect(dir('pass')).not.toBe('CANNOT_SEE')
  })

  it("noaniq javob baholanmaydi (qayta so'raladi)", () => {
    expect(dir("tepa yo'q past")).toBe(null)
    expect(dir('salom')).toBe(null)
    expect(dir('')).toBe(null)
  })

  it("hech bir so'z ikki yo'nalishga tegishli emas va o'z yo'nalishini qaytaradi", () => {
    const seen = new Map<string, string>()
    for (const [d, words] of DIRECTION_KEYS_FOR_TEST()) {
      for (const w of words) {
        expect(seen.get(w) ?? d).toBe(d)
        seen.set(w, d)
        expect(dir(w)).toBe(d)
      }
    }
  })

  it('server yorliqlari', () => {
    expect(normalizeServerDirection('up')).toBe('up')
    expect(normalizeServerDirection('left')).toBe('left')
    expect(normalizeServerDirection('unknown')).toBe(null)
    expect(normalizeServerDirection(null)).toBe(null)
  })
})

describe("halqa yo'nalishlari", () => {
  it("faqat 4 yo'nalish, ketma-ket 3 marta bir xil chiqmaydi", () => {
    const seq: string[] = []
    for (let i = 0; i < 2000; i++) seq.push(nextRingDirection(seq as never[]))
    expect(new Set(seq)).toEqual(new Set(RING_DIRECTIONS))
    for (let i = 2; i < seq.length; i++) {
      expect(seq[i] === seq[i - 1] && seq[i] === seq[i - 2]).toBe(false)
    }
  })
})

function run(rule: ConfirmRule, answer: (rowIdx: number, nth: number) => boolean) {
  let st: GolovinState = initialGolovin(START_ROW_INDEX)
  for (let i = 0; i < 100; i++) {
    const step = advanceGolovin(st, answer(st.rowIdx, i), rule)
    st = step.state
    if (step.finished) return { final: step.finalLogMar, shown: i + 1 }
  }
  throw new Error('tugamadi')
}
const dec = (lm: number) => GOLOVIN_DECIMALS[LOGMAR_ROWS.indexOf(lm)]

describe('halqa zinapoyasi (4 tadan 3 qoidasi)', () => {
  it("harf qoidasi o'zgarmagan: 2 to'g'ri / 2 xato", () => {
    expect(LETTER_RULE).toEqual({ correct: 2, wrong: 2 })
    expect(RING_RULE).toEqual({ correct: 3, wrong: 2 })
  })

  it("aniq ko'radigan bemor — kichrayib boradi, natija aniq qator", () => {
    expect(dec(run(RING_RULE, () => true).final)).toBe(1.0)
    const sees = GOLOVIN_DECIMALS.indexOf(0.6)
    const r = run(RING_RULE, (row) => row <= sees)
    expect(dec(r.final)).toBe(0.6)
    expect(r.shown).toBeLessThanOrEqual(10)
  })

  it("hech narsa ko'rmasa — jadvaldan past", () => {
    expect(run(RING_RULE, () => false).final).toBe(WORSE_THAN_CHART_LOGMAR)
  })

  it('taxmin bilan topish (1/4) natijani deyarli oshirmaydi', () => {
    // Bemor faqat 0.3 gacha ko'radi; undan kichiklarda 1/4 ehtimol bilan topadi
    let seed = 12345
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
    const sees = GOLOVIN_DECIMALS.indexOf(0.3)
    let inflated = 0
    const N = 3000
    for (let k = 0; k < N; k++) {
      const r = run(RING_RULE, (row) => row <= sees || rnd() < 0.25)
      if (dec(r.final) > 0.3) inflated += 1
    }
    expect(inflated / N).toBeLessThan(0.12)
  })

  it('har qanday javobda tugaydi, limitdan oshmaydi', () => {
    let seed = 99
    for (let k = 0; k < 500; k++) {
      const r = run(RING_RULE, () => ((seed = (seed * 1103515245 + 12345) % 2147483648) & 1) === 1)
      expect(r.shown).toBeLessThanOrEqual(MAX_LETTERS_PER_EYE)
    }
  })
})
