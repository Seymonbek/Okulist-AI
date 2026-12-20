import {
  Activity,
  Bot,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  History,
  Home,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Save,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  changePassword,
  exportMyData,
  grantConsent,
  listConsents,
  listLocations,
  loginByLinkCode,
  requestEmailOtp,
  revokeConsent,
  staffLogin,
  updateProfile,
  verifyEmailOtp,
} from '../lib/api'
import type {
  ConsentItem,
  LangCode,
  LocationItem,
  MeOverview,
  Profile,
  User,
} from '../types'

interface ProfileViewProps {
  lang: LangCode
  user: User | null
  profile: Profile | null
  overview: MeOverview | null
  isOffline: boolean
  onAuthSynced: (payload: {
    user: User
    default_profile_id: string
  }) => Promise<void>
  onRefreshOverview: () => Promise<void>
  onOpenHistory: () => void
  onOpenExercises: () => void
  onOpenSettings?: () => void
  onLogout?: () => void
  onBack: () => void
}

export function ProfileView({
  lang,
  user,
  profile,
  overview,
  isOffline,
  onAuthSynced,
  onRefreshOverview,
  onOpenHistory,
  onOpenExercises,
  onOpenSettings,
  onLogout,
  onBack,
}: ProfileViewProps) {
  const isRu = lang === 'ru'
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [birthYear, setBirthYear] = useState(
    profile?.birth_year != null ? String(profile.birth_year) : '',
  )
  const [usesGlasses, setUsesGlasses] = useState<boolean>(Boolean(profile?.uses_glasses))
  const [gender, setGender] = useState<'female' | 'male' | 'undisclosed'>(profile?.gender ?? 'undisclosed')
  const [guardianName, setGuardianName] = useState(profile?.guardian_name ?? '')
  const [guardianConsent, setGuardianConsent] = useState(false)

  // Faza 1: Cascading Locations
  const [regions, setRegions] = useState<LocationItem[]>([])
  const [districts, setDistricts] = useState<LocationItem[]>([])
  const [mahallas, setMahallas] = useState<LocationItem[]>([])
  const [regionId, setRegionId] = useState<string>(profile?.region_id ?? '')
  const [districtId, setDistrictId] = useState<string>(profile?.district_id ?? '')
  const [mahallaId, setMahallaId] = useState<string>(profile?.mahalla_id ?? '')

  // Faza 1: Consents
  const [consents, setConsents] = useState<ConsentItem[]>([])

  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null)
  const [profileErrMsg, setProfileErrMsg] = useState<string | null>(null)

  const [linkCode, setLinkCode] = useState('')
  const [linking, setLinking] = useState(false)
  const [linkMsg, setLinkMsg] = useState<string | null>(null)
  const [linkErr, setLinkErr] = useState<string | null>(null)

  // Google / Gmail OTP Login & Notifications
  const [otpName, setOtpName] = useState('')
  const [otpEmail, setOtpEmail] = useState('')
  const [otpRequested, setOtpRequested] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null)
  const [otpBusy, setOtpBusy] = useState(false)
  const [otpErr, setOtpErr] = useState<string | null>(null)
  const [otpOk, setOtpOk] = useState<string | null>(null)

  // Staff login: Tekshiruvchi + Super Admin
  const [staffOpen, setStaffOpen] = useState(false)
  const [staffUsername, setStaffUsername] = useState('')
  const [staffPassword, setStaffPassword] = useState('')
  const [staffBusy, setStaffBusy] = useState(false)
  const [staffErr, setStaffErr] = useState<string | null>(null)
  const [staffOk, setStaffOk] = useState<string | null>(null)

  // Account Password Set / Change
  const [curPw, setCurPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [newPwConfirm, setNewPwConfirm] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [pwErr, setPwErr] = useState<string | null>(null)
  const [pwOk, setPwOk] = useState<string | null>(null)

  const parsedBirth = birthYear.trim() ? Number(birthYear.trim()) : null
  const isMinorAge = parsedBirth !== null && new Date().getFullYear() - parsedBirth < 18

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '')
    setBirthYear(profile?.birth_year != null ? String(profile.birth_year) : '')
    setUsesGlasses(Boolean(profile?.uses_glasses))
    setRegionId(profile?.region_id ?? '')
    setDistrictId(profile?.district_id ?? '')
    setMahallaId(profile?.mahalla_id ?? '')
    setGuardianName(profile?.guardian_name ?? '')
  }, [profile])

  useEffect(() => {
    if (isOffline) return
    listLocations('region').then(setRegions).catch(() => undefined)
  }, [isOffline])

  useEffect(() => {
    if (isOffline || !regionId) {
      setDistricts([])
      return
    }
    listLocations('district', regionId).then(setDistricts).catch(() => undefined)
  }, [isOffline, regionId])

  useEffect(() => {
    if (isOffline || !districtId) {
      setMahallas([])
      return
    }
    listLocations('mahalla', districtId).then(setMahallas).catch(() => undefined)
  }, [isOffline, districtId])

  useEffect(() => {
    if (isOffline || !profile?.id || profile.id === 'local-profile') return
    listConsents(profile.id).then(setConsents).catch(() => undefined)
  }, [isOffline, profile?.id])

  const hasActive = (type: ConsentItem['consent_type']) =>
    consents.some((c) => c.consent_type === type && c.revoked_at === null)

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || isOffline) return
    setSavingProfile(true)
    setProfileSavedMsg(null)
    setProfileErrMsg(null)
    try {
      const yr = birthYear.trim() ? Number(birthYear.trim()) : undefined
      await updateProfile(profile.id, {
        display_name: displayName.trim() || undefined,
        birth_year: yr,
        uses_glasses: usesGlasses,
        gender,
        region_id: regionId || undefined,
        district_id: districtId || undefined,
        mahalla_id: mahallaId || undefined,
        guardian_name: guardianName.trim() || undefined,
        guardian_consent: isMinorAge ? guardianConsent : undefined,
      })
      await onRefreshOverview()
      setConsents(await listConsents(profile.id).catch(() => consents))
      setProfileSavedMsg(isRu ? 'Профиль и территория сохранены ✓' : 'Profil va hudud saqlandi ✓')
    } catch (err) {
      setProfileErrMsg(err instanceof Error ? err.message : 'Saqlashda xatolik')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleToggleConsent = async (type: ConsentItem['consent_type']) => {
    if (!profile || isOffline) return
    if (hasActive(type)) {
      await revokeConsent(profile.id, type)
    } else {
      await grantConsent(profile.id, type)
    }
    setConsents(await listConsents(profile.id))
  }

  const handleExportData = async () => {
    if (isOffline) return
    const data = await exportMyData()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `okulist_ai_malumotlar_${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const handleLinkBot = async (e: React.FormEvent) => {
    e.preventDefault()
    if (linkCode.trim().length < 4) return
    setLinking(true)
    setLinkErr(null)
    setLinkMsg(null)
    try {
      const res = await loginByLinkCode(linkCode.trim(), lang, Boolean(user))
      await onAuthSynced({ user: res.user, default_profile_id: res.default_profile_id })
      setLinkCode('')
      setLinkMsg(
        isRu
          ? 'Связано с @okulistAI_bot ✓'
          : '@okulistAI_bot bilan muvaffaqiyatli ulandi ✓',
      )
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : "Kod noto'g'ri yoki muddati tugagan")
    } finally {
      setLinking(false)
    }
  }

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!otpEmail.trim().includes('@')) return
    setOtpBusy(true)
    setOtpErr(null)
    setOtpOk(null)
    try {
      const res = await requestEmailOtp(otpEmail.trim(), lang)
      setOtpRequested(true)
      setDevPreviewCode(res.dev_preview_code ?? null)
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : 'Gmailga kod yuborishda xatolik')
    } finally {
      setOtpBusy(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (otpCode.trim().length < 4) return
    setOtpBusy(true)
    setOtpErr(null)
    try {
      const res = await verifyEmailOtp({
        email: otpEmail.trim(),
        code: otpCode.trim(),
        full_name: otpName.trim() || undefined,
        lang,
      })
      await onAuthSynced({ user: res.user, default_profile_id: res.default_profile_id })
      setOtpRequested(false)
      setOtpCode('')
      setDevPreviewCode(null)
      setOtpOk(
        isRu
          ? 'Gmail подтверждён! Теперь отчёты, PDF и заключения будут приходить на почту ✓'
          : 'Gmail tasdiqlandi! Endi PDF hisobotlar va Tekshiruvchi xulosalari emailingizga boradi ✓',
      )
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : "Tasdiqlash kodi noto'g'ri")
    } finally {
      setOtpBusy(false)
    }
  }

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!staffUsername.trim() || !staffPassword) return
    setStaffBusy(true)
    setStaffErr(null)
    setStaffOk(null)
    try {
      const res = await staffLogin(staffUsername.trim(), staffPassword)
      await onAuthSynced({ user: res.user, default_profile_id: res.default_profile_id })
      setStaffPassword('')
      setStaffOk(
        isRu
          ? 'Вход выполнен: Проверяющий + Super Admin ✓'
          : 'Tekshiruvchi + Super Admin sifatida kirdingiz ✓',
      )
    } catch (err) {
      setStaffErr(err instanceof Error ? err.message : "Login yoki parol noto'g'ri")
    } finally {
      setStaffBusy(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPw.length < 6) {
      setPwErr(isRu ? 'Новый пароль минимум 6 символов' : 'Yangi parol kamida 6 belgidan iborat bo‘lsin')
      return
    }
    if (newPw !== newPwConfirm) {
      setPwErr(isRu ? 'Пароли не совпадают' : 'Yangi parollar bir xil emas')
      return
    }
    setPwBusy(true)
    setPwErr(null)
    setPwOk(null)
    try {
      await changePassword(user?.has_password ? curPw : undefined, newPw)
      setCurPw('')
      setNewPw('')
      setNewPwConfirm('')
      await onRefreshOverview()
      setPwOk(
        isRu
          ? 'Пароль успешно сохранён ✓'
          : 'Parol muvaffaqiyatli saqlandi ✓',
      )
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : "Parolni o'zgartirishda xatolik")
    } finally {
      setPwBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Top Clean Header matching Handoff Image 1 Panel 5 */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{isRu ? 'Профиль' : 'Profil'}</h1>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={isRu ? 'Настройки' : 'Sozlamalar'}
            className="glass-panel flex h-10 w-10 items-center justify-center rounded-full text-[var(--text)] hover:border-[var(--primary)]/40"
          >
            <Settings className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Patient Identity Header */}
      <div className="glass-panel rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--primary)]">
              <UserCheck className="h-8 w-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold">
                  {profile?.display_name || (isRu ? 'Личный профиль' : 'Shaxsiy profilim')}
                </h2>
                {user?.telegram_linked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <Bot className="h-3.5 w-3.5" />
                    {user.telegram_username ? `@${user.telegram_username}` : '@okulistAI_bot ✓'}
                  </span>
                )}
                {user?.phone_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-600 dark:text-sky-400">
                    +{user.phone} ✓
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-medium text-[var(--muted)]">
                {profile?.birth_year
                  ? isRu
                    ? `Год рождения: ${profile.birth_year}`
                    : `Tug'ilgan yil: ${profile.birth_year}`
                  : isRu
                    ? 'Укажите год рождения ниже'
                    : "Tug'ilgan yilingizni kiriting"}
              </p>
              {profile?.location_label && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-[var(--primary)]">
                  <MapPin className="h-3.5 w-3.5" />
                  {profile.location_label}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportData}
              disabled={isOffline}
              className="glass-sub inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5 text-[var(--primary)]" />
              {isRu ? 'Экспорт' : 'Eksport JSON'}
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="glass-sub inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
            >
              <History className="h-3.5 w-3.5 text-[var(--primary)]" />
              {isRu ? 'История' : 'Tarix va PDF'}
            </button>
            <button
              type="button"
              onClick={onOpenExercises}
              className="glass-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isRu ? 'Отдых' : "Ko'z mashqlari"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="glass-sub rounded-2xl p-3">
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              {isRu ? 'Завершено тестов' : 'Yakunlangan testlar'}
            </span>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-[var(--primary)]">
              {overview?.sessions_count ?? 0}
            </p>
          </div>
          <div className="glass-sub rounded-2xl p-3">
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              {isRu ? 'Упражнений сегодня' : 'Bugungi mashqlar'}
            </span>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-emerald-500">
              {overview?.exercises_today ?? 0}
            </p>
          </div>
          <div className="glass-sub rounded-2xl p-3">
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              {isRu ? 'Серия дней' : 'Streak'}
            </span>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-amber-500">
              {overview?.streak_days ?? 0} 🔥
            </p>
          </div>
          <div className="glass-sub rounded-2xl p-3">
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              {isRu ? 'Минут отдыха' : "Ko'z dami"}
            </span>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-[var(--accent-sky)]">
              {overview?.exercise_minutes_total ?? 0} min
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Personal Info + Viloyat/Tuman/Mahalla + Guardian + Consents */}
        <form onSubmit={handleSaveProfile} className="glass-panel flex flex-col justify-between rounded-[26px] p-5 sm:p-6">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Eye className="h-5 w-5 text-[var(--primary)]" />
              <h3 className="text-base font-bold">
                {isRu ? 'Профиль и территория (область/махалля)' : 'Shaxsiy profil va hudud'}
              </h3>
            </div>

            <div className="flex flex-col gap-3">
              <label className="text-xs font-semibold">
                {isRu ? 'Имя и фамилия' : 'Ism va familiya'}
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="glass-sub mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold">
                  {isRu ? 'Год рождения' : "Tug'ilgan yil"}
                  <input
                    type="number"
                    min={1910}
                    max={new Date().getFullYear()}
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    className="glass-sub mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </label>
                <div className="text-xs font-semibold">
                  <span>{isRu ? 'Очки / линзы' : "Ko'zoynak / linza"}</span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
                    {[
                      [true, isRu ? 'Да' : 'Ha'],
                      [false, isRu ? 'Нет' : "Yo'q"],
                    ].map(([val, lbl]) => (
                      <button
                        key={String(val)}
                        type="button"
                        onClick={() => setUsesGlasses(Boolean(val))}
                        className={`min-h-[40px] rounded-xl text-xs font-bold ${
                          usesGlasses === val ? 'bg-[var(--primary)] text-white' : 'glass-sub'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="text-xs font-semibold">
                {isRu ? 'Пол (по желанию)' : 'Jins (ixtiyoriy)'}
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as typeof gender)}
                  className="glass-sub mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                >
                  <option value="undisclosed">{isRu ? 'Не указано' : 'Ko‘rsatilmagan'}</option>
                  <option value="female">{isRu ? 'Женский' : 'Ayol'}</option>
                  <option value="male">{isRu ? 'Мужской' : 'Erkak'}</option>
                </select>
              </label>

              {/* Region -> District -> Mahalla structured list matching Handoff Panel 5 */}
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]/75">
                <div className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                      {isRu ? 'Область' : 'Viloyat'}
                    </span>
                    <select
                      aria-label="Viloyat"
                      value={regionId}
                      onChange={(e) => {
                        setRegionId(e.target.value)
                        setDistrictId('')
                        setMahallaId('')
                      }}
                      className="min-h-[40px] w-full cursor-pointer bg-transparent text-sm font-bold outline-none"
                    >
                      <option value="">{isRu ? 'Выберите область' : 'Viloyat tanlang'}</option>
                      {regions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {isRu ? r.name_ru : r.name_uz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                      {isRu ? 'Район / город' : 'Tuman'}
                    </span>
                    <select
                      aria-label="Tuman"
                      disabled={!regionId}
                      value={districtId}
                      onChange={(e) => {
                        setDistrictId(e.target.value)
                        setMahallaId('')
                      }}
                      className="min-h-[40px] w-full cursor-pointer bg-transparent text-sm font-bold outline-none disabled:opacity-50"
                    >
                      <option value="">{isRu ? 'Выберите район' : 'Tuman / shahar tanlang'}</option>
                      {districts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {isRu ? d.name_ru : d.name_uz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-[var(--primary)]">
                    <Home className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                      {isRu ? 'Махалля' : 'Mahalla'}
                    </span>
                    <select
                      aria-label="Mahalla"
                      disabled={!districtId}
                      value={mahallaId}
                      onChange={(e) => setMahallaId(e.target.value)}
                      className="min-h-[40px] w-full cursor-pointer bg-transparent text-sm font-bold outline-none disabled:opacity-50"
                    >
                      <option value="">{isRu ? 'Выберите махаллю' : 'Mahalla tanlang'}</option>
                      {mahallas.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isRu ? m.name_ru : m.name_uz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {isMinorAge && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
                  <p className="font-bold text-amber-500">
                    {isRu ? 'Для несовершеннолетних (<18) требуется согласие опекуна:' : 'Voyaga yetmaganlar uchun vasiy roziligi shart:'}
                  </p>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder={isRu ? 'ФИО родителя / опекуна' : 'Ota-ona / vasiy ismi'}
                    className="glass-sub mt-2 w-full rounded-xl px-3 py-2 text-xs outline-none"
                  />
                  <label className="mt-2 flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={guardianConsent || hasActive('guardian')}
                      onChange={(e) => setGuardianConsent(e.target.checked)}
                    />
                    {isRu ? 'Я родитель / законный представитель и даю согласие' : 'Men ota-ona/vasiyman va skriningga roziman'}
                  </label>
                </div>
              )}

              {/* Consent Manager */}
              <div className="mt-2 space-y-2 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-bold text-[var(--muted)]">
                  {isRu ? 'Управление согласиями (можно отозвать):' : 'Roziliklarni boshqarish (istalgan vaqt qaytarish mumkin):'}
                </p>
                {[
                  {
                    type: 'doctor_access' as const,
                    labelUz: 'Tekshiruvchiga natijani ko‘rishga rozilik',
                    labelRu: 'Доступ проверяющего к моим результатам',
                  },
                  {
                    type: 'external_ai' as const,
                    labelUz: 'Tashqi AI provayderga anonim tahlil uchun ruxsat',
                    labelRu: 'Разрешить внешний AI-анализ (без имени/телефона)',
                  },
                ].map((c) => {
                  const active = hasActive(c.type)
                  return (
                    <div key={c.type} className="glass-sub flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-xs">
                      <span className="font-medium">{isRu ? c.labelRu : c.labelUz}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        onClick={() => handleToggleConsent(c.type)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          active ? 'bg-[var(--primary)]' : 'bg-black/15 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            active ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="mt-4">
            {profileSavedMsg && (
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                <CheckCircle2 className="h-4 w-4" />
                {profileSavedMsg}
              </p>
            )}
            {profileErrMsg && (
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--bad)]">
                <ShieldAlert className="h-4 w-4" />
                {profileErrMsg}
              </p>
            )}
            <button
              type="submit"
              disabled={savingProfile || isOffline}
              className="glass-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? '...' : isRu ? 'Сохранить профиль' : 'Profilni saqlash'}
            </button>
          </div>
        </form>

        {/* Right: Verified Phone OTP Login + Telegram Link Code + Audit */}
        <div className="flex flex-col gap-4">
          <form onSubmit={handleLinkBot} className="glass-panel rounded-[26px] p-5">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-[var(--accent-sky)]" />
              <h3 className="text-base font-bold">
                {isRu ? 'Связать с @okulistAI_bot (/code)' : '@okulistAI_bot bilan ulash (/code)'}
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {isRu
                ? 'Введите 6-значный одноразовый код из бота @okulistAI_bot (ограничение попыток включено).'
                : "@okulistAI_bot ga /code yuboring va bir martalik kodni kiriting — profil, tarix va PDF birlashadi."}
            </p>
            <div className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted)]" />
                <input
                  type="text"
                  maxLength={10}
                  value={linkCode}
                  onChange={(e) => setLinkCode(e.target.value)}
                  placeholder="482915"
                  className="glass-sub w-full rounded-xl py-2.5 pr-3 pl-9 text-sm font-bold tracking-widest outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={linking || linkCode.trim().length < 4}
                className="glass-cta min-h-[42px] rounded-xl px-4 text-xs font-bold disabled:opacity-50"
              >
                {linking ? '...' : isRu ? 'Связать' : 'Ulash'}
              </button>
            </div>
            {linkMsg && <p className="mt-2 text-xs font-bold text-emerald-500">{linkMsg}</p>}
            {linkErr && <p className="mt-2 text-xs font-semibold text-[var(--bad)]">{linkErr}</p>}
          </form>

          {/* Verified 2-step Gmail / Google SMTP OTP Auth */}
          <div className="glass-panel rounded-[26px] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[var(--primary)]" />
                <h3 className="text-base font-bold">
                  {isRu ? 'Вход и уведомления по Gmail' : 'Google (Gmail) orqali kirish va PDF olish'}
                </h3>
              </div>
              {user?.email && user?.email_verified && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500">
                  {user.email} ✓
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {isRu
                ? 'На ваш Gmail придёт 6-значный код. Затем можно связать Telegram и получать PDF-отчёты и заключения на почту.'
                : 'Gmail manzilingizga 6 xonali kod boradi. Keyin Telegram bilan ulashingiz va barcha PDF hisobot hamda tashxislarni Gmailga olishingiz mumkin.'}
            </p>

            {!otpRequested ? (
              <form onSubmit={handleRequestOtp} className="mt-3 space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={otpName}
                    onChange={(e) => setOtpName(e.target.value)}
                    placeholder={isRu ? 'Имя (для нового профиля)' : 'Ismingiz (yangi profil uchun)'}
                    className="glass-sub rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted)]" />
                    <input
                      type="email"
                      required
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="ism@gmail.com"
                      className="glass-sub w-full rounded-xl py-2.5 pr-3 pl-9 text-sm outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={otpBusy}
                  className="glass-sub flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold text-[var(--primary)]"
                >
                  <LogIn className="h-4 w-4" />
                  {otpBusy ? '...' : isRu ? 'Отправить код на Gmail' : 'Gmailga tasdiqlash kodi yuborish'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-3 space-y-2">
                <p className="text-xs text-[var(--muted)]">
                  {isRu ? 'Код отправлен на:' : 'Kod yuborildi:'} <strong>{otpEmail}</strong>{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setOtpRequested(false)
                      setOtpCode('')
                    }}
                    className="ml-1 font-bold text-[var(--primary)] underline"
                  >
                    {isRu ? 'Изменить' : "O'zgartirish"}
                  </button>
                </p>
                {devPreviewCode && (
                  <p className="rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-500">
                    Dev sinov OTP kodi: <code className="tracking-widest">{devPreviewCode}</code>
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="glass-sub flex-1 rounded-xl px-3.5 py-2.5 text-sm font-bold tracking-widest outline-none"
                  />
                  <button
                    type="submit"
                    disabled={otpBusy}
                    className="glass-cta rounded-xl px-4 text-xs font-bold"
                  >
                    {otpBusy ? '...' : isRu ? 'Подтвердить' : 'Tasdiqlash'}
                  </button>
                </div>
              </form>
            )}
            {otpOk && <p className="mt-2 text-xs font-bold text-emerald-500">{otpOk}</p>}
            {otpErr && <p className="mt-2 text-xs font-semibold text-[var(--bad)]">{otpErr}</p>}
          </div>

          {/* Tekshiruvchi / Super Admin Access */}
          <div className="glass-panel rounded-[26px] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                <h3 className="text-sm font-bold">
                  {isRu ? 'Вход Проверяющего / Super Admin' : 'Tekshiruvchi / Super Admin kirishi'}
                </h3>
              </div>
              {user?.role === 'platform_admin' ? (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                  Super Admin · Tekshiruvchi ✓
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setStaffOpen((prev) => !prev)}
                  className="text-xs font-bold text-[var(--primary)] underline-offset-2 hover:underline"
                >
                  {staffOpen ? (isRu ? 'Скрыть' : 'Yopish') : (isRu ? 'Войти' : 'Kirish')}
                </button>
              )}
            </div>
            {(staffOpen || user?.role === 'platform_admin') && (
              <form onSubmit={handleStaffLogin} className="mt-3 space-y-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={staffUsername}
                    onChange={(e) => setStaffUsername(e.target.value)}
                    placeholder="Login (tekshiruvchi)"
                    className="glass-sub rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="password"
                    required
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder={isRu ? 'Пароль' : 'Parol'}
                    className="glass-sub rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={staffBusy}
                  className="glass-cta flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold"
                >
                  <LogIn className="h-4 w-4" />
                  {staffBusy ? '...' : isRu ? 'Войти в панель администратора' : 'Tekshiruvchi / Super Admin paneliga kirish'}
                </button>
                {staffOk && <p className="text-xs font-bold text-emerald-500">{staffOk}</p>}
                {staffErr && <p className="text-xs font-semibold text-[var(--bad)]">{staffErr}</p>}
              </form>
            )}
          </div>

          {/* Parol o'rnatish / Parolni o'zgartirish */}
          <div className="glass-panel rounded-[26px] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[var(--primary)]" />
                <h3 className="text-sm font-bold">
                  {user?.has_password
                    ? isRu
                      ? 'Сменить пароль'
                      : "Parolni o'zgartirish"
                    : isRu
                      ? 'Установить пароль входа'
                      : "Kirish parolini o'rnatish"}
                </h3>
              </div>
              {user?.has_password && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500">
                  Parol yoqilgan ✓
                </span>
              )}
            </div>
            <form onSubmit={handleChangePassword} className="mt-3 space-y-2.5">
              {user?.has_password && (
                <input
                  type="password"
                  required
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder={isRu ? 'Текущий пароль' : 'Joriy parol'}
                  className="glass-sub w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder={isRu ? 'Новый пароль (мин. 6)' : 'Yangi parol (min. 6)'}
                  className="glass-sub rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPwConfirm}
                  onChange={(e) => setNewPwConfirm(e.target.value)}
                  placeholder={isRu ? 'Повторите пароль' : 'Parolni tasdiqlang'}
                  className="glass-sub rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className="glass-sub flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold text-[var(--primary)]"
              >
                <Lock className="h-4 w-4" />
                {pwBusy ? '...' : user?.has_password ? (isRu ? 'Обновить пароль' : "Parolni o'zgartirish") : (isRu ? 'Сохранить пароль' : 'Parolni saqlash')}
              </button>
              {pwOk && <p className="text-xs font-bold text-emerald-500">{pwOk}</p>}
              {pwErr && <p className="text-xs font-semibold text-[var(--bad)]">{pwErr}</p>}
            </form>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onBack}
          className="glass-panel flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-[20px] px-6 text-sm font-semibold"
        >
          <Activity className="h-4 w-4 text-[var(--primary)]" />
          {isRu ? 'На главную' : 'Bosh sahifaga qaytish'}
        </button>
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="glass-panel flex min-h-[50px] items-center justify-center gap-2 rounded-[20px] px-5 text-sm font-bold text-[var(--bad)] hover:bg-[var(--bad)]/10"
          >
            <LogOut className="h-4 w-4" />
            {isRu ? 'Выйти' : 'Chiqish'}
          </button>
        )}
      </div>
    </div>
  )
}
