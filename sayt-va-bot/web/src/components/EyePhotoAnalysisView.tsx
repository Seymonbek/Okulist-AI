import { m } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  HelpCircle,
  ImageUp,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { analyzeEyesWithAi, getEyeScanStatus, hasAuthToken, postValidationRecords } from '../lib/api'
import { getValidationParticipant } from './ValidationView'
import {
  mergeFindings,
  mergedOverall,
  type AiSign,
  type EyeAiResult,
  type MergedFinding,
} from '../lib/eyeAiMerge'
import {
  analyzeFrame,
  combineFrames,
  type EyeMeasure,
  type EyePhotoReport,
  poseFromMatrix,
  type Finding,
  type FindingLevel,
  type HeadPose,
  type Pt,
  type QualityIssue,
  type Side,
} from '../lib/eyePhotoAnalysis'
import { getSharedFaceLandmarker } from '../lib/faceEyeGuard'
import type { EyePhotoSummary } from '../lib/localEvaluator'
import type { LangCode } from '../types'

interface Props {
  lang: LangCode
  onBack: () => void
  onStartLetters: () => void
  onOpenDoctorChat: () => void
  /** «To'liq test»ning oxirgi bosqichi: natija umumiy xulosaga qo'shiladi (null — o'tkazib yuborildi) */
  flow?: { onDone: (summary: EyePhotoSummary | null) => void }
}

type Stage = 'intro' | 'camera' | 'analyzing' | 'result' | 'error'

const BURST_FRAMES = 6
const BURST_GAP_MS = 110
const STEADY_MS = 1200

// ───────────────────────── matnlar ─────────────────────────

type Txt = { uz: string; ru: string }

const FINDING_TEXT: Record<
  Finding['id'],
  { title: Txt; ok: Txt; borderline: Txt; attention: Txt; detail: (f: Finding, ru: boolean) => string }
> = {
  ptosis: {
    title: { uz: 'Yuqori qovoq holati', ru: 'Положение верхнего века' },
    ok: { uz: "Qovoqlar me'yorda va ikki ko'zda bir xil.", ru: 'Веки в норме и симметричны.' },
    borderline: {
      uz: "Qovoq biroz past yoki ikki ko'z orasida farq bor. Charchoq ham shunday ko'rsatadi — dam olib qayta tekshiring.",
      ru: 'Веко немного опущено или есть асимметрия. Так бывает и при усталости — повторите после отдыха.',
    },
    attention: {
      uz: "Yuqori qovoq qorachiqqa yaqin tushgan — ptoz belgisi. Okulist ko'rigi tavsiya etiladi.",
      ru: 'Верхнее веко опущено к зрачку — признак птоза. Рекомендуется осмотр офтальмолога.',
    },
    detail: (f, ru) =>
      ru
        ? `MRD1: правый ${f.values.OD} мм, левый ${f.values.OS} мм (норма 4–5 мм)`
        : `MRD1: o'ng ${f.values.OD} mm, chap ${f.values.OS} mm (norma 4–5 mm)`,
  },
  retraction: {
    title: { uz: "Qovoq ko'tarilishi", ru: 'Ретракция века' },
    ok: { uz: "Ko'z oqi irisdan yuqorida ko'rinmaydi.", ru: 'Склера над радужкой не видна.' },
    borderline: {
      uz: "Yuqori qovoq odatdagidan biroz baland. Ko'zni katta ochgan bo'lsangiz, bemalol qarab qayta oling.",
      ru: 'Веко немного выше обычного. Если вы широко открыли глаза — переснимите спокойно.',
    },
    attention: {
      uz: "Yuqori qovoq baland: irisdan yuqorida ko'z oqi ko'rinadi. Qalqonsimon bez bilan bog'liq bo'lishi mumkin — shifokorga ko'rsating.",
      ru: 'Веко поднято: над радужкой видна склера. Возможна связь с щитовидной железой — покажитесь врачу.',
    },
    detail: (f, ru) =>
      ru ? `MRD1: ${f.values.OD} / ${f.values.OS} мм (выше 6.5 мм — ретракция)` : `MRD1: ${f.values.OD} / ${f.values.OS} mm (6.5 mm dan yuqori — retraksiya)`,
  },
  alignment: {
    title: { uz: "Ko'zlar parallelligi (g'ilaylik)", ru: 'Параллельность глаз (косоглазие)' },
    ok: { uz: "Ikki ko'z bir nuqtaga qaramoqda.", ru: 'Оба глаза смотрят в одну точку.' },
    borderline: {
      uz: "Kichik farq bor. Kameraga to'g'ri qarab qayta tekshiring.",
      ru: 'Есть небольшое расхождение. Повторите, глядя прямо в камеру.',
    },
    attention: {
      uz: "Ko'zlardan biri boshqa tomonga og'gan bo'lishi mumkin (g'ilaylik belgisi). Bolalarda ayniqsa muhim — okulistga ko'rsating.",
      ru: 'Возможно отклонение одного глаза (признак косоглазия). Особенно важно у детей — покажитесь офтальмологу.',
    },
    detail: (f, ru) =>
      f.method === 'reflex'
        ? ru
          ? `Тест Гиршберга: блик на роговице различается на ${f.values.diff} мм (≈${f.values.deg}Δ, призменных диоптрий)`
          : `Hirschberg testi: shox pardadagi yorug'lik aksi ${f.values.diff} mm farq qildi (≈${f.values.deg}Δ, prizma dioptriyasi)`
        : ru
          ? `Блик не найден — по положению радужки: разница ${f.values.diff} мм`
          : `Yorug'lik aksi topilmadi — iris holati bo'yicha: farq ${f.values.diff} mm`,
  },
  redness: {
    title: { uz: "Ko'z oqi qizarishi", ru: 'Покраснение склеры' },
    ok: { uz: "Ko'z oqida qizarish sezilmadi.", ru: 'Покраснения не обнаружено.' },
    borderline: {
      uz: "Biroz qizarish bor: charchoq, quruqlik yoki uyqusizlik bo'lishi mumkin. Ko'zga dam bering.",
      ru: 'Лёгкое покраснение: усталость, сухость или недосып. Дайте глазам отдых.',
    },
    attention: {
      uz: "Ko'z oqi qizargan. Og'riq, yiring, yorug'likdan qamashish yoki ko'rish pasayishi bo'lsa — tezda shifokorga.",
      ru: 'Склера покрасневшая. При боли, гное, светобоязни или снижении зрения — срочно к врачу.',
    },
    detail: (f, ru) =>
      ru
        ? `Индекс красноты (a*): правый ${f.values.OD}, левый ${f.values.OS}; разница ${f.values.diff}`
        : `Qizillik ko'rsatkichi (a*): o'ng ${f.values.OD}, chap ${f.values.OS}; farq ${f.values.diff}`,
  },
  yellow: {
    title: { uz: "Ko'z oqi rangi", ru: 'Цвет склеры' },
    ok: { uz: "Ko'z oqi sarg'ish emas.", ru: 'Желтизны не обнаружено.' },
    borderline: {
      uz: "Ko'z oqi sarg'ish ko'rinmoqda. Iliq chiroq ham shunday ko'rsatadi — kunduzgi yorug'likda qayta tekshiring. Tasdiqlansa, shifokorga (jigar tahlili).",
      ru: 'Склера желтоватая. Тёплый свет даёт такой же эффект — повторите при дневном свете. Если подтвердится — к врачу.',
    },
    attention: { uz: '', ru: '' },
    detail: (f, ru) => (ru ? `Желтизна (b*): ${f.values.OD} / ${f.values.OS}` : `Sarg'ishlik (b*): ${f.values.OD} / ${f.values.OS}`),
  },
  pupil: {
    title: { uz: 'Qorachiq tiniqligi', ru: 'Прозрачность зрачка' },
    ok: { uz: "Qorachiqlar qorong'i va tiniq ko'rinadi.", ru: 'Зрачки тёмные и прозрачные.' },
    borderline: {
      uz: "Qorachiq biroz kulrang ko'rinmoqda. Yaltirash ham sabab bo'lishi mumkin — boshqa yorug'likda qayta oling.",
      ru: 'Зрачок слегка сероватый. Причиной может быть блик — переснимите при другом освещении.',
    },
    attention: {
      uz: "Qorachiq oqish yoki kulrang — katarakta yoki boshqa xiralik belgisi bo'lishi mumkin. Okulist ko'rigi kerak.",
      ru: 'Зрачок белесый или серый — возможный признак катаракты или помутнения. Нужен осмотр офтальмолога.',
    },
    detail: (_f, ru) =>
      ru
        ? 'Начальную катаракту по фото определить нельзя — только выраженное помутнение.'
        : "Boshlang'ich kataraktani rasm orqali aniqlab bo'lmaydi — faqat yaqqol xiralikni.",
  },
}

const QUALITY_TEXT: Record<QualityIssue['id'], Txt> = {
  no_face: { uz: "Yuz topilmadi — kameraga yuzingizni to'liq ko'rsating", ru: 'Лицо не найдено — покажите лицо полностью' },
  too_far: { uz: 'Yaqinroq keling (25–35 sm)', ru: 'Подойдите ближе (25–35 см)' },
  dark: { uz: "Juda qorong'i — yorug' joyga, derazaga yuzlaning", ru: 'Слишком темно — повернитесь к окну или свету' },
  bright: { uz: "Juda yorug' — to'g'ridan tushgan nurdan chetlaning", ru: 'Слишком ярко — уйдите от прямого света' },
  blurry: { uz: 'Rasm xira — telefonni qimirlatmang', ru: 'Размыто — держите телефон неподвижно' },
  tilted: { uz: "Boshni to'g'ri tuting (qiyshaytirmang)", ru: 'Держите голову ровно' },
  turned: { uz: "Kameraga to'g'ridan qarang (boshni burmang)", ru: 'Смотрите прямо, не поворачивайте голову' },
  head_pitch: { uz: "Boshni egmang: telefon ko'z balandligida bo'lsin", ru: 'Не наклоняйте голову: телефон на уровне глаз' },
  eyes_closed: { uz: "Ko'zlarni odatdagidek oching", ru: 'Откройте глаза как обычно' },
  not_looking: { uz: 'Kamera linzasiga qarang', ru: 'Смотрите в объектив камеры' },
}

/** Faqat AI ko'ra oladigan belgilar (telefon o'lchovi ularni hisoblamaydi). */
const AI_ONLY_TEXT: Record<string, { title: Txt; borderline: Txt; attention: Txt }> = {
  subconjunctival_hemorrhage: {
    title: { uz: "Ko'z oqiga qon quyilishi", ru: 'Кровоизлияние под конъюнктиву' },
    borderline: { uz: "Ko'z oqida qizil dog' bo'lishi mumkin.", ru: 'Возможно красное пятно на склере.' },
    attention: {
      uz: "Ko'z oqida qizil dog' ko'rinmoqda. Odatda 1–2 haftada o'tadi, lekin og'riq, jarohat yoki ko'rish pasaysa — shifokorga.",
      ru: 'На склере видно красное пятно. Обычно проходит за 1–2 недели, но при боли, травме или снижении зрения — к врачу.',
    },
  },
  eyelid_swelling: {
    title: { uz: 'Qovoq shishi', ru: 'Отёк века' },
    borderline: { uz: "Qovoq biroz shishgan bo'lishi mumkin.", ru: 'Веко, возможно, слегка отёчно.' },
    attention: { uz: "Qovoq shishgan ko'rinadi — shifokorga ko'rsating.", ru: 'Веко отёчно — покажитесь врачу.' },
  },
  eyelid_lesion: {
    title: { uz: "Qovoqdagi bo'rtma (arpacha va b.)", ru: 'Образование на веке (ячмень и др.)' },
    borderline: { uz: "Qovoq chetida kichik bo'rtma bo'lishi mumkin.", ru: 'Возможно небольшое образование на краю века.' },
    attention: {
      uz: "Qovoqda bo'rtma ko'rinmoqda (arpacha, xalazion yoki boshqa). Okulistga ko'rsating.",
      ru: 'На веке видно образование (ячмень, халязион или другое). Покажитесь офтальмологу.',
    },
  },
  discharge: {
    title: { uz: 'Ajralma (yiring)', ru: 'Выделения' },
    borderline: { uz: "Ko'z burchagida ajralma bo'lishi mumkin.", ru: 'Возможны выделения в уголке глаза.' },
    attention: { uz: "Ko'zda ajralma ko'rinmoqda — infeksiya belgisi bo'lishi mumkin. Shifokorga.", ru: 'Видны выделения — возможный признак инфекции. К врачу.' },
  },
  pterygium: {
    title: { uz: 'Pterigium (ko\'z oqidan o\'sma)', ru: 'Птеригиум' },
    borderline: { uz: "Ko'z oqidan shox pardaga o'sgan to'qima bo'lishi mumkin.", ru: 'Возможно разрастание ткани со склеры на роговицу.' },
    attention: {
      uz: "Ko'z oqidan shox pardaga o'sgan to'qima ko'rinmoqda. Quyosh va changdan saqlaning, okulistga ko'rsating.",
      ru: 'Видно разрастание ткани на роговицу. Берегите глаза от солнца и пыли, покажитесь офтальмологу.',
    },
  },
}

const AGREEMENT_TEXT: Record<MergedFinding['agreement'], Txt> = {
  agree: { uz: 'Telefon o\'lchovi va AI mos', ru: 'Измерение и ИИ совпали' },
  disagree: { uz: "Telefon va AI farq qildi — qayta oling yoki okulistga ko'rsating", ru: 'Измерение и ИИ разошлись — переснимите или покажитесь врачу' },
  phone_only: { uz: "Telefon o'lchovi", ru: 'Измерение на телефоне' },
  ai_only: { uz: 'AI kuzatuvi', ru: 'Наблюдение ИИ' },
}

const URGENCY_TEXT: Record<EyeAiResult['urgency'], Txt> = {
  none: { uz: 'Shoshilinch belgi yo\'q', ru: 'Срочных признаков нет' },
  routine: { uz: "Navbatdagi ko'rikda aytib o'ting", ru: 'Упомяните на плановом осмотре' },
  soon: { uz: "Yaqin kunlarda okulistga ko'rining", ru: 'Покажитесь офтальмологу в ближайшие дни' },
  urgent: { uz: 'Bugunoq shifokorga murojaat qiling', ru: 'Обратитесь к врачу сегодня' },
}

function aiSignText(s: AiSign | undefined, ru: boolean): string {
  if (!s) return '—'
  return {
    absent: ru ? 'нет' : "yo'q",
    possible: ru ? 'возможно' : "bo'lishi mumkin",
    present: ru ? 'есть' : 'bor',
    unclear: ru ? 'неясно' : 'noaniq',
  }[s]
}

const LEVEL_STYLE: Record<FindingLevel, { chip: string; ring: string; icon: typeof CheckCircle2 }> = {
  ok: { chip: 'bg-emerald-500/12 text-[var(--ok)]', ring: 'border-emerald-500/20', icon: CheckCircle2 },
  borderline: { chip: 'bg-amber-500/14 text-[var(--warn)]', ring: 'border-amber-500/30', icon: Info },
  attention: { chip: 'bg-red-500/12 text-[var(--bad)]', ring: 'border-red-500/35', icon: AlertTriangle },
  unknown: { chip: 'bg-slate-500/12 text-[var(--muted)]', ring: 'border-[var(--border)]', icon: HelpCircle },
}

function levelLabel(level: FindingLevel, ru: boolean): string {
  return {
    ok: ru ? 'Норма' : "Me'yorda",
    borderline: ru ? 'Обратите внимание' : "E'tibor bering",
    attention: ru ? 'К врачу' : "Shifokorga ko'rsating",
    unknown: ru ? 'Не определено' : 'Aniqlanmadi',
  }[level]
}

// ───────────────────────── yordamchi ─────────────────────────

interface Capture {
  canvas: HTMLCanvasElement
  landmarks: Pt[]
  pose?: HeadPose
}

function grabFrame(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d', { willReadFrequently: true })!.drawImage(src, 0, 0, w, h)
  return c
}

async function detect(canvas: HTMLCanvasElement): Promise<{ landmarks: Pt[]; pose?: HeadPose } | null> {
  const lm = await getSharedFaceLandmarker()
  const res = lm.detectForVideo(canvas, performance.now())
  const pts = res.faceLandmarks?.[0]
  if (!pts || pts.length < 478) return null
  const matrix = res.facialTransformationMatrixes?.[0]?.data
  return {
    landmarks: pts.map((p) => ({ x: p.x, y: p.y })),
    pose: matrix && matrix.length >= 16 ? poseFromMatrix(matrix) : undefined,
  }
}

function analyzeCapture(cap: Capture): EyePhotoReport | null {
  const ctx = cap.canvas.getContext('2d', { willReadFrequently: true })!
  const px = ctx.getImageData(0, 0, cap.canvas.width, cap.canvas.height)
  return analyzeFrame(px, cap.landmarks, cap.pose)
}

/** AI uchun bitta ko'zning toza (chiziqsiz) kesimi: JPEG base64, ~20–40 KB. */
function cropEyeJpeg(source: HTMLCanvasElement, eye: EyeMeasure): string {
  const pts = [...eye.upperLid, ...eye.lowerLid]
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const w = (Math.max(...xs) - Math.min(...xs)) * 1.8
  const h = w * 0.7
  const c = document.createElement('canvas')
  c.width = 448
  c.height = Math.round(448 * 0.7)
  c.getContext('2d')!.drawImage(source, cx - w / 2, cy - h / 2, w, h, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.88).split(',')[1]
}

// ───────────────────────── ko'z kesimi ─────────────────────────

function EyeCrop({ source, eye, label }: { source: HTMLCanvasElement; eye: EyeMeasure; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const pts = [...eye.upperLid, ...eye.lowerLid]
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const w = (Math.max(...xs) - Math.min(...xs)) * 1.5
    const h = w * 0.62
    const sx = cx - w / 2
    const sy = cy - h / 2
    const W = 480
    const H = Math.round(W * 0.62)
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')!
    ctx.drawImage(source, sx, sy, w, h, 0, 0, W, H)
    const k = W / w
    const T = (p: Pt) => ({ x: (p.x - sx) * k, y: (p.y - sy) * k })

    const line = (arr: Pt[], color: string) => {
      ctx.beginPath()
      arr.map(T).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.stroke()
    }
    line(eye.upperLid, 'rgba(45,212,191,0.95)')
    line(eye.lowerLid, 'rgba(45,212,191,0.6)')
    const ic = T(eye.irisCenter)
    ctx.beginPath()
    ctx.arc(ic.x, ic.y, eye.irisRadiusPx * k, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(56,189,248,0.95)'
    ctx.lineWidth = 2
    ctx.stroke()
    // MRD1 / MRD2 chiziqlari
    const pxPerMm = (1 / eye.mmPerPx) * k
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = 'rgba(250,204,21,0.95)'
    ctx.beginPath()
    ctx.moveTo(ic.x, ic.y)
    ctx.lineTo(ic.x, ic.y - eye.mrd1 * pxPerMm)
    ctx.moveTo(ic.x, ic.y)
    ctx.lineTo(ic.x, ic.y + eye.mrd2 * pxPerMm)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(56,189,248,1)'
    ctx.beginPath()
    ctx.arc(ic.x, ic.y, 3, 0, Math.PI * 2)
    ctx.fill()
    if (eye.reflex) {
      const r = T(eye.reflex)
      ctx.strokeStyle = 'rgba(244,63,94,1)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(r.x, r.y, 6, 0, Math.PI * 2)
      ctx.stroke()
    }
  }, [source, eye])

  return (
    <figure className="overflow-hidden rounded-2xl border border-[var(--border)] bg-black">
      <canvas ref={ref} className="block h-auto w-full" aria-label={label} />
      <figcaption className="flex items-center justify-between bg-[var(--surface)] px-3 py-2 text-xs">
        <span className="font-bold">{label}</span>
        <span className="text-[var(--muted)]">
          MRD1 {eye.mrd1.toFixed(1)} · MRD2 {eye.mrd2.toFixed(1)} mm
        </span>
      </figcaption>
    </figure>
  )
}

// ───────────────────────── validatsiya: haqiqiy holat ─────────────────────────

const TRUTH_SIGNS: { id: 'ptosis' | 'alignment' | 'redness' | 'pupil' | 'yellow'; ai: string; title: Txt }[] = [
  { id: 'ptosis', ai: 'ptosis', title: { uz: 'Ptoz (qovoq tushgan)', ru: 'Птоз' } },
  { id: 'alignment', ai: 'misalignment', title: { uz: "G'ilaylik", ru: 'Косоглазие' } },
  { id: 'redness', ai: 'redness', title: { uz: "Ko'z oqi qizargan", ru: 'Покраснение' } },
  { id: 'pupil', ai: 'pupil_opacity', title: { uz: 'Qorachiq xira/oq', ru: 'Помутнение зрачка' } },
  { id: 'yellow', ai: 'yellow_sclera', title: { uz: "Ko'z oqi sariq", ru: 'Желтизна склеры' } },
]

function aiLevelForSign(ai: EyeAiResult | null, key: string): string | undefined {
  if (!ai || !ai.image_usable) return undefined
  if (key === 'misalignment') return ai.misalignment
  const order = ['unclear', 'absent', 'possible', 'present']
  const a = ai.OD[key as keyof EyeAiResult['OD']]
  const b = ai.OS[key as keyof EyeAiResult['OS']]
  return order.indexOf(a) >= order.indexOf(b) ? a : b
}

function TruthPanel({ participant, report, ai, ru }: { participant: string; report: EyePhotoReport; ai: EyeAiResult | null; ru: boolean }) {
  const [truth, setTruth] = useState<Record<string, boolean | undefined>>({})
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [err, setErr] = useState('')
  const complete = TRUTH_SIGNS.every((s) => truth[s.id] !== undefined)
  const save = async () => {
    setState('saving')
    try {
      const phone = Object.fromEntries(TRUTH_SIGNS.map((s) => [s.id, report.findings.find((f) => f.id === s.id)?.level ?? 'unknown']))
      const aiLevels = ai?.image_usable ? Object.fromEntries(TRUTH_SIGNS.map((s) => [s.id, aiLevelForSign(ai, s.ai) ?? 'unclear'])) : null
      await postValidationRecords(participant, [
        { kind: 'eye_scan', payload: { phone, ai: aiLevels, truth, quality: report.quality.map((q) => q.id), frames: report.framesUsed ?? 1 } },
      ])
      setState('saved')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setState('error')
    }
  }
  return (
    <div className="glass-panel rounded-[22px] border-2 border-dashed border-[var(--primary)]/35 p-5">
      <h3 className="font-extrabold">{ru ? `Проверяющий: истинное состояние (${participant})` : `Tekshiruvchi: haqiqiy holat (${participant})`}</h3>
      <p className="mt-1 text-xs text-[var(--muted)]">
        {ru
          ? 'Отметьте по собственному осмотру глаза, не глядя на результат выше. Это нужно для расчёта точности.'
          : "Yuqoridagi natijaga qaramasdan, ko'zni o'zingiz ko'rib belgilang. Aniqlik foizi shundan hisoblanadi."}
      </p>
      <div className="mt-3 grid gap-2">
        {TRUTH_SIGNS.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg)] px-3 py-2">
            <span className="text-sm font-semibold">{ru ? s.title.ru : s.title.uz}</span>
            <div className="flex gap-1.5">
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  disabled={state === 'saved'}
                  onClick={() => setTruth((t) => ({ ...t, [s.id]: val }))}
                  className={`min-h-[44px] min-w-[64px] rounded-xl border px-3 text-sm font-bold ${
                    truth[s.id] === val ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  {val ? (ru ? 'Есть' : 'Bor') : ru ? 'Нет' : "Yo'q"}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={!complete || state === 'saving' || state === 'saved'}
        onClick={() => void save()}
        className="glass-cta mt-3 min-h-[48px] w-full rounded-xl text-sm font-bold disabled:opacity-50"
      >
        {state === 'saved' ? (ru ? 'Сохранено ✓' : 'Saqlandi ✓') : state === 'saving' ? '…' : ru ? 'Сохранить для расчёта точности' : 'Aniqlik hisobi uchun saqlash'}
      </button>
      {state === 'error' && <p className="mt-2 text-sm text-[var(--bad)]">{err}</p>}
    </div>
  )
}

// ───────────────────────── asosiy ko'rinish ─────────────────────────

export function EyePhotoAnalysisView({ lang, onBack, onStartLetters, onOpenDoctorChat, flow }: Props) {
  const ru = lang === 'ru'
  const t = (x: Txt) => (ru ? x.ru : x.uz)

  const [stage, setStage] = useState<Stage>('intro')
  const [error, setError] = useState('')
  const [liveIssues, setLiveIssues] = useState<QualityIssue[]>([{ id: 'no_face' }])
  const [steadyPct, setSteadyPct] = useState(0)
  const [report, setReport] = useState<EyePhotoReport | null>(null)
  const [bestCanvas, setBestCanvas] = useState<HTMLCanvasElement | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const loopRef = useRef<number | null>(null)
  const busyRef = useRef(false)
  const steadySinceRef = useRef<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const stopCamera = useCallback(() => {
    if (loopRef.current) window.clearTimeout(loopRef.current)
    loopRef.current = null
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  // Yuz modeli sahifa ochilishi bilan tayyorlanadi: odam yo'riqnomani o'qiguncha GPU/WASM ishga
  // tushadi va «Kamerani ochish» bosilganda kutish bo'lmaydi.
  const [modelReady, setModelReady] = useState(false)
  useEffect(() => {
    let alive = true
    getSharedFaceLandmarker()
      .then(() => alive && setModelReady(true))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // ── AI ikkinchi fikri ──
  const [aiAvailable, setAiAvailable] = useState(false)
  const [aiState, setAiState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [aiResult, setAiResult] = useState<EyeAiResult | null>(null)
  const [aiError, setAiError] = useState('')
  const [aiConsent, setAiConsent] = useState(false)
  const [scanId, setScanId] = useState(0)
  const [validationParticipant] = useState(() => (hasAuthToken() ? getValidationParticipant() : null))

  useEffect(() => {
    getEyeScanStatus()
      .then((s) => setAiAvailable(Boolean(s.ai_available)))
      .catch(() => setAiAvailable(false))
  }, [])

  const resetAi = useCallback(() => {
    setAiState('idle')
    setAiResult(null)
    setAiError('')
  }, [])

  const runAi = useCallback(async () => {
    if (!report || !bestCanvas || !aiConsent) return
    setAiState('loading')
    setAiError('')
    const { OD, OS } = report.eyes
    const align = report.findings.find((f) => f.id === 'alignment')
    const r1 = (v: number) => Math.round(v * 10) / 10
    try {
      const res = await analyzeEyesWithAi({
        od_image: cropEyeJpeg(bestCanvas, OD),
        os_image: cropEyeJpeg(bestCanvas, OS),
        metrics: {
          mrd1_od: r1(OD.mrd1),
          mrd1_os: r1(OS.mrd1),
          mrd2_od: r1(OD.mrd2),
          mrd2_os: r1(OS.mrd2),
          redness_od: r1(OD.scleraA),
          redness_os: r1(OS.scleraA),
          align_mm: align?.values.diff ?? 0,
          align_method: align?.method ?? 'iris',
        },
        consent: true,
      })
      setAiResult(res)
      setAiState('done')
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e))
      setAiState('error')
    }
  }, [aiConsent, bestCanvas, report])

  const finish = useCallback((caps: Capture[]) => {
    const reports: EyePhotoReport[] = []
    const used: Capture[] = []
    for (const cap of caps) {
      const r = analyzeCapture(cap)
      if (r) {
        reports.push(r)
        used.push(cap)
      }
    }
    const combined = combineFrames(reports)
    if (!combined) {
      setError(ru ? 'Глаза не найдены на снимке. Попробуйте ещё раз.' : "Rasmda ko'zlar topilmadi. Qayta urinib ko'ring.")
      setStage('error')
      return
    }
    setReport(combined.report)
    setBestCanvas(used[combined.bestIndex].canvas)
    setScanId((n) => n + 1)
    resetAi()
    setStage('result')
  }, [resetAi, ru])

  const burstCapture = useCallback(async () => {
    const v = videoRef.current
    if (!v || busyRef.current) return
    busyRef.current = true
    setStage('analyzing')
    const caps: Capture[] = []
    try {
      for (let i = 0; i < BURST_FRAMES; i++) {
        const canvas = grabFrame(v, v.videoWidth, v.videoHeight)
        const det = await detect(canvas)
        if (det) caps.push({ canvas, ...det })
        await new Promise((r) => setTimeout(r, BURST_GAP_MS))
      }
    } finally {
      busyRef.current = false
    }
    stopCamera()
    finish(caps)
  }, [finish, stopCamera])

  const liveTick = useCallback(async () => {
    const v = videoRef.current
    if (!v || !streamRef.current) return
    if (v.readyState >= 2 && !busyRef.current) {
      try {
        const canvas = grabFrame(v, v.videoWidth, v.videoHeight)
        const det = await detect(canvas)
        let issues: QualityIssue[] = [{ id: 'no_face' }]
        if (det) {
          const r = analyzeCapture({ canvas, ...det })
          if (r) issues = r.quality
        }
        setLiveIssues(issues)
        const now = performance.now()
        if (issues.length === 0) {
          steadySinceRef.current ??= now
          const pct = Math.min(1, (now - steadySinceRef.current) / STEADY_MS)
          setSteadyPct(pct)
          if (pct >= 1) {
            void burstCapture()
            return
          }
        } else {
          steadySinceRef.current = null
          setSteadyPct(0)
        }
      } catch (e) {
        console.warn('[eyePhoto] kadr tahlilida xato', e)
      }
    }
    loopRef.current = window.setTimeout(() => void liveTick(), 220)
  }, [burstCapture])

  const startCamera = useCallback(async () => {
    setError('')
    setReport(null)
    steadySinceRef.current = null
    setSteadyPct(0)
    setLiveIssues([{ id: 'no_face' }])
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(ru ? 'Браузер не поддерживает камеру. Загрузите фото.' : "Brauzer kamerani qo'llamaydi. Rasm yuklang.")
      setStage('error')
      return
    }
    setStage('camera')
    // Model fonda yuklanadi; kamera tasviri uni kutmasdan darhol chiqadi
    const model = getSharedFaceLandmarker()
    model.catch(() => undefined)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      streamRef.current = stream
      const v = videoRef.current
      if (v) {
        v.srcObject = stream
        await v.play().catch(() => undefined)
      }
    } catch (e) {
      console.warn('[eyePhoto] kamera xatosi', e)
      setError(
        ru
          ? 'Нет доступа к камере. Разрешите камеру в настройках браузера или загрузите фото.'
          : "Kameraga ruxsat yo'q. Brauzer sozlamalarida kamerani yoqing yoki rasm yuklang.",
      )
      setStage('error')
      stopCamera()
      return
    }
    try {
      await model
      setModelReady(true)
    } catch (e) {
      console.warn('[eyePhoto] model yuklanmadi', e)
      setError(
        ru
          ? 'Модуль анализа не загрузился. Проверьте интернет или загрузите фото.'
          : "Tahlil moduli yuklanmadi. Internetni tekshiring yoki rasm yuklang.",
      )
      setStage('error')
      stopCamera()
      return
    }
    if (streamRef.current) void liveTick()
  }, [liveTick, ru, stopCamera])

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      stopCamera()
      setStage('analyzing')
      try {
        const bmp = await createImageBitmap(file)
        const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height))
        const canvas = grabFrame(bmp, Math.round(bmp.width * scale), Math.round(bmp.height * scale))
        bmp.close()
        const det = await detect(canvas)
        finish(det ? [{ canvas, ...det }] : [])
      } catch (e) {
        console.warn('[eyePhoto] rasm xatosi', e)
        setError(ru ? 'Не удалось открыть фото.' : "Rasmni ochib bo'lmadi.")
        setStage('error')
      }
    },
    [finish, ru, stopCamera],
  )

  const merged = report ? mergeFindings(report.findings, aiState === 'done' ? aiResult : null) : []
  const overall = report ? mergedOverall(merged, aiState === 'done' ? aiResult : null) : 'unknown'
  const RANK = ['attention', 'borderline', 'unknown', 'ok']
  const sorted = merged
    .filter((f) => !(f.id === 'retraction' && f.level === 'ok'))
    .sort((a, b) => RANK.indexOf(a.level) - RANK.indexOf(b.level))

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {flow && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/30 bg-[var(--mint-soft)] px-4 py-3">
          <p className="text-sm font-bold">
            {ru ? 'Полный тест · 3/3: анализ глаз' : "To'liq test · 3/3: ko'z tahlili"}
          </p>
          {stage !== 'result' && (
            <button
              type="button"
              onClick={() => {
                stopCamera()
                flow.onDone(null)
              }}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold hover:border-[var(--primary)]/40"
            >
              {ru ? 'Пропустить → результат' : "O'tkazib yuborish → natija"}
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopCamera()
            onBack()
          }}
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--mint-soft)]"
          aria-label={ru ? 'Назад' : 'Orqaga'}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{ru ? 'Анализ глаз по фото' : "Ko'z tahlili (rasm orqali)"}</h1>
          <p className="text-sm text-[var(--muted)]">
            {ru ? 'Веки, косоглазие, покраснение, помутнение зрачка' : "Qovoq, g'ilaylik, qizarish, qorachiq xiraligi"}
          </p>
        </div>
      </div>

      {stage === 'intro' && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-5 md:grid-cols-[1.15fr_1fr]">
          <div className="glass-panel flex flex-col gap-5 rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-teal-500/20 text-[var(--accent-sky)]">
                <ScanEye className="h-8 w-8" />
              </div>
              <p className="text-[15px] leading-relaxed text-[var(--muted)]">
                {ru
                  ? 'ИИ находит на фото 478 точек лица и радужки и измеряет признаки, которые врач оценивает при внешнем осмотре.'
                  : "Sun'iy intellekt rasmda yuz va irisning 478 nuqtasini topadi va shifokor tashqi ko'rikda baholaydigan belgilarni o'lchaydi."}
              </p>
            </div>
            <ul className="grid gap-2.5 text-sm">
              {[
                [ru ? 'Опущение века (птоз)' : 'Qovoq tushishi (ptoz)', 'MRD1/MRD2, mm'],
                [ru ? 'Косоглазие' : "G'ilaylik", ru ? 'тест Гиршберга' : 'Hirschberg testi'],
                [ru ? 'Покраснение и желтизна склеры' : "Ko'z oqi qizarishi va sarg'ayishi", 'CIELAB'],
                [ru ? 'Белесый зрачок (катаракта)' : "Qorachiq oqarishi (katarakta)", ru ? 'яркость зрачка' : 'qorachiq yorqinligi'],
              ].map(([a, b]) => (
                <li key={a} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--mint-soft)]/60 px-3.5 py-2.5">
                  <span className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    {a}
                  </span>
                  <span className="text-xs text-[var(--muted)]">{b}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button type="button" onClick={() => void startCamera()} className="glass-cta inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold">
                <Camera className="h-5 w-5" />
                {ru ? 'Открыть камеру' : 'Kamerani ochish'}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[15px] font-bold hover:border-[var(--primary)]/40"
              >
                <ImageUp className="h-5 w-5" />
                {ru ? 'Загрузить фото' : 'Rasm yuklash'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="glass-panel rounded-[22px] p-5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <Lightbulb className="h-4 w-4 text-[var(--warn)]" />
                {ru ? 'Для точного результата' : 'Aniq natija uchun'}
              </h2>
              <ol className="mt-3 grid gap-2 text-sm text-[var(--muted)]">
                {(ru
                  ? ['Снимите очки.', 'Встаньте лицом к окну или яркому свету.', 'Держите телефон на уровне глаз, 25–35 см.', 'Смотрите в объектив камеры, глаза открыты как обычно.']
                  : ["Ko'zoynakni yeching.", "Derazaga yoki yorug' chiroqqa yuzlaning.", "Telefonni ko'z balandligida, 25–35 sm masofada tuting.", "Kamera linzasiga qarang, ko'zlar odatdagidek ochiq."]
                ).map((s, i) => (
                  <li key={s} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[11px] font-extrabold text-[var(--primary)]">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
            <div className="glass-panel flex gap-3 rounded-[22px] p-5 text-sm">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--primary)]" />
              <p className="text-[var(--muted)]">
                {ru
                  ? 'Измерения делаются на вашем устройстве. Второе мнение ИИ — только с вашего согласия, снимки не сохраняются.'
                  : "O'lchovlar qurilmangizda bajariladi. AI ikkinchi fikri faqat roziligingiz bilan, rasmlar saqlanmaydi."}
              </p>
            </div>
          </div>
        </m.div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {stage === 'camera' && (
        <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
          {/* Oq ramka — ekran yorug'ligi shox pardada aks beradi (Hirschberg testi uchun) */}
          <div className="w-full max-w-xl rounded-[30px] bg-white p-3 shadow-[0_0_60px_rgba(255,255,255,0.9)]">
            <div className="relative overflow-hidden rounded-[22px] bg-black">
              <video ref={videoRef} playsInline muted className="block aspect-[4/3] w-full -scale-x-100 object-cover" />
              <svg viewBox="0 0 400 300" className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <mask id="eyeband">
                    <rect width="400" height="300" fill="white" />
                    <rect x="70" y="95" width="260" height="70" rx="35" fill="black" />
                  </mask>
                </defs>
                <rect width="400" height="300" fill="rgba(0,0,0,0.38)" mask="url(#eyeband)" />
                <rect
                  x="70"
                  y="95"
                  width="260"
                  height="70"
                  rx="35"
                  fill="none"
                  stroke={liveIssues.length === 0 ? '#2dd4bf' : 'rgba(255,255,255,0.85)'}
                  strokeWidth="3"
                  strokeDasharray={liveIssues.length === 0 ? '0' : '8 6'}
                />
              </svg>
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-4 pb-4 pt-10 text-center text-white">
                <p className="text-sm font-bold" aria-live="polite">
                  {!modelReady
                    ? ru
                      ? 'Сканер готовится…'
                      : 'Skaner tayyorlanmoqda…'
                    : liveIssues.length === 0
                      ? ru
                        ? 'Отлично, не двигайтесь…'
                        : "Zo'r, qimirlamang…"
                      : t(QUALITY_TEXT[liveIssues[0].id])}
                </p>
                <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full rounded-full bg-teal-400 transition-[width] duration-200" style={{ width: `${steadyPct * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
          <p className="max-w-md text-center text-sm text-[var(--muted)]">
            {ru
              ? 'Совместите глаза с рамкой. Снимок сделается автоматически.'
              : "Ko'zlarni ramkaga moslang. Rasm avtomatik olinadi."}
          </p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => void burstCapture()} className="glass-cta inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm font-bold">
              <Camera className="h-4 w-4" />
              {ru ? 'Снять сейчас' : 'Hozir olish'}
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera()
                setStage('intro')
              }}
              className="min-h-[50px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold"
            >
              {ru ? 'Отмена' : 'Bekor qilish'}
            </button>
          </div>
        </m.div>
      )}

      {stage === 'analyzing' && (
        <div className="glass-panel flex flex-col items-center gap-3 rounded-[26px] p-10 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-[var(--primary)]" />
          <p className="font-bold">{ru ? 'Анализируем снимки…' : 'Rasmlar tahlil qilinmoqda…'}</p>
          <p className="text-sm text-[var(--muted)]">{ru ? 'Несколько кадров сравниваются для точности' : 'Aniqlik uchun bir nechta kadr solishtirilmoqda'}</p>
        </div>
      )}

      {stage === 'error' && (
        <div className="glass-panel flex flex-col items-center gap-4 rounded-[26px] p-8 text-center">
          <AlertTriangle className="h-9 w-9 text-[var(--warn)]" />
          <p className="max-w-md font-semibold">{error}</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button type="button" onClick={() => void startCamera()} className="glass-cta inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm font-bold">
              <RefreshCw className="h-4 w-4" />
              {ru ? 'Попробовать снова' : 'Qayta urinish'}
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[50px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold">
              {ru ? 'Загрузить фото' : 'Rasm yuklash'}
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && report && bestCanvas && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
          <div className={`glass-panel flex flex-col gap-3 rounded-[26px] border-2 p-6 sm:flex-row sm:items-center ${LEVEL_STYLE[overall].ring}`}>
            {(() => {
              const Icon = LEVEL_STYLE[overall].icon
              return (
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${LEVEL_STYLE[overall].chip}`}>
                  <Icon className="h-7 w-7" />
                </div>
              )
            })()}
            <div className="flex-1">
              <h2 className="text-xl font-extrabold">
                {overall === 'ok'
                  ? ru
                    ? 'Внешних признаков проблем не найдено'
                    : "Tashqi ko'rinishda muammo belgisi topilmadi"
                  : overall === 'attention'
                    ? ru
                      ? 'Найдены признаки, которые стоит показать врачу'
                      : "Shifokorga ko'rsatish kerak bo'lgan belgilar topildi"
                    : ru
                      ? 'Есть моменты, на которые стоит обратить внимание'
                      : "E'tibor berish kerak bo'lgan jihatlar bor"}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {ru ? `Качество снимка: ${report.confidence}%` : `Rasm sifati: ${report.confidence}%`}
                {report.framesUsed && report.framesUsed > 1 ? (ru ? ` · кадров: ${report.framesUsed}` : ` · kadrlar: ${report.framesUsed}`) : ''}
                {report.pose ? (ru ? ` · наклон головы ${Math.abs(Math.round(report.pose.pitch))}°` : ` · bosh egilishi ${Math.abs(Math.round(report.pose.pitch))}°`) : ''}
                {' · '}
                {ru ? 'Это скрининг, а не диагноз.' : 'Bu skrining, tashxis emas.'}
              </p>
            </div>
          </div>

          {report.quality.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {report.quality.map((q) => (
                <span key={q.id} className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-[var(--warn)]">
                  <Info className="h-3.5 w-3.5" />
                  {t(QUALITY_TEXT[q.id])}
                </span>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {(['OD', 'OS'] as Side[]).map((s) => (
              <EyeCrop
                key={s}
                source={bestCanvas}
                eye={report.eyes[s]}
                label={s === 'OD' ? (ru ? 'Правый глаз (OD)' : "O'ng ko'z (OD)") : ru ? 'Левый глаз (OS)' : "Chap ko'z (OS)"}
              />
            ))}
          </div>
          <p className="-mt-2 text-xs text-[var(--muted)]">
            {ru
              ? 'Голубой круг — радужка, бирюзовые линии — веки, жёлтые — MRD1/MRD2, красный круг — блик на роговице.'
              : "Ko'k doira — iris, firuza chiziqlar — qovoqlar, sariq — MRD1/MRD2, qizil doira — shox pardadagi yorug'lik aksi."}
          </p>

          {aiAvailable && (
            <div className="glass-panel rounded-[22px] border border-sky-500/20 bg-gradient-to-br from-sky-500/6 to-teal-500/6 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-[var(--accent-sky)]">
                  {aiState === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold">{ru ? 'Второе мнение ИИ' : 'AI ikkinchi fikri'}</h3>
                  {(aiState === 'idle' || aiState === 'error') && (
                    <>
                      <p className="mt-1 text-sm text-[var(--muted)]">
                        {ru
                          ? 'ИИ (Google Gemini) посмотрит на снимки глаз и сверит их с измерениями телефона: так видно, где результат надёжен, а где нет. Также ищет ячмень, кровоизлияние, птеригиум, выделения.'
                          : "AI (Google Gemini) ko'z rasmlariga qarab, telefon o'lchovlari bilan solishtiradi: natija qayerda ishonchli, qayerda noaniq ekani ko'rinadi. Arpacha, qon quyilishi, pterigium va ajralmani ham qidiradi."}
                      </p>
                      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          checked={aiConsent}
                          onChange={(e) => setAiConsent(e.target.checked)}
                          className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-[var(--primary)]"
                        />
                        <span>
                          {ru
                            ? 'Согласен(на) отправить два обрезанных снимка глаз для анализа. Снимки не сохраняются.'
                            : "Ikki ko'zning kesilgan rasmini tahlilga yuborishga roziman. Rasmlar saqlanmaydi."}
                        </span>
                      </label>
                      {aiState === 'error' && (
                        <p role="alert" className="mt-2 text-sm text-[var(--bad)]">
                          {aiError || (ru ? 'ИИ не ответил.' : 'AI javob bermadi.')}{' '}
                          {ru ? 'Результат телефона остаётся в силе.' : "Telefon natijasi o'z kuchida."}
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={!aiConsent}
                        onClick={() => void runAi()}
                        className="glass-cta mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-50"
                      >
                        <Sparkles className="h-4 w-4" />
                        {aiState === 'error' ? (ru ? 'Повторить' : 'Qayta urinish') : ru ? 'Проверить с ИИ' : 'AI bilan tekshirish'}
                      </button>
                    </>
                  )}
                  {aiState === 'loading' && (
                    <p className="mt-1 text-sm text-[var(--muted)]">{ru ? 'ИИ изучает снимки… (2–10 сек)' : "AI rasmlarni o'rganmoqda… (2–10 soniya)"}</p>
                  )}
                  {aiState === 'done' && aiResult && (
                    <>
                      {aiResult.image_usable ? (
                        <>
                          <p className="mt-1 text-sm leading-relaxed">{ru ? aiResult.summary_ru : aiResult.summary_uz}</p>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            <span
                              className={`rounded-full px-2.5 py-1 font-bold ${
                                aiResult.urgency === 'urgent' || aiResult.urgency === 'soon'
                                  ? LEVEL_STYLE.attention.chip
                                  : aiResult.urgency === 'routine'
                                    ? LEVEL_STYLE.borderline.chip
                                    : LEVEL_STYLE.ok.chip
                              }`}
                            >
                              {t(URGENCY_TEXT[aiResult.urgency])}
                            </span>
                            <span className="rounded-full bg-[var(--surface)] px-2.5 py-1 text-[var(--muted)]">
                              {aiResult.model}
                              {aiResult.elapsed_ms ? ` · ${(aiResult.elapsed_ms / 1000).toFixed(1)} s` : ''}
                            </span>
                          </div>
                        </>
                      ) : (
                        <p className="mt-1 text-sm text-[var(--warn)]">
                          {ru
                            ? 'ИИ счёл снимок непригодным (размыт, блик или глаз закрыт). Переснимите при хорошем свете.'
                            : "AI rasmni yaroqsiz deb topdi (xira, yaltirash yoki ko'z yumuq). Yaxshi yorug'likda qayta oling."}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3">
            {sorted.map((f) => {
              const st = LEVEL_STYLE[f.level]
              const Icon = st.icon
              const local = f.local
              const localTxt = local ? FINDING_TEXT[local.id] : null
              const aiTxt = AI_ONLY_TEXT[f.id]
              const title = localTxt ? t(localTxt.title) : aiTxt ? t(aiTxt.title) : f.id
              let body: string
              if (f.level === 'unknown') body = ru ? 'Недостаточно данных на снимке.' : "Rasmda yetarli ma'lumot yo'q."
              else if (f.agreement === 'disagree')
                body = ru
                  ? 'Измерение телефона и ИИ разошлись. Переснимите при хорошем свете; если сомнение остаётся — покажитесь офтальмологу.'
                  : "Telefon o'lchovi va AI farq qildi. Yaxshi yorug'likda qayta oling; shubha qolsa — okulistga ko'rsating."
              else if (localTxt) body = t(localTxt[f.level === 'attention' && f.id === 'yellow' ? 'borderline' : f.level])
              else if (aiTxt) body = t(f.level === 'attention' ? aiTxt.attention : aiTxt.borderline)
              else body = ''
              return (
                <div key={f.id} className={`glass-panel flex gap-4 rounded-[20px] border p-4 sm:p-5 ${st.ring}`}>
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${st.chip}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-extrabold">{title}</h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.chip}`}>{levelLabel(f.level, ru)}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed">{body}</p>
                    {local && localTxt && <p className="mt-1.5 text-xs text-[var(--muted)]">{localTxt.detail(local, ru)}</p>}
                    {local?.stability && local.agreement !== undefined && (report.framesUsed ?? 1) >= 3 && f.level !== 'unknown' && (
                      <p
                        className={`mt-1 text-xs font-semibold ${
                          local.stability === 'low' ? 'text-[var(--warn)]' : 'text-[var(--muted)]'
                        }`}
                      >
                        {local.stability === 'low'
                          ? ru
                            ? `Кадры противоречат друг другу (${Math.round(local.agreement * 100)}% согласны) — переснимите`
                            : `Kadrlar bir-biriga zid (${Math.round(local.agreement * 100)}% mos) — qayta oling`
                          : ru
                            ? `Совпало в ${Math.round(local.agreement * (report.framesUsed ?? 1))} из ${report.framesUsed} кадров`
                            : `${report.framesUsed} kadrdan ${Math.round(local.agreement * (report.framesUsed ?? 1))} tasida bir xil`}
                      </p>
                    )}
                    {f.ai && (
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        AI:{' '}
                        {f.ai.both !== undefined
                          ? aiSignText(f.ai.both, ru)
                          : `${ru ? 'правый' : "o'ng"} ${aiSignText(f.ai.OD, ru)}, ${ru ? 'левый' : 'chap'} ${aiSignText(f.ai.OS, ru)}`}
                      </p>
                    )}
                    {aiState === 'done' && (
                      <span
                        className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          f.agreement === 'agree'
                            ? 'bg-emerald-500/10 text-[var(--ok)]'
                            : f.agreement === 'disagree'
                              ? 'bg-amber-500/14 text-[var(--warn)]'
                              : 'bg-[var(--mint-soft)] text-[var(--muted)]'
                        }`}
                      >
                        {t(AGREEMENT_TEXT[f.agreement])}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {validationParticipant && aiState !== 'loading' && (
            <TruthPanel
              key={scanId}
              participant={validationParticipant}
              report={report}
              ai={aiState === 'done' ? aiResult : null}
              ru={ru}
            />
          )}

          <div className="glass-panel rounded-[22px] p-5 text-sm">
            <h3 className="flex items-center gap-2 font-extrabold">
              <Info className="h-4 w-4 text-[var(--accent-sky)]" />
              {ru ? 'Что фото не может показать' : "Rasm nimani ko'rsata olmaydi"}
            </h3>
            <p className="mt-2 text-[var(--muted)]">
              {ru
                ? 'Остроту зрения, глаукому, болезни сетчатки и начальную катаракту по внешнему фото определить нельзя. Для остроты зрения пройдите тест букв; при жалобах обратитесь к офтальмологу.'
                : "Ko'rish o'tkirligi, glaukoma, to'r parda kasalliklari va boshlang'ich kataraktani tashqi rasm orqali aniqlab bo'lmaydi. Ko'rish o'tkirligi uchun harf testini o'ting; shikoyat bo'lsa okulistga murojaat qiling."}
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <button type="button" onClick={() => void startCamera()} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-sm font-bold">
              <RefreshCw className="h-4 w-4" />
              {ru ? 'Переснять' : 'Qayta olish'}
            </button>
            {flow ? (
              <button
                type="button"
                onClick={() => {
                  stopCamera()
                  flow.onDone({
                    findings: merged.map((f) => ({ id: String(f.id), level: f.level })),
                    ai_urgency: aiState === 'done' && aiResult?.image_usable ? aiResult.urgency : null,
                  })
                }}
                className="glass-cta inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl text-sm font-bold"
              >
                {ru ? 'Общий результат' : 'Umumiy natijani ko‘rish'}
              </button>
            ) : (
            <button type="button" onClick={onStartLetters} className="glass-cta inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl text-sm font-bold">
              {ru ? 'Пройти тест букв' : "Harf testini o'tish"}
            </button>
            )}
            <button type="button" onClick={onOpenDoctorChat} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-sm font-bold">
              <Stethoscope className="h-4 w-4" />
              {ru ? 'Спросить специалиста' : "Mutaxassisdan so'rash"}
            </button>
          </div>
        </m.div>
      )}
    </div>
  )
}
