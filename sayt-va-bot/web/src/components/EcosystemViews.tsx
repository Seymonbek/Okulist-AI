import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MapPin,
  Phone,
  Plus,
  QrCode,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  confirmReferralByCode,
  createOrg,
  createReferral,
  downloadOrgCsv,
  getFunnelAnalytics,
  getOrgAnalytics,
  listOrgs,
  listPartnerReferrals,
  listPartners,
} from '../lib/api'
import type {
  FunnelAnalytics,
  LangCode,
  OrgAnalytics,
  Organization,
  Partner,
  Referral,
} from '../types'

interface ReferralLoopCardProps {
  lang: LangCode
  sessionId: string
  isOffline: boolean
}

export function ReferralLoopCard({ lang, sessionId, isOffline }: ReferralLoopCardProps) {
  const [partners, setPartners] = useState<Partner[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [consentShare, setConsentShare] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [referral, setReferral] = useState<Referral | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isOffline || sessionId === 'local-offline') return
    listPartners()
      .then((list) => {
        setPartners(list)
        if (list.length > 0) setSelectedId(list[0].id)
      })
      .catch(() => undefined)
  }, [isOffline, sessionId])

  if (isOffline || sessionId === 'local-offline' || partners.length === 0) return null

  const handleBook = async () => {
    if (!selectedId || !consentShare) return
    setSubmitting(true)
    try {
      const ref = await createReferral({
        session_id: sessionId,
        partner_id: selectedId,
        consent_share: true,
        patient_name: patientName.trim() || undefined,
        contact_phone: contactPhone.trim() || undefined,
      })
      setReferral(ref)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="glass-panel rounded-[24px] p-5">
      <div className="mb-2 flex items-center gap-2">
        <Stethoscope className="h-5 w-5 text-[var(--primary)]" />
        <h3 className="text-base font-bold">
          {lang === 'ru'
            ? 'Запись к специалисту (петля направления)'
            : "Shifokorga yo'naltirish (tashrif halqasi)"}
        </h3>
      </div>
      <p className="text-xs text-[var(--muted)]">
        {lang === 'ru'
          ? 'Вы можете обратиться к любому врачу или государственной поликлинике. Партнёрские клиники отмечены значком «Hamkor».'
          : "Istalgan shifokorga yoki davlat poliklinikasiga bora olasiz. Hamkor klinikalar alohida belgi bilan ko'rsatilgan."}
      </p>

      {referral ? (
        <div className="glass-sub mt-4 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ok)]">
              <CheckCircle2 className="h-4 w-4" />
              {lang === 'ru' ? 'Заявка отправлена' : "Bron so'rovi yuborildi"}
            </span>
            <span className="tabular-nums rounded-full bg-[var(--primary)]/15 px-3 py-1 text-xs font-extrabold text-[var(--primary)]">
              {referral.confirm_code}
            </span>
          </div>
          <p className="mt-2 text-sm font-semibold">{referral.partner_name}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {lang === 'ru'
              ? 'Покажите этот код на ресепшене для подтверждения визита и передачи PDF-отчёта.'
              : "Qabulxonada shu kodni ko'rsating — tashrif tasdiqlanadi va hisobotingiz ochiladi."}
          </p>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {partners.map((p) => {
            const active = selectedId === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`flex flex-col gap-1 rounded-2xl border p-3.5 text-left transition-colors duration-150 ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                    : 'border-[var(--border)] bg-[var(--glass-sub-bg)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{p.name}</span>
                  {p.is_paid_partner ? (
                    <span className="rounded-full bg-[var(--primary)]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                      Hamkor
                    </span>
                  ) : (
                    <span className="rounded-full bg-[var(--ok)]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ok)]">
                      Davlat
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {p.address}
                  </span>
                  {p.working_hours && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {p.working_hours}
                    </span>
                  )}
                  {p.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {p.phone}
                    </span>
                  )}
                </div>
              </button>
            )
          })}

          <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder={lang === 'ru' ? 'Имя (по желанию)' : 'Ismingiz (ixtiyoriy)'}
              className="glass-sub rounded-xl px-3 py-2.5 text-xs outline-none"
            />
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+998 90 ..."
              className="glass-sub rounded-xl px-3 py-2.5 text-xs outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setConsentShare((v) => !v)}
            className="glass-sub flex items-start gap-2.5 rounded-xl p-3 text-left text-xs"
          >
            <span
              className={`mt-0.5 h-4 w-4 shrink-0 rounded border ${
                consentShare
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-[var(--muted)]'
              }`}
            />
            <span>
              {lang === 'ru'
                ? 'Согласен передать имя, контакт и краткий итог скрининга выбранной клинике (удалить переданное уже нельзя).'
                : "Tanlangan klinikaga ism, telefon va skrining xulosasini yuborishga roziman."}
            </span>
          </button>

          <button
            type="button"
            disabled={!consentShare || submitting}
            onClick={handleBook}
            className="glass-cta min-h-[50px] w-full rounded-2xl px-5 text-sm font-bold disabled:opacity-50"
          >
            {submitting
              ? '...'
              : lang === 'ru'
                ? 'Отправить заявку на приём'
                : "Bron so'rovi yuborish"}
          </button>
        </div>
      )}
    </div>
  )
}

interface PartnerPortalViewProps {
  lang: LangCode
  onBack: () => void
}

export function PartnerPortalView({ lang, onBack }: PartnerPortalViewProps) {
  const [referrals, setReferrals] = useState<Referral[]>([])
  const [funnel, setFunnel] = useState<FunnelAnalytics | null>(null)
  const [codeInput, setCodeInput] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  const refresh = useCallback(() => {
    listPartnerReferrals().then(setReferrals).catch(() => undefined)
    getFunnelAnalytics().then(setFunnel).catch(() => undefined)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleConfirm = async (code: string, status: 'attended' | 'no_show') => {
    try {
      const updated = await confirmReferralByCode(code, status)
      setStatusMsg(
        `${updated.confirm_code}: ${status === 'attended' ? '✅ Keldi' : '❌ Kelmadi'}`,
      )
      setCodeInput('')
      refresh()
    } catch {
      setStatusMsg(lang === 'ru' ? 'Код не найден' : 'Kod topilmadi')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* North Star Funnel Card (M6) */}
      {funnel && (
        <div className="glass-panel rounded-[24px] p-5">
          <h2 className="text-lg font-bold">
            {lang === 'ru' ? 'Воронка и North Star (M6)' : 'Voronka va North Star (M2 / M6)'}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="glass-sub rounded-2xl p-3">
              <p className="text-[11px] text-[var(--muted)]">Testlar</p>
              <p className="tabular-nums text-xl font-extrabold">{funnel.completed_sessions}</p>
            </div>
            <div className="glass-sub rounded-2xl p-3">
              <p className="text-[11px] text-[var(--muted)]">Bronlar</p>
              <p className="tabular-nums text-xl font-extrabold">{funnel.referrals_sent}</p>
            </div>
            <div className="glass-sub rounded-2xl p-3">
              <p className="text-[11px] text-[var(--muted)]">Tasdiqlangan</p>
              <p className="tabular-nums text-xl font-extrabold text-[var(--ok)]">
                {funnel.referrals_attended}
              </p>
            </div>
            <div className="glass-sub rounded-2xl p-3">
              <p className="text-[11px] text-[var(--muted)]">Tashrif %</p>
              <p className="tabular-nums text-xl font-extrabold text-[var(--primary)]">
                {funnel.referral_attendance_rate}%
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Confirm by code */}
      <div className="glass-panel rounded-[24px] p-5">
        <div className="mb-2 flex items-center gap-2">
          <QrCode className="h-5 w-5 text-[var(--primary)]" />
          <h3 className="text-base font-bold">
            {lang === 'ru' ? 'Подтвердить визит по коду' : 'Kod orqali tashrifni tasdiqlash'}
          </h3>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="KZM-1234"
            className="glass-sub flex-1 rounded-xl px-3.5 py-2.5 text-sm font-bold uppercase outline-none"
          />
          <button
            type="button"
            disabled={!codeInput.trim()}
            onClick={() => handleConfirm(codeInput.trim(), 'attended')}
            className="glass-cta rounded-xl px-4 text-xs font-bold disabled:opacity-50"
          >
            ✅ Keldi
          </button>
        </div>
        {statusMsg && <p className="mt-2 text-xs font-semibold text-[var(--primary)]">{statusMsg}</p>}
      </div>

      {/* Incoming Referrals List */}
      <div className="glass-panel rounded-[24px] p-5">
        <h3 className="mb-3 text-base font-bold">
          {lang === 'ru' ? 'Входящие направления' : "Kiruvchi yo'naltirishlar"}
        </h3>
        {referrals.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">Hozircha so‘rovlar yo‘q.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {referrals.map((r) => (
              <div
                key={r.id}
                className="glass-sub flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-mono text-xs font-extrabold text-[var(--primary)]">
                      {r.confirm_code}
                    </span>
                    <span className="text-xs font-bold">{r.partner_name}</span>
                  </div>
                  <p className="text-[11px] text-[var(--muted)]">
                    {r.patient_name || 'Anonim'} · {r.contact_phone || '-'} · Holat:{' '}
                    <strong>{r.status}</strong>
                  </p>
                </div>

                {r.status !== 'attended' && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleConfirm(r.confirm_code, 'attended')}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--ok)] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Keldi
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirm(r.confirm_code, 'no_show')}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onBack}
        className="glass-panel min-h-[52px] w-full rounded-[20px] font-semibold"
      >
        {lang === 'ru' ? 'Назад' : 'Orqaga'}
      </button>
    </div>
  )
}

interface OrgDashboardViewProps {
  lang: LangCode
  onStartOperatorTest: (orgId: string) => void
  onBack: () => void
}

export function OrgDashboardView({
  lang,
  onStartOperatorTest,
  onBack,
}: OrgDashboardViewProps) {
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [selectedOrgId, setSelectedOrgId] = useState<string>('')
  const [analytics, setAnalytics] = useState<OrgAnalytics | null>(null)
  const [name, setName] = useState('')
  const [orgType, setOrgType] = useState<'school' | 'mahalla' | 'policlinic' | 'company'>('school')
  const [region, setRegion] = useState('Toshkent')

  const loadOrgs = useCallback(() => {
    listOrgs()
      .then((items) => {
        setOrgs(items)
        if (items.length > 0 && !selectedOrgId) {
          setSelectedOrgId(items[0].id)
        }
      })
      .catch(() => undefined)
  }, [selectedOrgId])

  useEffect(() => {
    loadOrgs()
  }, [loadOrgs])

  useEffect(() => {
    if (!selectedOrgId) return
    getOrgAnalytics(selectedOrgId).then(setAnalytics).catch(() => undefined)
  }, [selectedOrgId])

  const handleCreate = async () => {
    if (!name.trim()) return
    const created = await createOrg({ name: name.trim(), type: orgType, region })
    setOrgs((prev) => [created, ...prev])
    setSelectedOrgId(created.id)
    setName('')
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Create Organization */}
      <div className="glass-panel rounded-[24px] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[var(--primary)]" />
          <h2 className="text-lg font-bold">
            {lang === 'ru' ? 'Организации и режим оператора (M3)' : 'Tashkilot va Operator rejimi (M3)'}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === 'ru' ? 'Название (напр. Школа №12)' : 'Nomi (masalan: 12-maktab)'}
            className="glass-sub rounded-xl px-3 py-2 text-xs outline-none sm:col-span-2"
          />
          <select
            value={orgType}
            onChange={(e) => setOrgType(e.target.value as typeof orgType)}
            className="glass-sub rounded-xl px-3 py-2 text-xs outline-none"
          >
            <option value="school">Maktab</option>
            <option value="mahalla">Mahalla</option>
            <option value="policlinic">Poliklinika</option>
            <option value="company">Korxona</option>
          </select>
        </div>

        <div className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Hudud"
            className="glass-sub flex-1 rounded-xl px-3 py-2 text-xs outline-none"
          />
          <button
            type="button"
            onClick={handleCreate}
            className="glass-cta inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <Plus className="h-4 w-4" /> Yaratish
          </button>
        </div>
      </div>

      {/* Select Org + Analytics */}
      {orgs.length > 0 && (
        <div className="glass-panel rounded-[24px] p-5">
          <div className="mb-3 flex flex-wrap gap-2">
            {orgs.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setSelectedOrgId(o.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  selectedOrgId === o.id
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--glass-sub-bg)]'
                }`}
              >
                {o.name}
              </button>
            ))}
          </div>

          {analytics && (
            <div className="flex flex-col gap-3">
              {analytics.privacy_locked ? (
                <div className="glass-sub flex items-start gap-2.5 rounded-2xl p-4 text-xs">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" />
                  <div>
                    <p className="font-bold">
                      Maxfiylik himoyasi faol ({analytics.total_tests}/{analytics.privacy_min_group})
                    </p>
                    <p className="mt-1 text-[var(--muted)]">
                      Individual natijalarni oshkor qilmaslik uchun agregat statistika kamida{' '}
                      {analytics.privacy_min_group} ta tugallangan testdan keyin ochiladi.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="glass-sub rounded-2xl p-3">
                      <p className="text-[11px] text-[var(--muted)]">Jami test</p>
                      <p className="tabular-nums text-xl font-extrabold">{analytics.total_tests}</p>
                    </div>
                    <div className="glass-sub rounded-2xl p-3">
                      <p className="text-[11px] text-[var(--ok)]">Yashil</p>
                      <p className="tabular-nums text-xl font-extrabold text-[var(--ok)]">
                        {analytics.green_count}
                      </p>
                    </div>
                    <div className="glass-sub rounded-2xl p-3">
                      <p className="text-[11px] text-[var(--warn)]">Sariq</p>
                      <p className="tabular-nums text-xl font-extrabold text-[var(--warn)]">
                        {analytics.yellow_count}
                      </p>
                    </div>
                    <div className="glass-sub rounded-2xl p-3">
                      <p className="text-[11px] text-[var(--bad)]">Qizil</p>
                      <p className="tabular-nums text-xl font-extrabold text-[var(--bad)]">
                        {analytics.red_count}
                      </p>
                    </div>
                  </div>
                  <div className="glass-sub flex items-center justify-between rounded-2xl px-4 py-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
                      Yo‘naltirilgan: {analytics.referred_count} · Keldi: {analytics.attended_count} (
                      {analytics.attendance_rate}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadOrgCsv(analytics.org_id)}
                      className="inline-flex items-center gap-1 font-bold text-[var(--primary)]"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </button>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => onStartOperatorTest(analytics.org_id)}
                className="glass-cta min-h-[50px] w-full rounded-2xl px-5 text-sm font-bold"
              >
                {lang === 'ru'
                  ? 'Начать тест в режиме оператора'
                  : 'Shu tashkilot uchun Operator testini boshlash'}
              </button>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        className="glass-panel min-h-[52px] w-full rounded-[20px] font-semibold"
      >
        {lang === 'ru' ? 'Назад' : 'Orqaga'}
      </button>
    </div>
  )
}

