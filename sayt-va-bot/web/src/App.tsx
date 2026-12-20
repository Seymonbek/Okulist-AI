import { AnimatePresence, LazyMotion, m, MotionConfig } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  Bell,
  ChevronDown,
  Eye,
  Home,
  LayoutGrid,
  MessageCircle,
  Moon,
  PhoneCall,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react'
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { BrandMark } from './components/BrandMark'
import { EyeCoverGuardBanner } from './components/EyeCoverGuardBanner'
import type { EyeCoverGuardStatus } from './lib/faceEyeGuard'
import { HowItWorksView } from './components/HowItWorksView'
import { LandingAndAuthView } from './components/LandingAndAuthView'
import type { IntakeSurveyResult } from './components/IntakeSurveyView'
import type { PrepStartPayload } from './components/TestPrepView'
import { translations } from './i18n/translations'
import {
  authenticateTelegram,
  createSession,
  deleteMe,
  finishSession,
  getEyeExercises,
  getHistory,
  getMeOverview,
  hasAuthToken,
  logoutSession,
  runJudgeDemoSeed,
  saveExtraResult,
  saveVAResult,
  saveSessionProgress,
  updateMe,
  updateProfile,
  type SessionStep,
} from './lib/api'
import { evaluateLocally, type EyePhotoSummary, type LocalExtras } from './lib/localEvaluator'
import { releaseCameraStream } from './lib/media'
import { screeningPlan } from './lib/testPlan'
import { demoEvaluation, demoHistory, demoProfile } from './lib/demo'
import { DESKTOP_DISTANCE_MM, detectOptimalViewingProfile } from './lib/optotype'
import { initTelegramWebApp, setTelegramBackButton, triggerHaptic } from './lib/telegram'
import { playVoiceAnnouncement, stopVoiceAnnouncement } from './lib/tts'
import type {
  ExerciseSummary,
  EyeTestResultPayload,
  HistoryItem,
  LangCode,
  LetterAlphabet,
  MeOverview,
  Profile,
  ScreeningSuite,
  SessionEvaluation,
  SessionKind,
  TestMode,
  User,
} from './types'

// Bosh sahifada kerak bo'lmagan ekranlar alohida fayllarda, kerak bo'lganda yuklanadi.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const named = <K extends string, M extends Record<K, ComponentType<any>>>(loader: () => Promise<M>, key: K) =>
  lazy(() => loader().then((m) => ({ default: m[key] })))
const AdminPortal = named(() => import('./components/AdminPortal'), 'AdminPortal')
const CalibrationView = named(() => import('./components/CalibrationView'), 'CalibrationView')
const CareAndChatView = named(() => import('./components/CareAndChatView'), 'CareAndChatView')
const ColorTestView = named(() => import('./components/ColorTestView'), 'ColorTestView')
const OrgDashboardView = named(() => import('./components/EcosystemViews'), 'OrgDashboardView')
const PartnerPortalView = named(() => import('./components/EcosystemViews'), 'PartnerPortalView')
const AmslerTestView = named(() => import('./components/ExtraTestsView'), 'AmslerTestView')
const AstigmatismTestView = named(() => import('./components/ExtraTestsView'), 'AstigmatismTestView')
const NearVisionTestView = named(() => import('./components/ExtraTestsView'), 'NearVisionTestView')
const EyeExercisesView = named(() => import('./components/EyeExercisesView'), 'EyeExercisesView')
const EyePhotoAnalysisView = named(() => import('./components/EyePhotoAnalysisView'), 'EyePhotoAnalysisView')
const ValidationView = named(() => import('./components/ValidationView'), 'ValidationView')
const HomeDashboardView = named(() => import('./components/HomeDashboardView'), 'HomeDashboardView')
const IntakeSurveyView = named(() => import('./components/IntakeSurveyView'), 'IntakeSurveyView')
const ProfileView = named(() => import('./components/ProfileView'), 'ProfileView')
const ResultsHistoryView = named(() => import('./components/ResultsHistoryView'), 'ResultsHistoryView')
const ResultsView = named(() => import('./components/ResultsView'), 'ResultsView')
const TestPrepView = named(() => import('./components/TestPrepView'), 'TestPrepView')
const TestsHubView = named(() => import('./components/TestsHubView'), 'TestsHubView')
const VisionTestView = named(() => import('./components/VisionTestView'), 'VisionTestView')

function ScreenLoading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
      <span className="sr-only">Yuklanmoqda…</span>
    </div>
  )
}

const SCREEN_TO_STEP: Partial<Record<string, SessionStep>> = {
  cover_left: 'cover_left',
  test_od: 'test_od',
  cover_right: 'cover_right',
  test_os: 'test_os',
  test_color: 'test_color',
  test_astig: 'test_astig',
  test_amsler: 'test_amsler',
  test_near: 'test_near',
  results: 'results',
}

const loadMotionFeatures = () => import('./lib/motionFeatures').then((mod) => mod.default)

type Screen =
  | 'entry'
  | 'tests'
  | 'test_prep'
  | 'intake_survey'
  | 'emergency_alert'
  | 'cover_left'
  | 'test_od'
  | 'cover_right'
  | 'test_os'
  | 'test_color'
  | 'test_astig'
  | 'test_amsler'
  | 'test_near'
  | 'results'
  | 'history'
  | 'profile'
  | 'exercises'
  | 'eye_scan'
  | 'validation'
  | 'ai_chat'
  | 'care_chat'
  | 'settings'
  | 'manual_calibration'
  | 'partner_portal'
  | 'org_dashboard'

const FLOW_PROGRESS: Partial<Record<Screen, number>> = {
  test_prep: 10,
  intake_survey: 15,
  cover_left: 30,
  test_od: 48,
  cover_right: 60,
  test_os: 75,
  test_color: 86,
  test_astig: 91,
  test_amsler: 95,
  test_near: 98,
  results: 100,
}

export function App() {
  const [lang, setLang] = useState<LangCode>('uz-latn')
  const [pathname, setPathname] = useState<string>(() => {
    if (typeof window === 'undefined') return '/'
    const p = window.location.pathname
    if (p === '/app' || p === '/app/') return '/skrining'
    return p
  })
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }
    return 'light'
  })
  const [largeFont, setLargeFont] = useState(false)
  const [voiceTrainConsent, setVoiceTrainConsent] = useState(false)
  const [screen, setScreen] = useState<Screen>('entry')

  const [testMode, setTestMode] = useState<TestMode>('letters')
  const [gestureInput, setGestureInput] = useState(false)
  /** «To'liq test»: harf → rang → ko'z tahlili → umumiy natija */
  const [fullFlow, setFullFlow] = useState(false)
  const [alphabet, setAlphabet] = useState<LetterAlphabet>('sivtsev')
  const [allowCloudVoice, setAllowCloudVoice] = useState(false)
  const [sessionKind, setSessionKind] = useState<SessionKind>('combined')
  const [suite, setSuite] = useState<ScreeningSuite>('quick')
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [initData, setInitData] = useState('')
  const [isOffline, setIsOffline] = useState(false)
  const [authReady, setAuthReady] = useState(false)

  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [meOverview, setMeOverview] = useState<MeOverview | null>(null)
  const [exerciseSummary, setExerciseSummary] = useState<ExerciseSummary | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState<string>('')
  const [intakeData, setIntakeData] = useState<Pick<IntakeSurveyResult, 'fullName' | 'birthYear'> | null>(null)

  const [deviceKind, setDeviceKind] = useState<'mobile' | 'tablet' | 'desktop'>('desktop')
  // Maqsad masofa: kompyuter 65 sm (60–70), telefon 60 sm, planshet 70 sm
  const targetDistanceCm = deviceKind === 'mobile' ? 60 : deviceKind === 'tablet' ? 70 : 65
  const [pxPerMm, setPxPerMm] = useState<number>(3.78)
  const [distanceMm, setDistanceMm] = useState<number>(DESKTOP_DISTANCE_MM)
  const [manualCalibrated, setManualCalibrated] = useState(false)
  const [eyeGuardStatus, setEyeGuardStatus] = useState<EyeCoverGuardStatus>('initializing')
  const [eyeGuardInitTimedOut, setEyeGuardInitTimedOut] = useState(false)
  // Kamera ishlasa-yu, ko'zni aniqlay olmasa (yorug'lik, masofa) — foydalanuvchi qotib qolmasin
  const [eyeGuardStuck, setEyeGuardStuck] = useState(false)

  const [sessionId, setSessionId] = useState<string | null>(null)
  const [odResult, setOdResult] = useState<EyeTestResultPayload | null>(null)
  const [osResult, setOsResult] = useState<EyeTestResultPayload | null>(null)
  // Server bo'lmaganda (demo / oflayn) qo'shimcha testlar natijasi shu yerda saqlanadi —
  // aks holda rang testi va boshqalar yakuniy bahoga qo'shilmay qolardi.
  const extrasRef = useRef<LocalExtras>({})

  // Kamera oqimi test ekranlari orasida bitta (qurilmadagi kabi): ko'z yopish ekrani va
  // test o'rtasida qayta ochilmaydi. Testdan chiqilganda yopiladi.
  useEffect(() => {
    const cameraScreens = ['cover_left', 'test_od', 'cover_right', 'test_os', 'validation']
    if (!cameraScreens.includes(screen)) releaseCameraStream()
  }, [screen])

  const [evaluation, setEvaluation] = useState<SessionEvaluation | null>(null)
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [busy, setBusy] = useState(false)

  const t = translations[lang]
  const isDemo = pathname === '/demo'

  useEffect(() => {
    if (!authReady || isOffline || !selectedProfileId) return
    getHistory(selectedProfileId).then(setHistoryItems).catch(() => setHistoryItems([]))
  }, [authReady, isOffline, selectedProfileId])

  const refreshUserOverview = useCallback(async (profId?: string) => {
    try {
      // Profil ID oldindan ma'lum bo'lsa, ikkala so'rov parallel ketadi (server uzoqda: har so'rov ~1 s).
      const exercisesEarly = profId ? getEyeExercises(profId).catch(() => null) : null
      const ov = await getMeOverview()
      setMeOverview(ov)
      setCurrentUser(ov.user)
      setProfiles(ov.profiles)
      if (exercisesEarly) {
        const ex = await exercisesEarly
        if (ex) setExerciseSummary(ex)
      } else if (ov.profiles[0]?.id) {
        // Ekranni kuttirmaymiz: mashqlar statistikasi fonda keladi
        getEyeExercises(ov.profiles[0].id).then(setExerciseSummary).catch(() => undefined)
      }
    } catch {
      // ignore offline
    }
  }, [])

  useEffect(() => {
    const tg = initTelegramWebApp()
    setInitData(tg.initData)
    setTheme(tg.colorScheme)

    const autoView = detectOptimalViewingProfile()
    setDeviceKind(autoView.deviceKind)
    setPxPerMm(autoView.pxPerMm)
    setDistanceMm(autoView.distanceMm)

    const bootAuth = async () => {
      try {
        if (window.location.pathname === '/demo' && (hasAuthToken() || tg.initData.trim())) {
          window.history.replaceState({}, '', '/skrining')
          setPathname('/skrining')
        }
        // Inside Telegram WebApp, always authenticate via signed initData.
        // Outside Telegram, restore a valid JWT or let the visitor choose login/registration.
        if (!tg.initData.trim()) {
          if (window.location.pathname === '/demo' && !hasAuthToken()) {
            const profile = demoProfile()
            setProfiles([profile])
            setSelectedProfileId(profile.id)
            setHistoryItems(demoHistory('uz-latn'))
            setIsOffline(true)
            return
          }
          if (!hasAuthToken()) {
            setCurrentUser(null)
            setIsOffline(false)
            return
          }
          try {
            const ov = await getMeOverview()
            setCurrentUser(ov.user)
            setMeOverview(ov)
            setLang((ov.user.lang as LangCode) || 'uz-latn')
            setLargeFont(ov.user.large_font)
            setVoiceTrainConsent(ov.user.voice_train_consent)
            setProfiles(ov.profiles)
            const defId = ov.profiles[0]?.id ?? ''
            setSelectedProfileId(defId)
            if (defId) {
              // Bosh sahifa mashqlar statistikasini kutmasdan ochiladi
              getEyeExercises(defId).then(setExerciseSummary).catch(() => undefined)
            }
            setIsOffline(false)
            return
          } catch {
            setCurrentUser(null)
            setIsOffline(false)
            return
          }
        }
        const res = await authenticateTelegram(tg.initData, 'uz-latn')
        setCurrentUser(res.user)
        setLang((res.user.lang as LangCode) || 'uz-latn')
        setLargeFont(res.user.large_font)
        setVoiceTrainConsent(res.user.voice_train_consent)
        setSelectedProfileId(res.default_profile_id)
        await refreshUserOverview(res.default_profile_id)
        setIsOffline(false)
      } catch {
        setIsOffline(true)
        const fallbackProfile: Profile = {
          id: 'local-profile',
          display_name: '',
          birth_year: null,
          uses_glasses: false,
          created_at: new Date().toISOString(),
        }
        setProfiles([fallbackProfile])
        setSelectedProfileId(fallbackProfile.id)
      } finally {
        setAuthReady(true)
      }
    }

    bootAuth()
  }, [refreshUserOverview])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.location.pathname === '/app' || window.location.pathname === '/app/') {
      window.history.replaceState({}, '', `/skrining${window.location.search}${window.location.hash}`)
      setPathname('/skrining')
    } else if (window.location.pathname.startsWith('/qanday-ishlaydi')) {
      window.history.replaceState({}, '', `/${window.location.search}${window.location.hash}`)
      setPathname('/')
    }
    const onPop = () => {
      if (window.location.pathname === '/demo' && !hasAuthToken()) {
        const profile = demoProfile()
        setCurrentUser(null)
        setProfiles([profile])
        setSelectedProfileId(profile.id)
        setHistoryItems(demoHistory('uz-latn'))
        setIsOffline(true)
        setScreen('entry')
      }
      setPathname(window.location.pathname)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Har bir sahifa/ekran uchun brauzer sarlavhasi (tab, tarix, ulashish).
  useEffect(() => {
    const ru = lang === 'ru'
    const landing = ru ? 'Окулист AI — как работает проверка зрения' : 'Okulist AI — Ko‘z tekshiruvi qanday ishlaydi?'
    if (pathname === '/' || pathname === '/index.html' || pathname.startsWith('/qanday-ishlaydi')) {
      if (!currentUser) {
        document.title = landing
        return
      }
    }
    const byPath = pathname.startsWith('/royxatdan-otish')
      ? ru ? 'Регистрация' : 'Ro‘yxatdan o‘tish'
      : pathname.startsWith('/kirish')
        ? ru ? 'Вход' : 'Kirish'
        : pathname.startsWith('/admin')
          ? ru ? 'Панель администратора' : 'Admin paneli'
          : null
    const screenTitles: Partial<Record<Screen, [string, string]>> = {
      entry: ['Bosh sahifa', 'Главная'],
      tests: ['Testlar', 'Тесты'],
      test_prep: ['Testga tayyorgarlik', 'Подготовка к тесту'],
      test_od: ['Ko‘rish testi — o‘ng ko‘z', 'Тест зрения — правый глаз'],
      test_os: ['Ko‘rish testi — chap ko‘z', 'Тест зрения — левый глаз'],
      test_color: ['Rang testi', 'Цветовой тест'],
      results: ['Natija', 'Результат'],
      history: ['Natijalar tarixi', 'История результатов'],
      profile: ['Profil', 'Профиль'],
      exercises: ['Ko‘zga dam', 'Отдых для глаз'],
      eye_scan: ['Ko‘z tahlili', 'Анализ глаз'],
      validation: ['Aniqlikni o‘lchash', 'Измерение точности'],
      ai_chat: ['AI yordamchi', 'AI-помощник'],
      care_chat: ['Tekshiruvchi bilan aloqa', 'Связь с врачом'],
      settings: ['Sozlamalar', 'Настройки'],
    }
    const pair = screenTitles[screen]
    const page = byPath ?? (pair ? pair[ru ? 1 : 0] : null) ?? (ru ? 'Скрининг зрения' : 'Ko‘rish skriningi')
    document.title = `${page} — Okulist AI`
  }, [currentUser, lang, pathname, screen])

  const navigatePath = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    setPathname(nextPath)
  }, [])

  const enterDemo = () => {
    const profile = demoProfile()
    setCurrentUser(null)
    setMeOverview(null)
    setProfiles([profile])
    setSelectedProfileId(profile.id)
    setHistoryItems(demoHistory(lang))
    setEvaluation(null)
    setSessionId(null)
    setScreen('entry')
    setIsOffline(true)
    navigatePath('/demo')
  }

  const exitDemo = () => {
    setProfiles([])
    setSelectedProfileId('')
    setHistoryItems([])
    setEvaluation(null)
    setSessionId(null)
    setScreen('entry')
    setIsOffline(false)
    navigatePath('/')
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-large-font', String(largeFont))
  }, [largeFont])

  // Voice announcements for prep screens (cover_left & cover_right)
  useEffect(() => {
    if (screen === 'cover_left' || screen === 'cover_right') {
      setEyeGuardStatus('initializing')
      setEyeGuardInitTimedOut(false)
      setEyeGuardStuck(false)
      const bypassTimer = window.setTimeout(() => setEyeGuardInitTimedOut(true), 8000)
      const stuckTimer = window.setTimeout(() => setEyeGuardStuck(true), 15000)
      if (screen === 'cover_left' && voiceEnabled) {
        const key = deviceKind === 'desktop' ? 'prep_desktop' : 'prep_mobile'
        playVoiceAnnouncement(key, lang, t.coverLeftBody, false)
        return () => {
          window.clearTimeout(bypassTimer)
          window.clearTimeout(stuckTimer)
          stopVoiceAnnouncement()
        }
      }
      if (screen === 'cover_right' && voiceEnabled) {
        playVoiceAnnouncement('cover_right', lang, t.coverRightBody, false)
        return () => {
          window.clearTimeout(bypassTimer)
          window.clearTimeout(stuckTimer)
          stopVoiceAnnouncement()
        }
      }
      return () => {
        window.clearTimeout(bypassTimer)
        window.clearTimeout(stuckTimer)
      }
    }
    return undefined
  }, [deviceKind, lang, screen, t.coverLeftBody, t.coverRightBody, voiceEnabled])

  // Qaysi bosqichga yetilganini serverga yozamiz: tugallanmagan testlarda chiqib ketish nuqtasi ko'rinadi
  useEffect(() => {
    const step = SCREEN_TO_STEP[screen]
    if (sessionId && step && !isOffline) saveSessionProgress(sessionId, step)
  }, [isOffline, screen, sessionId])

  const handleLangChange = (next: LangCode) => {
    setLang(next)
    if (!isOffline) updateMe({ lang: next }).catch(() => undefined)
  }

  const handleLargeFontToggle = () => {
    const next = !largeFont
    setLargeFont(next)
    if (!isOffline) updateMe({ large_font: next }).catch(() => undefined)
  }

  const handleVoiceTrainToggle = () => {
    const next = !voiceTrainConsent
    setVoiceTrainConsent(next)
    if (!isOffline) updateMe({ voice_train_consent: next }).catch(() => undefined)
  }

  const beginScreening = async (data: IntakeSurveyResult | PrepStartPayload) => {
    setAllowCloudVoice('allowCloudVoice' in data && data.allowCloudVoice === true && !isDemo && !isOffline)
    const fullSurvey = 'screenHours' in data ? data : null
    if ('alphabet' in data && data.alphabet) {
      setAlphabet(data.alphabet)
    }
    // Tayyorgarlikda tanlangan usul (qurilmadagi kabi): harf / halqa ovoz bilan / halqa qo'l bilan
    const method = 'method' in data ? data.method : undefined
    // Usul birinchi bosqichni belgilaydi (harf / halqa ovoz / halqa qo'l); To'liq testda tur saqlanadi
    const plan = method ? screeningPlan(sessionKind, method) : null
    const kind: SessionKind = plan ? plan.kind : sessionKind
    if (plan) {
      setSessionKind(plan.kind)
      setTestMode(plan.testMode)
      setGestureInput(plan.gestureInput)
    }
    const birthYear = fullSurvey?.birthYear ??
      profiles.find((profile) => profile.id === selectedProfileId)?.birth_year ?? null
    setIntakeData({ fullName: data.fullName, birthYear })
    triggerHaptic('light')

    if (data.urgentSymptoms) {
      triggerHaptic('warning')
      setScreen('emergency_alert')
      return
    }

    const autoView = detectOptimalViewingProfile()
    const usePxPerMm = manualCalibrated ? pxPerMm : autoView.pxPerMm
    const useDistanceMm = autoView.deviceKind === 'mobile'
      ? 600
      : manualCalibrated ? distanceMm : autoView.distanceMm
    setDeviceKind(autoView.deviceKind)
    setPxPerMm(usePxPerMm)
    setDistanceMm(useDistanceMm)
    setOdResult(null)
    setOsResult(null)
    extrasRef.current = {}
    setEvaluation(null)
    setSaveError(null)

    if (!isOffline && selectedProfileId) {
      try {
        await updateMe({ consent_accepted: true })
        await updateProfile(selectedProfileId, {
          display_name: data.fullName,
          birth_year: birthYear ?? undefined,
          uses_glasses: data.usesGlasses,
        })
        const sess = await createSession({
          profile_id: selectedProfileId,
          org_id: activeOrgId,
          session_kind: kind,
          calibration_method: manualCalibrated ? 'card_manual' : 'estimated',
          distance_mm: useDistanceMm,
          px_per_mm: usePxPerMm,
          input_mode: kind === 'color' || method === 'rings_gesture' ? 'buttons' : 'voice',
        })
        setSessionId(sess.id)
        if (fullSurvey) {
          await saveExtraResult(sess.id, 'survey', {
            full_name: data.fullName,
            screen_hours: fullSurvey.screenHours,
            dry_eyes: fullSurvey.dryEyes,
            blurry_vision: fullSurvey.blurryVision,
            family_history: fullSurvey.familyHistory,
            uses_glasses: data.usesGlasses,
          })
        }
      } catch (err) {
        setSessionId(null)
        setSaveError(
          err instanceof Error
            ? `Seansni serverga saqlashda xatolik: ${err.message}`
            : 'Seansni serverga saqlab bo‘lmadi.',
        )
      }
    } else {
      setSessionId(null)
    }

    if (sessionKind === 'color') {
      setScreen('test_color')
    } else {
      setScreen('cover_left')
    }
  }

  const handleIntakeSubmit = (data: IntakeSurveyResult) => beginScreening(data)
  const handlePrepStart = (data: PrepStartPayload) => beginScreening(data)

  const finalizeAll = async (finalOs: EyeTestResultPayload | null = osResult) => {
    setBusy(true)
    const ageYears =
      intakeData?.birthYear != null
        ? new Date().getFullYear() - intakeData.birthYear
        : null

    if (sessionId && !isOffline) {
      try {
        const evalOut = await finishSession(sessionId, [])
        setEvaluation(evalOut)
        await refreshUserOverview(selectedProfileId)
        setBusy(false)
        setScreen('results')
        return
      } catch (err) {
        setSaveError(
          err instanceof Error
            ? `Natijani yakunlashda xatolik: ${err.message}`
            : 'Natijani saqlashda xatolik yuz berdi.',
        )
      }
    }
    setEvaluation(evaluateLocally(lang, odResult, finalOs, ageYears, extrasRef.current))
    setBusy(false)
    setScreen('results')
  }

  const handleODComplete = (res: EyeTestResultPayload) => {
    setOdResult(res)
    if (sessionId && !isOffline) {
      saveVAResult(sessionId, res).catch((err) => {
        setSaveError(err instanceof Error ? err.message : "O'ng ko'z natijasini saqlashda xatolik")
      })
    }
    setScreen('cover_right')
  }

  const handleOSComplete = async (res: EyeTestResultPayload) => {
    setOsResult(res)
    if (sessionId && !isOffline) {
      try {
        await saveVAResult(sessionId, res)
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Chap ko'z natijasini saqlashda xatolik")
      }
    }
    if (sessionKind === 'letters' || sessionKind === 'e_chart') {
      await finalizeAll(res)
    } else {
      setScreen('test_color')
    }
  }

  const handleColorComplete = async (res: {
    total: number
    errors: number
    controlPassed: boolean
    protanDeutanErrors: number
    tritanErrors: number
  }) => {
    extrasRef.current.color = res
    if (sessionId && !isOffline) {
      try {
        await saveExtraResult(sessionId, 'color', res, {
          errors: res.errors,
          protanDeutanErrors: res.protanDeutanErrors,
          tritanErrors: res.tritanErrors,
        })
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Rang testi natijasini saqlashda xatolik')
      }
    }
    if (suite === 'full' || sessionKind === 'full') {
      setScreen('test_astig')
    } else if (fullFlow) {
      // To'liq test: rangdan keyin ko'z tahlili, so'ng umumiy natija
      setScreen('eye_scan')
    } else {
      await finalizeAll()
    }
  }

  /** To'liq testning oxirgi bosqichi: ko'z tahlili natijasi sessiyaga qo'shilib, umumiy xulosa chiqadi */
  const handleEyeScanDone = async (summary: EyePhotoSummary | null) => {
    if (summary) {
      extrasRef.current.eyePhoto = summary
      if (sessionId && !isOffline) {
        await saveExtraResult(sessionId, 'eye_photo', { ...summary }).catch(() => undefined)
      }
    }
    setFullFlow(false)
    await finalizeAll()
  }

  const handleJudgeDemo = async () => {
    if (isDemo) {
      setEvaluation(demoEvaluation(lang))
      setScreen('results')
      return
    }
    if (isOffline) return
    setBusy(true)
    try {
      const demo = await runJudgeDemoSeed()
      setSessionId(demo.session_id)
      setEvaluation(demo.evaluation)
      setScreen('results')
    } finally {
      setBusy(false)
    }
  }

  const openHistory = async () => {
    if (!isOffline && selectedProfileId) {
      try {
        setHistoryItems(await getHistory(selectedProfileId))
      } catch {
        setHistoryItems([])
      }
    }
    setScreen('history')
  }

  const handleDeleteAllData = async () => {
    if (!window.confirm(t.deleteDataConfirm)) return
    if (!isOffline) {
      await deleteMe().catch(() => undefined)
      await authenticateTelegram(initData, lang)
        .then(async (res) => {
          setCurrentUser(res.user)
          setSelectedProfileId(res.default_profile_id)
          await refreshUserOverview(res.default_profile_id)
        })
        .catch(() => undefined)
    }
    setHistoryItems([])
    setEvaluation(null)
    setExerciseSummary(null)
    setIntakeData(null)
    window.alert(t.deleteDataDone)
    setScreen('entry')
  }

  const progress = FLOW_PROGRESS[screen]
  const rawDisplayName =
    intakeData?.fullName || profiles.find((p) => p.id === selectedProfileId)?.display_name || ''
  const activeDisplayName =
    rawDisplayName === 'Foydalanuvchi' || rawDisplayName === 'Пользователь' ? '' : rawDisplayName

  const startPatientTest = (kind: SessionKind) => {
    setActiveOrgId(null)
    setSessionKind(kind)
    setTestMode(kind === 'e_chart' ? 'e_chart' : 'letters')
    setGestureInput(false)
    setFullFlow(false)
    setSuite(kind === 'full' ? 'full' : 'quick')
    setScreen('test_prep')
  }

  const navigateTo = (target: Screen) => {
    stopVoiceAnnouncement()
    // Menyu orqali o'tilsa «To'liq test» ketma-ketligi tugaydi (ko'z tahlili alohida ochiladi)
    setFullFlow(false)
    if (target === 'history') {
      openHistory()
      return
    }
    if (target === 'entry') {
      setActiveOrgId(null)
    }
    setScreen(target)
  }

  const patientNav = [
    { id: 'entry' as const, label: lang === 'ru' ? 'Главная' : 'Bosh sahifa', icon: Home },
    { id: 'tests' as const, label: lang === 'ru' ? 'Тесты' : 'Testlar', icon: LayoutGrid },
    { id: 'history' as const, label: lang === 'ru' ? 'Результаты' : 'Natijalar', icon: BarChart2 },
    { id: 'ai_chat' as const, label: lang === 'ru' ? 'Чат' : 'Chat', icon: MessageCircle },
    { id: 'profile' as const, label: lang === 'ru' ? 'Профиль' : 'Profil', icon: UserIcon },
  ]
  const showPatientNav = [
    'entry', 'tests', 'history', 'ai_chat', 'care_chat', 'profile', 'exercises', 'eye_scan', 'validation',
  ].includes(screen)
  const isImmersiveFlow = [
    'test_prep', 'intake_survey', 'emergency_alert', 'cover_left', 'test_od',
    'cover_right', 'test_os', 'test_color', 'test_astig',
    'test_amsler', 'test_near', 'results',
  ].includes(screen)

  // Telegram sarlavhasidagi "Orqaga": bo'limlardan bosh sahifaga, ichki sahifalardan Testlar'ga.
  // Test davomida ko'rsatilmaydi — tasodifan bosilsa test yo'qolmasin.
  const telegramBackTarget: Screen | null =
    screen === 'eye_scan' || screen === 'validation'
      ? 'tests'
      : ['tests', 'history', 'ai_chat', 'care_chat', 'profile', 'exercises', 'settings'].includes(screen)
        ? 'entry'
        : null
  const navigateToRef = useRef<(t: Screen) => void>(() => undefined)
  navigateToRef.current = navigateTo
  useEffect(() => {
    if (!telegramBackTarget) return setTelegramBackButton(null)
    return setTelegramBackButton(() => navigateToRef.current(telegramBackTarget))
  }, [telegramBackTarget])

  const isNavItemActive = (id: (typeof patientNav)[number]['id']) => {
    if (screen === id) return true
    if (id === 'ai_chat' && screen === 'care_chat') return true
    if (id === 'history' && screen === 'results') return true
    if (id === 'tests' && (screen === 'eye_scan' || screen === 'validation')) return true
    if (
      id === 'tests' &&
      [
        'test_prep',
        'intake_survey',
        'cover_left',
        'test_od',
        'cover_right',
        'test_os',
        'test_color',
        'test_astig',
        'test_amsler',
        'test_near',
      ].includes(screen)
    ) {
      return true
    }
    return false
  }

  const renderDesktopSidebar = () => (
    <aside className="hidden w-68 shrink-0 flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)]/90 px-5 py-6 backdrop-blur-md lg:sticky lg:top-0 lg:flex lg:h-screen">
      <div className="flex flex-col">
        <button
          type="button"
          onClick={() => navigateTo('entry')}
          className="mb-7 flex items-center gap-3 px-2 text-left"
        >
          <BrandMark className="h-10 w-10 shrink-0 shadow-xs" />
          <div>
            <span className="font-display block text-xl font-extrabold leading-none tracking-tight text-[var(--primary)]">
              {t.appTitle}
            </span>
            <span className="mt-1 block text-[11px] font-semibold text-[var(--muted)]">
              {lang === 'ru' ? 'Скрининг зрения' : 'Ko‘rish skriningi'}
            </span>
          </div>
        </button>

        <nav className="flex flex-col gap-1.5" aria-label="Main navigation">
          {patientNav.map((item) => {
            const Icon = item.icon
            const active = isNavItemActive(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`relative flex min-h-[48px] items-center gap-3.5 rounded-xl px-4 text-left text-[15px] transition-colors ${
                  active
                    ? 'font-bold text-[var(--primary)]'
                    : 'font-medium text-[var(--text)]/80 hover:bg-[var(--bg)]/80'
                }`}
              >
                {active && (
                  <m.span
                    layoutId="desktop-nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[var(--mint-soft)]"
                  />
                )}
                <Icon className={`relative z-10 h-[18px] w-[18px] shrink-0 ${active ? 'text-[var(--primary)]' : 'text-[var(--muted)]'}`} />
                <span className="relative z-10 flex-1 truncate">{item.label}</span>
                {item.id === 'profile' && currentUser?.telegram_linked && (
                  <span className="relative z-10 h-2 w-2 rounded-full bg-emerald-500" title="Bot synced" />
                )}
              </button>
            )
          })}
        </nav>

        <div className="mt-6 border-t border-[var(--border)] pt-4">
          <p className="mb-2 px-4 text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted)]">
            {lang === 'ru' ? 'Дополнительно' : "Qo'shimcha"}
          </p>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => navigateTo('exercises')}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-4 text-left text-[13.5px] font-semibold transition-colors ${
                screen === 'exercises' ? 'bg-[var(--mint-soft)] text-[var(--primary)]' : 'text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{lang === 'ru' ? 'Отдых для глаз' : "Ko'zga dam"}</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-4 text-left text-[13.5px] font-semibold transition-colors ${
                screen === 'settings' ? 'bg-[var(--mint-soft)] text-[var(--primary)]' : 'text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>{t.settingsBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sidebar Bottom Footer: Lang & Dark Mode */}
      <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
        <div className="glass-sub flex rounded-xl p-0.5 text-xs font-semibold">
          {(
            [
              ['uz-latn', 'UZ'],
              ['uz-cyrl', 'ЎЗ'],
              ['ru', 'RU'],
            ] as const
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => handleLangChange(code)}
              className={`min-h-[32px] flex-1 rounded-lg transition-colors duration-150 ${
                lang === code
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          className="glass-sub flex min-h-[36px] items-center justify-between rounded-xl px-3 text-xs font-semibold"
        >
          <span>{theme === 'dark' ? (lang === 'ru' ? 'Тёмная тема' : 'Tungi rejim') : (lang === 'ru' ? 'Светлая тема' : 'Kunduzgi rejim')}</span>
          {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  )

  return (
    <LazyMotion features={loadMotionFeatures}>
    <MotionConfig reducedMotion="user">
    <div className={`relative flex min-h-[100dvh] w-full flex-col lg:flex-row ${showPatientNav && currentUser?.role !== 'platform_admin' ? 'pb-[calc(82px+var(--safe-bottom))] lg:pb-0' : ''}`}>
      {/* Rich Animated Optical Backdrop (softened during active optotype/color screening) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-500 ${
          ['test_od', 'test_os', 'test_color'].includes(screen) ? 'opacity-15' : 'opacity-100'
        }`}
      >
        <div className="ambient-dot-grid absolute inset-0" />
        <div
          className="ambient-orb-a absolute -top-36 -left-28 h-[560px] w-[560px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(20, 184, 166, 0.34) 0%, rgba(231, 245, 240, 0) 70%)',
          }}
        />
        <div
          className="ambient-orb-b absolute top-1/5 -right-32 h-[640px] w-[640px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(14, 165, 233, 0.24) 0%, rgba(231, 245, 240, 0) 70%)',
          }}
        />
        <div
          className="ambient-orb-a absolute -bottom-40 left-1/4 h-[520px] w-[520px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(245, 158, 11, 0.20) 0%, rgba(254, 245, 230, 0) 70%)',
          }}
        />
        <svg
          viewBox="0 0 540 540"
          className="ambient-spin-slow absolute -top-28 -right-28 hidden h-[540px] w-[540px] text-[var(--primary)] opacity-[0.11] lg:block"
        >
          <circle cx="270" cy="270" r="248" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="8 14" />
          <circle cx="270" cy="270" r="190" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 9" />
          <circle cx="270" cy="270" r="132" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <svg
          viewBox="0 0 380 380"
          className="ambient-spin-reverse absolute -bottom-24 left-52 hidden h-[380px] w-[380px] text-[var(--accent-sky)] opacity-[0.09] lg:block"
        >
          <circle cx="190" cy="190" r="170" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="10 12" />
          <circle cx="190" cy="190" r="118" fill="none" stroke="currentColor" strokeWidth="1" />
        </svg>
      </div>
      {authReady && currentUser?.role === 'platform_admin' ? (
        <Suspense fallback={<ScreenLoading />}>
        <AdminPortal
          user={currentUser}
          profileId={selectedProfileId}
          lang={lang}
          onLogout={() => {
            logoutSession()
            setCurrentUser(null)
            setMeOverview(null)
            setProfiles([])
            setSelectedProfileId('')
            setHistoryItems([])
            setIsOffline(false)
            setScreen('entry')
            navigatePath('/')
          }}
        />
        </Suspense>
      ) : !initData.trim() && (pathname === '/' || pathname === '/index.html' || pathname.startsWith('/qanday-ishlaydi')) ? (
        <HowItWorksView
          isRu={lang === 'ru'}
          isAuthenticated={Boolean(currentUser)}
          showHeader={true}
          onHome={() => {
            navigatePath('/')
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          onLogin={() => navigatePath('/kirish')}
          onRegister={() => navigatePath(currentUser ? '/skrining' : '/royxatdan-otish')}
          onDemo={enterDemo}
        />
      ) : authReady && !initData.trim() && !currentUser && !isDemo ? (
        <LandingAndAuthView
          key={pathname.startsWith('/royxatdan-otish') ? 'register' : 'login'}
          lang={lang}
          theme={theme}
          initialScreen={pathname.startsWith('/royxatdan-otish') ? 'register' : 'login'}
          onBackToLanding={() => navigatePath('/')}
          onChangeLang={setLang}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onAuthenticated={async ({ user, default_profile_id }) => {
            setIsOffline(false)
            setCurrentUser(user)
            setSelectedProfileId(default_profile_id)
            setLang((user.lang as LangCode) || lang)
            setLargeFont(user.large_font)
            await refreshUserOverview(default_profile_id)
            setScreen('entry')
            if (user.role === 'platform_admin') navigatePath('/admin')
          }}
        />
      ) : (
      <>
      {/* Mobile Minimal Header (< lg) matching Handoff Images 1 & 2 */}
      {isImmersiveFlow ? (
        <header className="flex items-center justify-between px-4 pt-3 pb-1 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={lang === 'ru' ? 'Назад' : 'Orqaga'}
              onClick={() => navigateTo('tests')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--mint-soft)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('entry')}
              className="flex items-center gap-2 text-left"
            >
              <BrandMark className="h-8 w-8 shrink-0" />
              <span className="font-display text-base font-extrabold tracking-tight text-[var(--primary)]">
                {t.appTitle}
              </span>
            </button>
          </div>
          <button
            type="button"
            aria-label={lang === 'ru' ? 'Профиль' : 'Profil'}
            onClick={() => navigateTo('profile')}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--mint-soft)]"
          >
            <UserIcon className="h-5 w-5" />
          </button>
        </header>
      ) : screen === 'entry' ? (
        <header className="flex items-center justify-between px-4 pt-3 pb-1 lg:hidden">
          <button
            type="button"
            onClick={() => navigateTo('entry')}
            className="flex items-center gap-2.5 text-left"
          >
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-lg font-extrabold tracking-tight text-[var(--primary)]">
              {t.appTitle}
            </span>
          </button>

          <button
            type="button"
            aria-label={lang === 'ru' ? 'Результаты и уведомления' : 'Bildirishnomalar va natijalar'}
            onClick={() => navigateTo('history')}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--mint-soft)]"
          >
            <Bell className="h-5 w-5" />
            {historyItems.length > 0 && (
              <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-red-500" />
            )}
          </button>
        </header>
      ) : null}

      {/* Desktop Persistent Full-Height Left Sidebar (lg+) */}
      {renderDesktopSidebar()}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Consistent Desktop Top Header Bar across ALL screens */}
        <header className="hidden h-[68px] shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/80 px-10 backdrop-blur-md lg:sticky lg:top-0 lg:z-20 lg:flex">
          <div className="flex items-center gap-3">
            {isImmersiveFlow ? (
              <button
                type="button"
                onClick={() => navigateTo('tests')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--text)] hover:bg-[var(--mint-soft)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {lang === 'ru' ? 'К тестам' : 'Testlarga qaytish'}
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/75 px-3.5 py-1.5 text-xs font-semibold text-[var(--muted)]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>
                  {screen === 'entry'
                    ? lang === 'ru' ? 'Главная · Скрининг зрения' : 'Bosh sahifa · Shaxsiy ko‘rish nazorati'
                    : screen === 'tests'
                      ? lang === 'ru' ? 'Тесты · Голосовой и цветовой' : 'Testlar · Ovozli va rang skriningi'
                      : screen === 'history'
                        ? lang === 'ru' ? 'Результаты · История и PDF' : 'Natijalar · Tarix va PDF'
                        : screen === 'ai_chat' || screen === 'care_chat'
                          ? lang === 'ru' ? 'Чат · ИИ-помощник и проверяющий' : 'Chat · AI va Tekshiruvchi aloqasi'
                          : screen === 'exercises'
                            ? lang === 'ru' ? 'Отдых для глаз · 20-20-20' : 'Ko‘zga dam · 20-20-20'
                            : screen === 'eye_scan'
                              ? lang === 'ru' ? 'Анализ глаз · по фото' : 'Ko‘z tahlili · rasm orqali'
                            : screen === 'settings'
                              ? lang === 'ru' ? 'Настройки приложения' : 'Ilova sozlamalari'
                              : lang === 'ru' ? 'Личный профиль' : 'Shaxsiy profil'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={lang === 'ru' ? 'Результаты' : 'Natijalar'}
              onClick={() => navigateTo('history')}
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--mint-soft)]"
            >
              <Bell className="h-4.5 w-4.5" />
              {historyItems.length > 0 && (
                <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </button>
            <span className="h-5 w-px bg-[var(--border)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className="inline-flex items-center gap-2 rounded-full py-1 pr-2.5 pl-1 text-xs font-bold hover:bg-[var(--mint-soft)]/60"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--primary)]">
                <UserIcon className="h-4 w-4" />
              </span>
              <span>{activeDisplayName || (lang === 'ru' ? 'Профиль' : 'Profil')}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" />
            </button>
          </div>
        </header>

        {/* Unified Workspace Container (generous, balanced sizing across mobile to desktop) */}
        <div className="flex w-full max-w-[1480px] flex-1 flex-col px-4 py-4 sm:px-7 sm:py-6 lg:px-10 lg:py-8">

      {isDemo && (
        <div role="note" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/20 bg-[var(--mint-soft)] px-4 py-3 text-sm text-[var(--text)]">
          <span><strong>{lang === 'ru' ? 'Демо режим' : 'Demo rejimi'}</strong> · {lang === 'ru' ? 'Пример данных. Результаты не сохраняются.' : 'Namunaviy ma’lumotlar. Natijalar saqlanmaydi.'}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleJudgeDemo} className="rounded-xl bg-[var(--primary)] px-3 py-1.5 font-semibold text-white hover:opacity-90">
              {lang === 'ru' ? 'Пример результата' : 'Namunaviy natija'}
            </button>
            <button type="button" onClick={exitDemo} className="rounded-xl border border-[var(--primary)]/25 bg-[var(--surface)] px-3 py-1.5 font-semibold text-[var(--primary)] hover:bg-white">
              {lang === 'ru' ? 'Выйти из демо' : 'Demodan chiqish'}
            </button>
          </div>
        </div>
      )}

      {/* Progress bar during screening */}
      {progress !== undefined && !isImmersiveFlow && (
        <div className="glass-sub mb-4 h-2 w-full overflow-hidden rounded-full p-0.5">
          <div
            className="glass-cta h-full rounded-full transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Explicit Save/Server Error Banner (Faza 0: never hide failures silently) */}
      {saveError && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--bad)]/40 bg-[var(--bad)]/12 px-4 py-3 text-xs font-semibold text-[var(--bad)]">
          <span>{saveError}</span>
          <button type="button" onClick={() => setSaveError(null)} className="underline">
            ✕
          </button>
        </div>
      )}

      <Suspense fallback={<ScreenLoading />}>
      <AnimatePresence mode="wait">
        <m.main
          key={screen}
          initial={{ opacity: 0, y: 8, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.995 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1"
        >
          {screen === 'entry' && (
            <HomeDashboardView
              lang={lang}
              authReady={authReady}
              isDemo={isDemo}
              profile={profiles.find((p) => p.id === selectedProfileId) ?? null}
              activeDisplayName={activeDisplayName}
              historyItems={historyItems}
              onStartLetters={() => startPatientTest('letters')}
              onStartColor={() => startPatientTest('color')}
              onOpenExercises={() => navigateTo('exercises')}
              onOpenEyeScan={() => navigateTo('eye_scan')}
              onOpenHistory={openHistory}
              onOpenAiChat={() => navigateTo('ai_chat')}
              onOpenDoctorChat={() => navigateTo('care_chat')}
              onOpenProfile={() => navigateTo('profile')}
            />
          )}

          {screen === 'tests' && (
            <TestsHubView
              lang={lang}
              authReady={authReady}
              isOffline={isOffline}
              isDemo={isDemo}
              busy={busy}
              onStartLetters={() => startPatientTest('letters')}
              onStartColor={() => startPatientTest('color')}
              onStartCombined={() => startPatientTest('combined')}
              onStartFullSuite={() => startPatientTest('full')}
              onStartFullTest={() => {
                startPatientTest('combined')
                setFullFlow(true)
              }}
              onStartGesture={() => {
                startPatientTest('e_chart')
                setGestureInput(true)
              }}
              onOpenExercises={() => navigateTo('exercises')}
              onOpenEyeScan={() => navigateTo('eye_scan')}
              onOpenValidation={() => navigateTo('validation')}
              onRunJudgeDemo={handleJudgeDemo}
            />
          )}

          {screen === 'test_prep' && (
            <TestPrepView
              lang={lang}
              showCloudVoice={!isDemo && !isOffline && !!selectedProfileId}
              sessionKind={sessionKind}
              deviceKind={deviceKind}
              initialName={activeDisplayName}
              initialGlasses={profiles.find((profile) => profile.id === selectedProfileId)?.uses_glasses ?? false}
              busy={busy}
              initialMethod={gestureInput ? 'rings_gesture' : sessionKind === 'e_chart' ? 'rings_voice' : 'letters'}
              onStart={handlePrepStart}
              onBack={() => navigateTo('tests')}
            />
          )}

          {/* SCREEN 2: ISM-FAMILIYA + 5 KO'Z SAVOLI + JONLI MIKROFON SINOVI */}
          {screen === 'intake_survey' && (
            <IntakeSurveyView
              lang={lang}
              sessionKind={sessionKind}
              deviceKind={deviceKind}
              initialName={activeDisplayName}
              onSubmit={handleIntakeSubmit}
              onBack={() => setScreen('entry')}
            />
          )}

          {screen === 'emergency_alert' && (
            <div className="flex flex-col gap-4">
              <div className="glass-panel rounded-[28px] border-2 border-[var(--emergency)] bg-[var(--emergency)]/10 p-6 text-center">
                <AlertTriangle className="mx-auto mb-3 h-14 w-14 text-[var(--emergency)]" />
                <h2 className="text-2xl font-extrabold text-[var(--emergency)]">
                  {t.emergencyAlertTitle}
                </h2>
                <p className="mt-3 text-base font-medium">{t.emergencyAlertBody}</p>
              </div>
              <a
                href="tel:103"
                className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-[20px] bg-[var(--emergency)] px-6 font-bold text-white"
              >
                <PhoneCall className="h-5 w-5" />
                {t.emergencyCall103}
              </a>
              <button
                type="button"
                onClick={() => setScreen('entry')}
                className="glass-panel min-h-[54px] w-full rounded-[20px] px-6 font-semibold"
              >
                {t.back}
              </button>
            </div>
          )}

          {screen === 'cover_left' && (
            <div className="flex flex-col gap-4">
              <div className="glass-panel rounded-[28px] p-6 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--primary)]/14 text-[var(--primary)]">
                  <Eye className="h-8 w-8" />
                </div>
                <h2 className="text-2xl font-bold">{t.coverLeftTitle}</h2>
                <p className="mt-2.5 text-sm text-[var(--muted)]">
                  {deviceKind === 'desktop'
                    ? t.coverLeftBody
                    : lang === 'ru'
                      ? 'Полностью вытяните руку: держите телефон на уровне глаз примерно в 60 см. Закройте левый глаз или прикройте его ладонью и сохраняйте расстояние во время теста.'
                      : "Qo‘lingizni to‘liq cho‘zib, telefonni ko‘z darajasida taxminan 60 sm uzoqda tuting. Chap ko‘zingizni yuming yoki kaft bilan yoping va test davomida masofani saqlang."}
                </p>
              </div>
              <EyeCoverGuardBanner
                lang={lang}
                requiredCoveredEye="OS"
                targetDistanceCm={targetDistanceCm}
                onStatusChange={(st, distCm) => {
                  setEyeGuardStatus(st)
                  // O'lchov maqsad atrofida bo'lsa — harf o'lchami aniq masofaga moslanadi.
                  // Juda uzoq/yaqin bo'lsa — maqsad masofa qoladi va foydalanuvchiga yo'l-yo'riq chiqadi.
                  if (!manualCalibrated && distCm && Math.abs(distCm - targetDistanceCm) <= 12) {
                    setDistanceMm(distCm * 10)
                  }
                }}
              />
              <button
                type="button"
                disabled={
                  !(
                    eyeGuardStatus === 'ok' ||
                    eyeGuardStatus === 'unavailable' ||
                    eyeGuardStuck ||
                    (eyeGuardStatus === 'initializing' && eyeGuardInitTimedOut)
                  )
                }
                onClick={() => {
                  stopVoiceAnnouncement()
                  setScreen('test_od')
                }}
                className="glass-cta min-h-[58px] w-full rounded-[20px] px-6 text-base font-bold disabled:opacity-55"
              >
                {eyeGuardStatus === 'ok'
                  ? t.readyEyeBtn
                  : eyeGuardStatus === 'unavailable' ||
                      eyeGuardStuck ||
                      (eyeGuardStatus === 'initializing' && eyeGuardInitTimedOut)
                    ? lang === 'ru'
                      ? 'Продолжить вручную'
                      : 'Qo‘lda tasdiqlab davom etish'
                    : lang === 'ru'
                      ? 'Сначала прикройте левый глаз...'
                      : 'Avval chap ko‘zingizni yoping...'}
              </button>
            </div>
          )}

          {screen === 'test_od' && (
            <VisionTestView
              lang={lang}
              eye="OD"
              mode={testMode}
              alphabet={alphabet}
              allowCloudVoice={allowCloudVoice}
              pxPerMm={pxPerMm}
              distanceMm={distanceMm}
              sessionId={sessionId}
              voiceEnabled={voiceEnabled}
              gestureInput={gestureInput}
              onExit={() => navigateTo('tests')}
              onComplete={handleODComplete}
            />
          )}

          {screen === 'cover_right' && (
            <div className="flex flex-col gap-4">
              <div className="glass-panel rounded-[28px] p-6 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--primary)]/14 text-[var(--primary)]">
                  <Eye className="h-8 w-8" />
                </div>
                <h2 className="text-2xl font-bold">{t.coverRightTitle}</h2>
                <p className="mt-2.5 text-sm text-[var(--muted)]">
                  {deviceKind === 'mobile'
                    ? lang === 'ru'
                      ? 'Теперь прикройте правый глаз. Держите телефон на уровне глаз примерно в 60 см, полностью вытянув руку.'
                      : 'Endi o‘ng ko‘zingizni yuming yoki kaft bilan yoping. Qo‘lingizni to‘liq cho‘zib, telefonni ko‘z darajasida taxminan 60 sm uzoqda tuting.'
                    : t.coverRightBody}
                </p>
              </div>
              <EyeCoverGuardBanner
                lang={lang}
                requiredCoveredEye="OD"
                targetDistanceCm={targetDistanceCm}
                onStatusChange={(st, distCm) => {
                  setEyeGuardStatus(st)
                  // O'lchov maqsad atrofida bo'lsa — harf o'lchami aniq masofaga moslanadi.
                  // Juda uzoq/yaqin bo'lsa — maqsad masofa qoladi va foydalanuvchiga yo'l-yo'riq chiqadi.
                  if (!manualCalibrated && distCm && Math.abs(distCm - targetDistanceCm) <= 12) {
                    setDistanceMm(distCm * 10)
                  }
                }}
              />
              <button
                type="button"
                disabled={
                  !(
                    eyeGuardStatus === 'ok' ||
                    eyeGuardStatus === 'unavailable' ||
                    eyeGuardStuck ||
                    (eyeGuardStatus === 'initializing' && eyeGuardInitTimedOut)
                  )
                }
                onClick={() => {
                  stopVoiceAnnouncement()
                  setScreen('test_os')
                }}
                className="glass-cta min-h-[58px] w-full rounded-[20px] px-6 text-base font-bold disabled:opacity-55"
              >
                {eyeGuardStatus === 'ok'
                  ? t.readyEyeBtn
                  : eyeGuardStatus === 'unavailable' ||
                      eyeGuardStuck ||
                      (eyeGuardStatus === 'initializing' && eyeGuardInitTimedOut)
                    ? lang === 'ru'
                      ? 'Продолжить вручную'
                      : 'Qo‘lda tasdiqlab davom etish'
                    : lang === 'ru'
                      ? 'Сначала прикройте правый глаз...'
                      : 'Avval o‘ng ko‘zingizni yoping...'}
              </button>
            </div>
          )}

          {screen === 'test_os' && (
            <VisionTestView
              lang={lang}
              eye="OS"
              mode={testMode}
              alphabet={alphabet}
              allowCloudVoice={allowCloudVoice}
              pxPerMm={pxPerMm}
              distanceMm={distanceMm}
              sessionId={sessionId}
              voiceEnabled={voiceEnabled}
              gestureInput={gestureInput}
              onExit={() => navigateTo('tests')}
              onComplete={handleOSComplete}
            />
          )}

          {screen === 'test_color' &&
            (busy ? (
              <div className="flex min-h-[45vh] items-center justify-center text-base font-semibold">
                {t.loading}
              </div>
            ) : (
              <ColorTestView
                lang={lang}
                onExit={() => navigateTo('tests')}
                onComplete={handleColorComplete}
              />
            ))}

          {screen === 'test_astig' && (
            <AstigmatismTestView
              lang={lang}
              onComplete={async (res) => {
                extrasRef.current.astig = res
                if (sessionId && !isOffline) {
                  await saveExtraResult(sessionId, 'astig', res).catch(() => undefined)
                }
                setScreen('test_amsler')
              }}
            />
          )}

          {screen === 'test_amsler' && (
            <AmslerTestView
              lang={lang}
              onComplete={async (res) => {
                extrasRef.current.amsler = res
                if (sessionId && !isOffline) {
                  await saveExtraResult(sessionId, 'amsler', res).catch(() => undefined)
                }
                setScreen('test_near')
              }}
            />
          )}

          {screen === 'test_near' && (
            <NearVisionTestView
              lang={lang}
              pxPerMm={pxPerMm}
              onComplete={async (res) => {
                extrasRef.current.near = res
                if (sessionId && !isOffline) {
                  await saveExtraResult(sessionId, 'near', res, {}, 400).catch(() => undefined)
                }
                await finalizeAll()
              }}
            />
          )}

          {screen === 'results' && evaluation && (
            <ResultsView
              lang={lang}
              evaluation={evaluation}
              isOfflineFallback={isOffline || evaluation.session_id === 'local-offline'}
              isDemo={isDemo}
              onRetake={() => setScreen('test_prep')}
              onOpenExercises={() => setScreen('exercises')}
              onHome={() => setScreen('entry')}
            />
          )}

          {screen === 'profile' && (
            <ProfileView
              lang={lang}
              user={currentUser}
              profile={profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null}
              overview={meOverview}
              isOffline={isOffline}
              onAuthSynced={async ({ user, default_profile_id }) => {
                setIsOffline(false)
                setCurrentUser(user)
                setSelectedProfileId(default_profile_id)
                setLang((user.lang as LangCode) || lang)
                setLargeFont(user.large_font)
                await refreshUserOverview(default_profile_id)
              }}
              onRefreshOverview={() => refreshUserOverview(selectedProfileId)}
              onOpenHistory={openHistory}
              onOpenExercises={() => setScreen('exercises')}
              onOpenSettings={() => navigateTo('settings')}
              onLogout={() => {
                if (isDemo) {
                  exitDemo()
                  return
                }
                logoutSession()
                setCurrentUser(null)
                setMeOverview(null)
                setProfiles([])
                setSelectedProfileId('')
                setHistoryItems([])
                setIsOffline(true)
                setScreen('entry')
              }}
              onBack={() => setScreen('entry')}
            />
          )}

          {screen === 'exercises' && (
            <EyeExercisesView
              lang={lang}
              profileId={selectedProfileId}
              isOffline={isOffline}
              summary={exerciseSummary}
              onSummaryUpdated={(next) => {
                setExerciseSummary(next)
                refreshUserOverview(selectedProfileId).catch(() => undefined)
              }}
              onBack={() => setScreen('entry')}
            />
          )}

          {screen === 'eye_scan' && (
            <EyePhotoAnalysisView
              lang={lang}
              flow={fullFlow ? { onDone: (summary) => void handleEyeScanDone(summary) } : undefined}
              onBack={() => navigateTo('tests')}
              onStartLetters={() => startPatientTest('letters')}
              onOpenDoctorChat={() => navigateTo('care_chat')}
            />
          )}

          {screen === 'validation' && (
            <ValidationView
              lang={lang}
              canSave={Boolean(currentUser) && !isDemo}
              onBack={() => navigateTo('tests')}
              onOpenEyeScan={() => navigateTo('eye_scan')}
            />
          )}

          {screen === 'partner_portal' && (
            <PartnerPortalView lang={lang} onBack={() => setScreen('entry')} />
          )}

          {screen === 'org_dashboard' && (
            <OrgDashboardView
              lang={lang}
              onStartOperatorTest={(orgId) => {
                setActiveOrgId(orgId)
                setScreen('intake_survey')
              }}
              onBack={() => setScreen('entry')}
            />
          )}

          {screen === 'manual_calibration' && (
            <CalibrationView
              lang={lang}
              initialPxPerMm={pxPerMm}
              voiceEnabled={voiceEnabled}
              onToggleVoice={setVoiceEnabled}
              onConfirm={(nextPx, nextDist) => {
                setPxPerMm(nextPx)
                setDistanceMm(nextDist)
                setManualCalibrated(true)
                setScreen('settings')
              }}
              onBack={() => setScreen('settings')}
            />
          )}

          {(screen === 'ai_chat' || screen === 'care_chat') && (
            <CareAndChatView
              lang={lang}
              user={currentUser}
              profileId={selectedProfileId}
              regionId={profiles.find((p) => p.id === selectedProfileId)?.region_id}
              isOffline={isOffline}
              initialTab={
                screen === 'ai_chat'
                  ? 'ai'
                  : currentUser?.role === 'doctor'
                    ? 'doctor_panel'
                    : 'care'
              }
              onBack={() => setScreen('entry')}
            />
          )}

          {screen === 'history' && (
            <ResultsHistoryView
              lang={lang}
              items={historyItems}
              profileName={activeDisplayName}
              isDemo={isDemo}
              onOpenChat={() => navigateTo('ai_chat')}
              onStartTest={() => startPatientTest('letters')}
            />
          )}

          {screen === 'settings' && (
            <div className="flex flex-col gap-4">
              <div className="glass-panel rounded-[26px] p-5">
                <h2 className="mb-4 text-xl font-bold">{t.settingsTitle}</h2>
                <div className="flex flex-col gap-3">
                  <div className="glass-sub flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold">
                    <span>{lang === 'ru' ? 'Язык интерфейса' : 'Ilova tili'}</span>
                    <div className="flex rounded-xl bg-[var(--surface)] p-0.5 text-xs font-bold">
                      {(
                        [
                          ['uz-latn', 'UZ'],
                          ['uz-cyrl', 'ЎЗ'],
                          ['ru', 'RU'],
                        ] as const
                      ).map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleLangChange(code)}
                          className={`min-h-[32px] rounded-lg px-3 transition-colors ${
                            lang === code
                              ? 'bg-[var(--primary)] text-white'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleLargeFontToggle}
                    className="glass-sub flex min-h-[54px] items-center justify-between rounded-2xl px-4 text-sm font-semibold"
                  >
                    <span>{t.largeFontLabel}</span>
                    <span>{largeFont ? t.yes : t.no}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                    className="glass-sub flex min-h-[54px] items-center justify-between rounded-2xl px-4 text-sm font-semibold"
                  >
                    <span>{t.darkModeLabel}</span>
                    <span>{theme === 'dark' ? t.yes : t.no}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleVoiceTrainToggle}
                    className="glass-sub flex min-h-[54px] items-center justify-between rounded-2xl px-4 text-left text-sm font-semibold"
                  >
                    <span>
                      {lang === 'ru'
                        ? 'Разрешить улучшение голосовой модели (M4)'
                        : 'Ovoz modelini yaxshilash uchun rozilik (M4)'}
                    </span>
                    <span>{voiceTrainConsent ? t.yes : t.no}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('manual_calibration')}
                    className="glass-sub flex min-h-[54px] items-center justify-between rounded-2xl px-4 text-left text-sm font-semibold"
                  >
                    <span>
                      {lang === 'ru'
                        ? 'Ручная калибровка экрана (опционально)'
                        : "Ekran o'lchamini qo'lda sozlash (ixtiyoriy)"}
                    </span>
                    <span className="tabular-nums text-xs text-[var(--muted)]">
                      {pxPerMm.toFixed(1)} px/mm
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteAllData}
                    className="mt-2 flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-4 text-sm font-bold text-[var(--bad)]"
                  >
                    <Trash2 className="h-4 w-4" />
                    {t.deleteDataBtn}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setScreen('entry')}
                className="glass-panel min-h-[54px] w-full rounded-[20px] px-6 font-semibold"
              >
                {t.back}
              </button>
            </div>
          )}
        </m.main>
      </AnimatePresence>
      </Suspense>
        </div>
      </div>
      {showPatientNav && (
        <nav
          aria-label={lang === 'ru' ? 'Навигация пациента' : 'Bemor bo‘limlari'}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 shadow-[0_-8px_24px_rgba(23,52,56,0.08)] backdrop-blur-lg lg:hidden"
          style={{ paddingBottom: 'var(--safe-bottom)' }}
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
            {patientNav.map((item) => {
              const Icon = item.icon
              const active = screen === item.id || (item.id === 'ai_chat' && screen === 'care_chat')
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigateTo(item.id)}
                  className={`relative flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-center transition-colors ${active ? 'text-[var(--primary)]' : 'text-[var(--muted)]'}`}
                >
                  {active && (
                    <m.span
                      layoutId="mobile-nav-pill"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-x-1.5 inset-y-1 rounded-xl bg-[var(--mint-soft)]/80"
                    />
                  )}
                  <Icon aria-hidden="true" className={`relative z-10 h-5 w-5 shrink-0 ${active ? 'stroke-[2.5]' : ''}`} />
                  <span className="relative z-10 w-full truncate text-[10px] font-bold leading-tight min-[375px]:text-[11px]">{item.label}</span>
                </button>
              )
            })}
          </div>
        </nav>
      )}
      </>
      )}
    </div>
    </MotionConfig>
    </LazyMotion>
  )
}

export default App
