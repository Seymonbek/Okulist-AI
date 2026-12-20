import { describe, expect, it } from 'vitest'
import { mergeFindings, mergedOverall, type AiSign, type AiSignCode, type EyeAiResult } from './eyeAiMerge'
import type { Finding } from './eyePhotoAnalysis'

const CODES: AiSignCode[] = [
  'redness',
  'subconjunctival_hemorrhage',
  'ptosis',
  'eyelid_swelling',
  'eyelid_lesion',
  'discharge',
  'pterygium',
  'pupil_opacity',
  'yellow_sclera',
]
const eye = (over: Partial<Record<AiSignCode, AiSign>> = {}) =>
  Object.fromEntries(CODES.map((c) => [c, over[c] ?? 'absent'])) as Record<AiSignCode, AiSign>

const ai = (over: Partial<EyeAiResult> = {}): EyeAiResult => ({
  image_usable: true,
  quality_issues: [],
  OD: eye(),
  OS: eye(),
  misalignment: 'absent',
  urgency: 'none',
  summary_uz: '',
  summary_ru: '',
  ...over,
})

const local = (over: Partial<Record<Finding['id'], Finding['level']>> = {}): Finding[] =>
  (['ptosis', 'retraction', 'alignment', 'redness', 'yellow', 'pupil'] as Finding['id'][]).map((id) => ({
    id,
    level: over[id] ?? 'ok',
    values: {},
  }))

const get = (items: ReturnType<typeof mergeFindings>, id: string) => items.find((i) => i.id === id)!

describe('mergeFindings', () => {
  it("AI bo'lmasa faqat telefon natijasi", () => {
    const m = mergeFindings(local({ redness: 'attention' }), null)
    expect(m.every((i) => i.agreement === 'phone_only')).toBe(true)
    expect(get(m, 'redness').level).toBe('attention')
  })

  it("ikkalasi belgi ko'rsa — tasdiqlanadi", () => {
    const m = mergeFindings(local({ redness: 'borderline' }), ai({ OD: eye({ redness: 'present' }) }))
    expect(get(m, 'redness')).toMatchObject({ agreement: 'agree', level: 'attention' })
  })

  it('zid natija — noaniq (borderline)', () => {
    const m = mergeFindings(local({ ptosis: 'attention' }), ai())
    expect(get(m, 'ptosis')).toMatchObject({ agreement: 'disagree', level: 'borderline' })
    const m2 = mergeFindings(local(), ai({ misalignment: 'present' }))
    expect(get(m2, 'alignment')).toMatchObject({ agreement: 'disagree', level: 'borderline' })
  })

  it("AI 'unclear' desa telefon natijasi qoladi", () => {
    const m = mergeFindings(local({ pupil: 'borderline' }), ai({ OD: eye({ pupil_opacity: 'unclear' }), OS: eye({ pupil_opacity: 'unclear' }) }))
    expect(get(m, 'pupil')).toMatchObject({ agreement: 'phone_only', level: 'borderline' })
  })

  it("faqat AI ko'radigan belgilar qo'shiladi, me'yordagilari qo'shilmaydi", () => {
    const m = mergeFindings(local(), ai({ OS: eye({ pterygium: 'possible' }) }))
    expect(get(m, 'pterygium')).toMatchObject({ agreement: 'ai_only', level: 'borderline' })
    expect(m.find((i) => i.id === 'discharge')).toBeUndefined()
  })

  it("yaroqsiz rasmda AI hisobga olinmaydi", () => {
    const m = mergeFindings(local(), ai({ image_usable: false, OD: eye({ redness: 'present' }) }))
    expect(get(m, 'redness').level).toBe('ok')
  })

  it("AI shoshilinch desa umumiy daraja 'attention'", () => {
    const a = ai({ urgency: 'soon' })
    expect(mergedOverall(mergeFindings(local(), a), a)).toBe('attention')
    const b = ai()
    expect(mergedOverall(mergeFindings(local(), b), b)).toBe('ok')
  })
})
