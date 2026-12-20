import type { TestMethod } from '../components/TestPrepView'
import type { SessionKind, TestMode } from '../types'

export interface ScreeningPlan {
  /** Sessiya turi: «To'liq test» / «Harf + Rang» da o'zgarmaydi (rang va skaner keyin keladi) */
  kind: SessionKind
  /** Birinchi bosqich: harf yoki halqa */
  testMode: TestMode
  /** Halqada javob qo'l ishorasi bilan (mikrofonsiz) */
  gestureInput: boolean
}

/**
 * Tayyorgarlikda tanlangan usul birinchi bosqichni belgilaydi:
 *   harfni aytish        → harf testi
 *   ochiq tomonini aytish → halqa (ovoz)
 *   qo'l bilan ko'rsatish → halqa (qo'l)
 * Ketma-ket sessiyalarda (To'liq test: usul → rang → skaner) sessiya turi saqlanadi.
 */
export function screeningPlan(sessionKind: SessionKind, method: TestMethod): ScreeningPlan {
  const testMode: TestMode = method === 'letters' ? 'letters' : 'e_chart'
  const keepsKind = sessionKind === 'combined' || sessionKind === 'full'
  return {
    kind: keepsKind ? sessionKind : testMode,
    testMode,
    gestureInput: method === 'rings_gesture',
  }
}
