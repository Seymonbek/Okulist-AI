import { adjustExposure, blockingIssue, type ScanSummary } from '../lib/scanSummary'
import { motion as m } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  HelpCircle,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import type { LangCode } from '../types'

async function eyeRequest<T>(path: 'status' | 'ai', signal: AbortSignal, body?: object): Promise<T> {
  const res = await fetch('/api/eye-scan/' + path, {
    signal, cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

interface Props {
  lang: LangCode
  onBack: () => void
  onComplete: (scan: ScanSummary | null) => void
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
  dark: { uz: "Ko‘zga soya tushmoqda. Yuzingizni old tomondan yoriting", ru: 'Тень на глазах. Осветите лицо спереди' },
  bright: { uz: "Juda yorug' — to'g'ridan tushgan nurdan chetlaning", ru: 'Слишком ярко — уйдите от прямого света' },
  blurry: { uz: 'Rasm xira — qimirlamang', ru: 'Размыто — не двигайтесь' },
  tilted: { uz: "Boshni to'g'ri tuting (qiyshaytirmang)", ru: 'Держите голову ровно' },
  turned: { uz: "Kameraga to'g'ridan qarang (boshni burmang)", ru: 'Смотрите прямо, не поворачивайте голову' },
  head_pitch: { uz: "Boshni egmang: qurilma ko'z balandligida bo'lsin", ru: 'Не наклоняйте голову: камера на уровне глаз' },
  eyes_closed: { uz: "Ko'zlarni odatdagidek oching", ru: 'Откройте глаза как обычно' },
  not_looking: { uz: 'Kamera linzasiga qarang', ru: 'Смотрите в объектив камеры' },
}

/** Faqat AI ko'ra oladigan belgilar (qurilma o'lchovi ularni hisoblamaydi). */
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
  agree: { uz: 'Qurilma o\'lchovi va AI mos', ru: 'Измерение и ИИ совпали' },
  disagree: { uz: "Qurilma va AI farq qildi — qayta oling yoki okulistga ko'rsating", ru: 'Измерение и ИИ разошлись — переснимите или покажитесь врачу' },
  phone_only: { uz: "Qurilma o'lchovi", ru: 'Измерение на устройстве' },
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
  ok: { chip: 'bg-emerald-500/12 text-[var(--good)]', ring: 'border-emerald-500/20', icon: CheckCircle2 },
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

export function KioskEyeScan({ lang, onBack, onComplete }: Props) {
  const ru = lang === 'ru'
  const t = (x: Txt) => (ru ? x.ru : x.uz)

  const [stage, setStage] = useState<Stage>('intro')
  const topRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (topRef.current?.parentElement) topRef.current.parentElement.scrollTop = 0
  }, [stage])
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

  const exposure = useRef({ base: 0, adjusted: false, since: 0 })
  const generation = useRef(0)
  const pending = useRef<AbortController | null>(null)
  const stopCamera = useCallback(() => {
    generation.current++
    pending.current?.abort()
    if (videoRef.current) videoRef.current.srcObject = null
    if (loopRef.current) window.clearTimeout(loopRef.current)
    loopRef.current = null
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  // Model odatda bosh ekranda oldindan tayyorlanadi; tayyor bo'lmasa — kamera baribir darhol ochiladi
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

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 8000)
    eyeRequest<{ai_available: boolean}>('status', controller.signal)
      .then((s) => setAiAvailable(Boolean(s.ai_available)))
      .catch(() => setAiAvailable(false))
      .finally(() => window.clearTimeout(timer))
    return () => controller.abort()
  }, [])

  const resetAi = useCallback(() => {
    setAiConsent(false)
    setAiState('idle')
    setAiResult(null)
    setAiError('')
  }, [])

  const runAi = useCallback(async () => {
    if (!report || report.quality.length || !bestCanvas || !aiConsent) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const timer = window.setTimeout(() => controller.abort(), 45000)
    const current = generation.current
    setAiState('loading')
    setAiError('')
    const { OD, OS } = report.eyes
    const align = report.findings.find((f) => f.id === 'alignment')
    const r1 = (v: number) => Math.round(v * 10) / 10
    try {
      const res = await eyeRequest<EyeAiResult>('ai', controller.signal, {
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
      if (current !== generation.current || pending.current !== controller) return
      if (typeof res.image_usable !== 'boolean' || (res.image_usable && (!res.OD || !res.OS || !Object.hasOwn(URGENCY_TEXT, res.urgency)))) throw new Error()
      setAiResult(res)
      setAiState('done')
    } catch (e) {
      if (current !== generation.current || pending.current !== controller) return
      setAiError(ru ? 'ИИ недоступен. Попробуйте позже.' : 'AI javob bermadi. Keyinroq urinib ko‘ring.')
      setAiState('error')
    }
    finally { window.clearTimeout(timer) }
  }, [aiConsent, bestCanvas, report, ru])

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
    // Prefer two or more fully lit frames to a mixed burst.
    const clear = reports.flatMap((r, i) => r.quality.length ? [] : [i])
    const indices = clear.length >= 2 ? clear : reports.map((_, i) => i)
    const combined = combineFrames(indices.map(i => reports[i]))
    if (!combined || (combined.report.framesUsed ?? 0) < 2) {
      setError(ru ? 'Недостаточно чётких кадров. Смотрите в камеру и повторите.' : "Yetarli tiniq kadr olinmadi. Kameraga qarab qayta urinib ko‘ring.")
      setStage('error')
      return
    }
    const issue = blockingIssue(combined.report.quality)
    if (issue) {
      setError(QUALITY_TEXT[issue.id][ru ? 'ru' : 'uz'])
      setStage('error')
      return
    }
    if (combined.report.quality.some(q => q.id === 'dark') || indices.some(i => reports[i].quality.some(q => q.id === 'dark'))) {
      combined.report.quality = [{ id: 'dark' }]
      combined.report.findings = combined.report.findings.filter(f => f.id === 'ptosis' || f.id === 'retraction')
    }
    setReport(combined.report)
    setBestCanvas(used[indices[combined.bestIndex]].canvas)
    resetAi()
    setStage('result')
  }, [resetAi, ru])

  const burstCapture = useCallback(async () => {
    const v = videoRef.current
    if (!v || v.readyState < 2 || busyRef.current) return
    const current = generation.current
    busyRef.current = true
    // Keep the video mounted and playing until the last frame has been captured.
    if (loopRef.current !== null) window.clearTimeout(loopRef.current)
    setSteadyPct(1)
    const caps: Capture[] = []
    try {
      for (let i = 0; i < BURST_FRAMES; i++) {
        if (current !== generation.current) return
        const canvas = grabFrame(v, v.videoWidth, v.videoHeight)
        const det = await detect(canvas)
        if (det) caps.push({ canvas, ...det })
        await new Promise((r) => setTimeout(r, BURST_GAP_MS))
      }
    } catch {
      caps.length = 0
    } finally {
      busyRef.current = false
    }
    if (current !== generation.current) return
    stopCamera()
    setStage('analyzing')
    try {
      finish(caps)
    } catch {
      setError(ru ? 'Повторите сканирование.' : 'Qayta skanerlang.')
      setStage('error')
    }
  }, [finish, stopCamera, ru])

  const liveTick = useCallback(async () => {
    const v = videoRef.current
    if (!v || !streamRef.current || busyRef.current) return
    const current = generation.current
    if (v.readyState >= 2 && !busyRef.current) {
      try {
        const canvas = grabFrame(v, v.videoWidth, v.videoHeight)
        const det = await detect(canvas)
        if (current !== generation.current || busyRef.current) return
        let issues: QualityIssue[] = [{ id: 'no_face' }]
        if (det) {
          const r = analyzeCapture({ canvas, ...det })
          if (r) issues = [...r.quality].sort((a, b) => Number(a.id === 'dark') - Number(b.id === 'dark'))
        }
        setLiveIssues(issues)
        const now = performance.now()
        const dim = issues.some(q => q.id === 'dark')
        const exp = exposure.current
        if (dim && !exp.since) exp.since = now
        if (!dim) exp.since = 0
        const track = streamRef.current?.getVideoTracks()[0]
        if (track && !exp.adjusted && dim && now - exp.since > 650) {
          exp.adjusted = true
          void adjustExposure(track, true, exp.base).catch(() => undefined)
        } else if (track && exp.adjusted && issues.some(q => q.id === 'bright')) {
          exp.adjusted = false
          void adjustExposure(track, false, exp.base).catch(() => undefined)
        }
        if (!blockingIssue(issues) && (!dim || now - exp.since > 3500)) {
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
    if (current === generation.current && !busyRef.current) {
      loopRef.current = window.setTimeout(() => void liveTick(), 220)
    }
  }, [burstCapture])

  const startCamera = useCallback(async () => {
    setError('')
    stopCamera()
    resetAi()
    setBestCanvas(null)
    const current = generation.current
    setReport(null)
    steadySinceRef.current = null
    setSteadyPct(0)
    setLiveIssues([{ id: 'no_face' }])
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(ru ? 'Браузер не поддерживает камеру.' : "Brauzer kamerani qo'llamaydi.")
      setStage('error')
      return
    }
    setStage('camera')
    // Kamera tasviri modelni kutmasdan darhol chiqadi; tahlil model tayyor bo'lgach boshlanadi
    const model = getSharedFaceLandmarker()
    model.catch(() => undefined)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      if (current !== generation.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      streamRef.current = stream
      const settings = stream.getVideoTracks()[0].getSettings() as MediaTrackSettings & { exposureCompensation?: number }
      exposure.current = { base: settings.exposureCompensation ?? 0, adjusted: false, since: 0 }
      const v = videoRef.current
      if (!v) throw new Error()
      v.srcObject = stream
      await v.play()
      if (current !== generation.current) return
      await model
      if (current !== generation.current) return
      setModelReady(true)
      void liveTick()
    } catch (e) {
      if (current !== generation.current) return
      console.warn('[eyePhoto] kamera xatosi', e)
      setError(
        ru
          ? 'Сканер не запустился. Проверьте доступ к камере и загрузку модели.'
          : "Skaner ishga tushmadi. Kamera ruxsati va model yuklanganini tekshiring.",
      )
      setStage('error')
      stopCamera()
    }
  }, [liveTick, ru, stopCamera, resetAi])

  const merged = report ? mergeFindings(report.findings, aiState === 'done' ? aiResult : null) : []
  const usableAi = aiState === 'done' && aiResult?.image_usable ? aiResult : null
  const measured = mergedOverall(merged, usableAi)
  const limited = !!report?.quality.length || merged.some(f => f.level === 'unknown' || f.local?.stability === 'low')
  const overall = limited && measured === 'ok' ? 'unknown' : measured
  const RANK = ['attention', 'borderline', 'unknown', 'ok']
  const sorted = merged
    .filter((f) => !(f.id === 'retraction' && f.level === 'ok'))
    .sort((a, b) => RANK.indexOf(a.level) - RANK.indexOf(b.level))

  const complete = () => {
    if (aiState === 'loading') return
    stopCamera()
    if (!report) return onComplete(null)
    const flags = sorted.filter(f => f.level === 'attention' || f.level === 'borderline')
      .map(f => f.local ? t(FINDING_TEXT[f.local.id].title) : t(AI_ONLY_TEXT[f.id].title))
    const text = [
      report.quality.length ? (ru ? 'Мало света. Оценены только веки.' : 'Yorug‘lik kam. Faqat qovoqlar baholandi.') : '',
      flags.length ? flags.join(', ') : overall === 'ok' ? (ru ? 'Явных внешних признаков не выявлено.' : 'Yaqqol tashqi belgilar aniqlanmadi.') : '',
      limited ? (ru ? 'Повторите сканирование при хорошем свете.' : 'Yaxshi yorug‘likda qayta skanerlang.') : '',
      usableAi ? (ru ? usableAi.summary_ru : usableAi.summary_uz) : '',
    ].filter(Boolean).join(' ')
    onComplete({ level: overall, text, urgency: usableAi?.urgency,
      advice: usableAi && usableAi.urgency !== 'none' ? t(URGENCY_TEXT[usableAi.urgency]) : undefined })
  }

  return (
    <div ref={topRef} className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div className="sticky top-0 z-20 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
        <button
          type="button"
          onClick={() => {
            stopCamera()
            onBack()
          }}
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--primary-soft)]"
          aria-label={ru ? 'Назад' : 'Orqaga'}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{ru ? 'Шаг 5 из 5 • Сканирование глаз' : "5-qadam / 5 • Ko‘z skaneri"}</h1>
          <p className="text-sm text-[var(--muted)]">
            {ru ? 'Веки, косоглазие, покраснение, помутнение зрачка' : "Qovoq, g'ilaylik, qizarish, qorachiq xiraligi"}
          </p>
        </div>
        <button onClick={complete} disabled={aiState === 'loading'} className="ml-auto disabled:opacity-50 rounded-xl bg-[#14243A] px-5 py-3 font-bold text-white">{report ? (ru ? 'Общий итог' : 'Umumiy xulosa') : (ru ? 'Пропустить сканирование' : 'Skanerni o‘tkazib yuborish')}</button>
      </div>

      {stage === 'intro' && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-5 md:grid-cols-[1.15fr_1fr]">
          <div className="bg-white shadow-sm flex flex-col gap-5 rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-teal-500/20 text-[var(--primary)]">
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
                <li key={a} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--primary-soft)]/60 px-3.5 py-2.5">
                  <span className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    {a}
                  </span>
                  <span className="text-xs text-[var(--muted)]">{b}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button type="button" onClick={() => void startCamera()} className="bg-[var(--primary)] text-white inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold">
                <Camera className="h-5 w-5" />
                {ru ? 'Открыть камеру' : 'Kamerani ochish'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="bg-white shadow-sm rounded-[22px] p-5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <Lightbulb className="h-4 w-4 text-[var(--warn)]" />
                {ru ? 'Для точного результата' : 'Aniq natija uchun'}
              </h2>
              <ol className="mt-3 grid gap-2 text-sm text-[var(--muted)]">
                {(ru
                  ? ['Снимите очки.', 'Встаньте лицом к окну или яркому свету.', 'Смотрите в камеру с расстояния 25–35 см.', 'Смотрите в объектив камеры, глаза открыты как обычно.']
                  : ["Ko'zoynakni yeching.", "Derazaga yoki yorug' chiroqqa yuzlaning.", "Kameradan 25–35 sm uzoqlikda turing.", "Kamera linzasiga qarang, ko'zlar odatdagidek ochiq."]
                ).map((s, i) => (
                  <li key={s} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[11px] font-extrabold text-[var(--primary)]">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
            <div className="bg-white shadow-sm flex gap-3 rounded-[22px] p-5 text-sm">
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


      {stage === 'camera' && (
        <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
          {/* Oq ramka — ekran yorug'ligi shox pardada aks beradi (Hirschberg testi uchun) */}
          <div className={`w-full max-w-xl rounded-[30px] bg-white ${liveIssues.some(q => q.id === 'dark') ? 'p-9' : 'p-3'} shadow-[0_0_60px_rgba(255,255,255,0.9)]`}>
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
          {liveIssues.some(q => q.id === 'dark') && (
            <p className="max-w-lg rounded-xl bg-amber-50 p-3 text-center font-semibold text-amber-900" role="status">
              {ru ? 'Увеличьте яркость экрана. При слабом свете возможна только оценка век.' : 'Ekran yorqinligini oshiring. Yorug‘lik kam bo‘lsa, faqat qovoqlar baholanadi.'}
            </p>
          )}
          <p className="max-w-md text-center text-sm text-[var(--muted)]">
            {ru
              ? 'Совместите глаза с рамкой. Снимок сделается автоматически.'
              : "Ko'zlarni ramkaga moslang. Rasm avtomatik olinadi."}
          </p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => void burstCapture()} className="bg-[var(--primary)] text-white inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm font-bold">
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
        <div className="bg-white shadow-sm flex flex-col items-center gap-3 rounded-[26px] p-10 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-[var(--primary)]" />
          <p className="font-bold">{ru ? 'Анализируем снимки…' : 'Rasmlar tahlil qilinmoqda…'}</p>
          <p className="text-sm text-[var(--muted)]">{ru ? 'Несколько кадров сравниваются для точности' : 'Aniqlik uchun bir nechta kadr solishtirilmoqda'}</p>
        </div>
      )}

      {stage === 'error' && (
        <div className="bg-white shadow-sm flex flex-col items-center gap-4 rounded-[26px] p-8 text-center">
          <AlertTriangle className="h-9 w-9 text-[var(--warn)]" />
          <p className="max-w-md font-semibold">{error}</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button type="button" onClick={() => void startCamera()} className="bg-[var(--primary)] text-white inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm font-bold">
              <RefreshCw className="h-4 w-4" />
              {ru ? 'Попробовать снова' : 'Qayta urinish'}
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && report && bestCanvas && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
          <div className={`bg-white shadow-sm flex flex-col gap-3 rounded-[26px] border-2 p-6 sm:flex-row sm:items-center ${LEVEL_STYLE[overall].ring}`}>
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
                {report.quality.length ? (ru ? 'Мало света — оценены только веки' : 'Yorug‘lik kam — faqat qovoqlar baholandi') : overall === 'ok'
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
                {ru ? `Кадров в анализе: ${report.framesUsed}` : `Tahlilda ishlatilgan kadrlar: ${report.framesUsed}`}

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

          {aiAvailable && !report.quality.length && (
            <div className="bg-white shadow-sm rounded-[22px] border border-sky-500/20 bg-gradient-to-br from-sky-500/6 to-teal-500/6 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-[var(--primary)]">
                  {aiState === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold">{ru ? 'Второе мнение ИИ' : 'AI ikkinchi fikri'}</h3>
                  {(aiState === 'idle' || aiState === 'error') && (
                    <>
                      <p className="mt-1 text-sm text-[var(--muted)]">
                        {ru
                          ? 'ИИ (Google Gemini) посмотрит на снимки глаз и сверит их с измерениями устройства: так видно, где результат надёжен, а где нет. Также ищет ячмень, кровоизлияние, птеригиум, выделения.'
                          : "AI (Google Gemini) ko'z rasmlariga qarab, qurilma o'lchovlari bilan solishtiradi: natija qayerda ishonchli, qayerda noaniq ekani ko'rinadi. Arpacha, qon quyilishi, pterigium va ajralmani ham qidiradi."}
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
                          {ru ? 'Результат устройства остаётся в силе.' : "Qurilma natijasi o'z kuchida."}
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={!aiConsent}
                        onClick={() => void runAi()}
                        className="bg-[var(--primary)] text-white mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-50"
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
                  ? 'Измерение устройства и ИИ разошлись. Переснимите при хорошем свете; если сомнение остаётся — покажитесь офтальмологу.'
                  : "Qurilma o'lchovi va AI farq qildi. Yaxshi yorug'likda qayta oling; shubha qolsa — okulistga ko'rsating."
              else if (localTxt) body = t(localTxt[f.level === 'attention' && f.id === 'yellow' ? 'borderline' : f.level])
              else if (aiTxt) body = t(f.level === 'attention' ? aiTxt.attention : aiTxt.borderline)
              else body = ''
              return (
                <div key={f.id} className={`bg-white shadow-sm flex gap-4 rounded-[20px] border p-4 sm:p-5 ${st.ring}`}>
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
                            ? 'bg-emerald-500/10 text-[var(--good)]'
                            : f.agreement === 'disagree'
                              ? 'bg-amber-500/14 text-[var(--warn)]'
                              : 'bg-[var(--primary-soft)] text-[var(--muted)]'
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

          <div className="bg-white shadow-sm rounded-[22px] p-5 text-sm">
            <h3 className="flex items-center gap-2 font-extrabold">
              <Info className="h-4 w-4 text-[var(--primary)]" />
              {ru ? 'Что фото не может показать' : "Rasm nimani ko'rsata olmaydi"}
            </h3>
            <p className="mt-2 text-[var(--muted)]">
              {ru
                ? 'Остроту зрения, глаукому, болезни сетчатки и начальную катаракту по внешнему фото определить нельзя. При жалобах обратитесь к офтальмологу.'
                : "Ko'rish o'tkirligi, glaukoma, to'r parda kasalliklari va boshlang'ich kataraktani tashqi rasm orqali aniqlab bo'lmaydi. Shikoyat bo'lsa okulistga murojaat qiling."}
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <button type="button" onClick={() => void startCamera()} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-sm font-bold">
              <RefreshCw className="h-4 w-4" />
              {ru ? 'Переснять' : 'Qayta olish'}
            </button>
            <button type="button" onClick={complete} disabled={aiState === 'loading'} className="bg-[var(--primary)] text-white inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl text-sm font-bold">
              {ru ? 'Общий итог' : 'Umumiy xulosa'}
            </button>
          </div>
        </m.div>
      )}
    </div>
  )
}
