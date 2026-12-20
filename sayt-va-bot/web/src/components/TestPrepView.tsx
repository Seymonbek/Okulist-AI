import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Hand,
  Mic,
  MicOff,
  Palette,
  RotateCcw,
  Smartphone,
  Sun,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSharedFaceLandmarker } from '../lib/faceEyeGuard'
import type { LangCode, LetterAlphabet, SessionKind } from '../types'

export interface PrepStartPayload {
  fullName: string
  usesGlasses: boolean
  urgentSymptoms: boolean
  alphabet: LetterAlphabet
  /** Ko'rish testi usuli (qurilmadagi kabi): harf, halqa ovoz bilan, halqa qo'l bilan */
  method?: TestMethod
  allowCloudVoice?: boolean
}

export type TestMethod = 'letters' | 'rings_voice' | 'rings_gesture'

interface TestPrepViewProps {
  lang: LangCode
  sessionKind: SessionKind
  deviceKind: 'mobile' | 'tablet' | 'desktop'
  initialName: string
  initialGlasses?: boolean
  busy?: boolean
  initialMethod?: TestMethod
  showCloudVoice?: boolean
  onStart: (payload: PrepStartPayload) => Promise<void> | void
  onBack: () => void
}

export function TestPrepView({
  lang,
  sessionKind,
  deviceKind,
  initialName,
  initialGlasses = false,
  busy = false,
  initialMethod = 'letters',
  showCloudVoice = false,
  onStart,
  onBack,
}: TestPrepViewProps) {
  // Foydalanuvchi ko'rsatmani o'qiyotganda yuz aniqlash modeli fonda yuklanadi: test darhol boshlanadi
  useEffect(() => {
    const timer = window.setTimeout(() => {
      getSharedFaceLandmarker().catch(() => undefined)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [])

  const isRu = lang === 'ru'
  // Rang testi va E-jadval (qo'l ishorasi / tugma) mikrofonsiz o'tadi — gapira olmaydiganlar uchun
  // Usul tanlash: harf testi va «To'liq test» / «Harf + Rang» (birinchi bosqich harf testi)
  const chooseMethod = sessionKind === 'letters' || sessionKind === 'e_chart' || sessionKind === 'combined'
  const [method, setMethod] = useState<TestMethod>(initialMethod)
  // Rang testi va qo'l ishorasi mikrofonsiz o'tadi — gapira olmaydiganlar uchun
  const needsMic = sessionKind !== 'color' && !(chooseMethod && method === 'rings_gesture')

  const [fullName, setFullName] = useState(initialName)
  const [usesGlasses, setUsesGlasses] = useState(initialGlasses)
  const [urgentSymptoms, setUrgentSymptoms] = useState(false)
  const [allowCloudVoice, setAllowCloudVoice] = useState(false)
  const canShareVoice = showCloudVoice && needsMic && method === 'letters'
  const [alphabet, setAlphabet] = useState<LetterAlphabet>('sivtsev')

  const [micStatus, setMicStatus] = useState<'idle' | 'checking' | 'granted' | 'denied'>('idle')
  const [nameError, setNameError] = useState(false)

  const requestMicPermission = async (): Promise<boolean> => {
    if (!needsMic) return true
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('denied')
      return false
    }
    setMicStatus('checking')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((tr) => tr.stop())
      setMicStatus('granted')
      return true
    } catch {
      setMicStatus('denied')
      return false
    }
  }

  const handleBegin = async () => {
    const cleanName = fullName.trim()
    if (cleanName.length < 2) {
      setNameError(true)
      return
    }
    setNameError(false)

    if (urgentSymptoms) {
      await onStart({ fullName: cleanName, usesGlasses, urgentSymptoms: true, alphabet })
      return
    }

    if (needsMic && micStatus !== 'granted') {
      const granted = await requestMicPermission()
      if (!granted) return
    }

    await onStart({
      fullName: cleanName, usesGlasses, urgentSymptoms: false, alphabet,
      method: chooseMethod ? method : undefined,
      allowCloudVoice: canShareVoice && allowCloudVoice,
    })
  }

  const title =
    sessionKind === 'color'
      ? isRu
        ? 'Тест цветов · Подготовка'
        : 'Rang testi · Tayyorlanish'
      : (sessionKind === 'letters' || sessionKind === 'e_chart') && method !== 'letters'
        ? isRu
          ? 'Кольца · Подготовка'
          : 'Halqalar testi · Tayyorlanish'
      : sessionKind === 'combined' || sessionKind === 'full'
        ? isRu
          ? 'Полный скрининг · Подготовка'
          : 'Skrining · Tayyorlanish'
        : isRu
          ? 'Тест букв · Подготовка'
          : 'Harf testi · Tayyorlanish'

  const checklist = [
    {
      icon: Eye,
      text: isRu
        ? 'Ваши глаза расслаблены и вы чувствуете себя спокойно?'
        : "Ko'zingiz qulay holatda va xotirjammi?",
    },
    {
      icon: Sun,
      text: isRu
        ? 'В комнате достаточно света и на экране нет бликов?'
        : "Yorug'lik yetarli va ekranda aks (yaltirash) yo'qmi?",
    },
    {
      icon: Smartphone,
      text:
        sessionKind === 'color'
          ? isRu
            ? 'Отключите фильтр синего света (Night Shift) и поставьте комфортную яркость.'
            : "Tungi rejim / «ko'k nur filtri»ni o'chirib, ekran yorqinligini qulay darajaga qo'ying."
          : isRu
            ? 'Комфортная яркость экрана (не слишком тускло и не слишком ярко)?'
            : "Ekran yorqinligi qulay (ortiqcha qorong'i yoki juda yorug' emasmi)?",
    },
  ]

  return (
    <div className="flex w-full flex-col gap-5">
      {/* Unified Page Header matching HomeDashboardView & TestsHubView */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            {isRu ? 'Перед началом проверьте следующие условия:' : 'Testdan oldin quyidagilarni tekshiring:'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mint-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--primary)]">
          {sessionKind === 'color' ? <Palette className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          {sessionKind === 'color'
            ? isRu
              ? 'Только нажатие'
              : 'Faqat bosish'
            : isRu
              ? 'Только голос'
              : "Og'zaki javob"}
        </span>
      </div>

      {/* Balanced 2-column grid on desktop, 1-column stack on mobile */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        {/* Left Column: Visual Readiness Checklist + Microphone */}
        <div className="glass-panel flex flex-col gap-3 rounded-[22px] p-5">
          {checklist.map((item, idx) => {
            const Icon = item.icon
            return (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-medium leading-snug">{item.text}</span>
                </div>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              </div>
            )
          })}

          {needsMic && deviceKind === 'mobile' && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/15 bg-[var(--mint-soft)]/55 px-3.5 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--primary)] dark:bg-[var(--surface)]">
                  <Smartphone className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--primary)]">
                    {isRu ? 'Держите телефон ~60 см от глаз' : 'Telefonni taxminan 60 sm uzoqda tuting'}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {isRu
                      ? 'Вытяните руку и держите экран на уровне глаз.'
                      : 'Qo‘lni to‘liq cho‘zib, ekranni ko‘z darajasida tuting.'}
                  </p>
                </div>
              </div>
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            </div>
          )}

          {chooseMethod && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/75 p-4">
              <p className="text-xs font-bold text-[var(--muted)]">
                {isRu ? 'Как проверяем? Выберите удобный способ' : "Qanday tekshiramiz? O'zingizga qulay usulni tanlang"}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2.5">
                {([
                  ['letters', 'Ш Б', isRu ? 'Буквы' : 'Harflar', isRu ? 'Называете букву' : 'Harfni aytasiz', Mic],
                  ['rings_voice', 'C', isRu ? 'Кольца' : 'Halqalar', isRu ? 'Называете сторону разрыва' : 'Ochiq tomonini aytasiz', Mic],
                  ['rings_gesture', 'C', isRu ? 'Кольца' : 'Halqalar', isRu ? 'Показываете рукой' : "Qo'l bilan ko'rsatasiz", Hand],
                ] as const).map(([id, glyph, name, hint, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMethod(id)}
                    className={`flex flex-col items-center rounded-xl border-2 px-2 py-3 text-center transition ${
                      method === id
                        ? 'border-[var(--primary)] bg-[var(--mint-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <span className="text-2xl font-black leading-none">{glyph}</span>
                    <span className="mt-1.5 text-xs font-extrabold">{name}</span>
                    <span className="mt-0.5 text-[11px] font-semibold text-[var(--muted)]">{hint}</span>
                    <Icon className="mt-1.5 h-4 w-4 text-[var(--primary)]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {chooseMethod && method === 'letters' && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/75 p-4">
              <p className="text-xs font-bold text-[var(--muted)]">
                {isRu ? 'Таблица букв' : 'Harflar jadvali'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAlphabet('sivtsev')}
                  className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
                    alphabet === 'sivtsev'
                      ? 'border-[var(--primary)] bg-[var(--mint-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <p className="text-xs font-extrabold">
                    {isRu ? 'Сивцев–Головин' : 'Sivtsev–Golovin'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[var(--muted)]">
                    Ш Б М Н К
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAlphabet('latin')}
                  className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
                    alphabet === 'latin'
                      ? 'border-[var(--primary)] bg-[var(--mint-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <p className="text-xs font-extrabold">
                    {isRu ? 'Латинская (Sloan)' : 'Lotin harflari'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[var(--muted)]">
                    A O U K L T Z R N D
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Microphone card ONLY for voice-first letters test */}
          {needsMic && (
            <div
              className={`rounded-2xl border p-4 ${
                micStatus === 'denied'
                  ? 'border-[var(--bad)]/40 bg-red-500/5'
                  : 'border-[var(--primary)]/20 bg-[var(--mint-soft)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      micStatus === 'denied'
                        ? 'bg-red-500/15 text-[var(--bad)]'
                        : 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                    }`}
                  >
                    {micStatus === 'denied' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold">
                      {micStatus === 'granted'
                        ? isRu
                          ? 'Микрофон разрешён ✓'
                          : 'Mikrofon ruxsati tayyor ✓'
                        : micStatus === 'denied'
                          ? isRu
                            ? 'Нет доступа к микрофону'
                            : "Mikrofon ruxsati berilmadi"
                          : isRu
                            ? 'Разрешение микрофона'
                            : 'Mikrofon ruxsati'}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--muted)]">
                      {micStatus === 'denied'
                        ? isRu
                          ? 'Разрешите доступ к микрофону в настройках браузера и нажмите «Повторить».'
                          : "Harf testida faqat ovoz ishlaydi. Mikrofonni yoqib, «Qayta urinish»ni bosing."
                        : isRu
                          ? 'В тесте букв ответ принимается только голосом.'
                          : "Harf testida javobingizni ovoz orqali qabul qilish uchun mikrofon kerak."}
                    </p>
                  </div>
                </div>

                {micStatus === 'granted' ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <button
                    type="button"
                    disabled={micStatus === 'checking'}
                    onClick={requestMicPermission}
                    className="glass-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
                  >
                    {micStatus === 'denied' ? <RotateCcw className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {micStatus === 'checking'
                      ? '...'
                      : micStatus === 'denied'
                        ? isRu
                          ? 'Повторить'
                          : 'Qayta urinish'
                        : isRu
                          ? 'Разрешить'
                          : 'Ruxsat berish'}
                  </button>
                )}
              </div>
            </div>
          )}
          {canShareVoice && (
            <label className="flex items-start gap-3 rounded-xl bg-[var(--mint-soft)] p-3 text-sm leading-5">
              <input
                type="checkbox"
                checked={allowCloudVoice}
                disabled={busy}
                onChange={(e) => setAllowCloudVoice(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--primary)]"
              />
              <span>
                {isRu
                  ? 'Разрешаю передавать короткие записи голоса в Google Gemini и при необходимости в Groq для распознавания букв в этом тесте. Можно продолжить без этого.'
                  : lang === 'uz-cyrl'
                    ? 'Шу тестда ҳарфларни таниш учун қисқа овоз ёзувларим Google Gemini ва зарур бўлса Groq хизматига юборилишига розиман. Розиликсиз ҳам давом этиш мумкин.'
                    : 'Shu testda harflarni tanish uchun qisqa ovoz yozuvlarim Google Gemini va zarur bo‘lsa Groq xizmatiga yuborilishiga roziman. Roziliksiz ham davom etish mumkin.'}
              </span>
            </label>
          )}
        </div>

        {/* Right Column: Patient details, safety check & Start CTA */}
        <div className="glass-panel flex flex-col gap-4 rounded-[22px] p-5">
          <label className="block text-xs font-bold">
            {isRu ? 'Имя и фамилия *' : 'Ism va familiya *'}
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value)
                if (nameError) setNameError(false)
              }}
              placeholder={isRu ? 'Например: Азиза Каримова' : 'Masalan: Aziza Karimova'}
              className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)]/60 px-3.5 py-2.5 text-sm font-medium outline-none ${
                nameError ? 'border-[var(--bad)]' : 'border-[var(--border)] focus:border-[var(--primary)]'
              }`}
            />
            {nameError && (
              <span className="mt-1 block text-[11px] text-[var(--bad)]">
                {isRu ? 'Введите имя (минимум 2 буквы)' : 'Iltimos, ismingizni kiriting (kamida 2 harf)'}
              </span>
            )}
          </label>

          <div className="text-xs font-bold">
            <span>{isRu ? 'Носите очки / линзы?' : "Ko'zoynak / linza taqasizmi?"}</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {[
                [false, isRu ? 'Нет' : "Yo'q"],
                [true, isRu ? 'Да, ношу' : 'Ha, taqaman'],
              ].map(([val, lbl]) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setUsesGlasses(Boolean(val))}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    usesGlasses === val
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-[var(--amber-soft)]/70 p-3 text-xs">
            <input
              type="checkbox"
              checked={urgentSymptoms}
              onChange={(e) => setUrgentSymptoms(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--emergency)]"
            />
            <span className="font-medium text-[var(--text)]">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-[var(--warn)]" />
              {isRu
                ? 'Сейчас у меня есть резкое падение зрения, вспышки перед глазами или сильная боль'
                : "Hozir to'satdan ko'rish keskin pasayishi, ko'z oldida chaqnash yoki kuchli og'riq bor"}
            </span>
          </label>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onBack}
              aria-label={isRu ? 'Назад' : 'Orqaga'}
              className="glass-sub inline-flex min-h-[52px] items-center justify-center rounded-2xl px-4 text-xs font-bold"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleBegin}
              className="glass-cta flex min-h-[52px] flex-1 items-center justify-center rounded-2xl px-6 text-base font-extrabold transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? '...' : isRu ? 'Начать тест' : 'Boshlash'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
