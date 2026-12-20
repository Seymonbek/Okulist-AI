import { describe, expect, it } from 'vitest'
import { distanceStatus } from './distanceGate'

describe('distanceStatus', () => {
  it('1.5 m maqsad: 1.2–1.8 m oralig\'i — ok', () => {
    expect(distanceStatus(150, 150)).toBe('ok')
    expect(distanceStatus(115, 150)).toBe('ok')
    expect(distanceStatus(185, 150)).toBe('ok')
  })
  it('1 m — juda yaqin, 2 m — juda uzoq', () => {
    expect(distanceStatus(100, 150)).toBe('too_close')
    expect(distanceStatus(200, 150)).toBe('too_far')
  })
  it("o'lchov yo'q — unknown (test to'silmaydi)", () => {
    expect(distanceStatus(null, 150)).toBe('unknown')
    expect(distanceStatus(Number.NaN, 150)).toBe('unknown')
  })
})
