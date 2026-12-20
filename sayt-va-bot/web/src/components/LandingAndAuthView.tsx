import { AnimatePresence, m } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Home,
  Info,
  KeyRound,
  Layers,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  loginByLinkCode,
  passwordLogin,
  requestEmailOtp,
  requestOtp,
  resetPasswordWithOtp,
  verifyEmailOtp,
  verifyOtp,
} from '../lib/api'
import type { LangCode, User } from '../types'
import { HowItWorksView } from './HowItWorksView'

interface LandingAndAuthViewProps {
  lang: LangCode
  theme: 'light' | 'dark'
  initialScreen?: AuthScreen
  onBackToLanding?: () => void
  onChangeLang: (lang: LangCode) => void
  onToggleTheme: () => void
  onAuthenticated: (payload: { user: User; default_profile_id: string }) => Promise<void>
}

type AuthScreen = 'landing' | 'how' | 'register' | 'verify' | 'login' | 'forgot_pw'
type ContactChannel = 'email' | 'phone'
type LoginTab = 'password' | 'otp' | 'telegram'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// The API does not yet send SMS for a new phone number. Enable only after a real SMS gateway is connected.
const PHONE_OTP_ENABLED = import.meta.env.VITE_PHONE_OTP_ENABLED === 'true'

function maskTarget(channel: ContactChannel, value: string): string {
  const clean = value.trim()
  if (channel === 'email') {
    const [local, domain] = clean.split('@')
    if (!domain) return clean
    const vis = local.slice(0, 2)
    return `${vis}${'*'.repeat(Math.max(2, Math.min(5, local.length - 2)))}@${domain}`
  }
  const digits = clean.replace(/\D+/g, '')
  if (digits.length >= 9) {
    const tail = digits.slice(-2)
    const prefix = digits.slice(0, 5)
    return `+${prefix.slice(0, 3)} ${prefix.slice(3)} *** ** ${tail}`
  }
  return clean
}

export function LandingAndAuthView({
  lang,
  theme,
  initialScreen = 'landing',
  onBackToLanding,
  onChangeLang,
  onToggleTheme,
  onAuthenticated,
}: LandingAndAuthViewProps) {
  const isRu = lang === 'ru'
  const logoSrc = theme === 'dark' ? '/logo_horizontal_white.svg' : '/logo_horizontal.svg'

  const [screen, setScreen] = useState<AuthScreen>(initialScreen)
  const [channel, setChannel] = useState<ContactChannel>('email')
  const [loginTab, setLoginTab] = useState<LoginTab>('otp')

  // Registration & OTP fields
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('+998')
  const [consentChecked, setConsentChecked] = useState(false)
  const [showTermsModal, setShowTermsModal] = useState(false)

  // Verify 6-digit OTP boxes
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const otpRefs = useRef<Array<HTMLInputElement | null>>([])
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null)
  const [resendWait, setResendWait] = useState(0)
  const [verifyPurpose, setVerifyPurpose] = useState<'register' | 'login_otp' | 'forgot_pw'>('register')

  // Login & password reset
  const [loginIdent, setLoginIdent] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPw, setShowLoginPw] = useState(false)
  const [tgCode, setTgCode] = useState('')
  const [resetNewPw, setResetNewPw] = useState('')

  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeNav, setActiveNav] = useState<'hero-top' | 'how-it-works' | 'features-band' | 'reviewer-band'>('hero-top')
  const [pulseTarget, setPulseTarget] = useState<string | null>(null)

  useEffect(() => {
    if (resendWait <= 0) return
    const timer = window.setInterval(() => {
      setResendWait((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendWait])

  const contactValue = channel === 'email' ? email.trim() : phone.trim()
  const isContactValid =
    channel === 'email'
      ? EMAIL_RE.test(email.trim())
      : phone.replace(/\D+/g, '').length >= 9
  const canSendRegisterOtp =
    fullName.trim().length >= 2 &&
    isContactValid &&
    consentChecked &&
    !busy

  const resetOtpBoxes = () => {
    setOtpDigits(['', '', '', '', '', ''])
    setTimeout(() => otpRefs.current[0]?.focus(), 80)
  }

  const handleOtpDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D+/g, '')
    if (!cleaned) {
      const next = [...otpDigits]
      next[idx] = ''
      setOtpDigits(next)
      return
    }
    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, 6).split('')
      const next = ['', '', '', '', '', '']
      slice.forEach((ch, i) => {
        next[i] = ch
      })
      setOtpDigits(next)
      const focusIdx = Math.min(5, slice.length)
      otpRefs.current[focusIdx]?.focus()
      return
    }
    const next = [...otpDigits]
    next[idx] = cleaned
    setOtpDigits(next)
    if (idx < 5) {
      otpRefs.current[idx + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus()
    }
  }

  const sendOtpChallenge = async (purpose: 'register' | 'login_otp' | 'forgot_pw', targetChannel: ContactChannel, targetVal: string) => {
    if (targetChannel === 'phone' && !PHONE_OTP_ENABLED) {
      setErrorMsg(isRu ? 'Подтверждение по SMS пока недоступно. Выберите Email.' : 'SMS tasdiqlash hozircha mavjud emas. Emailni tanlang.')
      return
    }
    setBusy(true)
    setErrorMsg(null)
    try {
      const res =
        targetChannel === 'email'
          ? await requestEmailOtp(targetVal.trim(), lang)
          : await requestOtp(targetVal.trim())
      setDevPreviewCode(res.dev_preview_code ?? null)
      setResendWait(45)
      setVerifyPurpose(purpose)
      resetOtpBoxes()
      setScreen('verify')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kod yuborishda xatolik')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSendRegisterOtp) return
    await sendOtpChallenge('register', channel, contactValue)
  }

  const joinedOtp = otpDigits.join('')

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (joinedOtp.length < 6 || busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      if (verifyPurpose === 'forgot_pw') {
        if (resetNewPw.length < 6) {
          setErrorMsg(isRu ? 'Новый пароль минимум 6 символов' : 'Yangi parol kamida 6 belgidan iborat bo‘lsin')
          setBusy(false)
          return
        }
        const res = await resetPasswordWithOtp(email.trim(), joinedOtp, resetNewPw, lang)
        await onAuthenticated({ user: res.user, default_profile_id: res.default_profile_id })
        return
      }
      const nameOpt = verifyPurpose === 'register' && fullName.trim() ? fullName.trim() : undefined
      const res =
        channel === 'email'
          ? await verifyEmailOtp({
              email: email.trim(),
              code: joinedOtp,
              full_name: nameOpt,
              lang,
            })
          : await verifyOtp({
              phone: phone.trim(),
              code: joinedOtp,
              full_name: nameOpt,
              lang,
            })
      await onAuthenticated({ user: res.user, default_profile_id: res.default_profile_id })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Tasdiqlash kodi noto'g'ri")
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loginIdent.trim() || !loginPassword || busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const res = await passwordLogin(loginIdent.trim(), loginPassword, lang)
      await onAuthenticated({ user: res.user, default_profile_id: res.default_profile_id })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Login yoki parol noto'g'ri")
    } finally {
      setBusy(false)
    }
  }

  const handleTelegramCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (tgCode.trim().length < 4 || busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const res = await loginByLinkCode(tgCode.trim(), lang, false)
      await onAuthenticated({ user: res.user, default_profile_id: res.default_profile_id })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Kod topilmadi yoki muddati tugagan")
    } finally {
      setBusy(false)
    }
  }

  const scrollToSection = (id: 'hero-top' | 'how-it-works' | 'features-band' | 'reviewer-band') => {
    setErrorMsg(null)
    setMobileMenuOpen(false)
    setActiveNav(id)
    if (id === 'hero-top') {
      if (onBackToLanding) {
        onBackToLanding()
        return
      }
      setScreen('landing')
      window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 40)
      return
    }
    setScreen('how')
    setPulseTarget(id)
    const sectionMap: Record<'how-it-works' | 'features-band' | 'reviewer-band', string> = {
      'how-it-works': 'how-title',
      'features-band': 'natijadan-keyin',
      'reviewer-band': 'shifokor',
    }
    const targetId = sectionMap[id]
    window.setTimeout(() => {
      if (id === 'how-it-works') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 80)
    window.setTimeout(() => {
      setPulseTarget((cur) => (cur === id ? null : cur))
    }, 1400)
  }

  return (
    <div className="min-h-screen w-full text-[var(--text)]">
      {/* Sticky Top Navbar — unified compact max-w-6xl across Landing & Qanday ishlaydi */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface-strong)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => scrollToSection('hero-top')}
            className="flex shrink-0 items-center gap-2 focus:outline-none"
          >
            <img src={logoSrc} alt="Okulist AI" className="h-8 w-auto select-none sm:h-9" draggable={false} />
          </button>

          {screen === 'landing' || screen === 'how' ? (
            <>
              <nav className="hidden items-center gap-6 text-sm font-semibold text-[var(--muted)] md:flex">
                {(
                  [
                    ['hero-top', isRu ? 'Главная' : 'Bosh sahifa'],
                    ['how-it-works', isRu ? 'Как работает' : 'Qanday ishlaydi'],
                    ['features-band', isRu ? 'Возможности' : 'Imkoniyatlar'],
                    ['reviewer-band', isRu ? 'Проверяющий' : 'Tekshiruvchi'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => scrollToSection(id)}
                    className={`pb-0.5 transition-colors ${
                      activeNav === id
                        ? 'border-b-2 border-[var(--primary)] text-[var(--primary)]'
                        : 'hover:text-[var(--text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Menyuni yopish' : 'Menyuni ochish'} aria-expanded={mobileMenuOpen} className="glass-panel flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text)] md:hidden">
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
                <div className="hidden rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-bold sm:flex">
                  {(['uz-latn', 'uz-cyrl', 'ru'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onChangeLang(code)}
                      className={`rounded-full px-2 py-1 transition-colors ${
                        lang === code ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'
                      }`}
                    >
                      {code === 'uz-latn' ? 'UZ' : code === 'uz-cyrl' ? 'ЎЗ' : 'RU'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Mavzu"
                  className="glass-panel hidden h-9 w-9 items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] sm:flex"
                >
                  {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    setScreen('login')
                  }}
                  className="glass-panel rounded-xl px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]/50 sm:text-sm"
                >
                  {isRu ? 'Войти' : 'Kirish'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    setScreen('register')
                  }}
                  className="glass-cta rounded-xl px-3.5 py-2 text-xs font-bold sm:px-4 sm:text-sm"
                >
                  {isRu ? 'Регистрация' : "Ro'yxatdan o'tish"}
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null)
                setScreen('landing')
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[var(--primary)] hover:bg-[var(--mint-soft)] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              {isRu ? 'Вернуться на главную' : 'Bosh sahifaga qaytish'}
            </button>
          )}
        </div>
        {mobileMenuOpen && (screen === 'landing' || screen === 'how') && (
          <nav aria-label="Mobil menyu" className="mx-auto grid max-w-6xl gap-1 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold md:hidden">
            <button type="button" onClick={() => scrollToSection('hero-top')} className="rounded-lg px-3 py-2 text-left">{isRu ? 'Главная' : 'Bosh sahifa'}</button>
            <button type="button" onClick={() => scrollToSection('how-it-works')} className="rounded-lg px-3 py-2 text-left">{isRu ? 'Как работает' : 'Qanday ishlaydi'}</button>
            <button type="button" onClick={() => scrollToSection('features-band')} className="rounded-lg px-3 py-2 text-left">{isRu ? 'Возможности' : 'Imkoniyatlar'}</button>
            <button type="button" onClick={() => scrollToSection('reviewer-band')} className="rounded-lg px-3 py-2 text-left">{isRu ? 'Проверяющий' : 'Tekshiruvchi'}</button>
            <div className="mt-1 flex items-center gap-2 border-t border-[var(--border)] pt-2 sm:hidden">
              {(['uz-latn', 'uz-cyrl', 'ru'] as const).map((code) => (
                <button key={code} type="button" onClick={() => onChangeLang(code)} className={`rounded-lg px-3 py-2 text-xs ${lang === code ? 'bg-[var(--mint-soft)] text-[var(--primary)]' : 'text-[var(--muted)]'}`}>
                  {code === 'uz-latn' ? 'UZ' : code === 'uz-cyrl' ? 'ЎЗ' : 'RU'}
                </button>
              ))}
              <button type="button" onClick={onToggleTheme} className="ml-auto flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--muted)]">
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                {isRu ? 'Тема' : 'Mavzu'}
              </button>
            </div>
          </nav>
        )}
      </header>

      <AnimatePresence mode="wait">
        {/* ================= SCREEN 1: ANIMATED LANDING PAGE ================= */}
        {screen === 'landing' && (
          <m.main
            key="landing"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-14"
          >
            {/* Hero Section matching 01_landing_page.png */}
            <section id="hero-top" className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.02fr_0.98fr]">
              <m.div
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4 }}
                className="flex flex-col items-start gap-5"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mint-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {isRu ? 'Умный офтальмологический скрининг' : 'Aqlli ko‘rish skriningi'}
                </span>

                <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
                  {isRu ? 'Контролируйте ' : "Ko'zingiz salomatligini "}
                  <span className="text-[var(--primary)]">
                    {isRu ? 'здоровье ваших глаз' : 'nazorat qiling'}
                  </span>
                </h1>

                <p className="max-w-lg text-base leading-relaxed text-[var(--muted)] sm:text-lg">
                  {isRu
                    ? 'Скрининг букв и цветов, история результатов и связь с проверяющим специалистом — всё в одном месте.'
                    : 'Harf va rang skriningi, natijalar tarixi va tekshiruvchi bilan aloqa — barchasi bir joyda.'}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <m.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setScreen('register')}
                    className="glass-cta inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-6 text-sm font-bold"
                  >
                    {isRu ? 'Начать бесплатно' : 'Bepul boshlash'}
                    <ArrowRight className="h-4 w-4" />
                  </m.button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('how-it-works')}
                    className="glass-panel min-h-[48px] rounded-2xl px-5 text-sm font-bold text-[var(--text)] hover:border-[var(--primary)]/50"
                  >
                    {isRu ? 'Как работает' : 'Qanday ishlaydi'}
                  </button>
                </div>
              </m.div>

              {/* Right Floating Interactive Mockup Card matching 01_landing_page.png */}
              <m.div
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45, delay: 0.08 }}
                className="relative"
              >
                <m.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="glass-panel relative overflow-hidden rounded-[28px] p-4 shadow-xl sm:p-5"
                >
                  {/* Fake App Frame */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[0.38fr_0.62fr]">
                    <div className="rounded-2xl bg-[var(--mint-soft)]/55 p-3">
                      <img src={logoSrc} alt="Okulist AI" className="mb-4 h-6 w-auto" />
                      <div className="space-y-1.5 text-xs font-semibold">
                        <div className="flex items-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-2 font-bold text-[var(--primary)]">
                          <Home className="h-3.5 w-3.5" />
                          {isRu ? 'Главная' : 'Bosh sahifa'}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--muted)]">
                          <Eye className="h-3.5 w-3.5" />
                          {isRu ? 'Тесты' : 'Testlar'}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--muted)]">
                          <BarChart3 className="h-3.5 w-3.5" />
                          {isRu ? 'История' : 'Natijalar tarixi'}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--muted)]">
                          <Users className="h-3.5 w-3.5" />
                          {isRu ? 'Проверяющий' : 'Tekshiruvchi'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-extrabold">{isRu ? 'Добро пожаловать!' : 'Xush kelibsiz!'}</h3>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                          Gmail + Telegram ✓
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <m.button
                          type="button"
                          whileHover={{ scale: 1.03 }}
                          onClick={() => setScreen('register')}
                          className="flex items-center justify-between rounded-2xl bg-[var(--mint-soft)] p-3 text-left transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xl font-black text-[var(--text)]">A</span>
                            <span className="text-xs font-extrabold">{isRu ? 'Тест букв' : 'Harf testi'}</span>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[var(--primary)]" />
                        </m.button>

                        <m.button
                          type="button"
                          whileHover={{ scale: 1.03 }}
                          onClick={() => setScreen('register')}
                          className="flex items-center justify-between rounded-2xl bg-[var(--mint-soft)] p-3 text-left transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="relative flex h-5 w-5 items-center justify-center">
                              <span className="absolute -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500/85" />
                              <span className="absolute bottom-0 left-0 h-2.5 w-2.5 rounded-full bg-sky-500/85" />
                              <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-amber-400/90" />
                            </span>
                            <span className="text-xs font-extrabold">{isRu ? 'Цветовой' : 'Rang testi'}</span>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[var(--primary)]" />
                        </m.button>
                      </div>

                      {/* Decorative Sample Preview Chart cleanly marked as Namuna */}
                      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="font-bold">{isRu ? 'История результатов' : 'Natijalar tarixi'}</span>
                          <span className="text-[10px] text-[var(--muted)]">
                            {isRu ? 'Пример интерфейса' : "Namuna ko'rinishi"}
                          </span>
                        </div>
                        <m.svg
                          viewBox="0 0 260 66"
                          className="h-14 w-full"
                          initial={{ clipPath: 'inset(0 100% 0 0)' }}
                          animate={{ clipPath: 'inset(0 0% 0 0)' }}
                          transition={{ duration: 1.1, ease: 'easeOut' }}
                        >
                          <defs>
                            <linearGradient id="oklWaveFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M 8 52 Q 56 34 104 38 T 182 40 T 250 16 L 250 64 L 8 64 Z"
                            fill="url(#oklWaveFill)"
                          />
                          <path
                            d="M 8 52 Q 56 34 104 38 T 182 40 T 250 16"
                            fill="none"
                            stroke="var(--primary)"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                          {[
                            [46, 41],
                            [104, 38],
                            [174, 42],
                            [250, 16],
                          ].map(([cx, cy], idx) => (
                            <circle key={idx} cx={cx} cy={cy} r="3.4" fill="#ffffff" stroke="var(--primary)" strokeWidth="2" />
                          ))}
                        </m.svg>
                      </div>
                    </div>
                  </div>
                </m.div>
              </m.div>
            </section>

            {/* Minimalist 3-Step Strip */}
            <section
              id="how-it-works"
              className={`scroll-mt-24 mt-10 glass-panel rounded-[26px] p-5 transition-all duration-300 sm:p-6 ${
                pulseTarget === 'how-it-works' ? 'ring-2 ring-[var(--primary)] shadow-lg scale-[1.01]' : ''
              }`}
            >
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {[
                  {
                    num: '1. Profil yarating',
                    numRu: '1. Создайте профиль',
                    desc: 'Gmail yoki telefon orqali kiring.',
                    descRu: 'Войдите через Gmail или телефон.',
                    icon: UserIcon,
                  },
                  {
                    num: '2. Testlardan o‘ting',
                    numRu: '2. Пройдите тесты',
                    desc: 'Harf va rang testlarini bajaring.',
                    descRu: 'Пройдите тест букв и цветов.',
                    icon: Eye,
                  },
                  {
                    num: '3. Natijani saqlang',
                    numRu: '3. Сохраните результат',
                    desc: 'AI tahlil va PDF bot/Gmailga boradi.',
                    descRu: 'AI-анализ и PDF придут в бот и на Gmail.',
                    icon: Layers,
                  },
                ].map((step) => (
                  <div key={step.num} className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--mint-soft)] text-[var(--primary)]">
                      <step.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold">{isRu ? step.numRu : step.num}</h3>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">{isRu ? step.descRu : step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Compact Minimalist Feature Chips */}
            <section
              id="features-band"
              className={`scroll-mt-24 mt-5 grid grid-cols-1 gap-3 rounded-[22px] transition-all duration-300 sm:grid-cols-3 ${
                pulseTarget === 'features-band' ? 'p-1.5 ring-2 ring-[var(--primary)] bg-[var(--mint-soft)]/30' : ''
              }`}
            >
              {[
                {
                  icon: Mail,
                  title: isRu ? 'Gmail + Пароль' : 'Gmail + Parol',
                  sub: isRu ? 'Код и восстановление' : 'Kod va tiklash',
                },
                {
                  icon: Bot,
                  title: '@okulistAI_bot PDF',
                  sub: isRu ? 'Синхронизация с киоском' : 'Qurilma bilan sinxron',
                },
                {
                  id: 'reviewer-band',
                  icon: ShieldCheck,
                  title: isRu ? 'Проверяющий и AI' : 'Tekshiruvchi va AI',
                  sub: isRu ? 'Анализ и рекомендации' : 'Tahlil va maslahatlar',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  id={card.id}
                  className={`scroll-mt-24 glass-panel flex items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-300 ${
                    card.id && pulseTarget === card.id ? 'ring-2 ring-[var(--primary)] shadow-md scale-[1.02]' : ''
                  }`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                    <card.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold">{card.title}</div>
                    <div className="truncate text-[11px] text-[var(--muted)]">{card.sub}</div>
                  </div>
                </div>
              ))}
            </section>

            <footer className="mt-7 flex items-center justify-center gap-2 text-center text-xs text-[var(--muted)]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              {isRu ? 'Скрининг не заменяет диагноз врача.' : 'Skrining shifokor tashxisini almashtirmaydi.'}
            </footer>
          </m.main>
        )}

        {screen === 'how' && (
          <m.div key="how" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <HowItWorksView
              isRu={isRu}
              onRegister={() => {
                setErrorMsg(null)
                setScreen('register')
                window.scrollTo(0, 0)
              }}
              onHome={() => scrollToSection('hero-top')}
            />
          </m.div>
        )}

        {/* ================= SCREEN 2: RO'YXATDAN O'TISH (02_royxatdan_otish.png) ================= */}
        {screen === 'register' && (
          <m.main
            key="register"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.25 }}
            className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:py-12"
          >
            {/* Left Info Panel */}
            <div className="order-last flex flex-col gap-5 lg:order-first">
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                {isRu ? 'Личное пространство для ' : "Ko'z salomatligingiz "}
                <span className="block text-[var(--primary)]">
                  {isRu ? 'здоровья ваших глаз' : 'uchun shaxsiy joy'}
                </span>
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                {isRu
                  ? 'Результаты тестов, PDF-отчёты и связь с проверяющим в одном профиле.'
                  : 'Test natijalari, PDF hisobotlar va tekshiruvchi bilan aloqa bir profilingizda.'}
              </p>

              <div className="space-y-3 pt-2">
                {[
                  { icon: BarChart3, label: isRu ? 'История результатов' : 'Natijalar tarixi' },
                  { icon: FileText, label: isRu ? 'PDF-отчёт на Gmail и в бот' : 'PDF hisobot (Gmail va Telegram)' },
                  { icon: MessageSquare, label: isRu ? 'Связь с проверяющим' : 'Tekshiruvchi bilan aloqa' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-bold">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Registration Card */}
            <form onSubmit={handleSubmitRegister} className="glass-panel order-first rounded-[28px] p-6 shadow-xl sm:p-7 lg:order-last">
              <div className="text-center">
                <h2 className="text-2xl font-extrabold">{isRu ? 'Регистрация' : "Ro'yxatdan o'tish"}</h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {isRu ? 'Начните в пару шагов' : 'Bir necha qadamda boshlang'}
                </p>
                <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold">
                  <span className="rounded-full bg-[var(--mint-soft)] px-3 py-1 text-[var(--primary)]">
                    1. Ma’lumotlar
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--muted)]" />
                  <span className="rounded-full bg-black/5 px-3 py-1 text-[var(--muted)] dark:bg-white/10">
                    2. Tasdiqlash
                  </span>
                </div>
              </div>

              {/* Telefon | Email Segmented Toggle */}
              <div className="mt-5 grid grid-cols-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1">
                <button
                  type="button"
                  disabled={!PHONE_OTP_ENABLED}
                  onClick={() => {
                    setChannel('phone')
                    setErrorMsg(null)
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    channel === 'phone' ? 'bg-[var(--primary)] text-white shadow-xs' : 'text-[var(--muted)]'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" />
                  {PHONE_OTP_ENABLED ? (isRu ? 'Телефон' : 'Telefon') : (isRu ? 'SMS скоро' : 'SMS tez orada')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('email')
                    setErrorMsg(null)
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                    channel === 'email' ? 'bg-[var(--primary)] text-white shadow-xs' : 'text-[var(--muted)]'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email (Gmail)
                </button>
              </div>
              {!PHONE_OTP_ENABLED && <p className="mt-2 text-center text-[11px] text-[var(--muted)]">{isRu ? 'Регистрация сейчас доступна по Email.' : 'Hozir ro‘yxatdan o‘tish email orqali ishlaydi.'}</p>}

              <div className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-bold">{isRu ? 'Имя и фамилия' : 'Ism va familiya'}</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={isRu ? 'Имя и фамилия' : 'Ism va familiya'}
                    className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[var(--primary)]"
                  />
                </div>

                {channel === 'email' ? (
                  <div>
                    <label className="mb-1 block text-xs font-bold">Email (Gmail)</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ism@gmail.com"
                      className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-bold">{isRu ? 'Номер телефона' : 'Telefon raqami'}</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+998 90 123 45 67"
                      className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>
                    <button
                      type="button"
                      onClick={() => setShowTermsModal((s) => !s)}
                      className="font-semibold text-[var(--primary)] underline underline-offset-2"
                    >
                      {isRu ? 'Политикой конфиденциальности и условиями согласия' : 'Maxfiylik siyosati va rozilik shartlariga'}
                    </button>{' '}
                    {isRu ? 'согласен(на)' : 'roziman'}
                  </span>
                </label>

                {showTermsModal && (
                  <div className="rounded-xl bg-[var(--mint-soft)] p-3 text-[11px] leading-relaxed text-[var(--text)]">
                    Skrining natijalari shaxsiy kabinetingizda saqlanadi, faqat sizning roziligingiz bilan
                    Tekshiruvchi va siz ulagan Telegram / Gmail manziliga yuboriladi. Bu tibbiy tashxis emas.
                  </div>
                )}
              </div>

              {errorMsg && <p className="mt-3 text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}

              <button
                type="submit"
                disabled={!canSendRegisterOtp}
                className="glass-cta mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-50"
              >
                {busy ? '...' : isRu ? 'Отправить код подтверждения' : 'Tasdiqlash kodini yuborish'}
              </button>

              <p className="mt-4 text-center text-xs text-[var(--muted)]">
                {isRu ? 'Уже есть аккаунт?' : 'Hisobingiz bormi?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    setScreen('login')
                  }}
                  className="font-bold text-[var(--primary)] hover:underline"
                >
                  {isRu ? 'Войти' : 'Kirish'}
                </button>
              </p>
            </form>
          </m.main>
        )}

        {/* ================= SCREEN 3: 6-DIGIT OTP VERIFICATION (03_kodni_tasdiqlash.png) ================= */}
        {screen === 'verify' && (
          <m.main
            key="verify"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.25 }}
            className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[0.38fr_0.62fr] lg:py-12"
          >
            {/* Left Stepper Summary */}
            <div className="glass-panel rounded-[26px] p-6">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--primary)]">
                <UserIcon className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-extrabold leading-snug">
                {isRu
                  ? 'До готовности вашего профиля остался один шаг'
                  : "Profilingiz tayyor bo'lishiga bir qadam qoldi"}
              </h2>
              <div className="mt-5 space-y-2.5 text-xs font-bold">
                {[
                  { icon: Eye, text: isRu ? 'Тесты' : 'Testlar' },
                  { icon: BarChart3, text: isRu ? 'История результатов' : 'Natijalar tarixi' },
                  { icon: FileText, text: isRu ? 'PDF-отчёт' : 'PDF hisobot' },
                ].map((it) => (
                  <div key={it.text} className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--mint-soft)] text-[var(--primary)]">
                      <it.icon className="h-4 w-4" />
                    </span>
                    <span>{it.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 6-Box OTP Card */}
            <form onSubmit={handleVerifyOtpSubmit} className="glass-panel rounded-[28px] p-6 shadow-xl sm:p-8">
              <div className="flex items-center justify-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[var(--primary)]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                  1. Ma’lumotlar
                </span>
                <span className="h-0.5 w-10 bg-[var(--primary)]/35" />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-[var(--primary)]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--primary)] text-[11px] text-white">
                    2
                  </span>
                  2. Tasdiqlash
                </span>
              </div>

              <div className="mt-5 text-center">
                <h2 className="text-2xl font-extrabold sm:text-3xl">
                  {verifyPurpose === 'forgot_pw'
                    ? isRu
                      ? 'Сброс пароля'
                      : 'Parolni tiklash'
                    : channel === 'email'
                      ? isRu
                        ? 'Подтвердите ваш Email'
                        : 'Email manzilingizni tasdiqlang'
                      : isRu
                        ? 'Подтвердите номер телефона'
                        : 'Telefon raqamingizni tasdiqlang'}
                </h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {isRu ? 'Введите отправленный 6-значный код' : 'Yuborilgan 6 xonali kodni kiriting'}
                </p>
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--mint-soft)] px-4 py-2 text-xs font-bold">
                  {channel === 'email' ? <Mail className="h-4 w-4 text-[var(--primary)]" /> : <Phone className="h-4 w-4 text-[var(--primary)]" />}
                  <span>{maskTarget(channel, contactValue)}</span>
                </div>
              </div>

              {devPreviewCode && (
                <p className="mt-3 rounded-xl bg-amber-500/15 px-3 py-2 text-center text-xs font-bold text-amber-500">
                  Sinov OTP kodi: <code className="tracking-widest">{devPreviewCode}</code>
                </p>
              )}

              {/* 6 Individual OTP Digit Boxes */}
              <div className="mt-6 flex justify-center gap-2 sm:gap-3">
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    aria-label={`Kod raqami ${i + 1}`}
                    className="glass-sub h-12 w-11 rounded-xl text-center text-lg font-extrabold outline-none transition-all focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25 sm:h-14 sm:w-14 sm:text-xl"
                  />
                ))}
              </div>

              {verifyPurpose === 'forgot_pw' && (
                <div className="mt-4">
                  <label className="mb-1 block text-xs font-bold">
                    {isRu ? 'Новый пароль (мин. 6 символов)' : 'Yangi parol (kamida 6 belgi)'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="Yangi parol..."
                    className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[var(--primary)]"
                  />
                </div>
              )}

              {errorMsg && <p className="mt-3 text-center text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}

              <button
                type="submit"
                disabled={joinedOtp.length < 6 || busy}
                className="glass-cta mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {busy ? '...' : isRu ? 'Подтвердить' : 'Tasdiqlash'}
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs font-bold">
                <button
                  type="button"
                  disabled={resendWait > 0 || busy}
                  onClick={() => sendOtpChallenge(verifyPurpose, channel, contactValue)}
                  className="inline-flex items-center gap-1.5 text-[var(--primary)] disabled:text-[var(--muted)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {resendWait > 0 ? `Kodni qayta yuborish (${resendWait}s)` : 'Kodni qayta yuborish'}
                </button>
                <span className="text-[var(--border)]">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    setScreen(verifyPurpose === 'register' ? 'register' : 'login')
                  }}
                  className="inline-flex items-center gap-1.5 text-[var(--muted)] hover:text-[var(--text)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {channel === 'email' ? "Manzilni o'zgartirish" : "Raqamni o'zgartirish"}
                </button>
              </div>
            </form>
          </m.main>
        )}

        {/* ================= SCREEN 4: KIRISH / FORGOT PASSWORD ================= */}
        {(screen === 'login' || screen === 'forgot_pw') && (
          <m.main
            key="login"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.25 }}
            className="mx-auto max-w-md px-4 py-10 sm:py-14"
          >
            <div className="glass-panel rounded-[28px] p-6 shadow-xl sm:p-7">
              {screen === 'forgot_pw' ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (!EMAIL_RE.test(email.trim())) return
                    setChannel('email')
                    await sendOtpChallenge('forgot_pw', 'email', email.trim())
                  }}
                  className="space-y-4"
                >
                  <h2 className="text-xl font-extrabold">{isRu ? 'Восстановление пароля' : 'Parolni Gmail orqali tiklash'}</h2>
                  <p className="text-xs text-[var(--muted)]">
                    {isRu ? 'Отправим 6-значный код на ваш Gmail.' : 'Gmail manzilingizga 6 xonali tasdiqlash kodi yuboriladi.'}
                  </p>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ism@gmail.com"
                    className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  {errorMsg && <p className="text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}
                  <button
                    type="submit"
                    disabled={busy || !EMAIL_RE.test(email.trim())}
                    className="glass-cta flex min-h-[44px] w-full items-center justify-center rounded-2xl text-sm font-bold disabled:opacity-50"
                  >
                    {busy ? '...' : 'Kod yuborish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null)
                      setScreen('login')
                    }}
                    className="w-full text-center text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    ← Kirishga qaytish
                  </button>
                </form>
              ) : (
                <>
                  <h2 className="text-center text-2xl font-extrabold">{isRu ? 'Вход в Okulist AI' : 'Hisobga kirish'}</h2>
                  <div className="mt-4 grid grid-cols-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 text-[11px] font-bold">
                    {(
                      [
                        ['password', isRu ? 'Пароль' : 'Parol'],
                        ['otp', isRu ? 'Gmail/SMS' : 'Email kod'],
                        ['telegram', '@okulistAI_bot'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setLoginTab(id)
                          setErrorMsg(null)
                        }}
                        className={`rounded-xl py-2 transition-colors ${
                          loginTab === id ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {loginTab === 'password' && (
                    <form onSubmit={handlePasswordLogin} className="mt-4 space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold">Email / Telefon / Login</label>
                        <input
                          type="text"
                          required
                          value={loginIdent}
                          onChange={(e) => setLoginIdent(e.target.value)}
                          placeholder="ism@gmail.com / tekshiruvchi"
                          className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold">{isRu ? 'Пароль' : 'Parol'}</label>
                        <div className="relative">
                          <input
                            type={showLoginPw ? 'text' : 'password'}
                            required
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="••••••"
                            className="glass-sub w-full rounded-xl py-2.5 pr-10 pl-3.5 text-sm outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPw((v) => !v)}
                            className="absolute top-2.5 right-3 text-[var(--muted)]"
                          >
                            {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      {errorMsg && <p className="text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}
                      <button
                        type="submit"
                        disabled={busy}
                        className="glass-cta flex min-h-[46px] w-full items-center justify-center rounded-2xl text-sm font-bold"
                      >
                        {busy ? '...' : isRu ? 'Войти' : 'Kirish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null)
                          setScreen('forgot_pw')
                        }}
                        className="w-full text-center text-xs font-bold text-[var(--primary)] hover:underline"
                      >
                        {isRu ? 'Забыли пароль?' : 'Parolni unutdingizmi?'}
                      </button>
                    </form>
                  )}

                  {loginTab === 'otp' && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault()
                        await sendOtpChallenge('login_otp', channel, contactValue)
                      }}
                      className="mt-4 space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setChannel('email')}
                          className={`rounded-xl border py-2 ${channel === 'email' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-[var(--border)] text-[var(--muted)]'}`}
                        >
                          Email (Gmail)
                        </button>
                        <button
                          type="button"
                          disabled={!PHONE_OTP_ENABLED}
                          onClick={() => setChannel('phone')}
                          className={`rounded-xl border py-2 disabled:cursor-not-allowed disabled:opacity-45 ${channel === 'phone' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-[var(--border)] text-[var(--muted)]'}`}
                        >
                          {PHONE_OTP_ENABLED ? 'Telefon' : (isRu ? 'SMS скоро' : 'SMS tez orada')}
                        </button>
                      </div>
                      {channel === 'email' ? (
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ism@gmail.com"
                          className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                        />
                      ) : (
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+998 90 123 45 67"
                          className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                        />
                      )}
                      {errorMsg && <p className="text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}
                      <button
                        type="submit"
                        disabled={busy || !isContactValid}
                        className="glass-cta flex min-h-[46px] w-full items-center justify-center rounded-2xl text-sm font-bold disabled:opacity-50"
                      >
                        {busy ? '...' : '6 xonali kod yuborish'}
                      </button>
                    </form>
                  )}

                  {loginTab === 'telegram' && (
                    <form onSubmit={handleTelegramCodeLogin} className="mt-4 space-y-3">
                      <p className="text-xs text-[var(--muted)]">
                        Telegramda <code className="font-bold">@okulistAI_bot</code> ga <code>/code</code> yuboring va 6 xonali kodni kiriting:
                      </p>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted)]" />
                        <input
                          type="text"
                          required
                          value={tgCode}
                          onChange={(e) => setTgCode(e.target.value)}
                          placeholder="482915"
                          className="glass-sub w-full rounded-xl py-2.5 pr-3 pl-9 text-sm font-bold tracking-widest outline-none"
                        />
                      </div>
                      {errorMsg && <p className="text-xs font-semibold text-[var(--bad)]">{errorMsg}</p>}
                      <button
                        type="submit"
                        disabled={busy || tgCode.trim().length < 4}
                        className="glass-cta flex min-h-[46px] w-full items-center justify-center rounded-2xl text-sm font-bold disabled:opacity-50"
                      >
                        {busy ? '...' : 'Telegram bilan kirish'}
                      </button>
                    </form>
                  )}

                  <p className="mt-4 text-center text-xs text-[var(--muted)]">
                    Hali hisobingiz yo‘qmi?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null)
                        setScreen('register')
                      }}
                      className="font-bold text-[var(--primary)] hover:underline"
                    >
                      Ro‘yxatdan o‘tish
                    </button>
                  </p>
                </>
              )}
            </div>
          </m.main>
        )}
      </AnimatePresence>
    </div>
  )
}
