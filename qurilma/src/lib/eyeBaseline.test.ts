import { describe, expect, it } from 'vitest'
import { BASELINE_MIN_FRAMES, classifyEyeClosure, createBaseline, updateBaseline, type EyeClosureSignals } from './faceEyeGuard'

const base: EyeClosureSignals = { leftBlink: 0.08, rightBlink: 0.08, leftEar: 0.28, rightEar: 0.28, leftStd: 30, rightStd: 30, leftMean: 120, rightMean: 120 }

function calibrated(open: Partial<EyeClosureSignals>) {
  const b = createBaseline()
  for (let i = 0; i < BASELINE_MIN_FRAMES + 2; i++) updateBaseline(b, { ...base, ...open })
  return b
}

describe("shaxsiy kalibrlash (ochiq ko'z bazasi)", () => {
  it("bir qovog'i tabiiy pastroq odam: ochiq ko'z 'yumuq' deb adashtirilmaydi", () => {
    // ikkala ko'z ochiq, lekin chap qovoq tabiiy pastroq (blink 0.48)
    const open = { leftBlink: 0.48, rightBlink: 0.4, leftEar: 0.2, rightEar: 0.24 }
    const frame = { ...base, ...open, rightBlink: 0.2 }
    // kalibrlashsiz: eski qoida chap ko'zni yopiq deb hisoblaydi (xato)
    expect(classifyEyeClosure(frame).leftClosed).toBe(true)
    // kalibrlash bilan: to'g'ri — hech biri yopiq emas
    const b = calibrated({ leftBlink: 0.46, rightBlink: 0.4, leftEar: 0.2, rightEar: 0.22 })
    expect(classifyEyeClosure(frame, b)).toEqual({ leftClosed: false, rightClosed: false })
  })

  it("ko'zi tor odam haqiqatan yumganda — aniqlanadi", () => {
    const b = calibrated({ leftBlink: 0.3, rightBlink: 0.3, leftEar: 0.17, rightEar: 0.17 })
    const closingRight = { ...base, leftBlink: 0.34, rightBlink: 0.8, leftEar: 0.16, rightEar: 0.07 }
    expect(classifyEyeClosure(closingRight, b)).toEqual({ leftClosed: false, rightClosed: true })
  })

  it("bitta ko'z yopiq kadrlar bazaga qo'shilmaydi", () => {
    const b = createBaseline()
    expect(updateBaseline(b, { ...base, leftBlink: 0.85, leftEar: 0.06 })).toBe(false)
    expect(b.n).toBe(0)
  })

  it('baza yetarli bo\'lmasa — umumiy qoida ishlaydi', () => {
    const b = createBaseline()
    updateBaseline(b, base)
    const r = classifyEyeClosure({ ...base, leftBlink: 0.85, leftEar: 0.07 }, b)
    expect(r).toEqual({ leftClosed: true, rightClosed: false })
  })
})

describe("kaft belgisi (qurilmadan ko'chirilgan kontrast)", () => {
  it("bir tomonda kaft (kontrast yo'qolgan) — qovoq signallari zid bo'lsa ham kaft ustun", () => {
    const s: EyeClosureSignals = {
      ...base,
      // MediaPipe kaft ostidagi ko'zni taxmin qiladi: ikkala ko'z ham "yumilgandek"
      leftBlink: 0.7,
      rightBlink: 0.65,
      leftContrast: 0.1,
      rightContrast: 0.45,
    }
    expect(classifyEyeClosure(s)).toEqual({ leftClosed: true, rightClosed: false })
  })

  it("kalibrlangan bazada ham kaft belgisi ishlaydi", () => {
    const b = createBaseline()
    for (let i = 0; i < BASELINE_MIN_FRAMES; i++) updateBaseline(b, { ...base, leftContrast: 0.4, rightContrast: 0.4 })
    const covered: EyeClosureSignals = { ...base, rightStd: 8, rightContrast: 0.05, leftContrast: 0.42 }
    expect(classifyEyeClosure(covered, b)).toEqual({ leftClosed: false, rightClosed: true })
  })
})
