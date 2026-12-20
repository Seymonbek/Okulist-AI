/**
 * Bemor to'g'ri masofada turibdimi. Harf o'lchami masofaga qarab hisoblanadi: 1.5 m o'rniga
 * 1 m da tursa harf 1.5 baravar katta ko'rinadi va natija ~2 qator yaxshi chiqadi.
 *
 * Kamera masofani ko'z orasidagi masofadan taxmin qiladi (odamlarda 5.5–7 sm farq qiladi),
 * shuning uchun chegara keng: ±25%. Kamera o'lchay olmasa — 'unknown' (test to'silmaydi,
 * xodim masofani poldagi belgidan kuzatadi).
 */
export type DistanceStatus = 'ok' | 'too_close' | 'too_far' | 'unknown'

export const DISTANCE_TOLERANCE = 0.25

export function distanceStatus(measuredCm: number | null | undefined, targetCm: number): DistanceStatus {
  if (measuredCm == null || !Number.isFinite(measuredCm) || measuredCm <= 0 || targetCm <= 0) return 'unknown'
  const rel = (measuredCm - targetCm) / targetCm
  if (rel < -DISTANCE_TOLERANCE) return 'too_close'
  if (rel > DISTANCE_TOLERANCE) return 'too_far'
  return 'ok'
}
