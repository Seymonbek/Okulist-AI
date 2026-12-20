import { describe, expect, it } from 'vitest'
import { classifyEyeClosure } from './faceEyeGuard'
import {
  GOLOVIN_DECIMALS,
  LOGMAR_ROWS,
  MAX_LETTERS_PER_EYE,
  START_ROW_INDEX,
  WORSE_THAN_CHART_LOGMAR,
  advanceGolovin,
  initialGolovin,
  type GolovinState,
} from './optotype'

function run(answer: (rowIdx: number, nth: number) => boolean) {
  let st: GolovinState = initialGolovin(START_ROW_INDEX)
  const shownRows: number[] = []
  for (let i = 0; i < 100; i++) {
    shownRows.push(st.rowIdx)
    const step = advanceGolovin(st, answer(st.rowIdx, i))
    st = step.state
    if (step.finished) return { final: step.finalLogMar, shownRows, letters: i + 1 }
  }
  throw new Error('zinapoya tugamadi')
}

const dec = (logMar: number) => GOLOVIN_DECIMALS[LOGMAR_ROWS.indexOf(logMar)]

describe('Golovin zinapoyasi (bitta harf, kichrayib boradi)', () => {
  it("hammasini ko'radi: 0.3 dan 1.0 gacha har harfda kichrayadi, natija 1.0", () => {
    const r = run(() => true)
    expect(r.shownRows.slice(0, 8)).toEqual([2, 3, 4, 5, 6, 7, 8, 9])
    expect(dec(r.final)).toBe(1.0)
    expect(r.letters).toBeLessThanOrEqual(9)
  })

  it("0.6 gacha ko'radigan bemor — natija 0.6, kam harf", () => {
    const sees = GOLOVIN_DECIMALS.indexOf(0.6)
    const r = run((row) => row <= sees)
    expect(dec(r.final)).toBe(0.6)
    expect(r.letters).toBeLessThanOrEqual(9)
  })

  it("bitta tasodifiy xato (ovoz noto'g'ri tanildi) natijani buzmaydi", () => {
    const sees = GOLOVIN_DECIMALS.indexOf(0.8)
    const r = run((row, nth) => nth !== 1 && row <= sees) // 2-harf xato eshitildi
    expect(dec(r.final)).toBe(0.8)
  })

  it("tasodifan topilgan kichik harf natijani oshirmaydi", () => {
    const sees = GOLOVIN_DECIMALS.indexOf(0.5)
    let lucky = true
    const r = run((row) => {
      if (row === sees + 1 && lucky) {
        lucky = false
        return true
      }
      return row <= sees
    })
    expect(dec(r.final)).toBe(0.5)
  })

  it("0.1 ni ham ko'rmasa — jadvaldan past", () => {
    expect(run(() => false).final).toBe(WORSE_THAN_CHART_LOGMAR)
  })

  it('har qanday javoblarda test tugaydi va harf limitidan oshmaydi', () => {
    let seed = 7
    for (let k = 0; k < 500; k++) {
      const r = run(() => ((seed = (seed * 1103515245 + 12345) % 2147483648) & 1) === 1)
      expect(r.letters).toBeLessThanOrEqual(MAX_LETTERS_PER_EYE)
    }
  })
})

const open = { leftBlink: 0.08, rightBlink: 0.08, leftEar: 0.28, rightEar: 0.28, leftStd: 30, rightStd: 30 }

describe("ko'z yopilishini solishtirib aniqlash", () => {
  it("ikkala ko'z ochiq — hech biri yopiq emas", () => {
    expect(classifyEyeClosure(open)).toEqual({ leftClosed: false, rightClosed: false })
  })

  it("o'ng ko'z yumilganda chap ko'z ham qisilsa ham — faqat o'ng yopiq", () => {
    // eski qoida: chap blink 0.4 ≥ 0.36 → chap ham "yopiq" deb hisoblanardi
    const r = classifyEyeClosure({ ...open, rightBlink: 0.85, leftBlink: 0.4, rightEar: 0.12, leftEar: 0.2 })
    expect(r).toEqual({ leftClosed: false, rightClosed: true })
  })

  it("chap ko'z kaft bilan to'silgan", () => {
    expect(classifyEyeClosure({ ...open, leftStd: 8, rightStd: 32 })).toEqual({ leftClosed: true, rightClosed: false })
  })

  it("uzoqdan shovqinli EAR yolg'iz o'zi ko'zni yopiq qilmaydi", () => {
    expect(classifyEyeClosure({ ...open, leftEar: 0.17, rightEar: 0.19 })).toEqual({ leftClosed: false, rightClosed: false })
  })

  it("ikkala ko'z yumilgan — ishonchsiz, hech biri tasdiqlanmaydi", () => {
    const r = classifyEyeClosure({ ...open, leftBlink: 0.9, rightBlink: 0.9, leftStd: 8, rightStd: 30 })
    expect(r.leftClosed && r.rightClosed).toBe(false)
  })
})

describe("o'ng ko'zni yopganda (2-test) muammolari", () => {
  it("o'ng ko'z kaft ostida, MediaPipe 'yumildi' qiymati teskari tomonda — baribir o'ng yopiq", () => {
    // Avval: kaft belgisi o'ngda, blink belgisi chapda → ikkalasi ham bekor → "yopilmagan"
    const r = classifyEyeClosure({ ...open, rightStd: 12, leftStd: 30, leftBlink: 0.7, rightBlink: 0.1 })
    expect(r).toEqual({ leftClosed: false, rightClosed: true })
  })

  it("yorug' kaft (tekstura va yorqinlik farq qilmaydi), lekin qorachiq qorasi yo'q — yopiq", () => {
    const r = classifyEyeClosure({
      ...open,
      rightStd: 27, leftStd: 30, rightMean: 125, leftMean: 120,
      rightContrast: 0.12, leftContrast: 0.45,
    })
    expect(r).toEqual({ leftClosed: false, rightClosed: true })
  })

  it("ikkala ko'z ochiq, kontrast yaqin — yopiq emas", () => {
    const r = classifyEyeClosure({ ...open, rightContrast: 0.4, leftContrast: 0.45 })
    expect(r).toEqual({ leftClosed: false, rightClosed: false })
  })
})

describe("kaft bilan to'silgan ko'z (yorug'lik nisbiy)", () => {
  it("o'ng ko'z kaft soyasida — tekstura bir oz bo'lsa ham yopiq", () => {
    const r = classifyEyeClosure({ ...open, rightStd: 22, leftStd: 30, rightMean: 70, leftMean: 120 })
    expect(r).toEqual({ leftClosed: false, rightClosed: true })
  })

  it("yuzning bir tomoni qorong'iroq, lekin ikkala ko'z ochiq — yopiq emas", () => {
    const r = classifyEyeClosure({ ...open, rightStd: 29, leftStd: 31, rightMean: 80, leftMean: 120 })
    expect(r).toEqual({ leftClosed: false, rightClosed: false })
  })
})

import { nextCropRegion } from './faceEyeGuard'

describe('yuz kesimini kuzatish', () => {
  it("yuz topilmasa — butun kadr va markaz qismlari navbat bilan qidiriladi", () => {
    const sizes = [0, 1, 2, 3].map((m) => nextCropRegion(null, null, 1280, 720, m).size)
    expect(sizes).toEqual([720, 432, 252, 720])
    const c = nextCropRegion(null, null, 1280, 720, 0)
    expect(c.x).toBe(280) // markazda
  })

  it("1,5 m dagi kichik yuzga kesim yaqinlashadi (ko'z kattalashadi)", () => {
    let crop = nextCropRegion(null, null, 1280, 720, 0) // 720 px
    // yuz butun kadrda ~40 px: kesim ichida 40/720
    for (let i = 0; i < 12; i++) {
      const faceNorm = 40 / crop.size
      const cx = (640 - crop.x) / crop.size
      const cy = (360 - crop.y) / crop.size
      crop = nextCropRegion(crop, { x0: cx - faceNorm / 2, y0: cy - faceNorm / 2, x1: cx + faceNorm / 2, y1: cy + faceNorm / 2 }, 1280, 720, 0)
    }
    expect(crop.size).toBeLessThan(200) // 720 → ~160: yuz 320 px kanvasda ~80 px bo'ladi
    expect(Math.abs(crop.x + crop.size / 2 - 640)).toBeLessThan(2)
  })

  it('kesim kadrdan chiqib ketmaydi', () => {
    const c = nextCropRegion({ x: 1200, y: 650, size: 200 }, { x0: 0.8, y0: 0.8, x1: 1, y1: 1 }, 1280, 720, 0)
    expect(c.x + c.size).toBeLessThanOrEqual(1280)
    expect(c.y + c.size).toBeLessThanOrEqual(720)
    expect(c.x).toBeGreaterThanOrEqual(0)
  })
})
