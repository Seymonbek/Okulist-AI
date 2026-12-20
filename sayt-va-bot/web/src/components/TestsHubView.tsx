import { useEffect } from 'react'
import { m } from 'framer-motion'
import { BarChart3, Hand, Layers, Leaf, Mic, PlayCircle, ScanEye, Sparkles } from 'lucide-react'
import { prefetchFaceAssets } from '../lib/faceEyeGuard'
import type { LangCode } from '../types'

interface TestsHubViewProps {
  lang: LangCode
  authReady: boolean
  isOffline: boolean
  isDemo?: boolean
  busy: boolean
  onStartLetters: () => void
  onStartColor: () => void
  onStartCombined: () => void
  onStartFullSuite: () => void
  /** Gapira olmaydiganlar uchun: E-jadval, javob qo'l ishorasi yoki tugma bilan */
  onStartGesture?: () => void
  /** To'liq test: harf (3 usuldan biri) → rang → ko'z tahlili → umumiy natija */
  onStartFullTest?: () => void
  onOpenExercises: () => void
  onOpenEyeScan: () => void
  onOpenValidation?: () => void
  onRunJudgeDemo: () => void
}

export function TestsHubView({
  lang,
  authReady,
  isOffline,
  isDemo = false,
  busy,
  onStartLetters,
  onStartColor,
  onStartCombined,
  onStartFullSuite,
  onStartGesture,
  onStartFullTest,
  onOpenExercises,
  onOpenEyeScan,
  onOpenValidation,
  onRunJudgeDemo,
}: TestsHubViewProps) {
  const isRu = lang === 'ru'

  // Kamera tahlili fayllari (WASM + yuz modeli, ~8 MB) oldindan yuklanadi: odam test tanlaguncha
  // tayyor bo'ladi va kamera "tayyorlanmoqda" holatida kutib qolmaydi. Trafik tejash rejimida yo'q.
  useEffect(() => {
    if (isOffline) return
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    const id = window.setTimeout(() => {
      prefetchFaceAssets().catch(() => undefined)
    }, 1500)
    return () => window.clearTimeout(id)
  }, [isOffline])

  return (
    <div className="flex flex-col gap-6">
      <m.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
      >
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-[34px]">{isRu ? 'Тесты' : 'Testlar'}</h1>
        <p className="mt-1.5 text-[15px] text-[var(--muted)]">
          {isRu
            ? 'Выберите проверку или упражнение для отдыха глаз.'
            : "Tekshiruv turini yoki ko'zga dam beruvchi mashqni tanlang."}
        </p>
      </m.div>

      {/* To'liq test: bitta ketma-ketlikda uchala tekshiruv */}
      {onStartFullTest && (
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="glass-panel flex flex-col gap-4 rounded-[26px] border-2 border-[var(--primary)]/35 p-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--mint-soft)]">
              <Sparkles className="h-7 w-7 text-[var(--primary)]" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-[var(--mint-soft)] px-3 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                {isRu ? 'Рекомендуется' : 'Tavsiya etiladi'}
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold leading-tight">{isRu ? 'Полный тест' : "To'liq test"}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--muted)]">
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-1">1. {isRu ? 'Буквы / кольца (3 способа)' : 'Harf / halqa (3 usuldan biri)'}</span>
                <span aria-hidden="true">→</span>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-1">2. {isRu ? 'Цвета' : 'Rang testi'}</span>
                <span aria-hidden="true">→</span>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-1">3. {isRu ? 'Анализ глаз' : "Ko'z tahlili"}</span>
                <span aria-hidden="true">→</span>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-1">{isRu ? 'Общий результат' : 'Umumiy natija'}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={!authReady}
            onClick={onStartFullTest}
            className="glass-cta min-h-[54px] shrink-0 rounded-2xl px-8 text-[15px] font-bold sm:w-56"
          >
            {isRu ? 'Начать' : 'Boshlash'}
          </button>
        </m.div>
      )}

      {/* Three Core Cards matching Handoff Image 1 Panel 2 & Desktop proportions */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* Card 1: Harf testi (Voice only) */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04 }}
          className="glass-panel card-interactive flex min-h-[242px] flex-col justify-between rounded-[26px] bg-[var(--mint-soft)]/75 p-7"
        >
          <div className="flex items-start gap-4 md:flex-col xl:flex-row">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-[var(--primary)] shadow-xs dark:bg-[var(--surface)]">
              <Mic className="h-8 w-8" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-white/85 px-3 py-0.5 text-[11px] font-bold text-[var(--primary)] dark:bg-[var(--surface)]">
                {isRu ? 'Голосовой ответ' : "Og'zaki javob"}
              </span>
              <h2 className="mt-2 text-2xl font-extrabold leading-tight">{isRu ? 'Тест букв' : 'Harf testi'}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                {isRu
                  ? 'Правый и левый глаз проверяются отдельно.'
                  : "O'ng va chap ko'z alohida tekshiriladi."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!authReady}
            onClick={onStartLetters}
            className="glass-cta mt-6 min-h-[54px] w-full rounded-2xl text-[15px] font-bold disabled:opacity-60"
          >
            {isRu ? 'Начать' : 'Boshlash'}
          </button>
        </m.div>

        {/* Card 2: Rang testi (Tap only) — 2x2 digit grid icon matching Handoff Panel 2 */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.08 }}
          className="glass-panel card-interactive flex min-h-[242px] flex-col justify-between rounded-[26px] bg-[var(--amber-soft)]/85 p-7"
        >
          <div className="flex items-start gap-4 md:flex-col xl:flex-row">
            <div className="grid h-16 w-16 shrink-0 grid-cols-2 gap-1.5 rounded-2xl bg-white p-2 shadow-xs dark:bg-[var(--surface)]" aria-hidden="true">
              <span className="flex items-center justify-center rounded-md bg-amber-100 text-xs font-extrabold text-amber-800">1</span>
              <span className="flex items-center justify-center rounded-md bg-emerald-100 text-xs font-extrabold text-emerald-800">2</span>
              <span className="flex items-center justify-center rounded-md bg-orange-100 text-xs font-extrabold text-orange-800">3</span>
              <span className="flex items-center justify-center rounded-md bg-teal-100 text-xs font-extrabold text-teal-800">4</span>
            </div>
            <div>
              <span className="inline-block rounded-full bg-white/85 px-3 py-0.5 text-[11px] font-bold text-[var(--warn)] dark:bg-[var(--surface)]">
                {isRu ? 'Нажатие' : 'Sonni bosib tanlang'}
              </span>
              <h2 className="mt-2 text-2xl font-extrabold leading-tight">{isRu ? 'Тест цветов' : 'Rang testi'}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                {isRu
                  ? 'Без микрофона: выберите число на экране.'
                  : 'Mikrofonsiz: doira ichidagi sonni bosing.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!authReady}
            onClick={onStartColor}
            className="glass-cta mt-6 min-h-[54px] w-full rounded-2xl text-[15px] font-bold disabled:opacity-60"
          >
            {isRu ? 'Начать' : 'Boshlash'}
          </button>
        </m.div>

        {/* Card 3: Ko'z tahlili (rasm orqali) */}
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.12 }}
          className="glass-panel card-interactive flex min-h-[242px] flex-col justify-between rounded-[26px] bg-gradient-to-br from-sky-500/8 to-teal-500/10 p-7"
        >
          <div className="flex items-start gap-4 md:flex-col xl:flex-row">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-[var(--accent-sky)] shadow-xs dark:bg-[var(--surface)]">
              <ScanEye className="h-8 w-8" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-white/85 px-3 py-0.5 text-[11px] font-bold text-[var(--accent-sky)] dark:bg-[var(--surface)]">
                {isRu ? 'Фото + ИИ' : 'Rasm + AI'}
              </span>
              <h2 className="mt-2 text-2xl font-extrabold leading-tight">{isRu ? 'Анализ глаз' : "Ko'z tahlili"}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                {isRu
                  ? 'Птоз, косоглазие, покраснение, белесый зрачок.'
                  : "Ptoz, g'ilaylik, qizarish, qorachiq oqarishi."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenEyeScan}
            className="glass-cta mt-6 min-h-[54px] w-full rounded-2xl text-[15px] font-bold"
          >
            {isRu ? 'Начать' : 'Boshlash'}
          </button>
        </m.div>
      </div>

      {/* Combined & Extended Screening Options */}
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.16 }}
        className="glass-panel rounded-[24px] p-6"
      >
        <h3 className="text-sm font-extrabold">
          {isRu ? 'Комплексные программы' : "Qo'shimcha kompleks tekshiruvlar"}
        </h3>
        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {onStartGesture && (
            <button
              type="button"
              disabled={!authReady}
              onClick={onStartGesture}
              className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--primary)]/40 bg-[var(--mint-soft)] px-4 py-3 text-left text-xs font-bold hover:border-[var(--primary)]"
            >
              <span className="flex items-center gap-2">
                <Hand className="h-4 w-4 text-[var(--primary)]" />
                {isRu ? 'Жестом руки (без голоса)' : "Qo'l ishorasi bilan (gapirmasdan)"}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={!authReady}
            onClick={onStartCombined}
            className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-xs font-bold hover:border-[var(--primary)]/50"
          >
            <span className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--primary)]" />
              {isRu ? 'Буквы + Цвета' : 'Harf + Rang (ketma-ket)'}
            </span>
          </button>

          <button
            type="button"
            disabled={!authReady}
            onClick={onStartFullSuite}
            className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-xs font-bold hover:border-[var(--primary)]/50"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--primary)]" />
              {isRu ? 'Полный (6 тестов)' : "To'liq kompleks (6 ta test)"}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenExercises}
            className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-xs font-bold hover:border-[var(--primary)]/50"
          >
            <span className="flex items-center gap-2">
              <Leaf className="h-4 w-4 text-[var(--primary)]" />
              {isRu ? 'Отдых для глаз' : "Ko'zga dam (20-20-20)"}
            </span>
          </button>

          {onOpenValidation && (
            <button
              type="button"
              onClick={onOpenValidation}
              className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-xs font-bold hover:border-[var(--primary)]/50"
            >
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--primary)]" />
                {isRu ? 'Измерение точности' : "Aniqlikni o'lchash"}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={(isOffline && !isDemo) || busy}
            onClick={onRunJudgeDemo}
            className="flex min-h-[54px] items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-xs font-bold text-[var(--accent-sky)] hover:border-[var(--accent-sky)]/50 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <PlayCircle className="h-4 w-4" />
              {isRu ? 'Пример результата' : 'Namunaviy natija'}
            </span>
          </button>
        </div>
      </m.div>
    </div>
  )
}

