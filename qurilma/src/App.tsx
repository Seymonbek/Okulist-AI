import { AnimatePresence, motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { KioskAdminModal } from './components/KioskAdminModal'
import { KioskColorTestView } from './components/KioskColorTestView'
import type { ScanSummary } from './lib/scanSummary'
import { lazy, Suspense } from 'react'
import { KioskIdleView } from './components/KioskIdleView'
import { KioskGesturePracticeView } from './components/KioskGesturePracticeView'
import { KioskIntakeView } from './components/KioskIntakeView'
import { KioskMethodView } from './components/KioskMethodView'
import { KioskPrepView } from './components/KioskPrepView'
import { KioskResultQrView } from './components/KioskResultQrView'
import { KioskVisionTestView } from './components/KioskVisionTestView'
import {
  bootstrapKiosk,
  createKioskSession,
  finishKioskSession,
  saveKioskTestResult,
} from './lib/kioskApi'
import { getSharedFaceLandmarker } from './lib/faceEyeGuard'
import { getSharedHandLandmarker } from './lib/handLandmarker'
import { KIOSK_ACTIVITY_EVENT } from './lib/activity'
import { reportedEye } from './lib/eyeReport'
import { releaseCameraStream, releaseMicStream } from './lib/media'
import type {
  ColorTestResultPayload,
  EyeTestResultPayload,
  KioskBootstrapConfig,
  KioskFinishResponse,
  LangCode,
  LetterAlphabet,
  TestMethod,
} from './types'

const KioskEyeScan = lazy(() => import('./components/KioskEyeScan').then(m => ({ default: m.KioskEyeScan })))

type KioskStep =
  | 'eye_scan'
  | 'idle'
  | 'method'
  | 'intake'
  | 'prep_od'
  | 'practice'
  | 'va_od'
  | 'prep_os'
  | 'va_os'
  | 'color'
  | 'submitting'
  | 'result_qr'

const FALLBACK_CONFIG: KioskBootstrapConfig = {
  device_id: 'dev-kiosk',
  device_code: (import.meta.env.VITE_KIOSK_ID as string | undefined) || 'kiosk-01',
  clinic_name: 'Okulist AI Klinika',
  px_per_mm: Number(import.meta.env.VITE_DEFAULT_PX_PER_MM || 5.2),
  distance_mm: Number(import.meta.env.VITE_DEFAULT_DISTANCE_MM || 1500),
  default_lang: 'uz-latn',
  today_count: 0,
  bot_username: ((import.meta.env.VITE_TELEGRAM_BOT_USERNAME as string | undefined) || 'okulistAI_bot').replace(/^@/, ''),
  api_version: '0.3.0',
}

export default function App() {
  const [config, setConfig] = useState<KioskBootstrapConfig>(FALLBACK_CONFIG)
  // null = birinchi tekshiruv davom etmoqda ("Ulanish yo'q" deb qo'rqitmaymiz)
  const [apiOnline, setApiOnline] = useState<boolean | null>(null)
  const [connectionIssue, setConnectionIssue] = useState<'auth' | 'route' | 'network' | null>(null)
  const [lang, setLang] = useState<LangCode>('uz-latn')
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [adminOpen, setAdminOpen] = useState(false)

  const [step, setStep] = useState<KioskStep>('idle')
  const [patientName, setPatientName] = useState<string>('')
  const [usesGlasses, setUsesGlasses] = useState<boolean>(false)
  const [alphabet, setAlphabet] = useState<LetterAlphabet>('sivtsev')
  // Tekshirish usuli: harflar (ovoz) yoki Landolt halqalari. Harf rejimi avvalgidek ishlaydi.
  const [testMethod, setTestMethod] = useState<TestMethod>('letters')
  const ringsMode = testMethod !== 'letters'
  const gestureMode = testMethod === 'rings_gesture'
  const [emergencyFlags, setEmergencyFlags] = useState<string[]>([])
  const [lightingOk, setLightingOk] = useState(true)

  const [sessionId, setSessionId] = useState<string | null>(null)
  const [odResult, setOdResult] = useState<EyeTestResultPayload | null>(null)
  const [osResult, setOsResult] = useState<EyeTestResultPayload | null>(null)
  const [letterSkipped, setLetterSkipped] = useState(false)
  const [finalResult, setFinalResult] = useState<KioskFinishResponse | null>(null)
  const [submitError, setSubmitError] = useState<string>('')
  const [startError, setStartError] = useState('')
  const [startBusy, setStartBusy] = useState(false)
  const [scan, setScan] = useState<ScanSummary | null>(null)
  const [pendingColorResult, setPendingColorResult] = useState<ColorTestResultPayload | null>(null)
  const startInFlight = useRef(false)
  const submitInFlight = useRef(false)

  const loadBootstrap = useCallback(async () => {
    try {
      const cfg = await bootstrapKiosk()
      setConfig(cfg)
      setLang(cfg.default_lang || 'uz-latn')
      setApiOnline(true)
      setConnectionIssue(null)
    } catch (error) {
      setApiOnline(false)
      const message = error instanceof Error ? error.message : ''
      setConnectionIssue(/API 401|Invalid kiosk|Missing Kiosk/i.test(message)
        ? 'auth'
        : /API 404|API 405|Unexpected token|JSON/i.test(message) ? 'route' : 'network')
    }
  }, [])

  useEffect(() => {
    loadBootstrap()
    window.addEventListener('online', loadBootstrap)
    return () => window.removeEventListener('online', loadBootstrap)
  }, [loadBootstrap])

  // Auto-reconnect every 5s whenever offline so brief API restarts never strand Kiosk on "Ulanish yo'q"
  useEffect(() => {
    if (apiOnline !== false) return
    const timer = window.setInterval(loadBootstrap, 5000)
    return () => window.clearInterval(timer)
  }, [apiOnline, loadBootstrap])

  // Bosh ekranda (qurilma kutib turganda) yuz aniqlash modeli oldindan yuklanadi: test darhol boshlanadi
  useEffect(() => {
    if (apiOnline !== true) return
    const timer = window.setTimeout(() => {
      getSharedFaceLandmarker().catch(() => undefined)
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [apiOnline])

  // Privacy guard: auto-reset mid-test (K1-K4) after 120s of inactivity so personal data clears automatically
  useEffect(() => {
    if (step === 'idle' || step === 'result_qr' || step === 'submitting') return
    let idleTimer: number | null = null
    const bump = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => {
        setStep('idle')
        setPatientName('')
        setUsesGlasses(false)
        setEmergencyFlags([])
        setSessionId(null)
        setOdResult(null)
        setOsResult(null)
        setLetterSkipped(false)
        setScan(null)
        setPendingColorResult(null)
        setFinalResult(null)
        setTestMethod('letters')
      }, 120_000)
    }
    bump()
    // Ovozli javob va xodim tugmasi ham faollik (KIOSK_ACTIVITY_EVENT): harf testida bemor ekranga tegmaydi
    const events = ['pointerdown', 'keydown', 'touchstart', KIOSK_ACTIVITY_EVENT] as const
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }))
    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer)
      events.forEach((ev) => window.removeEventListener(ev, bump))
    }
  }, [step])

  // Kamera faqat tayyorgarlik va harf testida, mikrofon faqat harf testlari oralig'ida kerak.
  // Ular ekranlar orasida ochiq turadi (qayta ochish iPad'da sekin va ishonchsiz), shu yerda yopiladi.
  useEffect(() => {
    const cameraSteps: KioskStep[] = ['prep_od', 'practice', 'va_od', 'prep_os', 'va_os']
    const micSteps: KioskStep[] = ['va_od', 'prep_os', 'va_os']
    if (!cameraSteps.includes(step)) releaseCameraStream()
    if (!micSteps.includes(step)) releaseMicStream()
  }, [step])

  useEffect(() => () => {
    releaseCameraStream()
    releaseMicStream()
  }, [])

  const resetForNextPatient = useCallback(() => {
    setStep('idle')
    setTestMethod('letters')
    setPatientName('')
    setUsesGlasses(false)
    setEmergencyFlags([])
    setSessionId(null)
    setOdResult(null)
    setOsResult(null)
    setLetterSkipped(false)
    setFinalResult(null)
    setScan(null)
    setSubmitError('')
    setStartError('')
    setPendingColorResult(null)
    loadBootstrap()
  }, [loadBootstrap])

  const handleNameSubmit = (data: { patientName: string }) => {
    setPatientName(data.patientName)
    setStep('prep_od')
  }

  const handlePrepOdReady = async (opts: {
    lightingOk: boolean
    usesGlasses?: boolean
    alphabet?: LetterAlphabet
    emergencyFlags?: string[]
  }) => {
    if (startInFlight.current) return
    startInFlight.current = true
    setStartBusy(true)
    setStartError('')
    const nextGlasses = opts.usesGlasses ?? usesGlasses
    const nextFlags = opts.emergencyFlags ?? emergencyFlags
    if (opts.alphabet) setAlphabet(opts.alphabet)
    setLightingOk(opts.lightingOk)
    setUsesGlasses(nextGlasses)
    setEmergencyFlags(nextFlags)

    try {
      if (!sessionId) {
        const sess = await createKioskSession({
          patient_name: patientName || null,
          uses_glasses: nextGlasses,
          lang,
          distance_mm: config.distance_mm,
          px_per_mm: config.px_per_mm,
          lighting_ok: opts.lightingOk,
        })
        setSessionId(sess.session_id)
        setApiOnline(true)
      }
      // Qo'l ishorasi: birinchi test oldidan mashq (natijaga qo'shilmaydi)
      setStep(gestureMode ? 'practice' : 'va_od')
    } catch (err) {
      setApiOnline(false)
      setStartError(err instanceof Error ? err.message : 'Serverga ulanib bo‘lmadi. Qayta urinib ko‘ring.')
    } finally {
      startInFlight.current = false
      setStartBusy(false)
    }
  }

  const handleOdComplete = async (res: EyeTestResultPayload) => {
    setOdResult(res)
    setStep('prep_os')
  }

  const handleOsComplete = async (res: EyeTestResultPayload) => {
    setOsResult(res)
    setStep('color')
  }

  const handleSkipLetters = () => {
    setLetterSkipped(true)
    setStep('color')
  }

  const submitResults = async (colorRes: ColorTestResultPayload) => {
    if (submitInFlight.current) return
    submitInFlight.current = true
    setPendingColorResult(colorRes)
    setStep('submitting')
    setSubmitError('')
    try {
      let sid = sessionId
      if (!sid) {
        const created = await createKioskSession({
          patient_name: patientName || null,
          uses_glasses: usesGlasses,
          lang,
          distance_mm: config.distance_mm,
          px_per_mm: config.px_per_mm,
          lighting_ok: lightingOk,
        })
        sid = created.session_id
        setSessionId(sid)

      }

      // Save every result before finalization. Upsert makes a retry safe after a network error.
      for (const eyeResult of [odResult, osResult]) {
        if (!eyeResult) continue
        // Harflar: 'va_letters' (avvalgidek). Halqalar: 'va' — server ikkalasini bir xil logMAR bilan baholaydi.
        await saveKioskTestResult(sid, {
          test_code: eyeResult.mode === 'landolt' ? 'va' : 'va_letters',
          // PDF / AI xulosa / bot uchun ko'z nomi (lib/eyeReport.ts — jamoa qarori, 15.12)
          eye: reportedEye(eyeResult.eye),
          distance_mm: config.distance_mm,
          payload: {
            mode: eyeResult.mode,
            ...(eyeResult.mode === 'landolt' ? { response: testMethod === 'rings_gesture' ? 'gesture' : 'voice' } : {}),
            steps: eyeResult.steps,
            totalTrials: eyeResult.totalTrials,
          },
          score: { logmar: eyeResult.finalLogMar, decimal: eyeResult.decimal, snellen: eyeResult.snellen },
        })
      }

      await saveKioskTestResult(sid, {
        test_code: 'color',
        eye: 'OU',
        distance_mm: config.distance_mm,
        payload: {
          controlPassed: colorRes.controlPassed,
          errors: colorRes.errors,
          plates: colorRes.plates,
        },
        score: {
          correct: colorRes.correct,
          total: colorRes.total,
          errors: colorRes.errors,
        },
      })

      const finished = await finishKioskSession(sid, {
        lang,
        emergency_flags: emergencyFlags,
        letters_incomplete: letterSkipped || !odResult || !osResult,
      })
      setFinalResult(finished)
      setStep('result_qr')
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Hozir ulanish yo‘q. Qayta urinib ko‘ring.',
      )
    } finally {
      submitInFlight.current = false
    }
  }

  const isStimulusScreen = step === 'va_od' || step === 'va_os' || step === 'color'

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden select-none">
      {!isStimulusScreen && (
        <div className="kiosk-backdrop" aria-hidden="true">
          <div className="kiosk-wave-tr" />
          <div className="kiosk-wave-bl" />
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 'idle' && (
          <motion.div key="idle" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskIdleView
              lang={lang}
              clinicName={config.clinic_name}
              deviceCode={config.device_code}
              todayCount={config.today_count}
              distanceCm={Math.round(config.distance_mm / 10)}
              apiOnline={apiOnline}
              connectionIssue={connectionIssue}
              voiceEnabled={voiceEnabled}
              onChangeLang={setLang}
              onToggleVoice={() => setVoiceEnabled((v) => !v)}
              onStart={() => setStep('method')}
              onRetryConnection={loadBootstrap}
              onOpenAdmin={() => setAdminOpen(true)}
            />
          </motion.div>
        )}

        {step === 'eye_scan' && (
          <motion.div key="eye_scan" className="relative h-full overflow-y-auto overscroll-contain p-5 sm:p-8">
            <Suspense fallback={<Loader2 className="mx-auto mt-20 animate-spin" />}>
              <KioskEyeScan lang={lang} onBack={() => setStep('color')} onComplete={(summary) => {
                if (!pendingColorResult || submitInFlight.current) return
                setScan(summary)
                void submitResults(pendingColorResult)
              }} />
            </Suspense>
          </motion.div>
        )}

        {step === 'method' && (
          <motion.div key="method" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskMethodView
              lang={lang}
              voiceEnabled={voiceEnabled}
              selected={testMethod}
              gestureAvailable
              onBack={resetForNextPatient}
              onSelect={(m) => {
                // Qo'l modeli (~8 MB) ism kiritilayotganda oldindan yuklanadi: mashq kutib qolmaydi
                if (m === 'rings_gesture') getSharedHandLandmarker().catch(() => undefined)
                setTestMethod(m)
                setStep('intake')
              }}
            />
          </motion.div>
        )}

        {step === 'intake' && (
          <motion.div key="intake" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskIntakeView
              lang={lang}
              onBack={() => setStep('method')}
              onSubmit={handleNameSubmit}
            />
          </motion.div>
        )}

        {step === 'prep_od' && (
          <motion.div key="prep_od" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskPrepView
              lang={lang}
              eye="OD"
              distanceCm={Math.round(config.distance_mm / 10)}
              voiceEnabled={voiceEnabled}
              showGlassesQuestion
              method={testMethod}
              initialUsesGlasses={usesGlasses}
              initialAlphabet={alphabet}
              busy={startBusy}
              error={startError}
              onBack={() => setStep('intake')}
              onExit={resetForNextPatient}
              onReady={handlePrepOdReady}
            />
          </motion.div>
        )}

        {step === 'practice' && (
          <motion.div key="practice" className="h-full" exit={{ opacity: 0 }}>
            <KioskGesturePracticeView
              lang={lang}
              voiceEnabled={voiceEnabled}
              onBack={() => setStep('prep_od')}
              onExit={resetForNextPatient}
              onDone={() => setStep('va_od')}
            />
          </motion.div>
        )}

        {step === 'va_od' && (
          <motion.div key="va_od" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskVisionTestView
              lang={lang}
              eye="OD"
              method={ringsMode ? 'rings' : 'letters'}
              response={gestureMode ? 'gesture' : 'voice'}
              alphabet={alphabet}
              stepLabel={lang === 'ru' ? 'Шаг 3 из 5 • Правый глаз' : '3-qadam / 5 • O‘ng ko‘z (OD)'}
              pxPerMm={config.px_per_mm}
              distanceMm={config.distance_mm}
              sessionId={sessionId}
              voiceEnabled={voiceEnabled}
              onBack={() => setStep('prep_od')}
              onExit={resetForNextPatient}
              onSkipAsIncomplete={handleSkipLetters}
              onComplete={handleOdComplete}
            />
          </motion.div>
        )}

        {step === 'prep_os' && (
          <motion.div key="prep_os" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskPrepView
              lang={lang}
              eye="OS"
              distanceCm={Math.round(config.distance_mm / 10)}
              voiceEnabled={voiceEnabled}
              method={testMethod}
              onBack={() => setStep('va_od')}
              onExit={resetForNextPatient}
              onReady={() => setStep('va_os')}
            />
          </motion.div>
        )}

        {step === 'va_os' && (
          <motion.div key="va_os" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskVisionTestView
              lang={lang}
              eye="OS"
              method={ringsMode ? 'rings' : 'letters'}
              response={gestureMode ? 'gesture' : 'voice'}
              alphabet={alphabet}
              stepLabel={lang === 'ru' ? 'Шаг 3 из 5 • Левый глаз' : '3-qadam / 5 • Chap ko‘z (OS)'}
              pxPerMm={config.px_per_mm}
              distanceMm={config.distance_mm}
              sessionId={sessionId}
              voiceEnabled={voiceEnabled}
              onBack={() => setStep('prep_os')}
              onExit={resetForNextPatient}
              onSkipAsIncomplete={handleSkipLetters}
              onComplete={handleOsComplete}
            />
          </motion.div>
        )}

        {step === 'color' && (
          <motion.div key="color" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskColorTestView
              lang={lang}
              voiceEnabled={voiceEnabled}
              onBack={() => setStep(letterSkipped ? 'prep_od' : 'va_os')}
              onExit={resetForNextPatient}
              onComplete={(color) => {
                setPendingColorResult(color)
                setScan(null)
                setStep('eye_scan')
              }}
            />
          </motion.div>
        )}

        {step === 'submitting' && (
          <motion.div
            key="submitting"
            className="relative z-10 flex h-full items-center justify-center px-6"
          >
            <div className="kiosk-card max-w-md rounded-3xl p-8 text-center">
              {submitError ? (
                <>
                  <h3 className="font-display text-xl font-extrabold text-[#B42318]">
                    {lang === 'ru' ? 'Ошибка сохранения' : 'Saqlashda xatolik'}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--muted)]">{submitError}</p>
                  <button
                    type="button"
                    onClick={() => pendingColorResult && submitResults(pendingColorResult)}
                    disabled={!pendingColorResult}
                    className="mt-5 min-h-[52px] rounded-2xl bg-[#008F87] px-8 text-base font-bold text-white disabled:opacity-50"
                  >
                    {lang === 'ru' ? 'Повторить отправку' : 'Qayta yuborish'}
                  </button>
                  <button
                    type="button"
                    onClick={resetForNextPatient}
                    className="mt-3 min-h-[48px] rounded-2xl border border-[var(--border)] bg-white px-6 text-sm font-bold text-[#14243A]"
                  >
                    {lang === 'ru' ? 'На главный экран' : 'Bosh ekranga qaytish'}
                  </button>
                </>
              ) : (
                <>
                  <Loader2 size={42} className="mx-auto animate-spin text-[#008F87]" />
                  <h3 className="mt-4 font-display text-xl font-extrabold text-[#14243A]">
                    {lang === 'ru'
                      ? 'Формируем результат и QR-код...'
                      : 'Natija va QR kod tayyorlanmoqda...'}
                  </h3>
                  <p className="mt-1.5 text-sm text-[var(--muted)]">
                    {lang === 'ru' ? 'Пожалуйста, подождите пару секунд' : 'Iltimos, bir necha soniya kuting'}
                  </p>
                </>
              )}
            </div>
          </motion.div>
        )}

        {step === 'result_qr' && finalResult && (
          <motion.div key="result_qr" className="h-full overflow-y-auto overscroll-contain" exit={{ opacity: 0 }}>
            <KioskResultQrView
              lang={lang}
              result={finalResult}
              scan={scan}
              letterSkipped={letterSkipped}
              ringsMode={ringsMode}
              voiceEnabled={voiceEnabled}
              onNextPatient={resetForNextPatient}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {adminOpen && (
        <KioskAdminModal
          config={config}
          onClose={() => setAdminOpen(false)}
          onUpdated={(next) => {
            setConfig(next)
            setLang(next.default_lang)
            setApiOnline(true)
          }}
        />
      )}
    </div>
  )
}
