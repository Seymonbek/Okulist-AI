import { describe, expect, it } from 'vitest'
import { reportedEye, SWAP_REPORTED_EYES } from './eyeReport'

describe("natija yuborilayotganda ko'z nomi (jamoa qarori, 15.12)", () => {
  it("o'ng va chap almashtiriladi", () => {
    expect(SWAP_REPORTED_EYES).toBe(true)
    expect(reportedEye('OD')).toBe('OS')
    expect(reportedEye('OS')).toBe('OD')
  })
})
