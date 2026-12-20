import { describe, expect, it } from 'vitest'
import type { EyeTestResultPayload } from '../types'
import { colorSeverity, evaluateLocally, statusLabel } from './localEvaluator'

function eye(e: 'OD' | 'OS', logmar: number): EyeTestResultPayload {
  return { eye: e, best_logmar: logmar, decimal: Number((10 ** -logmar).toFixed(2)), snellen: '6/6' } as EyeTestResultPayload
}

const goodEyes = [eye('OD', 0), eye('OS', 0)] as const

describe('demo / oflayn baholash: rang testi', () => {
  it('8 tadan 6 ta xato — «Yaxshi» emas (demoda topilgan xato)', () => {
    // 7 ta diagnostik plastina: 6 xato, nazorat to'g'ri
    const res = evaluateLocally('uz-latn', ...goodEyes, null, {
      color: { errors: 6, controlPassed: true, protanDeutanErrors: 5, tritanErrors: 1 },
    })
    expect(res.overall).toBe('yellow')
    expect(res.cards.map((c) => c.id)).toContain('color_notice')
  })

  it('faqat rang testi (ko‘rish o‘tkirligisiz) ham baholanadi', () => {
    const res = evaluateLocally('uz-latn', null, null, null, {
      color: { errors: 6, controlPassed: true, protanDeutanErrors: 6, tritanErrors: 0 },
    })
    expect(res.overall).toBe('yellow')
  })

  it('nazorat plastinasi o‘tilmasa — natija yaroqsiz', () => {
    const res = evaluateLocally('uz-latn', ...goodEyes, null, {
      color: { errors: 6, controlPassed: false, protanDeutanErrors: 5, tritanErrors: 1 },
    })
    expect(res.overall).toBe('invalid')
    expect(res.cards.map((c) => c.id)).toContain('color_control_invalid')
    expect(statusLabel('uz-latn', res.overall)).toBe('Natija haqiqiy emas')
  })

  it('ko‘k-sariq plastina xato bo‘lsa — kuzatish', () => {
    expect(colorSeverity({ errors: 1, controlPassed: true, protanDeutanErrors: 0, tritanErrors: 1 })).toBe('yellow')
  })

  it('bitta qizil-yashil xato — yashil (tasodifiy xato)', () => {
    expect(colorSeverity({ errors: 1, controlPassed: true, protanDeutanErrors: 1, tritanErrors: 0 })).toBe('green')
    const res = evaluateLocally('uz-latn', ...goodEyes, null, {
      color: { errors: 0, controlPassed: true, protanDeutanErrors: 0, tritanErrors: 0 },
    })
    expect(res.overall).toBe('green')
  })
})

describe('demo / oflayn baholash: boshqa testlar', () => {
  it('Amsler anomaliyasi — qizil', () => {
    expect(evaluateLocally('uz-latn', ...goodEyes, null, { amsler: { has_anomaly: true } }).overall).toBe('red')
  })

  it('astigmatizm va yaqinni ko‘rish — sariq', () => {
    expect(evaluateLocally('uz-latn', ...goodEyes, null, { astig: { unequal_lines: true } }).overall).toBe('yellow')
    expect(evaluateLocally('uz-latn', ...goodEyes, null, { near: { difficulty: true } }).overall).toBe('yellow')
  })

  it('hech narsa o‘lchanmasa — «Yaxshi» emas, yakunlanmagan', () => {
    const res = evaluateLocally('ru', null, null, null)
    expect(res.overall).toBe('incomplete')
    expect(statusLabel('ru', res.overall)).toBe('Тест не завершён')
  })

  it('ko‘zlar orasida ≥0.2 logMAR farq — qizil', () => {
    expect(evaluateLocally('uz-latn', eye('OD', 0), eye('OS', 0.2), null).overall).toBe('red')
  })
})

describe("To'liq test: ko'z tahlili umumiy natijaga qo'shiladi", () => {
  it('«shifokorga» darajasidagi belgi — sariq, kartasi bilan', () => {
    const res = evaluateLocally('uz-latn', ...goodEyes, null, {
      color: { errors: 0, controlPassed: true, protanDeutanErrors: 0, tritanErrors: 0 },
      eyePhoto: { findings: [{ id: 'ptosis', level: 'attention' }], ai_urgency: null },
    })
    expect(res.overall).toBe('yellow')
    expect(res.cards.map((c) => c.id)).toContain('eye_photo_attention')
  })

  it('belgi topilmasa natija o‘zgarmaydi', () => {
    const res = evaluateLocally('uz-latn', ...goodEyes, null, {
      eyePhoto: { findings: [{ id: 'redness', level: 'ok' }], ai_urgency: 'none' },
    })
    expect(res.overall).toBe('green')
  })
})
