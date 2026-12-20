import { AnimatePresence, m } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Contrast,
  Eye,
  HelpCircle,
  LogOut,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import { useHandGesture } from '../hooks/useHandGesture'
import { GestureCameraPanel } from './GestureCameraPanel'
import { useVoiceCommand, type VoiceStatusState } from '../hooks/useVoiceCommand'
import { translations } from '../i18n/translations'
import {
  LOGMAR_ROWS,
  LETTER_ROW_RULE,
  RING_ROW_RULE,
  START_ROW_INDEX,
  TRIAL_TIMEOUT_SECONDS,
  assessOptotypeRenderability,
  calcOptotypeHeightPx,
  checkRowEarlyOutcome,
  advanceStaircase,
  initialStaircase,
  trialsForPhase,
  type StaircaseState,
  generateRowDirections,
  generateRowLetters,
  logMarToDecimal,
  logMarToSnellen,
} from '../lib/optotype'
import { triggerHaptic } from '../lib/telegram'
import { playCue, playVoiceAnnouncement, stopVoiceAnnouncement } from '../lib/tts'
import type {
  Direction,
  EyeCode,
  EyeTestResultPayload,
  LangCode,
  LetterAlphabet,
  OptotypeLetter,
  RowTrialRecord,
  TestMode,
} from '../types'
import { OptotypeSvg, RingSvg } from './OptotypeSvg'

interface VisionTestViewProps {
  lang: LangCode
  eye: EyeCode
  mode: TestMode
  alphabet?: LetterAlphabet
  pxPerMm: number
  distanceMm: number
  sessionId: string | null
  allowCloudVoice?: boolean
  voiceEnabled: boolean
  /** Gapira olmaydiganlar uchun: E-jadvalda javob qo'l ishorasi bilan (qurilmadagi kabi) */
  gestureInput?: boolean
  onExit?: () => void
  onComplete: (result: EyeTestResultPayload) => void
}

function getVoiceStateMeta(
  state: VoiceStatusState,
  recognizedLabel: string | null,
  lang: LangCode,
): { text: string; toneClass: string } {
  const isRu = lang === 'ru'
  switch (state) {
    case 'requesting_permission':
      return {
        text: isRu ? 'Ожидание разрешения...' : 'Ruxsat kutilmoqda...',
        toneClass: 'bg-[var(--amber-soft)] text-[var(--warn)]',
      }
    case 'processing':
      return {
        text: isRu ? 'Проверка...' : 'Tekshirilmoqda...',
        toneClass: 'bg-[var(--mint-soft)] text-[var(--primary)]',
      }
    case 'recognized':
      return {
        text: isRu
          ? `Распознано: ${recognizedLabel ?? ''}`
          : `Tushunildi: ${recognizedLabel ?? ''}`,
        toneClass: 'bg-emerald-600 text-white',
      }
    case 'unrecognized':
      return {
        text: isRu
          ? 'Не распознано — повторите'
          : 'Tushunilmadi — qayta ayting',
        toneClass: 'bg-[var(--amber-soft)] text-[var(--warn)]',
      }
    case 'permission_denied':
      return {
        text: isRu ? 'Нет доступа к микрофону' : "Mikrofon ruxsati yo'q",
        toneClass: 'bg-red-500/15 text-[var(--bad)]',
      }
    case 'connection_error':
      return {
        text: isRu ? 'Нет связи' : "Aloqa yo'q",
        toneClass: 'bg-red-500/15 text-[var(--bad)]',
      }
    case 'paused':
      return {
        text: isRu ? 'Пауза' : 'Pauza',
        toneClass: 'bg-black/10 text-[var(--muted)] dark:bg-white/10',
      }
    case 'listening':
    default:
      return {
        text: isRu ? 'Слушаю...' : 'Tinglanyapti...',
        toneClass: 'bg-[var(--mint-soft)] text-[var(--primary)]',
      }
  }
}

/** Javob faqat kerakli ko'z yopiq bo'lsa (yoki kamera ishlamasa) qabul qilinadi */
function eyeAllowsAnswer(status: string): boolean {
  return status === 'ok' || status === 'unavailable' || status === 'initializing'
}

/** Ogohlantirish shuncha vaqt tursa, nazoratsiz davom etish tugmasi chiqadi */
const GUARD_BYPASS_OFFER_MS = 12000

type EyeGuardWarning = 'both_open' | 'wrong_eye' | 'no_face' | 'turn_straight'

function eyeGuardWarningText(w: EyeGuardWarning, eye: 'OD' | 'OS', isRu: boolean): string {
  const coverLeft = eye === 'OD'
  if (w === 'wrong_eye') {
    return coverLeft
      ? isRu ? 'Закрыт не тот глаз! Прикройте левый глаз.' : 'Noto‘g‘ri ko‘z yopildi! Chap ko‘zingizni yoping.'
      : isRu ? 'Закрыт не тот глаз! Прикройте правый глаз.' : 'Noto‘g‘ri ko‘z yopildi! O‘ng ko‘zingizni yoping.'
  }
  if (w === 'no_face') return isRu ? 'Лицо не видно: смотрите в камеру.' : 'Yuzingiz ko‘rinmayapti: kameraga qarang.'
  if (w === 'turn_straight') return isRu ? 'Держите голову прямо.' : 'Boshni burmang, ekranga to‘g‘ri qarang.'
  return coverLeft
    ? isRu ? 'Прикройте левый глаз ладонью — тест продолжится.' : 'Chap ko‘zingizni kaft bilan yoping — test davom etadi.'
    : isRu ? 'Прикройте правый глаз ладонью — тест продолжится.' : 'O‘ng ko‘zingizni kaft bilan yoping — test davom etadi.'
}

export function VisionTestView({
  lang,
  eye,
  mode,
  alphabet = 'sivtsev',
  pxPerMm,
  distanceMm,
  sessionId,
  allowCloudVoice = false,
  voiceEnabled,
  gestureInput = false,
  onExit,
  onComplete,
}: VisionTestViewProps) {
  const isRu = lang === 'ru'
  const t = translations[lang]
  const [inverted, setInverted] = useState(false)
  const [muted, setMuted] = useState(false)
  const [pausedForTts, setPausedForTts] = useState(true)
  const [userPaused, setUserPaused] = useState(false)

  // Harf va halqa (ovoz) rejimlarida javob faqat ovoz bilan — tugmalar yo'q (qurilmadagi kabi).

  const [staircase, setStaircase] = useState<StaircaseState>(() => initialStaircase(START_ROW_INDEX))
  const rowIndex = staircase.rowIdx
  // Halqada qatorni o'tish qoidasi qat'iyroq (qurilmadagi kabi): 4 tadan 3 tasi
  const rowRule = mode === 'e_chart' ? RING_ROW_RULE : LETTER_ROW_RULE
  const trialsThisRow = trialsForPhase(staircase.phase, rowRule)
  const [trialIndex, setTrialIndex] = useState<number>(0)
  const [trialResults, setTrialResults] = useState<boolean[]>([])
  const [secondsLeft, setSecondsLeft] = useState<number>(gestureInput && mode === 'e_chart' ? 16 : TRIAL_TIMEOUT_SECONDS)
  const [feedbackBadge, setFeedbackBadge] = useState<{
    text: string
    tone: 'ok' | 'wrong' | 'unknown'
  } | null>(null)
  const advancingRef = useRef(false)

  const [items, setItems] = useState<(OptotypeLetter | Direction)[]>(() =>
    mode === 'letters'
      ? generateRowLetters(LETTER_ROW_RULE.max, Math.random, alphabet)
      : generateRowDirections(RING_ROW_RULE.max),
  )
  const completedRowsRef = useRef<RowTrialRecord[]>([])
  const currentTrialsRef = useRef<RowTrialRecord['trials']>([])
  const [eyeGuardWarning, setEyeGuardWarning] = useState<EyeGuardWarning | null>(null)
  const eyeGuardWarningRef = useRef<EyeGuardWarning | null>(null)
  eyeGuardWarningRef.current = eyeGuardWarning

  // Kamera ko'zni uzoq vaqt aniqlay olmasa (yorug'lik, masofa), foydalanuvchi test ichida
  // qotib qolmasin: ogohlantirish shu vaqtdan uzoq tursa, nazoratsiz davom etish taklif qilinadi.
  const [guardBypassed, setGuardBypassed] = useState(false)
  const [offerBypass, setOfferBypass] = useState(false)
  const guardBypassedRef = useRef(false)
  guardBypassedRef.current = guardBypassed

  // Qo'l ishorasi rejimi (qurilmadagi kabi sozlamalar)
  const gestureMode = mode === 'e_chart' && Boolean(gestureInput)
  /** Qo'l ishorasida javobga ko'proq vaqt kerak (qo'lni ko'tarish + ushlab turish) */
  const trialTimeout = gestureMode ? 16 : TRIAL_TIMEOUT_SECONDS

  const eyeGuard = useFaceEyeGuard({
    enabled: !guardBypassed,
    requiredCoveredEye: eye === 'OD' ? 'OS' : 'OD',
    intervalMs: gestureMode ? 250 : 150,
  })
  // Javob kelgan lahzadagi ko'z holati: ogohlantirish chiqishini kutmasdan tekshiriladi
  const eyeStatusRef = useRef(eyeGuard.reading.status)
  eyeStatusRef.current = eyeGuard.reading.status

  // Test paytida kerakli ko'z yopiq bo'lishi, yuz ko'rinib turishi shart: aks holda pauza.
  useEffect(() => {
    const s = eyeGuard.reading.status
    if (guardBypassed) {
      setEyeGuardWarning(null)
      return undefined
    }
    if (s === 'both_open' || s === 'wrong_eye' || s === 'no_face' || s === 'turn_straight') {
      // Ko'rsatayotgan qo'l ochiq ko'z oldidan bir lahza o'tsa — darhol pauza bo'lmasin (qurilmadagi kabi)
      const delay = s === 'both_open' || s === 'wrong_eye' ? (gestureMode ? 900 : 300) : 1500
      const id = window.setTimeout(() => setEyeGuardWarning(s), delay)
      return () => window.clearTimeout(id)
    }
    setEyeGuardWarning(null)
    return undefined
  }, [eyeGuard.reading.status, guardBypassed, gestureMode])

  useEffect(() => {
    if (!eyeGuardWarning) {
      setOfferBypass(false)
      return undefined
    }
    const id = window.setTimeout(() => setOfferBypass(true), GUARD_BYPASS_OFFER_MS)
    return () => window.clearTimeout(id)
  }, [eyeGuardWarning])
  const completedSentRef = useRef(false)

  const currentLogMar = LOGMAR_ROWS[rowIndex]
  const optotypePx = useMemo(
    () => calcOptotypeHeightPx(currentLogMar, distanceMm, pxPerMm),
    [currentLogMar, distanceMm, pxPerMm],
  )
  const renderability = useMemo(
    () => assessOptotypeRenderability(optotypePx),
    [optotypePx],
  )

  useEffect(() => {
    let active = true
    const key =
      eye === 'OD'
        ? mode === 'letters'
          ? 'test_od_letters'
          : 'test_od_echart'
        : mode === 'letters'
          ? 'test_os_letters'
          : 'test_os_echart'

    setPausedForTts(true)
    // Himoya: e'lon qanday bo'lmasin 12 s dan keyin test davom etadi (abadiy «Pauza» bo'lmasin)
    const safety = window.setTimeout(() => {
      if (active) setPausedForTts(false)
    }, 12000)
    playVoiceAnnouncement(key, lang, '', muted || (mode !== 'letters' && !voiceEnabled)).finally(() => {
      window.clearTimeout(safety)
      if (active) {
        setPausedForTts(false)
        playCue('listen', muted || (mode !== 'letters' && !voiceEnabled))
      }
    })
    return () => {
      active = false
      window.clearTimeout(safety)
      stopVoiceAnnouncement()
    }
  }, [eye, lang, mode, muted, voiceEnabled])

  const finishEye = useCallback(
    (bestLogMar: number, rows: RowTrialRecord[]) => {
      if (completedSentRef.current) return
      completedSentRef.current = true
      onComplete({
        eye,
        mode,
        distance_mm: distanceMm,
        px_per_mm: pxPerMm,
        best_logmar: bestLogMar,
        decimal: logMarToDecimal(bestLogMar),
        snellen: logMarToSnellen(bestLogMar),
        rows,
        ...(guardBypassedRef.current ? { eye_guard_bypassed: true } : {}),
      })
    },
    [distanceMm, eye, mode, onComplete, pxPerMm],
  )

  useEffect(() => {
    if (!renderability.usable) {
      const passed = completedRowsRef.current.filter((r) => r.passed)
      const best =
        passed.length > 0 ? Math.min(...passed.map((r) => r.logmar)) : currentLogMar
      finishEye(best, [
        ...completedRowsRef.current,
        {
          logmar: currentLogMar,
          trials: [],
          correctCount: 0,
          passed: false,
          skippedTooSmall: true,
        },
      ])
    }
  }, [currentLogMar, finishEye, renderability.usable])

  const submitAnswer = useCallback(
    (answer: string, timedOut = false, viaVoice = false) => {
      if (completedSentRef.current || advancingRef.current) return
      // Ko'z ogohlantirishi paytida javob (ovoz yoki tugma) qabul qilinmaydi
      if (eyeGuardWarningRef.current && !timedOut) return
      if (!timedOut && !guardBypassedRef.current && !eyeAllowsAnswer(eyeStatusRef.current)) return
      advancingRef.current = true
      const expected = String(items[trialIndex])
      const isCorrect = answer === expected
      const spokenLabel = answer === 'unknown' ? t.directions.unknown : answer.toUpperCase()

      if (isCorrect) {
        playCue('ok', muted)
        triggerHaptic('light')
        setFeedbackBadge({
          text: isRu ? `Верно: «${spokenLabel}» ✓` : `To‘g‘ri: «${spokenLabel}» ✓`,
          tone: 'ok',
        })
      } else if (answer === 'unknown') {
        playCue('retry', muted)
        setFeedbackBadge({
          text: isRu ? 'Не видно — следующая буква' : 'Ko‘rinmadi — keyingi harf',
          tone: 'unknown',
        })
      } else {
        playCue('wrong', muted)
        setFeedbackBadge({
          text: isRu
            ? `Ошибка: услышано «${spokenLabel}» (на экране «${expected}») ✕`
            : `Xato: «${spokenLabel}» eshitildi (ekranda «${expected}») ✕`,
          tone: 'wrong',
        })
      }

      const nextTrials = [
        ...currentTrialsRef.current,
        { expected, answer, correct: isCorrect, timedOut, viaVoice },
      ]
      currentTrialsRef.current = nextTrials
      setTrialResults(nextTrials.map((x) => x.correct))

      const advanceDelay = viaVoice ? 820 : 420
      window.setTimeout(() => {
        advancingRef.current = false
        setFeedbackBadge(null)
        if (completedSentRef.current) return

        const outcome =
          staircase.phase === 'descent'
            ? nextTrials[nextTrials.length - 1]?.correct
              ? 'pass'
              : 'fail'
            : checkRowEarlyOutcome(nextTrials, rowRule)
        if (outcome === 'continue' && trialIndex + 1 < trialsThisRow) {
          setTrialIndex(trialIndex + 1)
          setSecondsLeft(trialTimeout)
          return
        }

        const passed = outcome === 'pass'
        const correctCount = nextTrials.filter((item) => item.correct).length
        const rowRecord: RowTrialRecord = {
          logmar: currentLogMar,
          trials: nextTrials,
          correctCount,
          passed,
        }
        const allRows = [...completedRowsRef.current, rowRecord]
        completedRowsRef.current = allRows
        currentTrialsRef.current = []

        const step = advanceStaircase(staircase, passed)
        if (step.finished) {
          triggerHaptic('success')
          finishEye(step.finalLogMar, allRows)
        } else {
          setStaircase(step.state)
          setTrialIndex(0)
          setTrialResults([])
          setSecondsLeft(trialTimeout)
          setItems(
            mode === 'letters'
              ? generateRowLetters(LETTER_ROW_RULE.max, Math.random, alphabet)
              : generateRowDirections(RING_ROW_RULE.max),
          )
        }
      }, advanceDelay)
    },
    [alphabet, currentLogMar, finishEye, isRu, items, mode, muted, staircase, t.directions.unknown, trialIndex, trialsThisRow],
  )

  // Qo'l ishorasi: barmoq yo'nalishi = javob, ochiq kaft = «ko'rinmayapti» (qurilmadagi kabi)
  const handPreviewRef = useRef<HTMLCanvasElement | null>(null)
  const handPaused = pausedForTts || userPaused || eyeGuardWarning !== null
  const hand = useHandGesture({
    enabled: gestureMode,
    active: !handPaused,
    // Ko'zni yopib turgan qo'l chetlab o'tiladi: qo'l yuz atrofida qidiriladi (qurilmadagi kabi)
    faceRectPxRef: eyeGuard.faceRectPxRef,
    previewCanvasRef: handPreviewRef,
    onGesture: (label) => submitAnswer(label === 'open' ? 'unknown' : label),
  })

  const voice = useVoiceCommand({
    // Harf va halqa (ovoz) — doim ovoz bilan; qo'l ishorasi rejimida mikrofon ishlatilmaydi
    enabled: !gestureMode,
    paused: pausedForTts || userPaused || eyeGuardWarning !== null,
    vocab:
      mode === 'letters'
        ? alphabet === 'sivtsev'
          ? 'sivtsev'
          : 'letters'
        : 'directions',
    lang,
    sessionId,
    allowCloudVoice,
    expected: String(items[trialIndex]),
    trialKey: `${eye}-${rowIndex}-${trialIndex}`,
    onRecognized: (label) => submitAnswer(label, false, true),
    onUnrecognized: () => playCue('retry', muted),
  })

  useEffect(() => {
    if (
      mode === 'letters' ||
      pausedForTts ||
      userPaused ||
      eyeGuardWarning !== null ||
      voice.isListeningSpeech ||
      voice.isProcessing
    ) {
      return
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          submitAnswer('unknown', true, false)
          return trialTimeout
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [
    mode,
    pausedForTts,
    submitAnswer,
    userPaused,
    voice.isListeningSpeech,
    voice.isProcessing,
  ])

  const currentItem = items[trialIndex]
  const stageBg = inverted ? 'bg-[#0b1517] text-white border-white/15' : 'bg-white text-[#173438] border-[var(--border)]'
  const statusMeta = getVoiceStateMeta(voice.voiceState, voice.recognizedLabel, lang)
  const voiceUnavailable = voice.micDenied || voice.voiceState === 'connection_error'
  const waveBars = [0.4, 0.72, 0.95, 0.65, 1.0, 0.8, 0.5, 0.9, 0.6, 0.45]
  const progressPct = Math.min(100, Math.max(8, Math.round(((rowIndex + 1) / LOGMAR_ROWS.length) * 100)))

  return (
    <div className="flex w-full flex-col gap-3.5">
      <video ref={eyeGuard.videoRef} playsInline muted className="hidden" aria-hidden="true" />
      {/* Qo'l ishorasi uchun kamera tasviri (qurilmadagi kabi) — busiz qo'l ko'rinmaydi */}
      {gestureMode && <video ref={hand.videoRef} playsInline muted className="hidden" aria-hidden="true" />}

      {eyeGuardWarning && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/45 bg-amber-500/15 px-4 py-2.5 text-center text-sm font-bold text-amber-800 dark:text-amber-200"
        >
          <span className="mr-2 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-extrabold uppercase text-white">
            {isRu ? 'Пауза' : 'Test to‘xtatildi'}
          </span>
          {eyeGuardWarningText(eyeGuardWarning, eye, isRu)}
          {offerBypass && (
            <button
              type="button"
              onClick={() => setGuardBypassed(true)}
              className="mt-2 block w-full rounded-xl border border-amber-500/60 bg-white/70 px-3 py-2 text-xs font-bold text-amber-900 dark:bg-black/20 dark:text-amber-100"
            >
              {isRu
                ? 'Камера не распознаёт — продолжить без контроля (держите глаз прикрытым)'
                : 'Kamera aniqlay olmayapti — nazoratsiz davom etish (ko‘zni yopiq tuting)'}
            </button>
          )}
        </div>
      )}

      {/* Top Test Header matching Handoff Image 2 Panel 2 & Image 4 Panel 1 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {mode === 'letters'
              ? isRu
                ? 'Тест букв · Голосовой ответ'
                : "Harf testi · Og'zaki javob"
              : isRu
                ? gestureInput
                  ? 'Кольца · Жестом руки'
                  : 'Кольца · Голосовой ответ'
                : gestureInput
                  ? "Halqalar · Qo'l bilan ko'rsatasiz"
                  : "Halqalar · Ochiq tomonini aytasiz"}
          </h1>
          <p className="hidden text-xs text-[var(--muted)] sm:block">
            {isRu ? 'Оценка остроты зрения' : "Ko'rish aniqligini baholash testi"}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {eyeGuard.reading.distanceCm !== null && (
            <span className="glass-sub rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
              ~{eyeGuard.reading.distanceCm} {isRu ? 'см' : 'sm'}
            </span>
          )}
          <span className="tabular-nums glass-sub rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--muted)]">
            {logMarToDecimal(currentLogMar).toFixed(1)} · {logMarToSnellen(currentLogMar)}
          </span>
          {mode !== 'letters' && (
            <span className="tabular-nums glass-sub rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--muted)]">
              {secondsLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? 'Resume' : 'Pause'}
            className="glass-sub flex h-8 w-8 items-center justify-center rounded-full"
          >
            {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Mute"
            className="glass-sub flex h-8 w-8 items-center justify-center rounded-full"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setInverted((v) => !v)}
            aria-label={t.testPolarityToggle}
            className="glass-sub hidden h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold sm:inline-flex"
          >
            <Contrast className="h-3.5 w-3.5" />
          </button>
          {onExit && (
            <button
              type="button"
              onClick={() => {
                stopVoiceAnnouncement()
                onExit()
              }}
              aria-label={isRu ? 'Выйти из теста' : 'Testdan chiqish'}
              className="glass-sub inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isRu ? 'Выйти' : 'Chiqish'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Eye Badge + Progress Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
          <Eye className="h-3.5 w-3.5" />
          {eye === 'OD' ? t.testEyeRight : t.testEyeLeft}
        </span>
        <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="tabular-nums text-xs font-bold text-[var(--muted)]">
            {rowIndex + 1}/{LOGMAR_ROWS.length}
          </span>
        </div>
        <span className="tabular-nums hidden text-xs font-semibold text-[var(--muted)] sm:inline">
          {Math.round(distanceMm / 10)} {isRu ? 'см' : 'sm'} · {logMarToSnellen(currentLogMar)} ({logMarToDecimal(currentLogMar)})
        </span>
      </div>

      {/* Pure White Undecorated Optotype Canvas + Voice Control Area */}
      <div className="flex flex-col gap-3">
        <div
          className={`flex min-h-[240px] flex-col items-center justify-between rounded-[24px] border p-5 shadow-xs transition-colors sm:min-h-[300px] sm:p-8 ${stageBg}`}
        >
          {/* Row trial indicator dots */}
          <div className="flex items-center justify-center gap-1.5" aria-label="Row trials">
            {Array.from({ length: trialsThisRow }, (_, i) => i).map((i) => {
              const status = trialResults[i]
              const cls =
                status === true
                  ? 'bg-emerald-500'
                  : status === false
                    ? 'bg-amber-500'
                    : i === trialIndex
                      ? 'bg-[var(--primary)]'
                      : 'bg-current opacity-15'
              return <span key={i} className={`h-2.5 w-2.5 rounded-full ${cls}`} />
            })}
          </div>

          {/* Centered Single Upright Letter (Pure, No Distracting Decoration) */}
          <div className="relative flex flex-1 flex-col items-center justify-center py-6">
            <div className="flex min-h-[160px] w-full items-center justify-center sm:min-h-[200px]">
              <AnimatePresence mode="wait">
                <m.div
                  key={`${eye}-${rowIndex}-${trialIndex}`}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.04 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center"
                >
                  {mode === 'e_chart' ? (
                    <RingSvg direction={currentItem as Direction} sizePx={optotypePx} inverted={inverted} />
                  ) : (
                  <OptotypeSvg
                      letter={currentItem as OptotypeLetter}
                      sizePx={optotypePx}
                      inverted={inverted}
                    />
                  )}
                </m.div>
              </AnimatePresence>
            </div>

            {feedbackBadge && (
              <m.span
                initial={{ opacity: 0, scale: 0.9, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className={`mt-2 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow ${
                  feedbackBadge.tone === 'ok'
                    ? 'bg-emerald-600'
                    : feedbackBadge.tone === 'unknown'
                      ? 'bg-amber-600'
                      : 'bg-red-600'
                }`}
              >
                {feedbackBadge.text}
              </m.span>
            )}
          </div>

          <div className="h-2" />
        </div>

        {/* Bottom Interaction Section */}
        {!gestureMode ? (
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-2.5 pt-1 text-center">
            {voiceUnavailable ? (
              <div className="w-full rounded-2xl border border-[var(--bad)]/30 bg-red-500/5 p-4 text-center">
                <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-red-500/15 text-[var(--bad)]">
                  <MicOff className="h-5 w-5" />
                </div>
                <p className="text-sm font-extrabold text-[var(--bad)]">
                  {voice.micDenied
                    ? isRu ? 'Нет доступа к микрофону' : "Mikrofon ruxsati yo‘q"
                    : isRu ? 'Нет связи с распознаванием речи' : 'Ovozni tanish bilan aloqa yo‘q'}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {mode === 'letters'
                    ? isRu
                      ? 'В тесте букв ответ принимается только голосом. Разрешите микрофон или выйдите из теста.'
                      : "Harf testida javob faqat og'zaki qabul qilinadi (tugma/klaviatura ishlatilmaydi). Mikrofonga ruxsat bering yoki testdan chiqing."
                    : isRu
                      ? 'Ответ принимается голосом. Разрешите микрофон — или выберите «Кольца · жестом руки».'
                      : "Javob ovoz bilan qabul qilinadi. Mikrofonga ruxsat bering yoki «Halqalar · Qo'l bilan ko'rsatasiz» usulini tanlang."}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => voice.requestPermission()}
                    className="glass-cta min-h-[42px] rounded-xl px-4 text-xs font-bold"
                  >
                    {isRu ? 'Разрешить микрофон' : 'Mikrofonga ruxsat berish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => voice.retryListening()}
                    className="glass-sub min-h-[42px] rounded-xl px-4 text-xs font-bold"
                  >
                    {isRu ? 'Повторить' : 'Qayta urinish'}
                  </button>
                  {onExit && (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoiceAnnouncement()
                        onExit()
                      }}
                      className="min-h-[42px] rounded-xl border border-[var(--bad)]/35 px-4 text-xs font-bold text-[var(--bad)]"
                    >
                      {isRu ? 'Выйти из теста' : 'Testdan chiqish'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <p className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-xs font-bold sm:text-sm">
                  {mode === 'letters'
                    ? isRu
                      ? 'Произнесите букву вслух'
                      : "Ko'rgan harfni ovozda ayting"
                    : isRu
                      ? 'Скажите, куда открыто кольцо'
                      : "Halqaning ochiq tomonini ovozda ayting"}
                </p>
                {mode === 'e_chart' && (
                  // Qaysi so'zlarni aytish mumkinligini eslatadi (javobni ko'rsatmaydi), qurilmadagi kabi
                  <div className="flex flex-wrap justify-center gap-2" aria-hidden="true">
                    {([
                      ['up', ArrowUp, isRu ? 'вверх' : 'tepa'],
                      ['down', ArrowDown, isRu ? 'вниз' : 'past'],
                      ['left', ArrowLeft, isRu ? 'влево' : 'chap'],
                      ['right', ArrowRight, isRu ? 'вправо' : 'o‘ng'],
                    ] as const).map(([d, Icon, name]) => (
                      <span key={d} className="inline-flex items-center gap-1 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-sm font-bold text-[var(--text)]">
                        <Icon className="h-4 w-4" />
                        {name}
                      </span>
                    ))}
                  </div>
                )}

                {/* Waveform + Central Mic Emblem with Halo */}
                <div className="flex items-center justify-center gap-3.5 py-1">
                  <div className="flex h-10 items-center gap-1" aria-hidden="true">
                    {waveBars.slice(0, 5).map((m, idx) => {
                      const activeH = Math.max(8, Math.round(10 + voice.volumeLevel * 28 * m))
                      return (
                        <span
                          key={idx}
                          className="w-1 rounded-full bg-[var(--primary)]/75 transition-[height] duration-75"
                          style={{ height: `${activeH}px` }}
                        />
                      )
                    })}
                  </div>

                  <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[var(--mint-soft)]">
                    {voice.voiceState === 'listening' && (
                      <span
                        aria-hidden="true"
                        className="mic-pulse-ring absolute inset-0 rounded-full bg-[var(--primary)]/30"
                      />
                    )}
                    <div
                      className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-full shadow-md transition-transform ${
                        voice.voiceState === 'paused'
                          ? 'bg-neutral-400 text-white'
                          : 'glass-cta'
                      }`}
                    >
                      <Mic className="h-7 w-7" />
                    </div>
                  </div>

                  <div className="flex h-10 items-center gap-1" aria-hidden="true">
                    {waveBars.slice(5).map((m, idx) => {
                      const activeH = Math.max(8, Math.round(10 + voice.volumeLevel * 28 * m))
                      return (
                        <span
                          key={idx}
                          className="w-1 rounded-full bg-[var(--primary)]/75 transition-[height] duration-75"
                          style={{ height: `${activeH}px` }}
                        />
                      )
                    })}
                  </div>
                </div>

                {/* Live Voice Status Badge */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${statusMeta.toneClass}`}
                  >
                    {statusMeta.text}
                  </span>
                  {voice.lastTranscript && (
                    <span className="text-[11px] font-medium text-[var(--muted)]">
                      “{voice.lastTranscript}”
                    </span>
                  )}
                </div>

                {/* Retry & Voice Command Hints (no letter answer buttons) */}
                <button
                  type="button"
                  onClick={() => voice.retryListening()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-bold hover:border-[var(--primary)]/40"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {isRu ? 'Не расслышали? Повторить' : 'Eshitilmadi? Qayta urinish'}
                </button>

                <p className="rounded-full bg-[var(--surface)]/80 px-3.5 py-1 text-[11px] text-[var(--muted)]">
                  {isRu
                    ? 'Голосовая команда: «Не вижу»'
                    : mode === 'letters'
                      ? "Ovozli buyruq: «Ko'rmadim» deb ayting"
                      : "Ko'rinmasa: «Bilmayman» deb ayting"}
                </p>
              </>
            )}
          </div>
        ) : (
          /* Qo'l ishorasi: kamera oynasi; tugmalar faqat kamera ishlamasa (zaxira) */
          gestureMode && (
            <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
            {gestureMode && (
              <GestureCameraPanel lang={lang} state={hand} canvasRef={handPreviewRef} paused={handPaused} size={190} />
            )}
            {/* Qaysi yo'nalishlarni ko'rsatish mumkinligini eslatadi (javobni ko'rsatmaydi), qurilmadagi kabi */}
            <div className="flex flex-wrap justify-center gap-2" aria-hidden="true">
              {([
                ['up', ArrowUp, isRu ? 'вверх' : 'tepa'],
                ['down', ArrowDown, isRu ? 'вниз' : 'past'],
                ['left', ArrowLeft, isRu ? 'влево' : 'chap'],
                ['right', ArrowRight, isRu ? 'вправо' : 'o‘ng'],
              ] as const).map(([d, Icon, name]) => (
                <span key={d} className="inline-flex items-center gap-1 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-sm font-bold text-[var(--text)]">
                  <Icon className="h-4 w-4" />
                  {name}
                </span>
              ))}
              {gestureMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-sm font-bold text-[var(--text)]">
                  ✋ {isRu ? 'не вижу' : 'ko‘rinmayapti'}
                </span>
              )}
            </div>
            {hand.status === 'unavailable' && (
            <div className="mx-auto grid w-full max-w-sm grid-cols-3 gap-2">
              <div />
              <button
                type="button"
                onClick={() => submitAnswer('up')}
                className="glass-sub flex min-h-[52px] items-center justify-center gap-1 rounded-2xl text-xs font-bold"
              >
                <ArrowUp className="h-4 w-4" />
                {t.directions.up}
              </button>
              <div />
              <button
                type="button"
                onClick={() => submitAnswer('left')}
                className="glass-sub flex min-h-[52px] items-center justify-center gap-1 rounded-2xl text-xs font-bold"
              >
                <ArrowLeft className="h-4 w-4" />
                {t.directions.left}
              </button>
              <button
                type="button"
                onClick={() => submitAnswer('unknown')}
                className="glass-sub flex min-h-[52px] items-center justify-center gap-1 rounded-2xl text-xs font-semibold text-[var(--muted)]"
              >
                <HelpCircle className="h-4 w-4" />
                {t.directions.unknown}
              </button>
              <button
                type="button"
                onClick={() => submitAnswer('right')}
                className="glass-sub flex min-h-[52px] items-center justify-center gap-1 rounded-2xl text-xs font-bold"
              >
                {t.directions.right}
                <ArrowRight className="h-4 w-4" />
              </button>
              <div />
              <button
                type="button"
                onClick={() => submitAnswer('down')}
                className="glass-sub flex min-h-[52px] items-center justify-center gap-1 rounded-2xl text-xs font-bold"
              >
                <ArrowDown className="h-4 w-4" />
                {t.directions.down}
              </button>
              <div />
            </div>
            )}
            </div>
          )
        )}
      </div>
    </div>
  )
}
