import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, HelpCircle, LogOut, Mic, MicOff, RotateCcw, SkipForward, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import { useHandGesture } from '../hooks/useHandGesture'
import { isEyeDebugEnabled } from '../lib/faceEyeGuard'
import { useVoiceCommand, type VoiceStatusState } from '../hooks/useVoiceCommand'
import {
  LOGMAR_ROWS,
  OPTOTYPE_LETTERS,
  SIVTSEV_LETTERS,
  START_ROW_INDEX,
  TRIAL_TIMEOUT_SECONDS,
  WORSE_THAN_CHART_LOGMAR,
  LETTER_RULE,
  RING_RULE,
  advanceGolovin,
  nextRingDirection,
  assessOptotypeRenderability,
  calcOptotypeHeightPx,
  generateRowLetters,
  initialGolovin,
  type GolovinState,
  logMarToDecimal,
  logMarToSnellen,
} from '../lib/optotype'
import { markKioskActivity } from '../lib/activity'
import { distanceStatus, type DistanceStatus } from '../lib/distanceGate'
import { playCue, playKioskPrompt, speakDynamicText, stopKioskSpeech, unlockKioskAudio } from '../lib/tts'
import { matchLetterCommand } from '../lib/vocabMatcher'
import type { EyeCode, EyeTestResultPayload, LangCode, LetterAlphabet, OptotypeLetter, RingDirection, RowTrialRecord } from '../types'
import { BrandMark } from './BrandMark'
import { GestureCameraPanel } from './GestureCameraPanel'
import { OptotypeSvg, RingSvg } from './OptotypeSvg'

interface KioskVisionTestViewProps {
  lang: LangCode
  eye: EyeCode
  /** 'letters' — Golovin–Sivtsev harflari (avvalgidek); 'rings' — Landolt halqalari (o'ng qism) */
  method?: 'letters' | 'rings'
  /** Halqa testida javob usuli: ovoz yoki qo'l ishorasi (mikrofonsiz) */
  response?: 'voice' | 'gesture'
  alphabet?: LetterAlphabet
  stepLabel: string
  pxPerMm: number
  distanceMm: number
  sessionId: string | null
  voiceEnabled: boolean
  onBack: () => void
  onExit: () => void
  onSkipAsIncomplete: () => void
  onComplete: (result: EyeTestResultPayload) => void
}

function voiceStatusLabel(state: VoiceStatusState, lastLabel: string | null, lang: LangCode) {
  const isRu = lang === 'ru'
  switch (state) {
    case 'requesting_permission':
      return { text: isRu ? 'Подключение...' : 'Mikrofon ulanmoqda…', bad: false }
    case 'processing':
      return { text: isRu ? 'Распознаём...' : 'Tekshirilmoqda…', bad: false }
    case 'recognized':
      return {
        text: isRu ? `Принято: ${lastLabel ?? ''}` : `Tushunildi: ${lastLabel ?? ''}`,
        bad: false,
      }
    case 'unrecognized':
      return { text: isRu ? 'Повторите, не расслышал' : 'Qayta ayting', bad: true }
    case 'permission_denied':
    case 'unsupported':
      return { text: isRu ? 'Микрофон не принял ответ' : 'Mikrofon javobni qabul qilmadi', bad: true }
    default:
      return { text: isRu ? 'Слушаю...' : 'Tinglayapman…', bad: false }
  }
}

/** Javob faqat kerakli ko'z yopiq bo'lsa (yoki kamera umuman ishlamasa — xodim kuzatadi) qabul qilinadi. */
function eyeAllowsAnswer(status: string): boolean {
  return status === 'ok' || status === 'unavailable' || status === 'initializing'
}

/** Ovozda adashadigan harflar juftligi (aytilishi yaqin) */
const CONFUSABLE_BY_VOICE: Partial<Record<OptotypeLetter, OptotypeLetter>> = { 'Н': 'М', 'М': 'Н' }

const DIR_NAME: Record<RingDirection, { uz: string; ru: string }> = {
  up: { uz: 'tepa', ru: 'вверх' },
  down: { uz: 'past', ru: 'вниз' },
  left: { uz: 'chap', ru: 'влево' },
  right: { uz: 'o‘ng', ru: 'вправо' },
}
const DIR_ICON: Record<RingDirection, typeof ArrowUp> = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight }
const ARROW_KEYS: Record<string, RingDirection> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const isDirection = (v: string): v is RingDirection => v === 'up' || v === 'down' || v === 'left' || v === 'right'

/** Qo'l ishorasida javobga ko'proq vaqt kerak (qo'lni ko'tarish + ushlab turish) */
const GESTURE_TRIAL_TIMEOUT_SECONDS = 16
/** Ko'rsatayotgan qo'l ochiq ko'z oldidan bir lahza o'tsa — darhol pauza bo'lmasin */
const GESTURE_EYE_WARNING_DELAY_MS = 900

function ringPrompt(eye: EyeCode, lang: LangCode, gesture = false): string {
  if (gesture) {
    return lang === 'ru'
      ? `${eye === 'OD' ? 'Левый' : 'Правый'} глаз закрыт. Покажите пальцем, куда открыто кольцо, и держите, пока круг не заполнится. Если не видно, покажите открытую ладонь.`
      : `${eye === 'OD' ? 'Chap' : "O'ng"} ko'zingiz yopiq tursin. Barmog'ingiz bilan halqaning ochiq tomonini ko'rsating va doira to'lguncha ushlab turing. Ko'rinmasa, ochiq kaftingizni ko'rsating.`
  }
  if (lang === 'ru') {
    return `${eye === 'OD' ? 'Левый' : 'Правый'} глаз закрыт. На экране кольцо. Скажите, куда оно открыто: вверх, вниз, влево или вправо. Если не видно, скажите «не вижу».`
  }
  return `${eye === 'OD' ? 'Chap' : "O'ng"} ko'zingiz yopiq tursin. Ekranda halqa chiqadi. Uning ochiq tomonini ayting: tepa, past, chap yoki o'ng. Ko'rinmasa, ko'rinmayapti deng.`
}

type EyeGuardWarning = 'both_open' | 'wrong_eye' | 'no_face' | 'turn_straight'
const EYE_WARNING_DELAY_MS = 300
const FACE_WARNING_DELAY_MS = 1500

function eyeGuardWarningText(w: EyeGuardWarning, eye: EyeCode, isRu: boolean): string {
  const coverLeft = eye === 'OD'
  if (w === 'wrong_eye') {
    return coverLeft
      ? isRu ? 'Закрыт не тот глаз! Прикройте левый глаз.' : 'Noto‘g‘ri ko‘z yopildi! Chap ko‘zingizni yoping.'
      : isRu ? 'Закрыт не тот глаз! Прикройте правый глаз.' : 'Noto‘g‘ri ko‘z yopildi! O‘ng ko‘zingizni yoping.'
  }
  if (w === 'no_face') {
    return isRu ? 'Лицо не видно: встаньте напротив экрана.' : 'Yuzingiz ko‘rinmayapti: ekran qarshisida turing.'
  }
  if (w === 'turn_straight') {
    return isRu ? 'Держите голову прямо и смотрите на экран.' : 'Boshni burmang, ekranga to‘g‘ri qarang.'
  }
  return coverLeft
    ? isRu ? 'Прикройте левый глаз ладонью — тест продолжится.' : 'Chap ko‘zingizni kaft bilan yoping — test davom etadi.'
    : isRu ? 'Прикройте правый глаз ладонью — тест продолжится.' : 'O‘ng ko‘zingizni kaft bilan yoping — test davom etadi.'
}

export function KioskVisionTestView({
  lang,
  eye,
  method = 'letters',
  response = 'voice',
  alphabet = 'sivtsev',
  stepLabel,
  pxPerMm,
  distanceMm,
  sessionId,
  voiceEnabled,
  onBack,
  onExit,
  onSkipAsIncomplete,
  onComplete,
}: KioskVisionTestViewProps) {
  const isRu = lang === 'ru'
  const rings = method === 'rings'
  const gesture = rings && response === 'gesture'
  const trialTimeout = gesture ? GESTURE_TRIAL_TIMEOUT_SECONDS : TRIAL_TIMEOUT_SECONDS
  const rule = rings ? RING_RULE : LETTER_RULE
  const resultMode: EyeTestResultPayload['mode'] = rings ? 'landolt' : 'letters'

  const [staircase, setStaircase] = useState<GolovinState>(() => initialGolovin(START_ROW_INDEX))
  const rowIdx = staircase.rowIdx
  // Har safar bitta harf; ketma-ket bir xil harf chiqmaydi
  const [currentLetter, setCurrentLetter] = useState<OptotypeLetter>(
    () => generateRowLetters(1, undefined, alphabet)[0],
  )
  // Halqa rejimi: joriy yo'nalish (oldingilari — bir xil yo'nalish 3 marta ketma-ket chiqmasin)
  const dirHistoryRef = useRef<RingDirection[]>([])
  const [currentDir, setCurrentDir] = useState<RingDirection>(() => {
    const d = nextRingDirection([])
    dirHistoryRef.current = [d]
    return d
  })
  /** Bemor nimani topishi kerak: harf yoki yo'nalish (ovoz va xodim javobi shu bilan solishtiriladi) */
  const expectedAnswer: string = rings ? currentDir : currentLetter
  const answerName = useCallback(
    (v: string) => (isDirection(v) ? (isRu ? DIR_NAME[v].ru : DIR_NAME[v].uz) : v),
    [isRu],
  )
  const [timeLeft, setTimeLeft] = useState(trialTimeout)
  const [micRetryKey, setMicRetryKey] = useState(0)
  const [missesCount, setMissesCount] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [feedbackPulse, setFeedbackPulse] = useState<'ok' | 'miss' | null>(null)
  const [feedbackText, setFeedbackText] = useState<string | null>(null)
  const advancingRef = useRef(false)
  const [eyeGuardWarning, setEyeGuardWarning] = useState<EyeGuardWarning | null>(null)

  const eyeGuard = useFaceEyeGuard({
    enabled: true,
    requiredCoveredEye: eye === 'OD' ? 'OS' : 'OD',
    // Qo'l rejimida yuz kamroq tekshiriladi: iPad ikki modelni navbat bilan bemalol yuritsin
    intervalMs: gesture ? 250 : 150,
  })
  // Javob kelgan lahzadagi ko'z holati: ogohlantirish banneri chiqishini kutmasdan tekshiriladi
  const eyeStatusRef = useRef(eyeGuard.reading.status)
  eyeStatusRef.current = eyeGuard.reading.status

  // Test paytida ham kerakli ko'z yopiq bo'lishi shart: aks holda test pauzaga tushadi.
  // Yuz yo'qolishi va bosh burilishiga ko'proq vaqt beriladi (qisqa harakat yoki soya).
  useEffect(() => {
    const s = eyeGuard.reading.status
    if (s === 'both_open' || s === 'wrong_eye' || s === 'no_face' || s === 'turn_straight') {
      const eyeDelay = gesture ? GESTURE_EYE_WARNING_DELAY_MS : EYE_WARNING_DELAY_MS
      const delay = s === 'both_open' || s === 'wrong_eye' ? eyeDelay : FACE_WARNING_DELAY_MS
      const id = window.setTimeout(() => setEyeGuardWarning(s), delay)
      return () => window.clearTimeout(id)
    }
    setEyeGuardWarning(null)
    return undefined
  }, [eyeGuard.reading.status, gesture])
  const cameraGuardOff = eyeGuard.reading.status === 'unavailable'

  // Masofa: 2 soniyadan ko'p noto'g'ri bo'lsa test pauzaga tushadi (bir lahzalik o'lchov xatosiga emas)
  const liveDist: DistanceStatus = distanceStatus(eyeGuard.reading.distanceCm, Math.round(distanceMm / 10))
  const [distWarning, setDistWarning] = useState<DistanceStatus | null>(null)
  useEffect(() => {
    if (liveDist === 'too_close' || liveDist === 'too_far') {
      const id = window.setTimeout(() => setDistWarning(liveDist), 2000)
      return () => window.clearTimeout(id)
    }
    setDistWarning(null)
    return undefined
  }, [liveDist])

  const stepsRef = useRef<RowTrialRecord[]>([])
  const reactionSumRef = useRef(0)
  const trialStartRef = useRef(performance.now())
  const totalTrialsRef = useRef(0)
  const completedRef = useRef(false)
  // Ko'z ogohlantirishi ham pauza: mikrofon, taymer va javob qabul qilish to'xtaydi
  const paused = helpOpen || confirmExit || eyeGuardWarning !== null || distWarning !== null
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  const currentLogMar = LOGMAR_ROWS[rowIdx]
  const sizePx = useMemo(
    () => calcOptotypeHeightPx(currentLogMar, distanceMm, pxPerMm),
    [currentLogMar, distanceMm, pxPerMm],
  )
  const renderability = useMemo(() => assessOptotypeRenderability(sizePx), [sizePx])

  useEffect(() => {
    if (rings) speakDynamicText(ringPrompt(eye, lang, gesture), lang, voiceEnabled)
    else playKioskPrompt(eye === 'OD' ? 'va_od' : 'va_os', lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [eye, gesture, lang, rings, voiceEnabled])

  useEffect(() => {
    if (!renderability.renderable && !completedRef.current) {
      completedRef.current = true
      // Bu qatorni ekran chiza olmaydi: oldingi qator o'qilgan bo'lsagina natija sifatida olinadi
      const prevTally = staircase.tallies[rowIdx - 1]
      const lm = rowIdx > 0 && prevTally && prevTally.correct > prevTally.shown - prevTally.correct
        ? LOGMAR_ROWS[rowIdx - 1]
        : WORSE_THAN_CHART_LOGMAR
      onComplete({
        eye,
        mode: resultMode,
        finalLogMar: lm,
        decimal: logMarToDecimal(lm),
        snellen: logMarToSnellen(lm),
        totalTrials: totalTrialsRef.current,
        steps: stepsRef.current,
      })
    }
  }, [eye, onComplete, renderability.renderable, resultMode, rowIdx, staircase.tallies])

  const recordTrialOutcome = useCallback(
    (isCorrect: boolean, heardLabel?: string) => {
      if (completedRef.current || pausedRef.current || advancingRef.current) return
      advancingRef.current = true
      totalTrialsRef.current += 1
      const reactionMs = Math.round(performance.now() - trialStartRef.current)
      reactionSumRef.current += reactionMs

      markKioskActivity()
      playCue(isCorrect ? 'ok' : 'miss')
      setFeedbackPulse(isCorrect ? 'ok' : 'miss')
      const shown = answerName(expectedAnswer)
      if (isCorrect) {
        setFeedbackText(
          isRu ? `Верно: «${shown}» ✓` : `To‘g‘ri: «${shown}» ✓`,
        )
      } else if (heardLabel && heardLabel !== 'CANNOT_SEE' && heardLabel !== 'unknown') {
        const heard = answerName(heardLabel)
        setFeedbackText(
          isRu
            ? `Ошибка: услышано «${heard}» (на экране «${shown}») ✕`
            : `Xato: «${heard}» eshitildi (ekranda «${shown}») ✕`,
        )
      } else if (rings) {
        setFeedbackText(isRu ? 'Не видно — следующее кольцо' : 'Ko‘rinmadi — keyingi halqa')
      } else {
        setFeedbackText(isRu ? 'Не видно — следующая буква' : 'Ko‘rinmadi — keyingi harf')
      }

      window.setTimeout(() => {
        advancingRef.current = false
        setFeedbackPulse(null)
        setFeedbackText(null)
        if (completedRef.current) return
        const step = advanceGolovin(staircase, isCorrect, rule)
        if (step.rowClosed) {
          const t = step.state.tallies[step.rowClosed.rowIdx]
          const lm = LOGMAR_ROWS[step.rowClosed.rowIdx]
          stepsRef.current.push({
            logMar: lm,
            decimal: logMarToDecimal(lm),
            snellen: logMarToSnellen(lm),
            shown: t?.shown ?? 0,
            correct: t?.correct ?? 0,
            passed: step.rowClosed.passed,
            avgReactionMs: Math.round(reactionSumRef.current / Math.max(1, totalTrialsRef.current)),
          })
        }
        if (step.finished) {
          completedRef.current = true
          playCue('done')
          onComplete({
            eye,
            mode: resultMode,
            finalLogMar: step.finalLogMar,
            decimal: logMarToDecimal(step.finalLogMar),
            snellen: logMarToSnellen(step.finalLogMar),
            totalTrials: totalTrialsRef.current,
            steps: stepsRef.current,
          })
          return
        }
        setStaircase(step.state)
        if (rings) {
          const d = nextRingDirection(dirHistoryRef.current)
          dirHistoryRef.current = [...dirHistoryRef.current.slice(-2), d]
          setCurrentDir(d)
        } else {
          setCurrentLetter(generateRowLetters(1, currentLetter, alphabet)[0])
        }
        setTimeLeft(trialTimeout)
        trialStartRef.current = performance.now()
      }, 780)
    },
    [alphabet, answerName, currentLetter, expectedAnswer, eye, isRu, onComplete, resultMode, rings, rule, staircase, trialTimeout],
  )

  // Н va М aytilishi juda yaqin ("en" / "em"): ovoz shu juftlikni adashtirsa, birinchi marta
  // xato yozilmaydi — qayta so'raladi. Xodim tugmasi va klaviatura bunga kirmaydi.
  const confusedTrialRef = useRef<number | null>(null)
  // Javob kelgan lahzada ko'z nazorati bir lahza adashsa (kaft siljishi, soya) javob tashlanmaydi:
  // 1.5 s ushlab turiladi va holat tiklanishi bilan qabul qilinadi. Avval u jimgina yo'qolib,
  // 12 s dan keyin "xato" deb yozilardi.
  const pendingAnswerRef = useRef<{ label: string; fromVoice: boolean; at: number } | null>(null)
  const handleVoiceCommand = useCallback(
    (label: string, fromVoice = false) => {
      if (completedRef.current || pausedRef.current || advancingRef.current) return
      if (!eyeAllowsAnswer(eyeStatusRef.current)) {
        pendingAnswerRef.current = { label, fromVoice, at: performance.now() }
        return
      }
      pendingAnswerRef.current = null
      if (label === 'STOP') {
        setConfirmExit(true)
        return
      }
      if (label === 'REPEAT') {
        setTimeLeft(trialTimeout)
        playCue('ready')
        return
      }
      if (label === 'CANNOT_SEE' || label === 'unknown') {
        recordTrialOutcome(false, 'CANNOT_SEE')
        return
      }
      if (rings) {
        // Halqa: faqat yo'nalish yorlig'i baholanadi (harf yoki boshqa so'z — e'tiborsiz)
        if (isDirection(label)) recordTrialOutcome(label === currentDir, label)
        return
      }
      const heard = label.toUpperCase()
      if (
        fromVoice &&
        heard !== currentLetter &&
        CONFUSABLE_BY_VOICE[currentLetter] === heard &&
        confusedTrialRef.current !== staircase.totalShown
      ) {
        confusedTrialRef.current = staircase.totalShown
        markKioskActivity()
        setTimeLeft(trialTimeout)
        playCue('ready')
        setFeedbackText(isRu ? 'Не расслышал — повторите чётче' : 'Aniq eshitilmadi — qayta, aniqroq ayting')
        window.setTimeout(() => setFeedbackText((t) => (t && t.startsWith(isRu ? 'Не расслышал' : 'Aniq eshitilmadi') ? null : t)), 1600)
        return
      }
      recordTrialOutcome(heard === currentLetter, heard)
    },
    [currentDir, currentLetter, isRu, recordTrialOutcome, rings, staircase.totalShown],
  )

  useEffect(() => {
    const pending = pendingAnswerRef.current
    if (!pending || !eyeAllowsAnswer(eyeGuard.reading.status)) return
    pendingAnswerRef.current = null
    if (performance.now() - pending.at <= 1500) handleVoiceCommand(pending.label, pending.fromVoice)
  }, [eyeGuard.reading.status, handleVoiceCommand])

  const voice = useVoiceCommand({
    lang,
    alphabet,
    vocab: rings ? 'directions' : 'letters',
    sessionId,
    expectedLabel: expectedAnswer,
    // Mikrofon test oxirigacha ochiq turadi; pauzada faqat javob qabul qilinmaydi
    // Qo'l ishorasi rejimida mikrofon umuman so'ralmaydi
    enabled: !completedRef.current && !gesture,
    listening: !paused,
    retryKey: micRetryKey,
    onCommand: (label) => handleVoiceCommand(label, true),
  })

  // Qo'l ishorasi: ochiq kaft = «ko'rinmayapti», ko'rsatilgan yo'nalish = javob
  const handPreviewRef = useRef<HTMLCanvasElement | null>(null)
  const hand = useHandGesture({
    enabled: gesture && !completedRef.current,
    // Javob ko'rsatilayotgan 0,8 s da ham qabul qilinmaydi (aks holda ishora "yeyilib" ketadi)
    active: !paused && feedbackPulse === null,
    faceRectPxRef: eyeGuard.faceRectPxRef,
    previewCanvasRef: handPreviewRef,
    onGesture: (label) => handleVoiceCommand(label === 'open' ? 'CANNOT_SEE' : label),
  })

  useEffect(() => {
    if (voice.state === 'unrecognized') {
      setMissesCount((c) => c + 1)
    } else if (voice.state === 'recognized') {
      setMissesCount(0)
    }
  }, [voice.state])

  useEffect(() => {
    // Qo'l modeli hali yuklanayotgan bo'lsa — vaqt hisoblanmaydi (bemor javob bera olmaydi)
    if (paused || voice.state === 'processing' || (gesture && hand.status === 'loading')) return
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setMissesCount((c) => c + 1)
          window.setTimeout(() => recordTrialOutcome(false), 0)
          return trialTimeout
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [gesture, hand.status, paused, voice.state, recordTrialOutcome, trialTimeout])

  const statusMeta = voiceStatusLabel(voice.state, voice.lastLabel, lang)
  const micBlocked = voice.state === 'permission_denied' || voice.state === 'unsupported'
  const answerLetters: OptotypeLetter[] = alphabet === 'sivtsev' ? SIVTSEV_LETTERS : OPTOTYPE_LETTERS
  // Bemor 1.5 m uzoqda turadi: zaxira kiritishni xodim bajaradi (bemor aytgan harfni bosadi).
  const showOperatorKeys = micBlocked || missesCount >= 2 || (gesture && hand.status === 'unavailable')

  // Bluetooth klaviatura / pult: harf tugmasi (lotin yoki kirill), Probel = «Ko'rinmadi».
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return
      const target = ev.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (ev.key === ' ') {
        ev.preventDefault()
        handleVoiceCommand('CANNOT_SEE')
        return
      }
      // Halqa rejimi: Bluetooth pult / klaviatura strelkalari
      if (rings) {
        const d = ARROW_KEYS[ev.key]
        if (d) {
          ev.preventDefault()
          handleVoiceCommand(d)
        }
        return
      }
      if (ev.key.length !== 1) return
      // Lotin pultida «Ш» tugmasi yo'q: S (sh) yoki W bosilsa — «Ш» (Б/М/Н/К lotin harfi bilan ishlaydi)
      if (alphabet === 'sivtsev' && /^[swSW]$/.test(ev.key)) {
        handleVoiceCommand('Ш')
        return
      }
      const match = matchLetterCommand(ev.key, alphabet)
      if (match?.type === 'letter') handleVoiceCommand(match.letter)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [alphabet, handleVoiceCommand, rings])

  return (
    <div className="relative z-10 flex min-h-full w-full flex-col justify-between bg-white px-6 py-4 text-[#14243A] sm:px-10">
      <video ref={eyeGuard.videoRef} playsInline muted className="hidden" aria-hidden="true" />
      {gesture && <video ref={hand.videoRef} playsInline muted className="hidden" aria-hidden="true" />}
      {eyeGuardWarning && (
        <div
          role="alert"
          className="mb-2 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-center text-base font-extrabold text-amber-900"
        >
          <span className="mr-2 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-extrabold uppercase text-white">
            {isRu ? 'Пауза' : 'Test to‘xtatildi'}
          </span>
          {eyeGuardWarningText(eyeGuardWarning, eye, isRu)}
        </div>
      )}
      {isEyeDebugEnabled() && (
        <div className="mb-1 rounded-lg bg-slate-900 px-3 py-1 font-mono text-[11px] text-slate-100">
          holat {eyeGuard.reading.status} •{' '}
          {gesture
            ? `qo'l ${hand.status} • ko'rinadi ${hand.handVisible ? 'ha' : "yo'q"} • ishora ${hand.current ?? '—'} ${Math.round(hand.progress * 100)}%`
            : `mikrofon ${voice.state} • eshitildi «${voice.lastTranscript || '—'}» → ${voice.lastLabel ?? '—'}`}
          {eyeGuard.reading.debug &&
            (['left', 'right'] as const).map((side) => {
              const d = eyeGuard.reading.debug!
              const L = side === 'left'
              return (
                <span key={side} className="ml-3">
                  {L ? 'CHAP' : 'O‘NG'} blink {(L ? d.leftBlink : d.rightBlink).toFixed(2)} std{' '}
                  {(L ? d.leftStd : d.rightStd).toFixed(0)} yorug‘ {((L ? d.leftMean : d.rightMean) ?? 0).toFixed(0)} kontr{' '}
                  {((L ? d.leftContrast : d.rightContrast) ?? 0).toFixed(2)}
                </span>
              )
            })}
        </div>
      )}
      {distWarning && !eyeGuardWarning && (
        <div role="alert" className="mb-2 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-center text-base font-extrabold text-amber-900">
          <span className="mr-2 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-extrabold uppercase text-white">
            {isRu ? 'Пауза' : 'Test to‘xtatildi'}
          </span>
          {distWarning === 'too_close'
            ? isRu ? `Слишком близко — отойдите к отметке ${(distanceMm / 1000).toFixed(1)} м.` : `Juda yaqin — ${(distanceMm / 1000).toFixed(1)} m belgigacha orqaga yuring.`
            : isRu ? `Слишком далеко — подойдите к отметке ${(distanceMm / 1000).toFixed(1)} м.` : `Juda uzoq — ${(distanceMm / 1000).toFixed(1)} m belgigacha yaqinlashing.`}
        </div>
      )}
      {cameraGuardOff && (
        <div className="mb-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-1.5 text-center text-xs font-bold text-slate-700">
          {isRu
            ? 'Камера недоступна: контроль закрытия глаза выключен — сотрудник следит сам.'
            : 'Kamera ishlamayapti: ko‘z yopilishi nazorati o‘chiq — xodim o‘zi kuzatsin.'}
        </div>
      )}
      {/* Top Bar matching K3 rules (Back, Help, Exit, Progress, Eye Reminder) */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={38} />
          <span className="font-display text-lg font-extrabold">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="rounded-lg bg-[#DDF4F0] px-3 py-1 text-xs font-extrabold text-[#008F87]">
            {stepLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#14243A] px-3 py-1 text-xs font-extrabold text-white">
            <Eye size={13} />
            {eye === 'OD'
              ? isRu
                ? 'ПРАВЫЙ глаз (левый закрыт)'
                : 'O‘NG ko‘z (chap yopiq)'
              : isRu
                ? 'ЛЕВЫЙ глаз (правый закрыт)'
                : 'CHAP ko‘z (o‘ng yopiq)'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono-num text-xs font-bold text-[#14243A]">
            V={logMarToDecimal(currentLogMar).toFixed(1)} • {logMarToSnellen(currentLogMar)} • {(distanceMm / 1000).toFixed(1).replace('.0', '')} m • {timeLeft}s
          </span>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#14243A]"
          >
            <ArrowLeft size={14} />
            <span>{isRu ? 'Назад' : 'Orqaga'}</span>
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#14243A]"
          >
            <HelpCircle size={14} className="text-[#008F87]" />
            <span>{isRu ? 'Помощь' : 'Yordam'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#B42318]"
          >
            <LogOut size={14} />
            <span>{isRu ? 'Выход' : 'Testdan chiqish'}</span>
          </button>
        </div>
      </header>

      {/* Center Single Optotype Card matching 01_qurilma_va_testlar.png Step 2 — readable at 1.5m */}
      <div className="flex flex-1 flex-col items-center justify-center py-2">
        <div className="mb-4 font-display text-3xl font-extrabold text-[#14243A] sm:text-4xl [@media(max-height:860px)]:mb-2 [@media(max-height:860px)]:text-2xl">
          {gesture
            ? isRu
              ? 'Куда открыто кольцо? Покажите пальцем.'
              : 'Halqa qaysi tomonga ochiq? Barmog‘ingiz bilan ko‘rsating.'
            : rings
            ? isRu
              ? 'Куда открыто кольцо? Скажите вслух.'
              : 'Halqa qaysi tomonga ochiq? Ovoz bilan ayting.'
            : isRu
              ? 'Назовите букву вслух.'
              : 'Harfni ovoz bilan ayting.'}
        </div>

        {micBlocked && (
          <div className="mb-3 flex max-w-xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-center">
            <MicOff size={18} className="text-[#B42318]" />
            <span className="text-sm font-bold text-[#B42318]">
              {isRu
                ? 'Микрофон не работает — сотрудник вводит названную букву кнопками ниже.'
                : 'Mikrofon ishlamayapti — xodim bemor aytgan harfni pastdagi tugmalar bilan kiritadi.'}
            </span>
            <button
              type="button"
              onClick={() => setMicRetryKey((k) => k + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#008F87] px-4 text-xs font-bold text-white"
            >
              <RotateCcw size={13} />
              <span>{isRu ? 'Повторить' : 'Qayta urinish'}</span>
            </button>
          </div>
        )}
        {/* Qo'l rejimida kamera oynasi halqa yonida: pastda joy qolsin (xodim strelkalari ekrandan chiqmasin).
            Boshqa rejimlarda "contents" — joylashuv avvalgidek. */}
        <div className={gesture ? 'flex w-full items-center justify-center gap-8' : 'contents'}>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${rowIdx}-${staircase.totalShown}`}
            initial={{ opacity: 0.25, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.2, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className={`flex min-h-[200px] w-full max-w-[440px] items-center justify-center rounded-3xl border-2 px-8 py-6 transition-colors sm:min-h-[240px] sm:px-14 sm:py-8 [@media(max-height:860px)]:min-h-[150px] [@media(max-height:860px)]:py-3 ${
              feedbackPulse === 'ok'
                ? 'border-[#008F87] bg-[#DDF4F0]/55'
                : feedbackPulse === 'miss'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-slate-200/80 bg-[#F7FAF9]/75'
            }`}
          >
            {rings ? (
              <RingSvg direction={currentDir} sizePx={sizePx} />
            ) : (
              <OptotypeSvg letter={currentLetter} sizePx={sizePx} />
            )}
          </motion.div>
        </AnimatePresence>
        {gesture && (
          <GestureCameraPanel lang={lang} state={hand} canvasRef={handPreviewRef} paused={paused} size={190} />
        )}
        </div>

        {rings && (
          // Qaysi so'zlarni aytish mumkinligini eslatadi (javobni ko'rsatmaydi)
          <div className="mt-3 flex flex-wrap justify-center gap-2" aria-hidden="true">
            {(['up', 'down', 'left', 'right'] as RingDirection[]).map((d) => {
              const Icon = DIR_ICON[d]
              return (
                <span key={d} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-600">
                  <Icon size={15} />
                  {isRu ? DIR_NAME[d].ru : DIR_NAME[d].uz}
                </span>
              )
            })}
          </div>
        )}

        {feedbackText && (
          <div
            className={`mt-3 rounded-full px-5 py-2 text-sm font-extrabold text-white shadow ${
              feedbackPulse === 'ok' ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          >
            {feedbackText}
          </div>
        )}

        {/* Glowing Center Circular Microphone Hub matching Mockup 01 Step 2 */}
        <div className="mt-5 flex flex-col items-center gap-2 [@media(max-height:860px)]:mt-2">
          {!gesture && (
          <>
          <div className="relative flex items-center justify-center">
            <span
              className="absolute h-20 w-20 rounded-full bg-[#008F87]/15 transition-transform duration-100 [@media(max-height:860px)]:h-14 [@media(max-height:860px)]:w-14"
              style={{ transform: `scale(${1 + voice.micLevel * 0.45})` }}
            />
            <div
              className={`relative flex h-16 w-16 items-center justify-center rounded-full shadow-md transition [@media(max-height:860px)]:h-12 [@media(max-height:860px)]:w-12 ${
                statusMeta.bad ? 'bg-amber-600 text-white' : 'bg-[#008F87] text-white'
              }`}
            >
              <Mic size={28} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className={`rounded-full px-4 py-1 text-sm font-extrabold ${
                statusMeta.bad ? 'bg-amber-100 text-amber-900' : 'bg-[#DDF4F0] text-[#008F87]'
              }`}
            >
              {statusMeta.text}
            </span>

            {voice.lastTranscript && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[var(--muted)]">
                “{voice.lastTranscript}”
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                unlockKioskAudio()
                if (rings) speakDynamicText(ringPrompt(eye, lang, gesture), lang, true)
                else playKioskPrompt(eye === 'OD' ? 'va_od' : 'va_os', lang, true)
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-[#008F87]"
            >
              <Volume2 size={13} />
              <span>{isRu ? 'Инструкция' : 'Ovoz'}</span>
            </button>
          </div>

          </>
          )}

          {showOperatorKeys && (
            <div className="mt-2 flex flex-col items-center gap-1.5" aria-label="Xodim uchun javob tugmalari">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
                {rings
                  ? isRu
                    ? 'Для сотрудника: нажмите направление, которое назвал или показал пациент'
                    : 'Xodim uchun: bemor aytgan yoki ko‘rsatgan tomonni bosing'
                  : isRu
                    ? 'Для сотрудника: нажмите букву, которую назвал пациент'
                    : 'Xodim uchun: bemor aytgan harfni bosing'}
              </span>
              <div className="flex flex-wrap justify-center gap-1.5">
                {rings && (['up', 'down', 'left', 'right'] as RingDirection[]).map((d) => {
                  const Icon = DIR_ICON[d]
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleVoiceCommand(d)}
                      aria-label={DIR_NAME[d].uz}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-sm font-extrabold text-[#14243A] active:bg-slate-100"
                    >
                      <Icon size={18} />
                      <span>{isRu ? DIR_NAME[d].ru : DIR_NAME[d].uz}</span>
                    </button>
                  )
                })}
                {!rings && answerLetters.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleVoiceCommand(letter)}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 bg-white text-base font-extrabold text-[#14243A] active:bg-slate-100"
                  >
                    {letter}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleVoiceCommand('CANNOT_SEE')}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-[#14243A] active:bg-slate-100"
                >
                  {isRu ? 'Не видит' : 'Ko‘rmadi'}
                </button>
                {/* Shu qatorda: past ekranda ham aylantirmasdan ko'rinsin */}
                <button
                  type="button"
                  onClick={onSkipAsIncomplete}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[var(--muted)] hover:text-[#14243A]"
                >
                  <SkipForward size={13} />
                  <span>{isRu ? 'Пропустить (неполный)' : 'O‘tkazib yuborish'}</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Help Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <h3 className="font-display text-xl font-extrabold text-[#14243A]">
              {gesture
                ? isRu ? 'Как отвечать рукой?' : 'Qo‘l bilan qanday javob beriladi?'
                : isRu ? 'Как отвечать голосом?' : 'Ovoz bilan qanday javob beriladi?'}
            </h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {gesture
                ? isRu
                  ? 'Покажите пальцем, куда открыто кольцо, и держите, пока круг не заполнится. Не видно — покажите открытую ладонь.'
                  : 'Barmog‘ingiz bilan halqaning ochiq tomonini ko‘rsating va doira to‘lguncha ushlab turing. Ko‘rinmasa — ochiq kaftingizni ko‘rsating.'
                : rings
                ? isRu
                  ? 'Скажите, куда открыто кольцо: «вверх», «вниз», «влево» или «вправо». Не видно — «Не вижу».'
                  : 'Halqaning ochiq tomonini ayting: «tepa», «past», «chap» yoki «o‘ng». Ko‘rinmasa — «Ko‘rinmayapti».'
                : isRu
                  ? `Чётко назовите одну из букв (${answerLetters.join(', ')}) или скажите «Не вижу».`
                  : `Ekrandagi harfni aniq ayting (${answerLetters.join(', ')}) yoki ko‘rinmasa «Ko‘rinmayapti» / «Bilmayman» deng.`}
            </p>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="mt-5 min-h-[48px] w-full rounded-2xl bg-[#008F87] font-bold text-white"
            >
              {isRu ? 'Понятно' : 'Tushunarli'}
            </button>
          </div>
        </div>
      )}

      {/* Exit Confirmation */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <h3 className="font-display text-xl font-extrabold text-[#14243A]">
              {isRu ? 'Выйти из проверки?' : 'Testdan chiqasizmi?'}
            </h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {isRu
                ? 'Текущая сессия будет отменена и экран очистится.'
                : 'Chiqilsa, joriy skrining sessiyasi bekor qilinadi va ekran tozalanadi.'}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[48px] flex-1 rounded-2xl border border-slate-200 bg-white font-bold text-[#14243A]"
              >
                {isRu ? 'Продолжить' : 'Davom etish'}
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[48px] flex-1 rounded-2xl bg-[#B42318] font-bold text-white"
              >
                {isRu ? 'Выйти' : 'Ha, chiqish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
