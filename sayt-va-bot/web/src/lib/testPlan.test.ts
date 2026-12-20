import { describe, expect, it } from 'vitest'
import { screeningPlan } from './testPlan'

describe("To'liq test: tanlangan usul birinchi bosqichni belgilaydi", () => {
  it('harfni aytish → harf testi, keyin rang va skaner (sessiya combined qoladi)', () => {
    expect(screeningPlan('combined', 'letters')).toEqual({ kind: 'combined', testMode: 'letters', gestureInput: false })
  })
  it('ochiq tomonini aytish → halqa (ovoz), keyin rang va skaner', () => {
    expect(screeningPlan('combined', 'rings_voice')).toEqual({ kind: 'combined', testMode: 'e_chart', gestureInput: false })
  })
  it("qo'l bilan ko'rsatish → halqa (qo'l), keyin rang va skaner", () => {
    expect(screeningPlan('combined', 'rings_gesture')).toEqual({ kind: 'combined', testMode: 'e_chart', gestureInput: true })
  })
  it('alohida harf testida usul sessiya turini ham belgilaydi', () => {
    expect(screeningPlan('letters', 'rings_voice').kind).toBe('e_chart')
    expect(screeningPlan('e_chart', 'letters').kind).toBe('letters')
  })
})
