import {
  CheckCircle2,
  Droplets,
  Eye,
  Flame,
  Hand,
  Infinity as InfinityIcon,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { completeEyeExercise } from '../lib/api'
import { playCue } from '../lib/tts'
import { TypingPracticeStage } from './TypingPracticeStage'
import type { ExerciseCode, ExerciseSummary, LangCode } from '../types'

interface ExerciseSpec {
  code: ExerciseCode
  durationSec: number
  cycles: number
  accent: string
  titleUz: string
  titleRu: string
  benefitUz: string
  benefitRu: string
  stepsUz: string[]
  stepsRu: string[]
}

const EXERCISES: ExerciseSpec[] = [
  {
    code: '20_20_20',
    durationSec: 20,
    cycles: 1,
    accent: '#0d9488',
    titleUz: '20-20-20 Uzoqqa qarash dami',
    titleRu: 'Правило 20-20-20 (отдых вдаль)',
    benefitUz: "Akkomodatsiya mushaklaridagi spazm va kompyuter charchog'ini yechadi.",
    benefitRu: 'Снимает спазм аккомодации и зрительное напряжение от экрана.',
    stepsUz: [
      "Ekrandan boshni ko'taring va deraza yoki kamida 6 metr uzoqlikdagi buyumga qarang.",
      'Yelkangizni bo‘sh qo‘ying, ko‘zingizni qismasdan erkin qarab turing.',
      '20 soniyalik taymer tugagach ohista ovozli signal chaladi.',
    ],
    stepsRu: [
      'Отведите взгляд от экрана и посмотрите на объект минимум в 6 метрах (в окно).',
      'Расслабьте плечи и не щурьтесь.',
      'Через 20 секунд прозвучит мягкий сигнал окончания.',
    ],
  },
  {
    code: 'palming',
    durationSec: 30,
    cycles: 3,
    accent: '#f59e0b',
    titleUz: 'Palming — Iliq kaft dami',
    titleRu: 'Пальминг — тёплый отдых ладонями',
    benefitUz: "Yorug'likdan charchagan ko'z asablarini tinchlantiradi va chuqur dam beradi.",
    benefitRu: 'Успокаивает зрительный нерв от яркого света и глубоко расслабляет мышцы.',
    stepsUz: [
      'Ikki kaftingizni bir-biriga 5 soniya ishqalab iliting.',
      "Ko'zingizni yuming va kaftlarni ko'z soqqasiga BOSMASDAN gumbaz shaklida yoping.",
      '4 soniya chuqur nafas oling — 4 soniya sekin chiqaring.',
    ],
    stepsRu: [
      'Потрите ладони друг о друга 5 секунд до приятного тепла.',
      'Закройте глаза и накройте их чашеобразными ладонями БЕЗ давления на веки.',
      'Спокойно дышите в ритме анимации: 4 с вдох — 4 с выдох.',
    ],
  },
  {
    code: 'figure8',
    durationSec: 30,
    cycles: 6,
    accent: '#0284c7',
    titleUz: '♾ Sakkizlik kuzatuvi (Smooth Pursuit)',
    titleRu: '♾ Плавная восьмёрка',
    benefitUz: "Ko'zni harakatlantiruvchi 6 ta mushakning elastikligini yumshoq tiklaydi.",
    benefitRu: 'Мягко разминает все 6 глазодвигательных мышц без резкой нагрузки.',
    stepsUz: [
      'Boshingizni qimirlatmang — faqat ko‘zingiz bilan harakatlanuvchi ko‘k nuqtani kuzating.',
      'Qulay masofada o‘tiring va silliq ∞ trayektoriya bo‘ylab nigohingizni yurgizing.',
    ],
    stepsRu: [
      'Держите голову неподвижно — следите только глазами за плавной точкой.',
      'Ведите взгляд мягко по траектории бесконечности без рывков.',
    ],
  },
  {
    code: 'near_far',
    durationSec: 36,
    cycles: 6,
    accent: '#10b981',
    titleUz: 'Yaqin – Uzoq fokus almashinuvi',
    titleRu: 'Фокус Близь – Даль',
    benefitUz: "Ko'z gavharining yaqin va uzoqqa moslashish moslashuvchanligini yaxshilaydi.",
    benefitRu: 'Тренирует переключение фокусировки хрусталика между близью и далью.',
    stepsUz: [
      "Ko'rsatkich barmog'ingizni ko'zdan ~20 sm oldinda tuting.",
      'Indikator «YAQIN» deganda barmoq uchiga 3 soniya fokuslaning.',
      '«UZOQ» deganda 5–6 metr uzoqlikdagi devor yoki deraza ortiga 3 soniya qarang.',
    ],
    stepsRu: [
      'Держите палец на расстоянии ~20 см перед лицом.',
      'Когда индикатор показывает «БЛИЗЬ», фокусируйтесь на кончике пальца 3 секунды.',
      'Когда «ДАЛЬ» — переведите взгляд вдаль на 3 секунды.',
    ],
  },
  {
    code: 'blink_reset',
    durationSec: 25,
    cycles: 8,
    accent: '#06b6d4',
    titleUz: "💧 Quruqlikni ketkazish (To'liq miltillatish)",
    titleRu: '💧 Увлажнение и полное моргание',
    benefitUz: "Kompyuterdan kamaygan miltillatishni tiklab, quruq ko'z achishishini kamaytiradi.",
    benefitRu: 'Восстанавливает слёзную плёнку и снимает жжение/сухость от монитора.',
    stepsUz: [
      'Animatsiya bilan birga ko‘zingizni ohista to‘liq yuming (1-2 soniya yumshoq yopiq tuting).',
      'Qattiq qismang — shunchaki ko‘z yoshi pardasi bir tekis tarqalsin.',
    ],
    stepsRu: [
      'В такт анимации мягко и полностью закрывайте веки на 1–2 секунды.',
      'Не жмурьтесь сильно — дайте слёзной плёнке равномерно увлажнить глаз.',
    ],
  },
  {
    code: 'typing',
    durationSec: 60,
    cycles: 1,
    accent: '#7c3aed',
    titleUz: '⌨️ Klaviaturada so‘z yozish',
    titleRu: '⌨️ Печать слов на клавиатуре',
    benefitUz: "Ko'z va qo'l muvofiqligi, diqqat va yozish tezligini mashq qiladi. 1 daqiqa.",
    benefitRu: 'Тренирует координацию глаз и рук, внимание и скорость печати. 1 минута.',
    stepsUz: [
      'Darajani tanlang va ekrandagi so‘zni yozing — taymer birinchi harfda boshlanadi.',
      'Probel yoki Enter bilan keyingi so‘zga o‘ting; to‘g‘ri so‘z o‘zi qabul qilinadi.',
      'Mashqdan keyin 20 soniya uzoqqa qarab ko‘zingizga dam bering.',
    ],
    stepsRu: [
      'Выберите уровень и печатайте слово с экрана — таймер стартует с первой буквы.',
      'Пробел или Enter — следующее слово; верное слово засчитывается автоматически.',
      'После упражнения 20 секунд смотрите вдаль, чтобы глаза отдохнули.',
    ],
  },
]

function ExerciseIcon({ code, className }: { code: ExerciseCode; className?: string }) {
  switch (code) {
    case '20_20_20':
      return <Eye className={className} />
    case 'palming':
      return <Hand className={className} />
    case 'figure8':
      return <InfinityIcon className={className} />
    case 'near_far':
      return <Target className={className} />
    case 'blink_reset':
      return <Droplets className={className} />
    case 'typing':
      return <Keyboard className={className} />
  }
}

interface EyeExercisesViewProps {
  lang: LangCode
  profileId: string
  isOffline: boolean
  summary: ExerciseSummary | null
  onSummaryUpdated: (next: ExerciseSummary) => void
  onBack: () => void
}

export function EyeExercisesView({
  lang,
  profileId,
  isOffline,
  summary,
  onSummaryUpdated,
  onBack,
}: EyeExercisesViewProps) {
  const isRu = lang === 'ru'
  const [selectedCode, setSelectedCode] = useState<ExerciseCode>('20_20_20')
  const selected = useMemo(
    () => EXERCISES.find((e) => e.code === selectedCode) ?? EXERCISES[0],
    [selectedCode],
  )

  const [running, setRunning] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [completedBanner, setCompletedBanner] = useState(false)
  const [orbPos, setOrbPos] = useState<{ x: number; y: number }>({ x: 160, y: 80 })
  const rafRef = useRef<number>(0)
  const stageRef = useRef<HTMLDivElement>(null)

  const remainingSec = Math.max(0, selected.durationSec - elapsedSec)
  const progressPct = Math.min(100, Math.round((elapsedSec / selected.durationSec) * 100))

  // Reset when changing exercise
  const handleSelect = (code: ExerciseCode) => {
    setRunning(false)
    setElapsedSec(0)
    setCompletedBanner(false)
    setSelectedCode(code)
    // Telefonda mashq maydoni ro'yxat ostida: tanlanganda unga siljitamiz
    if (window.innerWidth < 1024) {
      window.setTimeout(() => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    }
  }

  // Smooth Figure-8 animation via requestAnimationFrame
  useEffect(() => {
    if (!running || selected.code !== 'figure8') {
      setOrbPos({ x: 160, y: 80 })
      return
    }
    const start = performance.now()
    const tick = (now: number) => {
      const t = ((now - start) / 1000) * 1.15
      const x = 160 + 115 * Math.sin(t)
      const y = 80 + 48 * Math.sin(2 * t)
      setOrbPos({ x, y })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [running, selected.code])

  // Countdown timer + completion persistence
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1
        if (next >= selected.durationSec) {
          window.clearInterval(id)
          setRunning(false)
          setCompletedBanner(true)
          playCue('ok', false)
          if (!isOffline && profileId) {
            completeEyeExercise({
              profile_id: profileId,
              exercise_code: selected.code,
              duration_seconds: selected.durationSec,
              cycles_completed: selected.cycles,
            })
              .then(onSummaryUpdated)
              .catch(() => undefined)
          }
          return selected.durationSec
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [isOffline, onSummaryUpdated, profileId, running, selected])

  // Phase calculation for breathing / near-far / blink
  const phaseStep = Math.floor(elapsedSec / 3) % 2
  const breathCycle = elapsedSec % 8
  const isInhale = breathCycle < 4

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Streak Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-[28px] p-5 sm:p-6">
        <div>
          <span className="glass-sub inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-[var(--primary)]">
            <Timer className="h-3.5 w-3.5" />
            {isRu ? 'Студия отдыха глаз' : "Ko'zni dam oldirish studiyasi"}
          </span>
          <h2 className="mt-2 text-2xl font-extrabold">
            {isRu ? 'Интерактивная гимнастика для глаз' : "Ko'zni dam oldiruvchi interaktiv mashqlar"}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            {isRu
              ? 'Уменьшает цифровое утомление и сухость глаз; не заменяет очки и осмотр офтальмолога.'
              : "Raqamli charchoq va ko'z quruqligini yumshatadi; ko'zoynak yoki shifokor ko'rigini almashtirmaydi."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="glass-sub rounded-2xl px-3.5 py-2 text-center">
            <span className="block text-[10px] font-semibold text-[var(--muted)]">
              {isRu ? 'Сегодня' : 'Bugun'}
            </span>
            <span className="tabular-nums text-lg font-extrabold text-[var(--primary)]">
              {summary?.today_count ?? 0}
            </span>
          </div>
          <div className="glass-sub rounded-2xl px-3.5 py-2 text-center">
            <span className="block text-[10px] font-semibold text-[var(--muted)]">
              {isRu ? 'Серия' : 'Streak'}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 text-lg font-extrabold text-amber-500">
              {summary?.streak_days ?? 0}
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <div className="glass-sub rounded-2xl px-3.5 py-2 text-center">
            <span className="block text-[10px] font-semibold text-[var(--muted)]">
              {isRu ? 'Всего' : 'Jami'}
            </span>
            <span className="tabular-nums text-lg font-extrabold">
              {summary?.total_count ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Exercise Selector + Active Interactive Stage */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        {/* Left: Exercise Picker */}
        <div className="flex flex-col gap-2.5">
          {EXERCISES.map((ex) => {
            const active = ex.code === selected.code
            return (
              <button
                key={ex.code}
                type="button"
                onClick={() => handleSelect(ex.code)}
                className={`glass-panel flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
                  active ? 'border-[var(--primary)] bg-[var(--primary)]/12 shadow-md' : 'border-transparent'
                }`}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: ex.accent }}
                >
                  <ExerciseIcon code={ex.code} className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{isRu ? ex.titleRu : ex.titleUz}</span>
                    <span className="glass-sub tabular-nums rounded-full px-2 py-0.5 text-[11px] font-bold">
                      {ex.durationSec}s
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {isRu ? ex.benefitRu : ex.benefitUz}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        {/* Right: Interactive Guided Canvas Stage */}
        <div ref={stageRef} className="glass-panel flex scroll-mt-4 flex-col justify-between rounded-[28px] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold">
              {isRu ? selected.titleRu : selected.titleUz}
            </h3>
            {selected.code !== 'typing' && (
              <span className="tabular-nums rounded-full bg-[var(--primary)]/15 px-3.5 py-1 text-sm font-extrabold text-[var(--primary)]">
                {remainingSec}s
              </span>
            )}
          </div>

          {selected.code === 'typing' ? (
            <div className="mt-4">
              <TypingPracticeStage
                lang={lang}
                profileId={profileId}
                isOffline={isOffline}
                accent={selected.accent}
                onSummaryUpdated={onSummaryUpdated}
                onSuggestRest={() => handleSelect('20_20_20')}
              />
            </div>
          ) : (
          <>
          {/* Progress strip */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: selected.accent }}
            />
          </div>

          {/* Visual Interactive Stage */}
          <div className="glass-sub relative my-5 flex min-h-[210px] items-center justify-center overflow-hidden rounded-[24px] p-4">
            {selected.code === 'figure8' && (
              <svg viewBox="0 0 320 160" className="h-44 w-full max-w-sm">
                <path
                  d="M 160 80 C 210 20, 275 20, 275 80 C 275 140, 210 140, 160 80 C 110 20, 45 20, 45 80 C 45 140, 110 140, 160 80 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.18"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                />
                <circle cx={orbPos.x} cy={orbPos.y} r="16" fill={selected.accent} opacity="0.25" />
                <circle cx={orbPos.x} cy={orbPos.y} r="9" fill={selected.accent} />
              </svg>
            )}

            {selected.code === 'palming' && (
              <div className="flex flex-col items-center text-center">
                <div
                  className="flex h-32 w-32 items-center justify-center rounded-full transition-transform duration-1000"
                  style={{
                    backgroundColor: `${selected.accent}25`,
                    border: `3px solid ${selected.accent}`,
                    transform: running ? (isInhale ? 'scale(1.18)' : 'scale(0.88)') : 'scale(1)',
                  }}
                >
                  <span className="text-sm font-extrabold" style={{ color: selected.accent }}>
                    {!running
                      ? isRu
                        ? 'Тепло ладоней'
                        : 'Iliq kaft'
                      : isInhale
                        ? isRu
                          ? 'Вдох...'
                          : 'Nafas oling...'
                        : isRu
                          ? 'Выдох...'
                          : 'Chiqaring...'}
                  </span>
                </div>
              </div>
            )}

            {selected.code === '20_20_20' && (
              <div className="relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[20px] py-6 text-center">
                {/* Serene Distant Horizon Illustration (20-20-20 distant gaze cue) */}
                <svg
                  viewBox="0 0 360 170"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
                >
                  <defs>
                    <linearGradient id="sky20" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#e7f5f0" />
                      <stop offset="100%" stopColor="#d1fae5" />
                    </linearGradient>
                  </defs>
                  <rect width="360" height="170" fill="url(#sky20)" />
                  <path d="M0 115 Q90 60 185 108 T360 95 L360 170 L0 170 Z" fill="#a7f3d0" opacity="0.7" />
                  <path d="M0 128 Q130 92 240 122 T360 118 L360 170 L0 170 Z" fill="#6ee7b7" opacity="0.55" />
                  <rect y="135" width="360" height="35" fill="#99f6e4" opacity="0.75" />
                </svg>

                {/* Circular Countdown Ring */}
                <div className="relative z-10 flex h-32 w-32 items-center justify-center rounded-full bg-white/95 shadow-md dark:bg-[var(--surface)]/95">
                  <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 120 120">
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      stroke="rgba(15,118,110,0.14)"
                      strokeWidth="8"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 52}
                      strokeDashoffset={(2 * Math.PI * 52 * (100 - progressPct)) / 100}
                    />
                  </svg>
                  <div className="flex flex-col items-center leading-none">
                    <span className="tabular-nums text-3xl font-extrabold text-[var(--primary)]">
                      {remainingSec}
                    </span>
                    <span className="mt-1 text-[11px] font-bold text-[var(--muted)]">
                      {isRu ? 'секунд' : 'soniya'}
                    </span>
                  </div>
                </div>

                <p className="relative z-10 mt-3 rounded-full bg-white/85 px-3.5 py-1 text-xs font-bold text-[#173438] shadow-xs dark:bg-[var(--surface)]/90 dark:text-[var(--text)]">
                  {running
                    ? isRu
                      ? 'Смотрите вдаль (6+ м) и расслабьте веки'
                      : '20 soniya davomida uzoqdagi manzaraga qarang'
                    : isRu
                      ? 'Правило 20-20-20 — метод отдыха глаз'
                      : '20-20-20 qoidasi — dam olish usuli'}
                </p>
              </div>
            )}

            {selected.code === 'near_far' && (
              <div className="flex flex-col items-center text-center">
                <div
                  className="flex items-center justify-center rounded-full border-4 transition-all duration-700"
                  style={{
                    borderColor: selected.accent,
                    backgroundColor: `${selected.accent}18`,
                    width: !running || phaseStep === 0 ? '96px' : '148px',
                    height: !running || phaseStep === 0 ? '96px' : '148px',
                  }}
                >
                  <span className="text-sm font-extrabold" style={{ color: selected.accent }}>
                    {!running
                      ? '20 cm ↔ 6 m'
                      : phaseStep === 0
                        ? isRu
                          ? 'БЛИЗЬ (палец)'
                          : 'YAQIN (barmoq)'
                        : isRu
                          ? 'ДАЛЬ (6 м)'
                          : 'UZOQ (6 m)'}
                  </span>
                </div>
              </div>
            )}

            {selected.code === 'blink_reset' && (
              <div className="flex flex-col items-center text-center">
                <div
                  className="flex h-28 w-44 items-center justify-center rounded-full border-4 transition-all duration-500"
                  style={{
                    borderColor: selected.accent,
                    transform: running && phaseStep === 1 ? 'scaleY(0.18)' : 'scaleY(1)',
                  }}
                >
                  <Droplets className="h-10 w-10" style={{ color: selected.accent }} />
                </div>
                <p className="mt-3 text-sm font-bold" style={{ color: selected.accent }}>
                  {!running
                    ? isRu
                      ? 'Ритм мягкого моргания'
                      : "Yumshoq miltillatish ritmi"
                    : phaseStep === 1
                      ? isRu
                        ? 'Мягко ЗАКРОЙТЕ глаза (2с)'
                        : "Ko'zni yumshoq YUMING (2s)"
                      : isRu
                        ? 'ОТКРОЙТЕ глаза свободно'
                        : "Ko'zni erkin OCHING"}
                </p>
              </div>
            )}
          </div>

          {/* Step-by-step instructions */}
          <ol className="space-y-1.5 text-xs text-[var(--muted)]">
            {(isRu ? selected.stepsRu : selected.stepsUz).map((step, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/20 text-[10px] font-bold text-[var(--primary)]">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          {completedBanner && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-500">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {isRu
                ? 'Упражнение завершено и сохранено в ваш профиль ✓'
                : 'Mashq bajarildi va shaxsiy profilingizga saqlandi ✓'}
            </div>
          )}

          {/* Controls */}
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (elapsedSec >= selected.durationSec) {
                  setElapsedSec(0)
                  setCompletedBanner(false)
                }
                playCue('listen', false)
                setRunning((r) => !r)
              }}
              className="glass-cta flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running
                ? isRu
                  ? 'Пауза'
                  : 'Pauza'
                : elapsedSec > 0 && elapsedSec < selected.durationSec
                  ? isRu
                    ? 'Продолжить'
                    : 'Davom ettirish'
                  : isRu
                    ? 'Начать упражнение'
                    : 'Mashqni boshlash'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false)
                setElapsedSec(0)
                setCompletedBanner(false)
              }}
              aria-label="Reset timer"
              className="glass-sub flex min-h-[52px] w-14 items-center justify-center rounded-2xl"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setRunning(false)
              setCompletedBanner(false)
              if (!isOffline && profileId) {
                completeEyeExercise({
                  profile_id: profileId,
                  exercise_code: selected.code,
                  duration_seconds: Math.max(5, elapsedSec),
                  cycles_completed: 1,
                  discomfort_reported: true,
                }).catch(() => undefined)
              }
              window.alert(
                isRu
                  ? 'Упражнение остановлено. При боли или дискомфорте обратитесь к офтальмологу.'
                  : "Mashq to'xtatildi. Agar ko'zingizda og'riq yoki kuchli noqulaylik bo'lsa, oftalmologga murojaat qiling.",
              )
            }}
            className="mt-2.5 text-center text-xs font-semibold text-amber-600 underline-offset-2 hover:underline"
          >
            {isRu
              ? 'Появилась боль или дискомфорт — остановить'
              : "Og'riq yoki noqulaylik sezdim — mashqni to'xtatish"}
          </button>
          </>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="glass-panel min-h-[50px] w-full rounded-[20px] px-6 text-sm font-semibold"
      >
        {isRu ? 'Назад на главную' : 'Bosh sahifaga qaytish'}
      </button>
    </div>
  )
}

