import { AlertTriangle, CheckCircle2, Mic, Smartphone, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useVoiceCommand } from '../hooks/useVoiceCommand'
import { playCue, playVoiceAnnouncement, stopVoiceAnnouncement } from '../lib/tts'
import type { LangCode, SessionKind } from '../types'
import { VoiceStatusBar } from './VoiceStatusBar'

export interface IntakeSurveyResult {
  fullName: string
  birthYear: number | null
  usesGlasses: boolean
  screenHours: number
  dryEyes: boolean
  blurryVision: boolean
  familyHistory: boolean
  urgentSymptoms: boolean
}

interface IntakeSurveyViewProps {
  lang: LangCode
  sessionKind: SessionKind
  deviceKind: 'mobile' | 'tablet' | 'desktop'
  initialName?: string
  onSubmit: (data: IntakeSurveyResult) => void
  onBack: () => void
}

export function IntakeSurveyView({
  lang,
  sessionKind,
  deviceKind,
  initialName = '',
  onSubmit,
  onBack,
}: IntakeSurveyViewProps) {
  const [fullName, setFullName] = useState(initialName)
  const [birthYear, setBirthYear] = useState('')
  const [usesGlasses, setUsesGlasses] = useState(false)
  const [screenHours, setScreenHours] = useState(4)
  const [dryEyes, setDryEyes] = useState(false)
  const [blurryVision, setBlurryVision] = useState(false)
  const [familyOrUrgent, setFamilyOrUrgent] = useState<'none' | 'family' | 'urgent'>('none')

  const [micTestedOk, setMicTestedOk] = useState(false)
  const [micCheckActive, setMicCheckActive] = useState(false)
  const [muted, setMuted] = useState(false)
  const [pausedForTts, setPausedForTts] = useState(true)

  useEffect(() => {
    let active = true
    setPausedForTts(true)
    playVoiceAnnouncement(
      'welcome_intake',
      lang,
      "Ism familiyangizni va ko'zingiz haqidagi beshta savolni to'ldiring.",
      muted,
    ).finally(() => {
      if (active) setPausedForTts(false)
    })
    return () => {
      active = false
      stopVoiceAnnouncement()
    }
  }, [lang, muted])

  const voice = useVoiceCommand({
    enabled: sessionKind !== 'color' && micCheckActive,
    paused: pausedForTts,
    vocab: 'letters',
    lang,
    sessionId: null,
    expected: 'A',
    onRecognized: (label) => {
      if (label === 'A') {
        setMicTestedOk(true)
        playCue('ok', muted)
      }
    },
  })

  const canProceed = fullName.trim().length >= 2 && (sessionKind === 'color' || voice.micReady)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canProceed) return
    stopVoiceAnnouncement()
    const parsedYear = birthYear.trim() ? Number(birthYear.trim()) : null
    onSubmit({
      fullName: fullName.trim(),
      birthYear: parsedYear && parsedYear >= 1915 && parsedYear <= 2026 ? parsedYear : null,
      usesGlasses,
      screenHours,
      dryEyes,
      blurryVision,
      familyHistory: familyOrUrgent === 'family',
      urgentSymptoms: familyOrUrgent === 'urgent',
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.75fr] lg:items-start"
    >
      {/* Left Column: Name & Surname + 5 Eye Questions */}
      <div className="glass-panel rounded-[26px] p-5 sm:p-6">
        <p className="mb-1 text-xs font-bold text-[var(--primary)]">
          {sessionKind === 'color'
            ? lang === 'ru' ? 'Тест цветов · Подготовка' : 'Rang testi · Tayyorlanish'
            : lang === 'ru' ? 'Тест букв · Подготовка' : 'Harf testi · Tayyorlanish'}
        </p>
        <div className="mb-3 flex items-center gap-2.5">
          <UserCheck className="h-5 w-5 text-[var(--primary)]" />
          <h2 className="text-lg font-bold">
            {lang === 'ru'
              ? 'Данные и 5 вопросов о зрении'
              : "Ism-familiya va ko'zga oid 5 ta savol"}
          </h2>
        </div>

        {sessionKind !== 'color' && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl bg-[var(--mint-soft)] p-3.5">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <p className="text-sm leading-snug text-[var(--text)]">
              {lang === 'ru'
                ? deviceKind === 'mobile'
                  ? 'Полностью вытяните руку. Держите телефон на уровне глаз примерно в 60 см и сохраняйте это расстояние при чтении букв.'
                  : 'Перед тестом установите экран на заданном расстоянии и сохраняйте его при чтении букв.'
                : deviceKind === 'mobile'
                  ? 'Qo‘lingizni to‘liq cho‘zing. Telefonni ko‘z darajasida taxminan 60 sm uzoqda tuting va harflarni o‘qishda shu masofani saqlang.'
                  : 'Testdan oldin ekranni belgilangan masofaga qo‘ying va harflarni o‘qishda shu masofani saqlang.'}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
          <label className="text-xs font-semibold">
            {lang === 'ru' ? 'Имя и фамилия *' : 'Ism va familiya *'}
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={lang === 'ru' ? 'Например: Али Валиев' : 'Masalan: Ali Valiyev'}
              className="glass-sub mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
            />
          </label>
          <label className="text-xs font-semibold">
            {lang === 'ru' ? 'Год рождения' : "Tug'ilgan yil"}
            <input
              type="number"
              inputMode="numeric"
              min={1920}
              max={2026}
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              placeholder="1998"
              className="glass-sub mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
            />
          </label>
        </div>

        {/* 5 Eye Questions */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border)] pt-4">
          {/* Q1 */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold">
              1.{' '}
              {lang === 'ru'
                ? 'Носите ли вы сейчас очки или линзы?'
                : "Hozir ko'zoynak yoki linza taqasizmi?"}
            </span>
            <div className="flex shrink-0 gap-1.5">
              {[
                [true, lang === 'ru' ? 'Да' : 'Ha'],
                [false, lang === 'ru' ? 'Нет' : "Yo'q"],
              ].map(([val, lbl]) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setUsesGlasses(Boolean(val))}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                    usesGlasses === val ? 'bg-[var(--primary)] text-white' : 'glass-sub'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Q2 */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>
                2.{' '}
                {lang === 'ru'
                  ? 'Сколько часов в день проводите перед экраном?'
                  : 'Kuniga telefon yoki kompyuterga qancha vaqt qaraysiz?'}
              </span>
              <span className="tabular-nums font-bold text-[var(--primary)]">
                {screenHours} {lang === 'ru' ? 'ч' : 'soat'}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {[
                [2, '< 3 soat'],
                [5, '3–6 soat'],
                [8, '6+ soat'],
              ].map(([hrs, lbl]) => (
                <button
                  key={String(hrs)}
                  type="button"
                  onClick={() => setScreenHours(Number(hrs))}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold ${
                    (hrs === 2 && screenHours < 3) ||
                    (hrs === 5 && screenHours >= 3 && screenHours <= 6) ||
                    (hrs === 8 && screenHours > 6)
                      ? 'bg-[var(--primary)] text-white'
                      : 'glass-sub'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Q3 */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold">
              3.{' '}
              {lang === 'ru'
                ? 'Бывает ли сухость, жжение или усталость глаз?'
                : "Ko'zingizda tez charchash, qurish yoki achishish bo'ladimi?"}
            </span>
            <div className="flex shrink-0 gap-1.5">
              {[
                [true, lang === 'ru' ? 'Да' : 'Ha'],
                [false, lang === 'ru' ? 'Нет' : "Yo'q"],
              ].map(([val, lbl]) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setDryEyes(Boolean(val))}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                    dryEyes === val ? 'bg-[var(--primary)] text-white' : 'glass-sub'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Q4 */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold">
              4.{' '}
              {lang === 'ru'
                ? 'Замечаете ли размытость вдали или вечером?'
                : "Uzoqdagi yozuvlar yoki kechqurun ko'rish xiralashadimi?"}
            </span>
            <div className="flex shrink-0 gap-1.5">
              {[
                [true, lang === 'ru' ? 'Да' : 'Ha'],
                [false, lang === 'ru' ? 'Нет' : "Yo'q"],
              ].map(([val, lbl]) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setBlurryVision(Boolean(val))}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                    blurryVision === val ? 'bg-[var(--primary)] text-white' : 'glass-sub'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Q5 */}
          <div>
            <span className="text-xs font-semibold">
              5.{' '}
              {lang === 'ru'
                ? 'Есть ли наследственные болезни глаз или срочные симптомы (вспышки, сильная боль)?'
                : "Oilada ko'z kasalligi yoki sizda shoshilinch alomat (chaqnash, kuchli og'riq) bormi?"}
            </span>
            <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {[
                ['none', lang === 'ru' ? 'Нет' : "Yo'q"],
                ['family', lang === 'ru' ? 'Есть в семье' : 'Oilamda bor'],
                ['urgent', lang === 'ru' ? 'Срочные симптомы' : 'Shoshilinch alomat bor'],
              ].map(([code, lbl]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setFamilyOrUrgent(code as typeof familyOrUrgent)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold ${
                    familyOrUrgent === code
                      ? code === 'urgent'
                        ? 'bg-[var(--bad)] text-white'
                        : 'bg-[var(--primary)] text-white'
                      : 'glass-sub'
                  }`}
                >
                  {code === 'urgent' && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />}
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Live Voice Check + Actions */}
      <div className="flex flex-col gap-4">
        <div className="glass-panel rounded-[26px] p-5 sm:p-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mic className="h-5 w-5 text-[var(--primary)]" />
              <span className="text-sm font-bold">
                {sessionKind === 'color'
                  ? lang === 'ru' ? 'Ответ нажатием' : 'Bosib javob berish'
                  : lang === 'ru' ? 'Проверка микрофона' : 'Mikrofon tekshiruvi'}
              </span>
            </div>
          </div>

          {sessionKind === 'color' ? (
            <p className="text-sm text-[var(--muted)]">
              {lang === 'ru'
                ? 'Микрофон не требуется. Отключите ночной режим и выберите число нажатием.'
                : 'Mikrofon kerak emas. Tungi rejimni o‘chiring va sonni bosib tanlang.'}
            </p>
          ) : !micCheckActive ? (
            <div>
              <p className="mb-3 text-sm text-[var(--muted)]">
                {lang === 'ru' ? 'Буквы нужно произносить вслух. Разрешите микрофон для проверки.' : 'Harf javoblari faqat ovozda aytiladi. Tekshirish uchun mikrofonga ruxsat bering.'}
              </p>
              <button type="button" onClick={() => setMicCheckActive(true)} className="glass-cta min-h-[44px] w-full rounded-xl px-4 text-sm font-bold">
                {lang === 'ru' ? 'Проверить микрофон' : 'Mikrofonni tekshirish'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <VoiceStatusBar
                micReady={voice.micReady}
                micDenied={voice.micDenied}
                isProcessing={voice.isProcessing}
                volumeLevel={voice.volumeLevel}
                lastTranscript={voice.lastTranscript}
                muted={muted}
                onToggleMute={() => setMuted((m) => !m)}
                listeningLabel={
                  micTestedOk
                    ? lang === 'ru'
                      ? 'Микрофон отлично слышит!'
                      : 'Mikrofon ovozingizni aniq eshitmoqda!'
                    : lang === 'ru'
                      ? 'Скажите «А» для проверки'
                      : 'Tekshirish uchun «A» deb ayting'
                }
                micDeniedLabel={
                  lang === 'ru'
                    ? 'Нет доступа к микрофону. В тесте букв нет ответа кнопками.'
                    : 'Mikrofon ruxsati yo‘q. Harf testida tugma bilan javob berilmaydi.'
                }
                processingLabel={lang === 'ru' ? 'Распознавание...' : 'Aniqlanmoqda...'}
              />
              {voice.micDenied && (
                <button type="button" onClick={() => voice.requestPermission()} className="glass-sub min-h-[44px] rounded-xl px-4 text-sm font-bold">
                  {lang === 'ru' ? 'Повторить запрос микрофона' : 'Mikrofonga qayta ruxsat so‘rash'}
                </button>
              )}
              {micTestedOk && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ok)]">
                  <CheckCircle2 className="h-4 w-4" />
                  {lang === 'ru' ? 'Голос подтверждён!' : 'Ovoz tasdiqlandi!'}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <button
            type="submit"
            disabled={!canProceed}
            className="glass-cta min-h-[56px] w-full rounded-[20px] px-6 font-bold disabled:opacity-50"
          >
            {lang === 'ru' ? 'Перейти к тесту' : 'Testga o‘tish'}
          </button>
          {sessionKind !== 'color' && !voice.micReady && (
            <p className="text-center text-xs text-[var(--muted)]">
              {lang === 'ru' ? 'Для теста букв сначала разрешите микрофон.' : 'Harf testidan oldin mikrofonga ruxsat bering.'}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              stopVoiceAnnouncement()
              onBack()
            }}
            className="glass-panel min-h-[52px] w-full rounded-[20px] px-6 font-semibold"
          >
            {lang === 'ru' ? 'Назад' : 'Orqaga'}
          </button>
        </div>
      </div>
    </form>
  )
}

