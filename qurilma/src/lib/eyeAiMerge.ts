/**
 * Telefon o'lchovi (eyePhotoAnalysis) va AI ikkinchi fikrini (server /api/eye-scan/ai) birlashtirish.
 *
 * Qoida: ikkalasi bir xil desa — natija mustahkamroq. Biri "me'yorda", ikkinchisi "belgi bor"
 * desa — "noaniq" (borderline): qayta olish yoki okulistga ko'rsatish tavsiya qilinadi.
 * Bu noto'g'ri natijaga qarshi asosiy himoya.
 */
import type { Finding, FindingLevel } from './eyePhotoAnalysis'

export type AiSign = 'absent' | 'possible' | 'present' | 'unclear'
export type AiSignCode =
  | 'redness'
  | 'subconjunctival_hemorrhage'
  | 'ptosis'
  | 'eyelid_swelling'
  | 'eyelid_lesion'
  | 'discharge'
  | 'pterygium'
  | 'pupil_opacity'
  | 'yellow_sclera'
export type AiUrgency = 'none' | 'routine' | 'soon' | 'urgent'

export interface EyeAiResult {
  image_usable: boolean
  quality_issues: string[]
  OD: Record<AiSignCode, AiSign>
  OS: Record<AiSignCode, AiSign>
  misalignment: AiSign
  urgency: AiUrgency
  summary_uz: string
  summary_ru: string
  model?: string
  elapsed_ms?: number
}

export type MergedId = Finding['id'] | Exclude<AiSignCode, 'redness' | 'ptosis' | 'pupil_opacity' | 'yellow_sclera'>

export interface MergedFinding {
  id: MergedId
  level: FindingLevel
  agreement: 'agree' | 'disagree' | 'phone_only' | 'ai_only'
  local?: Finding
  ai?: { OD?: AiSign; OS?: AiSign; both?: AiSign }
}

const LOCAL_TO_AI: Partial<Record<Finding['id'], AiSignCode | 'misalignment'>> = {
  ptosis: 'ptosis',
  redness: 'redness',
  yellow: 'yellow_sclera',
  pupil: 'pupil_opacity',
  alignment: 'misalignment',
}

export const AI_ONLY_CODES = [
  'subconjunctival_hemorrhage',
  'eyelid_swelling',
  'eyelid_lesion',
  'discharge',
  'pterygium',
] as const

const ORDER: FindingLevel[] = ['unknown', 'ok', 'borderline', 'attention']
const worst = (...l: FindingLevel[]) => l.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), 'unknown')

export function aiSignLevel(s: AiSign | undefined): FindingLevel {
  if (s === 'present') return 'attention'
  if (s === 'possible') return 'borderline'
  if (s === 'absent') return 'ok'
  return 'unknown'
}

const abnormal = (l: FindingLevel) => l === 'borderline' || l === 'attention'

export function mergeFindings(local: Finding[], ai: EyeAiResult | null): MergedFinding[] {
  if (!ai || !ai.image_usable) {
    return local.map((f) => ({ id: f.id, level: f.level, agreement: 'phone_only', local: f }))
  }
  const out: MergedFinding[] = []
  for (const f of local) {
    const code = LOCAL_TO_AI[f.id]
    if (!code) {
      out.push({ id: f.id, level: f.level, agreement: 'phone_only', local: f })
      continue
    }
    const aiPart =
      code === 'misalignment' ? { both: ai.misalignment } : { OD: ai.OD[code], OS: ai.OS[code] }
    const aiLevel =
      code === 'misalignment' ? aiSignLevel(ai.misalignment) : worst(aiSignLevel(ai.OD[code]), aiSignLevel(ai.OS[code]))

    if (aiLevel === 'unknown') {
      out.push({ id: f.id, level: f.level, agreement: 'phone_only', local: f, ai: aiPart })
    } else if (f.level === 'unknown') {
      out.push({ id: f.id, level: aiLevel, agreement: 'ai_only', local: f, ai: aiPart })
    } else if (abnormal(f.level) === abnormal(aiLevel)) {
      out.push({ id: f.id, level: worst(f.level, aiLevel), agreement: 'agree', local: f, ai: aiPart })
    } else {
      out.push({ id: f.id, level: 'borderline', agreement: 'disagree', local: f, ai: aiPart })
    }
  }
  for (const code of AI_ONLY_CODES) {
    const level = worst(aiSignLevel(ai.OD[code]), aiSignLevel(ai.OS[code]))
    if (abnormal(level)) {
      out.push({ id: code, level, agreement: 'ai_only', ai: { OD: ai.OD[code], OS: ai.OS[code] } })
    }
  }
  return out
}

export function mergedOverall(items: MergedFinding[], ai: EyeAiResult | null): FindingLevel {
  let level = worst(...items.map((i) => i.level))
  if (ai?.image_usable && (ai.urgency === 'soon' || ai.urgency === 'urgent')) level = worst(level, 'attention')
  return level
}
