/**
 * Bemor faolligi signali. Harf testida bemor ekranga tegmaydi (faqat gapiradi), shuning uchun
 * ovozli javob va xodim tugmasi ham "faollik" hisoblanadi — aks holda App.tsx dagi
 * 120 soniyalik maxfiylik taymeri test o'rtasida ekranni tozalab yuborardi.
 */
export const KIOSK_ACTIVITY_EVENT = 'kiosk-activity'

export function markKioskActivity(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(KIOSK_ACTIVITY_EVENT))
}
