import { m } from 'framer-motion'
import { formatDate } from '../lib/dateFormat'
import {
  Calendar,
  ChevronRight,
  Clock,
  Eye,
  FileDown,
  Leaf,
  MapPin,
  Mic,
  Monitor,
  Palette,
  Play,
  Sparkles,
  Stethoscope,
  TrendingUp,
  UserCheck,
  ScanEye,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { translations } from '../i18n/translations'
import { downloadReportPdf } from '../lib/api'
import { prefetchFaceAssets } from '../lib/faceEyeGuard'
import type { HistoryItem, LangCode, Profile, Severity } from '../types'

interface HomeDashboardViewProps {
  lang: LangCode
  authReady: boolean
  isDemo?: boolean
  profile: Profile | null
  activeDisplayName: string
  historyItems: HistoryItem[]
  onStartLetters: () => void
  onStartColor: () => void
  onOpenExercises: () => void
  onOpenEyeScan: () => void
  onOpenHistory: () => void
  onOpenAiChat: () => void
  onOpenDoctorChat: () => void
  onOpenProfile: () => void
}

/** Three-dot decorative color icon matching Panel 1 of mobile handoff */
function ThreeColorDotsIcon() {
  return (
    <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
      <circle cx="18" cy="11" r="4.5" fill="#f97316" />
      <circle cx="11.5" cy="23" r="4.5" fill="#0284c7" />
      <circle cx="24.5" cy="23" r="4.5" fill="#16a34a" />
    </svg>
  )
}

/** Purely decorative color emblem matching the Handoff aesthetic (not a screening test plate). */
function ColorDotsEmblem() {
  const dots = [
    { x: 22, y: 18, r: 4.5, c: '#f97316' },
    { x: 35, y: 14, r: 5.5, c: '#10b981' },
    { x: 49, y: 16, r: 4.5, c: '#14b8a6' },
    { x: 60, y: 24, r: 4, c: '#f59e0b' },
    { x: 15, y: 31, r: 5, c: '#0d9488' },
    { x: 29, y: 28, r: 6.5, c: '#f59e0b' },
    { x: 43, y: 28, r: 6, c: '#fb923c' },
    { x: 56, y: 34, r: 5.5, c: '#34d399' },
    { x: 64, y: 44, r: 4, c: '#0f766e' },
    { x: 16, y: 45, r: 5, c: '#10b981' },
    { x: 29, y: 42, r: 6, c: '#ea580c' },
    { x: 43, y: 43, r: 6.5, c: '#f97316' },
    { x: 54, y: 50, r: 5, c: '#0d9488' },
    { x: 23, y: 57, r: 4.5, c: '#2dd4bf' },
    { x: 36, y: 58, r: 5.5, c: '#f59e0b' },
    { x: 48, y: 62, r: 4.5, c: '#10b981' },
    { x: 32, y: 66, r: 3.5, c: '#fb923c' },
  ]
  return (
    <div className="flex h-28 w-28 shrink-0 xl:h-20 xl:w-20 items-center justify-center rounded-full border border-amber-500/25 bg-white/95 p-2 shadow-sm dark:bg-[var(--surface)]" aria-hidden="true">
      <svg viewBox="0 0 78 78" className="h-full w-full">
        {dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.c} opacity="0.93" />
        ))}
      </svg>
    </div>
  )
}

export function HomeDashboardView({
  lang,
  authReady,
  isDemo = false,
  profile,
  activeDisplayName,
  historyItems,
  onStartLetters,
  onStartColor,
  onOpenExercises,
  onOpenEyeScan,
  onOpenHistory,
  onOpenAiChat,
  onOpenDoctorChat,
  onOpenProfile,
}: HomeDashboardViewProps) {
  // Bosh sahifadan ham ko'z skaneri ochiladi: kamera tahlili fayllari (~8 MB) oldindan keshga
  // olinadi. Trafik tejash rejimida va internetsiz yuklanmaydi (TestsHubView bilan bir xil).
  useEffect(() => {
    if (!navigator.onLine) return
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    const id = window.setTimeout(() => {
      prefetchFaceAssets().catch(() => undefined)
    }, 2500)
    return () => window.clearTimeout(id)
  }, [])

  const isRu = lang === 'ru'
  const t = translations[lang]
  const [pdfErr, setPdfErr] = useState<string | null>(null)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const latestCompleted = historyItems.find((h) => !h.status || h.status === 'completed') ?? null
  const acuityPoints = historyItems
    .filter((h) => {
      const done = !h.status || h.status === 'completed'
      const lettersKind = h.session_kind === 'letters' || h.session_kind === 'combined' || h.session_kind === 'full' || !h.session_kind
      return done && lettersKind && Boolean(h.eye_metrics.OD || h.eye_metrics.OS)
    })
    .slice(0, 5)
    .reverse()
    .map((h) => {
      const vals = [h.eye_metrics.OD?.decimal, h.eye_metrics.OS?.decimal].filter(
        (n): n is number => typeof n === 'number',
      )
      return {
        id: h.id,
        label: formatDate(h.finished_at || h.started_at, isRu, 'dayMonth'),
        avg: vals.reduce((a, b) => a + b, 0) / vals.length,
      }
    })

  const latestSeverityLabel =
    latestCompleted?.overall && latestCompleted.overall in t.severityLabels
      ? t.severityLabels[latestCompleted.overall as Severity]
      : latestCompleted?.overall || (isRu ? 'Завершён' : 'Yakunlangan')

  const handleLatestPdf = async () => {
    if (!latestCompleted || isDemo) return
    setPdfErr(null)
    setDownloadingPdf(true)
    try {
      await downloadReportPdf(latestCompleted.id)
    } catch (err) {
      setPdfErr(err instanceof Error ? err.message : "PDF yuklab bo'lmadi")
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2.5 sm:hidden">
        {/* Greeting with subtle decorative translucent eye watermark */}
        <div className="relative overflow-hidden px-1 pb-0.5 pt-0.5">
          <svg
            viewBox="0 0 120 70"
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -top-1 h-16 w-28 text-[var(--primary)] opacity-15"
          >
            <path d="M8 35 Q60 -5 112 35 Q60 75 8 35 Z" fill="none" stroke="currentColor" strokeWidth="4" />
            <circle cx="60" cy="35" r="16" fill="currentColor" fillOpacity="0.35" />
            <circle cx="60" cy="35" r="7" fill="currentColor" />
          </svg>
          <h1 className="relative z-10 break-words text-[clamp(1.35rem,5.8vw,1.75rem)] font-extrabold leading-[1.18] tracking-tight">
            {isRu ? 'Здравствуйте' : 'Assalomu alaykum'}{activeDisplayName ? `, ${activeDisplayName}` : '!'}
          </h1>
        </div>

        <div className="flex flex-col gap-2">
          <button type="button" disabled={!authReady} onClick={onStartLetters} className="glass-panel flex min-h-[70px] w-full items-center gap-3 rounded-[18px] border-[var(--primary)]/10 bg-[var(--mint-soft)]/80 px-3.5 py-2.5 text-left transition-transform active:scale-[0.99] disabled:opacity-60">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-white text-[var(--primary)] shadow-xs dark:bg-[var(--surface)]"><Mic className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold leading-tight">{isRu ? 'Тест букв' : 'Harf testi'}</span><span className="mt-0.5 block text-xs text-[var(--muted)]">{isRu ? 'Назовите букву вслух' : 'Harfni ovozda ayting'}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)]" />
          </button>
          <button type="button" disabled={!authReady} onClick={onStartColor} className="glass-panel flex min-h-[70px] w-full items-center gap-3 rounded-[18px] border-amber-500/12 bg-[var(--amber-soft)]/85 px-3.5 py-2.5 text-left transition-transform active:scale-[0.99] disabled:opacity-60">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-white shadow-xs dark:bg-[var(--surface)]"><ThreeColorDotsIcon /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold leading-tight">{isRu ? 'Тест цветов' : 'Rang testi'}</span><span className="mt-0.5 block text-xs text-[var(--muted)]">{isRu ? 'Выберите число нажатием' : 'Sonni tanlang'}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)]" />
          </button>
          <button type="button" onClick={onOpenEyeScan} className="glass-panel flex min-h-[70px] w-full items-center gap-3 rounded-[18px] border-sky-500/12 bg-gradient-to-r from-sky-500/8 to-teal-500/8 px-3.5 py-2.5 text-left transition-transform active:scale-[0.99]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-white text-[var(--accent-sky)] shadow-xs dark:bg-[var(--surface)]"><ScanEye className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold leading-tight">{isRu ? 'Анализ глаз' : "Ko‘z tahlili"}</span><span className="mt-0.5 block text-xs text-[var(--muted)]">{isRu ? 'Фото + ИИ: веки, косоглазие, покраснение' : "Rasm + AI: qovoq, g‘ilaylik, qizarish"}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)]" />
          </button>
          <button type="button" onClick={onOpenExercises} className="glass-panel flex min-h-[70px] w-full items-center gap-3 rounded-[18px] bg-[var(--surface)] px-3.5 py-2.5 text-left transition-transform active:scale-[0.99]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-[var(--mint-soft)] text-[var(--primary)]"><Leaf className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold leading-tight">{isRu ? 'Отдых для глаз' : "Ko‘zga dam"}</span><span className="mt-0.5 block text-xs text-[var(--muted)]">{isRu ? 'Расслабьте глаза' : "Ko‘zlarni bo‘shashtiring"}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)]" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenHistory}
          className="glass-panel flex w-full flex-col gap-2.5 rounded-[18px] p-3.5 text-left transition-transform active:scale-[0.99]"
        >
          <div className="flex w-full items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold leading-tight">{isRu ? 'Последний результат' : "So‘nggi natija"}</h2>
                {latestCompleted ? (
                  <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                    {formatDate(latestCompleted.finished_at || latestCompleted.started_at, isRu, 'short')}
                    {latestCompleted.eye_metrics.OD?.decimal !== undefined || latestCompleted.eye_metrics.OS?.decimal !== undefined
                      ? ` • OD ${latestCompleted.eye_metrics.OD?.decimal ?? '—'} | OS ${latestCompleted.eye_metrics.OS?.decimal ?? '—'}`
                      : ''}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[var(--muted)]">{isRu ? 'Пока нет завершённых тестов' : 'Hali yakunlangan test yo‘q'}</p>
                )}
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[var(--muted)]" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex max-w-full items-center rounded-xl bg-[var(--mint-soft)] px-3 py-1.5 text-xs font-bold text-[var(--primary)]">
              <span className="truncate">{latestCompleted ? latestSeverityLabel : isRu ? 'Пройти первый тест' : 'Birinchi testni o‘tish'}</span>
            </span>
          </div>
        </button>

        {latestCompleted && pdfErr && <p role="alert" className="text-xs text-[var(--bad)]">{pdfErr}</p>}

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onOpenAiChat} className="glass-panel flex min-h-[48px] items-center justify-center gap-2 rounded-[16px] px-3 text-xs font-bold"><Sparkles className="h-4 w-4 shrink-0 text-[var(--primary)]" />{isRu ? 'ИИ-помощник' : 'AI yordamchi'}</button>
          <button type="button" onClick={onOpenDoctorChat} className="glass-panel flex min-h-[48px] items-center justify-center gap-2 rounded-[16px] px-3 text-xs font-bold"><Stethoscope className="h-4 w-4 shrink-0 text-[var(--primary)]" />{isRu ? 'Проверяющий' : 'Tekshiruvchi'}</button>
        </div>
      </div>

      <div className="hidden flex-col gap-6 sm:flex">
      {/* Greeting Header (only uses real saved/Telegram name, never demo placeholder) */}
      <m.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-[34px]">
            {activeDisplayName
              ? isRu
                ? `Здравствуйте, ${activeDisplayName}!`
                : `Assalomu alaykum, ${activeDisplayName}!`
              : isRu
                ? 'Здравствуйте!'
                : 'Assalomu alaykum!'}
          </h1>
          <p className="mt-1.5 text-[15px] text-[var(--muted)]">
            {isRu
              ? 'Проверьте зрение, отслеживайте результаты и берегите здоровье глаз с Okulist AI.'
              : "Okulist AI bilan ko‘rish qobiliyatingizni tekshiring, natijalarni kuzating va ko‘z salomatligingizga g‘amxo‘rlik qiling."}
          </p>
        </div>

        <div className="glass-panel inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-[var(--primary)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isRu ? '2-минутный скрининг' : '2 daqiqalik skrining'}</span>
        </div>
      </m.div>

      {/* Uchta asosiy bo'lim: Harf testi, Rang testi, Ko'z tahlili */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Card 1: Harf testi */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04 }}
          className="glass-panel card-interactive flex min-h-[214px] items-center justify-between gap-4 rounded-[26px] p-7 sm:p-8 xl:p-6"
        >
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <span className="rounded-full bg-[var(--mint-soft)] px-3.5 py-1 text-xs font-bold text-[var(--primary)]">
              {isRu ? 'Голосовой ответ' : "Og'zaki javob"}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold sm:text-[26px]">
              {isRu ? 'Тест букв' : 'Harf testi'}
            </h2>
            <p className="mt-1 text-[15px] text-[var(--muted)]">
              {isRu ? 'Назовите букву вслух' : "Harfni og'zaki ayting"}
            </p>
            <button
              type="button"
              disabled={!authReady}
              onClick={onStartLetters}
              className="glass-cta mt-5 inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl px-5 text-[15px] font-bold disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {isRu ? 'Начать тест' : 'Testni boshlash'}
            </button>
          </div>
          <div className="relative flex h-28 w-28 shrink-0 xl:h-20 xl:w-20 items-center justify-center rounded-full bg-[var(--mint-soft)]/75 text-[var(--primary)]">
            <span aria-hidden="true" className="mic-pulse-ring absolute inset-2 rounded-full bg-[var(--primary)]/20" />
            <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-[var(--primary)]/12">
              <div className="flex h-13 w-13 items-center justify-center rounded-full bg-white shadow-xs dark:bg-[var(--surface)]">
                <Mic className="h-7 w-7 text-[var(--primary)]" />
              </div>
            </div>
          </div>
        </m.div>

        {/* Card 2: Rang testi */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.08 }}
          className="glass-panel card-interactive flex min-h-[214px] items-center justify-between gap-5 rounded-[26px] bg-gradient-to-br from-[var(--surface)] to-[var(--amber-soft)]/55 p-7 sm:p-8 xl:p-6"
        >
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-3.5 py-1 text-xs font-bold text-[var(--warn)]">
              <Palette className="h-3.5 w-3.5" />
              {isRu ? 'Нажатие' : 'Bosib tanlash'}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold sm:text-[26px]">
              {isRu ? 'Тест цветов' : 'Rang testi'}
            </h2>
            <p className="mt-1 text-[15px] text-[var(--muted)]">
              {isRu ? 'Выберите число нажатием' : 'Sonni bosib tanlang'}
            </p>
            <button
              type="button"
              disabled={!authReady}
              onClick={onStartColor}
              className="glass-cta mt-5 inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl px-5 text-[15px] font-bold disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {isRu ? 'Начать тест' : 'Testni boshlash'}
            </button>
          </div>
          <ColorDotsEmblem />
        </m.div>

        {/* Card 3: Ko'z tahlili */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.12 }}
          className="glass-panel card-interactive flex min-h-[214px] items-center justify-between gap-5 rounded-[26px] bg-gradient-to-br from-[var(--surface)] to-sky-500/10 p-7 sm:p-8 xl:p-6 md:col-span-2 xl:col-span-1"
        >
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-3.5 py-1 text-xs font-bold text-[var(--accent-sky)]">
              <Sparkles className="h-3.5 w-3.5" />
              {isRu ? 'Фото + ИИ' : 'Rasm + AI'}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold sm:text-[26px]">
              {isRu ? 'Анализ глаз' : "Ko'z tahlili"}
            </h2>
            <p className="mt-1 text-[15px] text-[var(--muted)]">
              {isRu ? 'Веки, косоглазие, покраснение' : "Qovoq, g'ilaylik, qizarish"}
            </p>
            <button
              type="button"
              onClick={onOpenEyeScan}
              className="glass-cta mt-5 inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl px-5 text-[15px] font-bold"
            >
              <Play className="h-4 w-4 fill-current" />
              {isRu ? 'Начать анализ' : 'Tahlilni boshlash'}
            </button>
          </div>
          <div className="relative flex h-28 w-28 shrink-0 xl:h-20 xl:w-20 items-center justify-center rounded-full bg-sky-500/10 text-[var(--accent-sky)]">
            <span aria-hidden="true" className="absolute inset-3 rounded-full border-2 border-dashed border-sky-500/30" />
            <ScanEye className="relative h-12 w-12 xl:h-9 xl:w-9" />
          </div>
        </m.div>
      </div>

      {/* Middle 3-Card Row: Ko'zga dam, So'nggi natija, Natija trendi */}
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.12 }}
        className="grid grid-cols-1 gap-5 lg:grid-cols-3"
      >
        {/* Ko'zga dam */}
        <button
          type="button"
          onClick={onOpenExercises}
          className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold">{isRu ? 'Отдых для глаз' : "Ko'zga dam"}</h3>
                <p className="text-xs text-[var(--muted)]">{isRu ? 'Правило 20-20-20' : '20-20-20 qoidasi'}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[var(--mint-soft)]/60 p-2">
              <Clock className="mx-auto h-4 w-4 text-[var(--primary)]" />
              <p className="mt-1 text-[11px] font-bold">{isRu ? 'Каждые 20 мин' : 'Har 20 daq'}</p>
            </div>
            <div className="rounded-xl bg-[var(--mint-soft)]/60 p-2">
              <Monitor className="mx-auto h-4 w-4 text-[var(--primary)]" />
              <p className="mt-1 text-[11px] font-bold">{isRu ? '20 сек отдых' : '20 soniya'}</p>
            </div>
            <div className="rounded-xl bg-[var(--mint-soft)]/60 p-2">
              <Eye className="mx-auto h-4 w-4 text-[var(--primary)]" />
              <p className="mt-1 text-[11px] font-bold">{isRu ? 'Вдаль' : 'Uzoqqa'}</p>
            </div>
          </div>
        </button>

        {/* So'nggi natija */}
        <div className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold">
                  {isRu ? 'Последний результат' : "So'nggi natija"}
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  {latestCompleted
                    ? latestSeverityLabel
                    : isRu
                      ? 'Тестов пока нет'
                      : 'Hali yakunlangan natija yo‘q'}
                </p>
              </div>
            </div>
            {latestCompleted && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-bold text-[var(--primary)] hover:underline"
              >
                {isRu ? 'Подробнее' : 'Batafsil'}
              </button>
            )}
          </div>

          {latestCompleted ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="tabular-nums rounded-xl bg-[var(--bg)] px-3 py-2 text-xs font-bold">
                {formatDate(latestCompleted.finished_at || latestCompleted.started_at, isRu, 'short')}
              </span>
              {!isDemo && <button
                type="button"
                disabled={downloadingPdf}
                onClick={handleLatestPdf}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--primary)] hover:bg-[var(--mint-soft)]"
              >
                <FileDown className="h-4 w-4" />
                {downloadingPdf ? '...' : isRu ? 'Скачать PDF' : 'PDF yuklab olish'}
              </button>}
            </div>
          ) : (
            <button
              type="button"
              onClick={onStartLetters}
              className="mt-4 min-h-[38px] rounded-xl border border-dashed border-[var(--primary)]/35 px-3 text-xs font-bold text-[var(--primary)]"
            >
              {isRu ? 'Пройти первый скрининг' : "Birinchi testni o'tish"}
            </button>
          )}
          {pdfErr && <p className="mt-2 text-xs font-semibold text-[var(--bad)]">{pdfErr}</p>}
        </div>

        {/* Natija trendi (Strictly real homogeneous acuity history only) */}
        <button
          type="button"
          onClick={onOpenHistory}
          className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5 text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">{isRu ? 'Тренд результатов' : 'Natija trendi'}</h3>
              <p className="text-xs text-[var(--muted)]">
                {isRu ? 'Изменение по тестам букв' : "Harf testi dinamikasi"}
              </p>
            </div>
          </div>

          {acuityPoints.length >= 2 ? (
            <svg viewBox="0 0 240 62" className="mt-3 h-16 w-full overflow-visible">
              <defs>
                <linearGradient id="homeTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(15, 118, 110, 0.25)" />
                  <stop offset="100%" stopColor="rgba(15, 118, 110, 0.0)" />
                </linearGradient>
              </defs>
              {(() => {
                const pts = acuityPoints.map((p, idx) => {
                  const x = 14 + (idx / Math.max(1, acuityPoints.length - 1)) * 212
                  const y = 44 - Math.max(0, Math.min(1, p.avg / 1.2)) * 34
                  return { x, y, ...p }
                })
                const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
                const area = `${d} L ${pts[pts.length - 1].x} 48 L ${pts[0].x} 48 Z`
                return (
                  <>
                    <path d={area} fill="url(#homeTrendFill)" />
                    <path d={d} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" />
                    {pts.map((p) => (
                      <g key={p.id}>
                        <circle cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="var(--primary)" strokeWidth="2" />
                        <text x={p.x} y="59" textAnchor="middle" fontSize="9" fill="var(--muted)">
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </>
                )
              })()}
            </svg>
          ) : (
            <p className="mt-4 text-xs text-[var(--muted)]">
              {isRu
                ? 'Появится после 2+ завершённых тестов букв'
                : "Kamida 2 ta harf testi yakunlangach ko'rinadi"}
            </p>
          )}
        </button>
      </m.div>

      {/* Bottom 3 Ecosystem Access Cards (AI & Shifokor strictly separated roles) */}
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.18 }}
        className="grid grid-cols-1 gap-5 lg:grid-cols-3"
      >
        <div className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="text-base font-extrabold">{isRu ? 'ИИ-помощник' : 'AI yordamchi'}</h3>
            </div>
            <p className="mt-2.5 text-xs text-[var(--muted)]">
              {isRu
                ? 'Общие ответы по зрению и объяснение завершённых результатов (не врач).'
                : "Ko'z salomatligi va yakunlangan natijalaringiz bo'yicha AI yordamchi tushuntirishi."}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAiChat}
            className="mt-4 min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--text)] hover:bg-[var(--mint-soft)]"
          >
            {isRu ? 'Открыть ИИ-чат' : 'Chatni boshlash'}
          </button>
        </div>

        <div className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <Stethoscope className="h-5 w-5" />
              </div>
              <h3 className="text-base font-extrabold">{isRu ? 'Проверяющий' : 'Tekshiruvchi'}</h3>
            </div>
            <p className="mt-2.5 text-xs text-[var(--muted)]">
              {isRu
                ? 'Отправьте результаты проверяющему специалисту и получите рекомендации.'
                : "Tekshiruvchi mutaxassisga natijalarni yuboring va tavsiyalarni kuzating."}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDoctorChat}
            className="mt-4 min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--text)] hover:bg-[var(--mint-soft)]"
          >
            {isRu ? 'Связаться с проверяющим' : "Tekshiruvchi bilan bog'lanish"}
          </button>
        </div>

        <div className="glass-panel card-interactive flex flex-col justify-between rounded-[22px] p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="text-base font-extrabold">{isRu ? 'Мой профиль' : 'Mening profilim'}</h3>
            </div>
            <div className="mt-2.5 space-y-1 text-xs text-[var(--muted)]">
              <p className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <UserCheck className="h-3.5 w-3.5 text-[var(--primary)]" />
                {activeDisplayName || (isRu ? 'Имя не указано' : 'Ism kiritilmagan')}
              </p>
              <p className="truncate">
                {profile?.location_label || (isRu ? 'Территория не выбрана' : 'Hudud tanlanmagan')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="mt-4 min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--text)] hover:bg-[var(--mint-soft)]"
          >
            {isRu ? 'Редактировать профиль' : 'Profilni tahrirlash'}
          </button>
        </div>
      </m.div>
      </div>
    </div>
  )
}

