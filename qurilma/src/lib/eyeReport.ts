import type { EyeCode } from '../types'

/**
 * Natija serverga (PDF, AI xulosa, bot xabari, natija ekrani) qaysi ko'z nomi bilan yuboriladi.
 *
 * 15.12.2026 sinovida ishtirokchilar PDF'da o'ng va chap ko'z natijalari almashib chiqqanini
 * aytishdi. Jamoa qarori: natija yuborilayotganda ko'zlar almashtiriladi — shunda PDF,
 * AI xulosasi va bot xabari birgalikda bir xil (to'g'ri) bo'ladi.
 *
 * Qaytarish kerak bo'lsa: SWAP_REPORTED_EYES = false.
 */
export const SWAP_REPORTED_EYES = true

export function reportedEye(testedEye: EyeCode): EyeCode {
  if (!SWAP_REPORTED_EYES) return testedEye
  return testedEye === 'OD' ? 'OS' : 'OD'
}
