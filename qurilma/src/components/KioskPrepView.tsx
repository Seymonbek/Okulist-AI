import { motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, ArrowRight, Camera, Check, Eye, Glasses, LogOut, Ruler, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import { distanceStatus } from '../lib/distanceGate'
import { isEyeDebugEnabled } from '../lib/faceEyeGuard'
import { playKioskPrompt, speakDynamicText, stopKioskSpeech, unlockKioskAudio } from '../lib/tts'
import type { EyeCode, LangCode, LetterAlphabet, RingDirection, TestMethod } from '../types'
import { BrandMark } from './BrandMark'
import { RingSvg } from './OptotypeSvg'

interface KioskPrepViewProps {
  lang: LangCode
  eye: EyeCode
  distanceCm: number
  voiceEnabled: boolean
  initialUsesGlasses?: boolean | null
  initialAlphabet?: LetterAlphabet
  showGlassesQuestion?: boolean
  /** Tekshirish usuli: halqa rejimida harf jadvali tanlovi o'rniga halqa namunasi ko'rsatiladi */
  method?: TestMethod
  busy?: boolean
  error?: string
  onBack: () => void
  onExit: () => void
  onReady: (opts: {
    lightingOk: boolean
    usesGlasses?: boolean
    alphabet?: LetterAlphabet
    emergencyFlags?: string[]
  }) => void
}

const RED_FLAGS = [
  {
    id: 'sudden_vision_loss',
    uz: 'To‘satdan ko‘rishning keskin pasayishi',
    ru: 'Внезапная резкая потеря зрения',
  },
  {
    id: 'severe_eye_pain',
    uz: 'Kuchli ko‘z og‘rig‘i yoki qizarish',
    ru: 'Сильная боль или покраснение глаза',
  },
  {
    id: 'flashes_curtain',
    uz: 'Ko‘z oldida chaqnash yoki qora parda',
    ru: 'Вспышки света или «завеса»',
  },
]

const CAMERA_INIT_TIMEOUT_MS = 8000

const RING_DEMO: Array<{ dir: RingDirection; uz: string; ru: string }> = [
  { dir: 'up', uz: 'Tepa', ru: 'Вверх' },
  { dir: 'down', uz: 'Past', ru: 'Вниз' },
  { dir: 'left', uz: 'Chap', ru: 'Влево' },
  { dir: 'right', uz: 'O‘ng', ru: 'Вправо' },
]

function ringPrepPrompt(isOD: boolean, lang: LangCode, gesture = false): string {
  if (gesture) {
    return lang === 'ru'
      ? `Встаньте у отметки на полу и прикройте ладонью ${isOD ? 'левый' : 'правый'} глаз. Другой рукой показывайте пальцем, куда открыто кольцо. Держите руку на уровне плеча, сбоку от лица.`
      : `Poldagi belgida turing va ${isOD ? 'chap' : "o'ng"} ko'zingizni kaftingiz bilan yoping. Ikkinchi qo'lingiz bilan halqaning ochiq tomonini barmoq bilan ko'rsatasiz. Qo'lingizni yelka balandligida, yuzning yonida ushlang.`
  }
  if (lang === 'ru') {
    return `Встаньте у отметки на полу и прикройте ладонью ${isOD ? 'левый' : 'правый'} глаз. На экране будет кольцо — говорите, куда оно открыто: вверх, вниз, влево или вправо. Когда будете готовы, нажмите «Начать тест».`
  }
  return `Poldagi belgida turing va ${isOD ? 'chap' : "o'ng"} ko'zingizni kaftingiz bilan yoping. Ekranda halqa chiqadi, uning ochiq tomonini ayting: tepa, past, chap yoki o'ng. Tayyor bo'lsangiz, testni boshlash tugmasini bosing.`
}

export function KioskPrepView({
  lang,
  eye,
  distanceCm,
  voiceEnabled,
  initialUsesGlasses = false,
  initialAlphabet = 'sivtsev',
  showGlassesQuestion = false,
  busy = false,
  error = '',
  onBack,
  onExit,
  onReady,
  method = 'letters',
}: KioskPrepViewProps) {
  const ringsMode = method !== 'letters'
  const gestureMode = method === 'rings_gesture'
  const isRu = lang === 'ru'
  const isOD = eye === 'OD'
  const promptKey = isOD ? 'prep_od' : 'prep_os'
  const { videoRef, reading } = useFaceEyeGuard({
    enabled: true,
    requiredCoveredEye: isOD ? 'OS' : 'OD',
    intervalMs: 220,
  })
  const camActive = reading.status !== 'unavailable' && reading.status !== 'initializing'
  // Kamera ishga tushguncha boshlab bo'lmaydi (aks holda tekshiruvsiz o'tib ketardi).
  // 8 s ichida ishga tushmasa — kamerasiz davom etishga ruxsat, xodimga ko'rsatiladi.
  const [camInitTimedOut, setCamInitTimedOut] = useState(false)
  useEffect(() => {
    if (reading.status !== 'initializing') return
    const id = window.setTimeout(() => setCamInitTimedOut(true), CAMERA_INIT_TIMEOUT_MS)
    return () => window.clearTimeout(id)
  }, [reading.status])
  const cameraGuardOff = reading.status === 'unavailable' || (reading.status === 'initializing' && camInitTimedOut)
  const brightnessOk = reading.brightnessOk
  // Kamera masofani o'lchay olsa: 1.5 m ±25% dan tashqarida test boshlanmaydi
  const distStatus = camActive ? distanceStatus(reading.distanceCm, distanceCm) : 'unknown'
  const distanceBlocked = distStatus === 'too_close' || distStatus === 'too_far'
  const [usesGlasses, setUsesGlasses] = useState<boolean>(Boolean(initialUsesGlasses))
  const [alphabet, setAlphabet] = useState<LetterAlphabet>(initialAlphabet)
  const [flags, setFlags] = useState<string[]>([])
  const [emergencyModal, setEmergencyModal] = useState(false)

  useEffect(() => {
    // Halqa rejimi: oldindan yozilgan (harf testi uchun) mp3 o'rniga halqaga mos yo'riqnoma
    if (ringsMode) speakDynamicText(ringPrepPrompt(isOD, lang, gestureMode), lang, voiceEnabled)
    else playKioskPrompt(promptKey, lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [gestureMode, isOD, lang, promptKey, ringsMode, voiceEnabled])

  const toggleFlag = (id: string) => {
    setFlags((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const startTest = () => {
    unlockKioskAudio()
    if (flags.length > 0 && !emergencyModal) {
      setEmergencyModal(true)
      return
    }
    onReady({
      lightingOk: brightnessOk,
      usesGlasses: showGlassesQuestion ? usesGlasses : undefined,
      alphabet: showGlassesQuestion ? alphabet : undefined,
      emergencyFlags: showGlassesQuestion ? flags : undefined,
    })
  }

  if (emergencyModal) {
    return (
      <div className="relative z-10 mx-auto flex min-h-full max-w-3xl items-center justify-center px-6">
        <div className="kiosk-card w-full rounded-3xl border-red-200 p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-[#B42318]">
            <AlertTriangle size={34} />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#B42318]">
            {isRu ? 'Рекомендуется срочный осмотр врача' : 'Shoshilinch oftalmolog ko‘rigi tavsiya etiladi'}
          </h2>
          <p className="mt-3 text-base text-[var(--muted)]">
            {isRu
              ? 'Отмеченные симптомы требуют очной консультации врача. Обратитесь к дежурному офтальмологу.'
              : 'Belgilagan alomatlaringiz shifokor ko‘rigini talab qiladi. Iltimos, navbatchi oftalmologga murojaat qiling.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[56px] rounded-2xl bg-[#008F87] px-7 font-display text-base font-bold text-white"
            >
              {isRu ? 'Завершить и вернуться' : 'Bosh ekranga qaytish'}
            </button>
            <button
              type="button"
              onClick={() =>
                onReady({
                  lightingOk: brightnessOk,
                  usesGlasses,
                  emergencyFlags: flags,
                })
              }
              className="min-h-[56px] rounded-2xl border border-[var(--border)] bg-white px-6 text-sm font-bold text-[var(--muted)]"
            >
              {isRu ? 'Всё равно продолжить' : 'Shunga qaramay davom etish'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-5xl flex-col justify-between px-6 py-5 sm:px-10">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <span className="font-display text-xl font-extrabold text-[#14243A]">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-sm font-bold text-[var(--muted)]">
            {showGlassesQuestion
              ? isRu
                ? 'Шаг 2 из 5 • Подготовка'
                : '2-qadam / 5 • Tayyorgarlik'
              : isRu
                ? 'Смена глаза (OS)'
                : 'Chap ko‘zga o‘tish (OS)'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 text-sm font-bold text-[#14243A]"
          >
            <ArrowLeft size={16} />
            <span>{isRu ? 'Назад' : 'Orqaga'}</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 text-sm font-bold text-[#B42318]"
          >
            <LogOut size={16} />
            <span>{isRu ? 'Выход' : 'Chiqish'}</span>
          </button>
        </div>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="kiosk-card my-auto grid items-center gap-7 rounded-3xl p-6 sm:p-8 md:grid-cols-12"
      >
        <div className="space-y-4 md:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#DDF4F0] px-4 py-1 text-xs font-extrabold text-[#008F87]">
            <Eye size={14} />
            <span>
              {isOD
                ? isRu
                  ? 'Правый глаз (OD)'
                  : '1-bosqich: O‘NG ko‘z (OD)'
                : isRu
                  ? 'Левый глаз (OS)'
                  : '2-bosqich: CHAP ko‘z (OS)'}
            </span>
          </div>

          <h2 className="font-display text-3xl font-extrabold leading-tight text-[#14243A]">
            {isOD
              ? isRu
                ? 'Приготовьтесь: прикройте ЛЕВЫЙ глаз ладонью'
                : 'Testga tayyorlaning: CHAP ko‘zingizni kaft bilan yoping'
              : isRu
                ? 'Теперь прикройте ПРАВЫЙ глаз ладонью'
                : 'Endi O‘NG ko‘zingizni kaft bilan yoping'}
          </h2>

          <p className="text-lg font-medium text-[var(--muted)]">
            {isRu
              ? `Встаньте на расстоянии ${(distanceCm / 100).toFixed(1).replace('.0', '')} м (${distanceCm} см) от экрана и следуйте инструкциям.`
              : `Qurilmadan ${(distanceCm / 100).toFixed(1).replace('.0', '')} metr (${distanceCm} sm) uzoqlikda turing va ko‘rsatmalarga amal qiling.`}
          </p>

          {showGlassesQuestion && (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[#F7FAF9] p-4">
              {!ringsMode && (
              <>
              <div className="flex items-center gap-2 text-sm font-bold text-[#14243A]">
                <Eye size={16} className="text-[#008F87]" />
                <span>{isRu ? 'Таблица букв' : 'Harflar jadvali'}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAlphabet('sivtsev')}
                  className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border-2 px-3.5 py-2 text-left transition ${
                    alphabet === 'sivtsev'
                      ? 'border-[#008F87] bg-[#008F87] text-white'
                      : 'border-[var(--border)] bg-white text-[#14243A]'
                  }`}
                >
                  <span className="text-sm font-extrabold">{isRu ? 'Сивцев–Головин' : 'Sivtsev–Golovin'}</span>
                  <span className={`text-xs font-semibold ${alphabet === 'sivtsev' ? 'text-white/85' : 'text-[var(--muted)]'}`}>
                    Ш Б М Н К
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlphabet('latin')}
                  className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border-2 px-3.5 py-2 text-left transition ${
                    alphabet === 'latin'
                      ? 'border-[#008F87] bg-[#008F87] text-white'
                      : 'border-[var(--border)] bg-white text-[#14243A]'
                  }`}
                >
                  <span className="text-sm font-extrabold">{isRu ? 'Латинская (Sloan)' : 'Lotin harflari'}</span>
                  <span className={`text-xs font-semibold ${alphabet === 'latin' ? 'text-white/85' : 'text-[var(--muted)]'}`}>
                    A O U K L T Z R N D
                  </span>
                </button>
              </div>
              </>
              )}

              <div className="flex items-center gap-2 pt-1 text-sm font-bold text-[#14243A]">
                <Glasses size={16} className="text-[#008F87]" />
                <span>{isRu ? 'Вы носите очки или линзы?' : 'Ko‘zoynak taqasizmi?'}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setUsesGlasses(true)}
                  className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition ${
                    usesGlasses
                      ? 'border-[#008F87] bg-[#008F87] text-white'
                      : 'border-[var(--border)] bg-white text-[#14243A]'
                  }`}
                >
                  {usesGlasses && <Check size={16} />}
                  <span>{isRu ? 'Да' : 'Ha'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUsesGlasses(false)}
                  className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition ${
                    !usesGlasses
                      ? 'border-[#008F87] bg-[#008F87] text-white'
                      : 'border-[var(--border)] bg-white text-[#14243A]'
                  }`}
                >
                  {!usesGlasses && <Check size={16} />}
                  <span>{isRu ? 'Нет' : 'Yo‘q'}</span>
                </button>
              </div>

              <div className="pt-1 text-xs font-bold text-[var(--muted)]">
                {isRu ? 'Срочные жалобы (если есть):' : 'Shoshilinch bezovtalik (bo‘lsa belgilang):'}
              </div>
              <div className="flex flex-wrap gap-2">
                {RED_FLAGS.map((rf) => {
                  const active = flags.includes(rf.id)
                  return (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => toggleFlag(rf.id)}
                      className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold ${
                        active ? 'border-red-400 bg-red-50 text-[#B42318]' : 'border-slate-200 bg-white text-[#14243A]'
                      }`}
                    >
                      {isRu ? rf.ru : rf.uz}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {cameraGuardOff && (
            <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700">
              {isRu
                ? 'Камера недоступна: закрытие глаза не проверяется — сотрудник следит сам.'
                : 'Kamera ishlamayapti: ko‘z yopilishi tekshirilmaydi — xodim o‘zi kuzatsin.'}
            </div>
          )}
          {reading.status !== 'unavailable' && !cameraGuardOff && (
            <div className="space-y-2">
              <div
                className={`rounded-xl border px-4 py-2.5 text-sm font-bold ${
                  reading.status === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : reading.status === 'wrong_eye' ||
                        reading.status === 'both_open' ||
                        reading.status === 'turn_straight'
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {reading.status === 'ok'
                  ? isRu
                    ? '✅ Нужный глаз прикрыт'
                    : '✅ Kerakli ko‘z yopildi'
                  : reading.status === 'turn_straight'
                    ? isRu
                      ? '↔️ Держите голову прямо перед камерой'
                      : '↔️ Boshni burmasdan kameraga to‘g‘ri qarang'
                    : reading.status === 'wrong_eye'
                      ? isRu
                        ? '⚠️ Закрыт не тот глаз — прикройте другой глаз'
                        : '⚠️ Noto‘g‘ri ko‘z yopildi — boshqa ko‘zingizni yoping'
                      : reading.status === 'both_open'
                        ? isRu
                          ? '👀 Прикройте один глаз ладонью'
                          : '👀 Bitta ko‘zingizni kaft bilan yoping'
                        : reading.status === 'no_face'
                          ? isRu
                            ? 'Встаньте напротив камеры'
                            : 'Kameraga to‘g‘ri qarang'
                          : isRu
                            ? 'Камера запускается...'
                            : 'Kamera tayyorlanmoqda...'}
              </div>
              {reading.status !== 'initializing' && (
                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <span
                    className={`rounded-full px-3 py-1 ${
                      reading.leftClosed
                        ? 'bg-[#DDF4F0] text-[#008F87]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isRu ? 'Левый' : 'Chap ko‘z'}:{' '}
                    {reading.leftClosed ? (isRu ? 'закрыт' : 'yopiq') : isRu ? 'открыт' : 'ochiq'} ({reading.leftBlinkPct}%)
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 ${
                      reading.rightClosed
                        ? 'bg-[#DDF4F0] text-[#008F87]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isRu ? 'Правый' : 'O‘ng ko‘z'}:{' '}
                    {reading.rightClosed ? (isRu ? 'закрыт' : 'yopiq') : isRu ? 'открыт' : 'ochiq'} ({reading.rightBlinkPct}%)
                  </span>
                </div>
              )}
              {isEyeDebugEnabled() && reading.debug && (
                // Sozlash rejimi (?debug=1): ko'z aniqlashning xom ko'rsatkichlari
                <div className="font-mono text-[11px] leading-snug text-slate-500">
                  {(['left', 'right'] as const).map((side) => {
                    const d = reading.debug!
                    const blink = side === 'left' ? d.leftBlink : d.rightBlink
                    const ear = side === 'left' ? d.leftEar : d.rightEar
                    const std = side === 'left' ? d.leftStd : d.rightStd
                    const mean = side === 'left' ? d.leftMean : d.rightMean
                    const contrast = side === 'left' ? d.leftContrast : d.rightContrast
                    return (
                      <div key={side}>
                        {side === 'left' ? 'CHAP' : 'O‘NG'} blink {blink.toFixed(2)} ear {ear.toFixed(3)} std{' '}
                        {std.toFixed(1)} yorug‘ {(mean ?? 0).toFixed(0)} kontrast {(contrast ?? 0).toFixed(2)}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {!brightnessOk && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900">
              {isRu
                ? 'Соблюдайте расстояние и проверьте освещение (при низкой освещённости надёжность результата снижается).'
                : 'To‘g‘ri masofada turing va yorug‘likni tekshiring (past yorug‘likda natija ishonchliligi pasayadi).'}
            </div>
          )}

          {distanceBlocked && (
            <div role="alert" className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-base font-extrabold text-amber-900">
              {distStatus === 'too_close'
                ? isRu
                  ? `Слишком близко (${reading.distanceCm} см). Отойдите до ${distanceCm} см — к отметке на полу.`
                  : `Juda yaqin (${reading.distanceCm} sm). ${distanceCm} sm ga — poldagi belgigacha orqaga yuring.`
                : isRu
                  ? `Слишком далеко (${reading.distanceCm} см). Подойдите до ${distanceCm} см — к отметке на полу.`
                  : `Juda uzoq (${reading.distanceCm} sm). ${distanceCm} sm ga — poldagi belgigacha yaqinlashing.`}
            </div>
          )}

          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-[#B42318]">{error}</div>}

          <div className="sticky bottom-0 z-20 -mx-3 flex flex-wrap items-center gap-3 rounded-2xl bg-white/95 px-3 py-2 backdrop-blur">
            <button
              type="button"
              onClick={startTest}
              disabled={
                busy ||
                distanceBlocked ||
                (reading.status === 'initializing' && !camInitTimedOut) ||
                reading.status === 'both_open' ||
                reading.status === 'wrong_eye' ||
                reading.status === 'turn_straight' ||
                reading.status === 'no_face'
              }
              className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-[#008F87] px-8 font-display text-lg font-extrabold text-white shadow-lg hover:bg-[#007770] disabled:opacity-50"
            >
              <span>{busy ? (isRu ? 'Подключение…' : 'Ulanmoqda…') : (isRu ? 'Начать тест' : 'Testni boshlash')}</span>
              <ArrowRight size={20} />
            </button>

            <button
              type="button"
              onClick={() => {
                unlockKioskAudio()
                if (ringsMode) speakDynamicText(ringPrepPrompt(isOD, lang, gestureMode), lang, true)
                else playKioskPrompt(promptKey, lang, true)
              }}
              className="inline-flex min-h-[64px] items-center gap-2 rounded-2xl border border-[var(--border)] bg-white px-5 text-sm font-bold text-[#008F87]"
            >
              <Volume2 size={18} />
              <span>{isRu ? 'Повторить' : 'Qayta eshitish'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 md:col-span-5">
          {ringsMode && (
            // Halqa namunasi o'ng ustunda: chap ustun to'lib, "Testni boshlash" ekrandan chiqib ketmasin
            <div className="w-full max-w-[270px] rounded-2xl border border-[var(--border)] bg-[#F7FAF9] p-3">
              <div className="text-center text-sm font-bold leading-snug text-[#14243A]">
                {gestureMode
                  ? isRu ? 'Покажите пальцем, куда открыто кольцо:' : 'Halqaning ochiq tomonini barmoq bilan ko‘rsating:'
                  : isRu ? 'Скажите, куда открыто кольцо:' : 'Halqaning ochiq tomonini ayting:'}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {RING_DEMO.map(({ dir, uz, ru }) => (
                  <div key={dir} className="flex items-center justify-center gap-2 rounded-xl bg-white py-2">
                    <RingSvg direction={dir} sizePx={30} />
                    <span className="text-base font-extrabold text-[#14243A]">{isRu ? ru : uz}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-center text-xs font-semibold text-[var(--muted)]">
                {gestureMode
                  ? isRu ? 'Не видно — вытяните открытую ладонь вперёд ✋' : 'Ko‘rinmasa — ochiq kaftni oldinga cho‘zing ✋'
                  : isRu ? 'Не видно — «Не вижу».' : 'Ko‘rinmasa — «Ko‘rinmayapti».'}
              </div>
            </div>
          )}
          <div
            className={`w-full max-w-[270px] overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-950 ${
              camActive ? 'block' : 'hidden'
            }`}
          >
            <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full -scale-x-100 object-cover" />
            <div className="flex items-center justify-between bg-white px-3.5 py-2 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-[#008F87]">
                <Camera size={14} />
                {reading.distanceCm ?? distanceCm} sm
              </span>
              <span className={brightnessOk ? 'text-[#008F87]' : 'text-amber-600'}>
                {brightnessOk ? (isRu ? 'Свет ок' : 'Yorug‘lik yaxshi') : isRu ? 'Темновато' : 'Yorug‘lik past'}
              </span>
            </div>
          </div>

          {!camActive && (
            <div className="flex aspect-square w-56 flex-col items-center justify-center rounded-3xl border-2 border-[#DDF4F0] bg-[#F7FAF9] p-6 text-center">
              <Ruler size={34} className="text-[#008F87]" />
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-[#14243A]">
                {(distanceCm / 100).toFixed(1).replace('.0', '')} m
              </div>
              <div className="text-xs font-semibold text-[var(--muted)]">({distanceCm} sm)</div>
              <div className="mt-2 text-sm font-bold text-[#008F87]">
                {isOD ? (isRu ? 'Левый глаз закрыт' : 'Chap ko‘z yopiq') : isRu ? 'Правый глаз закрыт' : 'O‘ng ko‘z yopiq'}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      <div className="text-center text-xs text-[var(--muted)]">
        {isRu ? 'Прикройте ладонью, глаз под ней не зажмуривайте.' : 'Kaft bilan to‘sing, ostidagi ko‘zni qattiq yummang.'}
      </div>
    </div>
  )
}
