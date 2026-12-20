import { translations } from '../i18n/translations'
import type {
  AdviceCard,
  EyeMetric,
  EyeTestResultPayload,
  LangCode,
  Overall,
  SessionEvaluation,
  Severity,
} from '../types'
import advice from './advice.json'

/**
 * Serverga ulanmasdan (demo / oflayn) natijani baholash.
 * Qoidalar api/app/services/rules.py bilan bir xil bo'lishi shart; tavsiya matnlari
 * api/app/data/advice.json nusxasidan olinadi (localEvaluator.test.ts ikkalasini solishtiradi).
 */

/** Ko'rish o'tkirligidan tashqari testlar natijasi (sayt formati bilan bir xil). */
export interface LocalExtras {
  color?: {
    errors: number
    controlPassed: boolean
    protanDeutanErrors?: number
    tritanErrors?: number
  }
  astig?: { unequal_lines: boolean }
  amsler?: { has_anomaly: boolean }
  near?: { difficulty: boolean }
  /** Ko'z rasmi tahlili (To'liq test oxirida): rules.py eye_photo_card bilan bir xil qoida */
  eyePhoto?: EyePhotoSummary
}

export interface EyePhotoSummary {
  findings: { id: string; level: string }[]
  ai_urgency: string | null
}

type AdviceLang = 'uz-latn' | 'uz-cyrl' | 'ru'
interface AdviceText {
  what_detected: string
  what_it_could_mean: string
  actions: string[]
  timeframe: string
  specialist: string
}
type AdviceRule = { id: string; severity: Severity } & Record<AdviceLang, AdviceText>

const RULES: Record<string, AdviceRule> = Object.fromEntries(
  (advice.rules as AdviceRule[]).map((r) => [r.id, r]),
)

const RANK: Record<Overall, number> = {
  incomplete: -1,
  invalid: -1,
  green: 0,
  yellow: 1,
  red: 2,
  emergency: 3,
}

export function classifyEye(logmar: number): Severity {
  if (logmar <= 0.1 + 1e-9) return 'green'
  if (logmar <= 0.3 + 1e-9) return 'yellow'
  return 'red'
}

/** Rang testi: nazorat o'tmasa — yaroqsiz; 2+ xato yoki ko'k-sariq plastina xato — kuzatish. */
export function colorSeverity(color: NonNullable<LocalExtras['color']>): Overall {
  if (!color.controlPassed) return 'invalid'
  if (color.errors >= 2 || (color.tritanErrors ?? 0) >= 1) return 'yellow'
  return 'green'
}

function card(id: string, lang: LangCode): AdviceCard {
  const rule = RULES[id]
  const text = rule[lang as AdviceLang] ?? rule['uz-latn']
  return { id, severity: rule.severity, ...text }
}

function colorInvalidCard(lang: LangCode): AdviceCard {
  const ru = lang === 'ru'
  return {
    id: 'color_control_invalid',
    severity: 'yellow',
    what_detected: ru
      ? 'Контрольная цветная пластина не распознана — результат недействителен.'
      : "Rang testining nazorat plastinasi o'tilmadi — natija haqiqiy emas.",
    what_it_could_mean: ru
      ? 'Вероятно, низкая яркость экрана или включён фильтр синего света.'
      : "Ekran yorug'ligi past yoki ko'k nur filtri (Night Shift) yoqilgan bo'lishi mumkin.",
    actions: [
      ru
        ? 'Повысьте яркость экрана, отключите фильтр синего света и повторите тест.'
        : "Ekran yorug'ligini ko'taring, Night Shift rejimini o'chiring va testni qayta o'tkazing.",
    ],
    timeframe: ru ? 'Повторный тест' : 'Qayta sinov',
    specialist: 'Oftalmolog',
  }
}

function incompleteCard(lang: LangCode): AdviceCard {
  const ru = lang === 'ru'
  return {
    id: 'session_incomplete',
    severity: 'yellow',
    what_detected: ru ? 'Тест не завершён — результат не рассчитан.' : 'Test yakunlanmadi — natija hisoblanmadi.',
    what_it_could_mean: ru ? 'Измерения не были получены.' : "Test o'lchovlari olinmadi.",
    actions: [ru ? 'Пройдите проверку заново от начала до конца.' : "Tekshiruvni boshidan oxirigacha qayta o'ting."],
    timeframe: ru ? 'Сейчас' : 'Hozir',
    specialist: 'Optometrist',
  }
}

export function evaluateLocally(
  lang: LangCode,
  od: EyeTestResultPayload | null,
  os: EyeTestResultPayload | null,
  ageYears: number | null,
  extras: LocalExtras = {},
): SessionEvaluation {
  const t = translations[lang]
  const eyeMetrics: Record<string, EyeMetric> = {}
  const cards: AdviceCard[] = []
  let overall: Overall = 'green'
  const bump = (sev: Overall) => {
    if (RANK[sev] > RANK[overall]) overall = sev
  }
  const result = (): SessionEvaluation => ({
    session_id: 'local-offline',
    overall,
    disclaimer: t.disclaimerFull,
    summary_text: statusLabel(lang, overall),
    doctor_review_required: true,
    eye_metrics: eyeMetrics,
    cards,
    finished_at: new Date().toISOString(),
  })

  // Hech narsa o'lchanmagan bo'lsa «Yaxshi» deb bo'lmaydi (rules.py: incomplete)
  if (!od && !os && !extras.color && !extras.astig && !extras.amsler && !extras.near && !extras.eyePhoto) {
    overall = 'incomplete'
    cards.push(incompleteCard(lang))
    return result()
  }

  if (ageYears !== null && ageYears < 6) {
    bump('yellow')
    cards.push(card('va_under_6_notice', lang))
  }

  for (const item of [od, os]) {
    if (!item) continue
    const sev = classifyEye(item.best_logmar)
    eyeMetrics[item.eye] = { logmar: item.best_logmar, decimal: item.decimal, snellen: item.snellen, severity: sev }
    bump(sev)
  }
  const sevs = Object.values(eyeMetrics).map((m) => m.severity)
  if (sevs.includes('red')) cards.push(card('va_red', lang))
  else if (sevs.includes('yellow')) cards.push(card('va_yellow', lang))

  if (od && os && Math.abs(od.best_logmar - os.best_logmar) >= 0.2 - 1e-9) {
    bump('red')
    cards.push(card('va_asymmetry', lang))
  }

  if (extras.color) {
    const sev = colorSeverity(extras.color)
    if (sev === 'invalid') {
      // rules.py kabi: keyingi topilmalar (sariq/qizil) uni bosib o'tadi
      overall = 'invalid'
      cards.push(colorInvalidCard(lang))
    } else if (sev === 'yellow') {
      bump('yellow')
      cards.push(card('color_notice', lang))
    }
  }
  if (extras.amsler?.has_anomaly) {
    bump('red')
    cards.push(card('amsler_red', lang))
  }
  if (extras.astig?.unequal_lines) {
    bump('yellow')
    cards.push(card('astig_notice', lang))
  }
  if (extras.near?.difficulty) {
    bump('yellow')
    cards.push(card('near_yellow', lang))
  }
  if (extras.eyePhoto) {
    // Faqat «shifokorga ko'rsating» darajasidagi belgi yoki AI «tez/bugunoq» desa — sariq (tashxis emas)
    const attention = extras.eyePhoto.findings.filter((f) => f.level === 'attention')
    const urgency = extras.eyePhoto.ai_urgency
    if (attention.length || urgency === 'soon' || urgency === 'urgent') {
      bump('yellow')
      const ru = lang === 'ru'
      cards.push({
        id: 'eye_photo_attention',
        severity: 'yellow',
        what_detected: ru ? 'Анализ фото глаза: найдены внешние признаки.' : "Ko'z rasmi tahlili: tashqi belgilar topildi.",
        what_it_could_mean: ru
          ? 'Это внешние признаки по фото, а не диагноз. Их нужно показать офтальмологу.'
          : "Bu rasmdagi tashqi belgilar, tashxis emas. Ularni okulistga ko'rsatish kerak.",
        actions: [ru ? 'Покажитесь офтальмологу в ближайшие дни.' : "Okulistga yaqin kunlarda ko'rining."],
        timeframe: ru ? 'Ближайшие дни' : 'Yaqin kunlarda',
        specialist: 'Oftalmolog',
      })
    }
  }

  if (cards.length === 0) cards.push(card('va_green', lang))
  return result()
}

/** Natija nomi: yashil/sariq/qizil + «yaroqsiz» va «yakunlanmagan». */
export function statusLabel(lang: LangCode, overall: Overall): string {
  if (overall === 'invalid') {
    return lang === 'ru' ? 'Результат недействителен' : lang === 'uz-cyrl' ? 'Натижа ҳақиқий эмас' : 'Natija haqiqiy emas'
  }
  if (overall === 'incomplete') {
    return lang === 'ru' ? 'Тест не завершён' : lang === 'uz-cyrl' ? 'Тест якунланмади' : 'Test yakunlanmadi'
  }
  return translations[lang].severityLabels[overall]
}
