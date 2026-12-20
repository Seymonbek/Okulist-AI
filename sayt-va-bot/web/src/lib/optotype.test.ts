import { describe, expect, it } from 'vitest'
import {
  BANK_CARD_WIDTH_MM,
  detectOptimalViewingProfile,
  LOGMAR_ROWS,
  START_ROW_INDEX,
  assessOptotypeRenderability,
  calcOptotypeHeightMm,
  calcOptotypeHeightPx,
  calcPxPerMm,
  checkRowEarlyOutcome,
  decideNextStaircaseStep,
  generateRowDirections,
  generateRowLetters,
  logMarToDecimal,
  logMarToSnellen,
} from './optotype'

describe('optotype calibration & sizing math', () => {
  it('computes pxPerMm from bank card width 85.6 mm', () => {
    expect(calcPxPerMm(BANK_CARD_WIDTH_MM * 4)).toBeCloseTo(4, 5)
  })

  it('matches Spec 4.0 reference values at 1000 mm', () => {
    expect(calcOptotypeHeightMm(0.0, 1000)).toBeCloseTo(1.4544, 3)
    expect(calcOptotypeHeightMm(1.0, 1000)).toBeCloseTo(14.544, 2)
  })

  it('scales phone letters for an approximately 60 cm viewing distance', () => {
    expect(calcOptotypeHeightMm(0.0, 600)).toBeCloseTo(0.873, 2)
    expect(calcOptotypeHeightPx(0.8, 600, 6.2)).toBeCloseTo(34.15, 0)
    expect(calcOptotypeHeightPx(0.8, 600, 6.2)).toBeLessThan(
      calcOptotypeHeightPx(0.8, 1000, 6.2),
    )
  })

  it('converts mm to CSS px and flags < 4 px as unusable', () => {
    const px = calcOptotypeHeightPx(0.0, 1000, 2.5)
    expect(px).toBeCloseTo(3.636, 2)
    expect(assessOptotypeRenderability(px).usable).toBe(false)
    expect(assessOptotypeRenderability(8).usable).toBe(true)
    expect(assessOptotypeRenderability(8).lowDetailWarning).toBe(false)
  })

  it('converts logMAR to decimal and Snellen 6/x', () => {
    expect(logMarToDecimal(0.0)).toBe(1)
    expect(logMarToDecimal(0.3)).toBe(0.5)
    expect(logMarToSnellen(0.0)).toBe('6/6')
    expect(logMarToSnellen(1.0)).toBe('6/60')
  })
})

describe('Fast 2-of-3 clinical staircase & row generation', () => {
  it('passes immediately on 2/2 correct, fails on 0/2, and checks 3rd on 1/2', () => {
    expect(checkRowEarlyOutcome([{ correct: true }])).toBe('continue')
    expect(checkRowEarlyOutcome([{ correct: true }, { correct: true }])).toBe('pass')
    expect(checkRowEarlyOutcome([{ correct: false }, { correct: false }])).toBe('fail')
    expect(checkRowEarlyOutcome([{ correct: true }, { correct: false }])).toBe('continue')
    expect(
      checkRowEarlyOutcome([{ correct: true }, { correct: false }, { correct: true }]),
    ).toBe('pass')
    expect(
      checkRowEarlyOutcome([{ correct: true }, { correct: false }, { correct: false }]),
    ).toBe('fail')
  })

  it('never generates identical consecutive items in a row', () => {
    for (let run = 0; run < 100; run++) {
      const dirs = generateRowDirections(3)
      const letters = generateRowLetters(3)
      expect(dirs).toHaveLength(3)
      expect(letters).toHaveLength(3)
      for (let i = 1; i < 3; i++) {
        expect(dirs[i]).not.toBe(dirs[i - 1])
        expect(letters[i]).not.toBe(letters[i - 1])
      }
    }
  })

  it('steps up to 1.0 when starting row 0.8 fails, and finishes 1.1 if 1.0 also fails', () => {
    const row08Fail = {
      logmar: LOGMAR_ROWS[START_ROW_INDEX],
      passed: false,
    }
    const step1 = decideNextStaircaseStep(START_ROW_INDEX, false, [row08Fail])
    expect(step1.done).toBe(false)
    expect(step1.nextRowIndex).toBe(0)

    const row10Fail = { logmar: 1.0, passed: false }
    const step2 = decideNextStaircaseStep(0, false, [row08Fail, row10Fail])
    expect(step2.done).toBe(true)
    expect(step2.bestLogMar).toBe(1.1)
  })

  it('steps down while passing and returns smallest passed logMAR on fail', () => {
    const row08Pass = { logmar: 0.8, passed: true }
    const s1 = decideNextStaircaseStep(1, true, [row08Pass])
    expect(s1.done).toBe(false)
    expect(s1.nextRowIndex).toBe(2)

    const row06Pass = { logmar: 0.6, passed: true }
    const row04Fail = { logmar: 0.4, passed: false }
    const s2 = decideNextStaircaseStep(3, false, [row08Pass, row06Pass, row04Fail])
    expect(s2.done).toBe(true)
    expect(s2.bestLogMar).toBe(0.6)
  })
})

describe('detectOptimalViewingProfile', () => {
  it('Telegram Desktop (tor oyna, sensorsiz) — kompyuter', () => {
    expect(detectOptimalViewingProfile({ screenW: 1920, screenH: 1080, touch: false }).deviceKind).toBe('desktop')
  })
  it('telefon — mobile, 60 sm', () => {
    const p = detectOptimalViewingProfile({ screenW: 390, screenH: 844, touch: true })
    expect(p).toMatchObject({ deviceKind: 'mobile', distanceMm: 600 })
  })
  it('iPad (trackpad bilan ham) — tablet, 5.2 px/mm', () => {
    expect(detectOptimalViewingProfile({ screenW: 820, screenH: 1180, touch: true })).toMatchObject({ deviceKind: 'tablet', pxPerMm: 5.2 })
  })
})

describe('halqa qatori (qurilmadagi RING_RULE: 4 tadan 3 tasi)', () => {
  it('3 ta to‘g‘ri — o‘tdi, 2 ta to‘g‘ri yetmaydi', async () => {
    const { checkRowEarlyOutcome, RING_ROW_RULE } = await import('./optotype')
    const t = (arr: boolean[]) => arr.map((correct) => ({ correct }))
    expect(checkRowEarlyOutcome(t([true, true]), RING_ROW_RULE)).toBe('continue')
    expect(checkRowEarlyOutcome(t([true, true, true]), RING_ROW_RULE)).toBe('pass')
    expect(checkRowEarlyOutcome(t([true, false, true, true]), RING_ROW_RULE)).toBe('pass')
    expect(checkRowEarlyOutcome(t([true, false, true, false]), RING_ROW_RULE)).toBe('fail')
    // harflar o'zgarmagan: 3 tadan 2 tasi
    expect(checkRowEarlyOutcome(t([true, true]))).toBe('pass')
  })
})
