import { m as MotionM } from 'framer-motion'
import { formatDate } from '../lib/dateFormat'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  type AdminOverview,
  createAiChat,
  getAdminOverview,
  getAiMessages,
  getDoctorAreaStats,
  getDoctorMe,
  getDoctorPatientDetail,
  grantConsent,
  listAiChats,
  listAvailableDoctors,
  listCareMessages,
  listCareRelationships,
  listCareThreads,
  listConsents,
  listDoctorPatients,
  requestDoctorCare,
  revokeCareRelationship,
  revokeConsent,
  sendAiMessage,
  sendCareMessage,
  upsertClinicalReview,
} from '../lib/api'
import type {
  AiConversation,
  AiMessage,
  CareMessage,
  CareRelationship,
  CareThread,
  DoctorPatientDetail,
  DoctorPatientListItem,
  DoctorSummary,
  LangCode,
  User,
} from '../types'

interface CareAndChatViewProps {
  lang: LangCode
  user: User | null
  profileId: string
  regionId?: string | null
  isOffline: boolean
  initialTab?: 'ai' | 'care' | 'doctor_panel'
  reviewerOnly?: boolean
  onBack: () => void
}

export function CareAndChatView({
  lang,
  user,
  profileId,
  regionId,
  isOffline,
  initialTab = 'ai',
  reviewerOnly = false,
  onBack,
}: CareAndChatViewProps) {
  const isRu = lang === 'ru'
  const isSuperAdmin = user?.role === 'platform_admin'
  const isVerifiedDoctor = user?.role === 'doctor' || isSuperAdmin
  const [tab, setTab] = useState<'ai' | 'care' | 'doctor_panel'>(
    initialTab === 'doctor_panel' && !isVerifiedDoctor ? 'ai' : initialTab,
  )

  // --- Faza 5: Grounded AI Chat state ---
  const [aiConv, setAiConv] = useState<AiConversation | null>(null)
  const [aiMsgs, setAiMsgs] = useState<AiMessage[]>([])
  const [aiInput, setAiInput] = useState('')
  const [aiSending, setAiSending] = useState(false)
  const [externalAiActive, setExternalAiActive] = useState(false)
  const [togglingConsent, setTogglingConsent] = useState(false)
  const aiEndRef = useRef<HTMLDivElement | null>(null)

  // --- Faza 6 & 8: Patient Care Relationships & Doctor Chat ---
  const [doctors, setDoctors] = useState<DoctorSummary[]>([])
  const [rels, setRels] = useState<CareRelationship[]>([])
  const [threads, setThreads] = useState<CareThread[]>([])
  const [activeThreadId, setActiveThreadId] = useState<string>('')
  const [careMsgs, setCareMsgs] = useState<CareMessage[]>([])
  const [careInput, setCareInput] = useState('')
  const [careSending, setCareSending] = useState(false)

  // --- Faza 7: Verified Doctor Portal state ---
  const [docMe, setDocMe] = useState<DoctorSummary | null>(null)
  const [areaStats, setAreaStats] = useState<Record<string, unknown> | null>(null)
  const [docPatients, setDocPatients] = useState<DoctorPatientListItem[]>([])
  const [selectedPatient, setSelectedPatient] = useState<DoctorPatientDetail | null>(null)
  const [reviewStatus, setReviewStatus] = useState<
    'reviewed' | 'retest_requested' | 'appointment_recommended' | 'closed'
  >('reviewed')
  const [reviewNote, setReviewNote] = useState('')
  const [reviewSaved, setReviewSaved] = useState(false)
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null)

  // Load Faza 5 AI Conversation & external_ai consent state
  useEffect(() => {
    if (reviewerOnly || isOffline || !profileId || profileId === 'local-profile') return
    listConsents(profileId)
      .then((cs) =>
        setExternalAiActive(cs.some((c) => c.consent_type === 'external_ai' && c.revoked_at === null)),
      )
      .catch(() => undefined)
    listAiChats(profileId)
      .then(async (list) => {
        const conv = list[0] ?? (await createAiChat(profileId))
        setAiConv(conv)
        setAiMsgs(await getAiMessages(conv.id))
      })
      .catch(() => undefined)
  }, [isOffline, profileId, reviewerOnly])

  const handleToggleExternalAi = async () => {
    if (isOffline || !profileId || togglingConsent) return
    setTogglingConsent(true)
    try {
      if (externalAiActive) {
        await revokeConsent(profileId, 'external_ai')
        setExternalAiActive(false)
      } else {
        await grantConsent(profileId, 'external_ai')
        setExternalAiActive(true)
      }
    } finally {
      setTogglingConsent(false)
    }
  }

  // Load Faza 6 & 8 Doctors, Relationships, Threads
  useEffect(() => {
    if (reviewerOnly || isOffline || !profileId || profileId === 'local-profile') return
    listAvailableDoctors(regionId || undefined).then(setDoctors).catch(() => undefined)
    listCareRelationships(profileId).then(setRels).catch(() => undefined)
    listCareThreads()
      .then((th) => {
        setThreads(th)
        if (th[0] && !activeThreadId) setActiveThreadId(th[0].id)
      })
      .catch(() => undefined)
  }, [activeThreadId, isOffline, profileId, regionId, reviewerOnly])

  // Load Faza 7 Doctor Portal & Super Admin Overview
  useEffect(() => {
    if (isOffline || !isVerifiedDoctor) return
    getDoctorMe().then(setDocMe).catch(() => undefined)
    getDoctorAreaStats().then(setAreaStats).catch(() => undefined)
    listDoctorPatients().then(setDocPatients).catch(() => undefined)
    if (isSuperAdmin && !reviewerOnly) {
      getAdminOverview().then(setAdminOverview).catch(() => undefined)
    }
  }, [isOffline, isVerifiedDoctor, isSuperAdmin, reviewerOnly])

  useEffect(() => {
    if (!activeThreadId || isOffline) return
    listCareMessages(activeThreadId).then(setCareMsgs).catch(() => undefined)
  }, [activeThreadId, isOffline])

  useEffect(() => {
    aiEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [aiMsgs.length, aiSending])

  const handleSendAi = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!aiConv || !aiInput.trim() || aiSending) return
    setAiSending(true)
    const prompt = aiInput.trim()
    setAiInput('')
    const tempId = `temp-${Date.now()}`
    setAiMsgs((prev) => [
      ...prev,
      {
        id: tempId,
        conversation_id: aiConv.id,
        role: 'user',
        body: prompt,
        source_session_ids: [],
        model_version: '',
        safety_status: 'safe',
        created_at: new Date().toISOString(),
      },
    ])
    try {
      await sendAiMessage(aiConv.id, prompt)
      setAiMsgs(await getAiMessages(aiConv.id))
    } finally {
      setAiSending(false)
    }
  }

  const handleSelectDoctor = async (doctorId: string) => {
    if (isOffline) return
    await requestDoctorCare(profileId, doctorId)
    setRels(await listCareRelationships(profileId))
    const th = await listCareThreads()
    setThreads(th)
    const matched = th.find((t) => t.doctor_id === doctorId)
    if (matched) setActiveThreadId(matched.id)
  }

  const handleRevokeRel = async (relId: string) => {
    await revokeCareRelationship(relId)
    setRels(await listCareRelationships(profileId))
    setThreads(await listCareThreads())
  }

  const handleSendCare = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeThreadId || !careInput.trim() || careSending) return
    setCareSending(true)
    const msg = careInput.trim()
    setCareInput('')
    try {
      await sendCareMessage(activeThreadId, msg, false)
      setCareMsgs(await listCareMessages(activeThreadId))
    } finally {
      setCareSending(false)
    }
  }

  const handleOpenPatientChart = async (pid: string) => {
    const detail = await getDoctorPatientDetail(pid)
    setSelectedPatient(detail)
    setReviewSaved(false)
  }

  const handleSaveClinicalReview = async (e: React.FormEvent) => {
    e.preventDefault()
    const latestSessId = selectedPatient?.sessions[0]?.id
    if (!latestSessId || !reviewNote.trim()) return
    await upsertClinicalReview(latestSessId, {
      review_status: reviewStatus,
      clinical_note: reviewNote.trim(),
      approved_for_patient: true,
    })
    setReviewSaved(true)
    setDocPatients(await listDoctorPatients())
    setSelectedPatient(await getDoctorPatientDetail(selectedPatient.profile.id))
  }

  return (
    <div className={`flex flex-col gap-2.5 sm:gap-4 ${tab === 'ai' ? 'h-[calc(100dvh-132px-var(--safe-bottom))] sm:h-auto' : ''}`}>
      {!reviewerOnly && <div className="flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{isRu ? 'Чат' : 'Chat'}</h1>
        <button type="button" onClick={onBack} className="glass-panel hidden rounded-full px-4 py-2 text-xs font-bold sm:inline-flex">
          {isRu ? 'Назад' : 'Orqaga'}
        </button>
      </div>}

      {/* Segmented Tabs — AI yordamchi vs Shifokorim (clearly separated roles) */}
      {!reviewerOnly && <div className="glass-panel inline-flex w-full shrink-0 rounded-full p-1 sm:w-auto sm:self-start">
        <button
          type="button"
          onClick={() => setTab('ai')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:flex-initial ${
            tab === 'ai' ? 'bg-[var(--primary)] text-white shadow-xs' : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isRu ? 'ИИ-помощник' : 'AI yordamchi'}
        </button>
        <button
          type="button"
          onClick={() => setTab('care')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:flex-initial ${
            tab === 'care' ? 'bg-[var(--primary)] text-white shadow-xs' : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          <Stethoscope className="h-3.5 w-3.5" />
          {isRu ? 'Проверяющий' : 'Tekshiruvchi'}
        </button>
        {isVerifiedDoctor && (
          <button
            type="button"
            onClick={() => setTab('doctor_panel')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              tab === 'doctor_panel' ? 'bg-[var(--primary)] text-white shadow-xs' : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            {isSuperAdmin
              ? isRu
                ? 'Super Admin · Проверяющий'
                : 'Super Admin · Tekshiruvchi'
              : isRu
                ? 'Панель проверяющего'
                : 'Tekshiruvchi Paneli'}
          </button>
        )}
      </div>}

      {/* TAB 1: GROUNDED PATIENT AI CHAT (Faza 5) */}
      {tab === 'ai' && (
        <div className="glass-panel flex min-h-0 flex-1 flex-col gap-2.5 rounded-[22px] p-3 sm:gap-3 sm:rounded-[24px] sm:p-6">
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl bg-[var(--mint-soft)]/70 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate font-semibold text-[var(--text)]">
                {externalAiActive
                  ? isRu
                    ? 'Внешний ИИ'
                    : 'Tashqi AI'
                  : isRu
                    ? 'Локальный AI'
                    : 'Lokal AI'}
              </span>
            </div>
            <button
              type="button"
              disabled={togglingConsent || isOffline}
              onClick={handleToggleExternalAi}
              className={`min-h-[40px] shrink-0 rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                externalAiActive
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                  : 'glass-cta'
              }`}
            >
              {togglingConsent
                ? '...'
                : externalAiActive
                  ? isRu
                    ? 'ВКЛ ✓'
                    : 'Yoqilgan ✓'
                  : isRu
                    ? 'Включить'
                    : 'Yoqish'}
            </button>
          </div>

          <p className="text-xs leading-5 text-[var(--muted)]">
            {isRu
              ? 'При включении Gemini может получить сообщения и результаты теста. Для общей справки Groq может получить стандартный запрос без ваших сообщений и результатов.'
              : 'Yoqilsa, Gemini xabarlar va test natijalarini olishi mumkin. Umumiy yordam uchun Groq xizmatiga xabar va natijalaringiz kiritilmagan tayyor so‘rov yuborilishi mumkin.'}
          </p>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 py-1.5 sm:max-h-[520px] sm:min-h-[340px]">
            {aiMsgs.length === 0 ? (
              <div className="my-auto flex flex-col items-center gap-3 text-center">
                <p className="max-w-xs text-xs text-[var(--muted)]">
                  {isRu
                    ? 'Задайте вопрос о завершённых тестах или усталости глаз.'
                    : "Yakunlangan natijalaringiz yoki ko'z charchashi haqida savol bering."}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    isRu ? 'Как прошли мои тесты?' : 'Oxirgi skrining natijam qanday chiqdi?',
                    isRu ? 'Что делать при усталости глаз?' : "Ko'zlarim charchayapti, nima qilay?",
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setAiInput(q)}
                      className="glass-sub min-h-[40px] rounded-full px-3.5 py-2 text-xs font-semibold text-[var(--primary)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {aiMsgs.map((m) => (
                  <MotionM.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex items-start gap-2.5 ${
                      m.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {m.role === 'assistant' && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--primary)]">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[13.5px] leading-relaxed ${
                        m.role === 'user'
                          ? 'rounded-br-sm bg-[var(--mint-soft)] font-medium text-[var(--text)] dark:bg-[var(--primary)] dark:text-white'
                          : 'rounded-tl-sm bg-[#edf4f2] text-[var(--text)] dark:bg-[var(--glass-sub-bg)]'
                      }`}
                    >
                      <p className="whitespace-pre-line">{m.body}</p>
                      {m.role === 'assistant' && (m.source_session_ids.length > 0 || m.safety_status !== 'safe') && (
                        <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-[var(--muted)]">
                          {m.source_session_ids.length > 0 && (
                            <span>Manba: {m.source_session_ids.map((s) => s.slice(0, 8)).join(', ')}</span>
                          )}
                          {m.safety_status !== 'safe' && (
                            <span className="font-bold text-[var(--warn)]">[{m.safety_status}]</span>
                          )}
                        </div>
                      )}
                    </div>
                  </MotionM.div>
                ))}
                {aiSending && (
                  <MotionM.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-2.5 justify-start"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--primary)]">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm bg-[#edf4f2] px-4 py-3 dark:bg-[var(--glass-sub-bg)]">
                      <span className="typing-dot h-2 w-2 rounded-full bg-[var(--primary)]" style={{ animationDelay: '0ms' }} />
                      <span className="typing-dot h-2 w-2 rounded-full bg-[var(--primary)]" style={{ animationDelay: '160ms' }} />
                      <span className="typing-dot h-2 w-2 rounded-full bg-[var(--primary)]" style={{ animationDelay: '320ms' }} />
                    </div>
                  </MotionM.div>
                )}
                <div ref={aiEndRef} />
              </>
            )}
          </div>

          <form onSubmit={handleSendAi} className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-2 pl-5 shadow-xs">
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder={isRu ? 'Напишите сообщение...' : 'Xabar yozing...'}
              className="flex-1 bg-transparent py-1.5 text-[15px] outline-none"
            />
            <button
              type="submit"
              disabled={aiSending || !aiInput.trim()}
              aria-label="Send"
              className="glass-cta flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-45"
            >
              <Send className="h-4.5 w-4.5" />
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: CHOOSE DOCTOR & 2-WAY PATIENT <-> DOCTOR CHAT (Faza 6 & 8) */}
      {tab === 'care' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="glass-panel flex flex-col gap-3 rounded-[26px] p-5">
            <h3 className="text-sm font-bold">
              {isRu ? 'Проверяющий специалист' : "Mas'ul tekshiruvchi"}
            </h3>
            {doctors.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                {isRu ? 'Проверяющий пока не добавлен.' : "Hozircha tekshiruvchi qo'shilmagan."}
              </p>
            ) : (
              doctors.map((d) => {
                const activeRel = rels.find((r) => r.doctor_id === d.id && r.status === 'active')
                return (
                  <div key={d.id} className="glass-sub rounded-2xl p-3 text-xs">
                    <p className="font-bold">{d.full_name}</p>
                    <p className="text-[var(--muted)]">{d.specialty}</p>
                    {d.areas.length > 0 && (
                      <p className="mt-1 text-[11px] text-[var(--primary)]">{d.areas.join(' | ')}</p>
                    )}
                    <div className="mt-2 flex gap-2">
                      {activeRel ? (
                        <button
                          type="button"
                          onClick={() => handleRevokeRel(activeRel.id)}
                          className="rounded-lg bg-[var(--bad)]/15 px-3 py-1.5 font-bold text-[var(--bad)]"
                        >
                          {isRu ? 'Отозвать доступ' : 'Ruxsatni qaytarish'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectDoctor(d.id)}
                          className="glass-cta rounded-lg px-3 py-1.5 font-bold"
                        >
                          {isRu ? 'Отправить результаты и начать чат' : 'Natijani ulash va yozishish'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="glass-panel flex flex-col gap-3 rounded-[26px] p-5">
            <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 p-2.5 text-[11px] font-medium text-amber-500">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {isRu
                ? 'Чат не предназначен для экстренной помощи — при острой боли/потере зрения звоните 103.'
                : "Ushbu chat shoshilinch yordam kanali emas — o'tkir og'riq yoki ko'rish yo'qolishida 103 ga murojaat qiling."}
            </div>

            {threads.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {threads.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setActiveThreadId(th.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      activeThreadId === th.id ? 'bg-[var(--primary)] text-white' : 'glass-sub'
                    }`}
                  >
                    {th.doctor_name}
                  </button>
                ))}
              </div>
            )}

            <div className="glass-sub flex max-h-[340px] min-h-[200px] flex-col gap-2 overflow-y-auto rounded-2xl p-3.5">
              {!activeThreadId ? (
                <p className="my-auto text-center text-xs text-[var(--muted)]">
                  {isRu ? 'Выберите проверяющего слева для начала переписки' : "Yozishish uchun chapdan Tekshiruvchini tanlang"}
                </p>
              ) : careMsgs.length === 0 ? (
                <p className="my-auto text-center text-xs text-[var(--muted)]">Xabarlar yo‘q.</p>
              ) : (
                careMsgs.map((cm) => (
                  <div
                    key={cm.id}
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs ${
                      cm.sender_role === 'patient'
                        ? 'ml-auto bg-[var(--primary)] text-white'
                        : 'mr-auto bg-white/85 text-slate-900 dark:bg-slate-800/85 dark:text-slate-100'
                    }`}
                  >
                    <p>{cm.body}</p>
                    <span className="mt-1 block text-[10px] opacity-65">
                      {cm.sender_role} · {formatDate(cm.created_at, false, 'time')}
                    </span>
                  </div>
                ))
              )}
            </div>

            {activeThreadId && (
              <form onSubmit={handleSendCare} className="flex gap-2">
                <input
                  type="text"
                  value={careInput}
                  onChange={(e) => setCareInput(e.target.value)}
                  placeholder={isRu ? 'Сообщение проверяющему...' : 'Tekshiruvchiga xabar yozing...'}
                  className="glass-sub flex-1 rounded-xl px-4 py-2.5 text-sm outline-none"
                />
                <button type="submit" disabled={careSending} className="glass-cta rounded-xl px-4">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TEKSHIRUVCHI & SUPER ADMIN PORTAL (Faza 7 & 8) */}
      {tab === 'doctor_panel' && isVerifiedDoctor && (
        <div className="flex flex-col gap-4">
          {isSuperAdmin && adminOverview && (
            <div className="glass-panel flex flex-col gap-3 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold">
                  {isRu ? 'Super Admin — Общая статистика платформы' : 'Super Admin — Platforma nazorati'}
                </h3>
                <span className="rounded-full bg-[var(--primary)]/15 px-3 py-1 text-[11px] font-bold text-[var(--primary)]">
                  Super Admin ✓
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="glass-sub rounded-xl p-3">
                  <p className="text-[11px] text-[var(--muted)]">Foydalanuvchilar</p>
                  <p className="text-lg font-extrabold">{adminOverview.total_users}</p>
                </div>
                <div className="glass-sub rounded-xl p-3">
                  <p className="text-[11px] text-[var(--muted)]">Jami testlar</p>
                  <p className="text-lg font-extrabold">{adminOverview.total_completed_sessions}</p>
                </div>
                <div className="glass-sub rounded-xl p-3">
                  <p className="text-[11px] text-[var(--muted)]">Qurilma (Kiosk)</p>
                  <p className="text-lg font-extrabold">{adminOverview.kiosk_sessions}</p>
                </div>
                <div className="glass-sub rounded-xl p-3">
                  <p className="text-[11px] text-[var(--muted)]">Bugungi testlar</p>
                  <p className="text-lg font-extrabold">{adminOverview.today_sessions}</p>
                </div>
              </div>
              {adminOverview.kiosk_devices.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {adminOverview.kiosk_devices.map((kd) => (
                    <div key={kd.id} className="glass-sub rounded-xl px-3 py-2">
                      <strong>{kd.display_name}</strong> ({kd.device_code}) ·{' '}
                      <span className="text-emerald-500 font-bold">{kd.status}</span>
                      {kd.location_label ? ` · ${kd.location_label}` : ''}
                    </div>
                  ))}
                </div>
              )}
              {adminOverview.recent_sessions.length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto text-[11px]">
                  {adminOverview.recent_sessions.map((rs) => (
                    <div key={rs.session_id} className="glass-sub flex items-center justify-between rounded-lg px-3 py-1.5">
                      <span>
                        <strong>{rs.display_name}</strong> ·{' '}
                        <span className="text-[var(--muted)]">{rs.source === 'kiosk' ? 'Qurilma' : 'Mini App'}</span>
                      </span>
                      <span className="font-bold uppercase text-[var(--primary)]">{rs.overall || '-'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-5">
            <div>
              <h3 className="text-lg font-extrabold">{docMe?.full_name || 'Tekshiruvchi'}</h3>
              <p className="text-xs text-[var(--muted)]">
                Hududlar: {docMe?.areas.join(', ') || 'Barcha hududlar'}
              </p>
            </div>
            <div className="glass-sub rounded-2xl px-4 py-2 text-xs">
              {areaStats?.privacy_locked
                ? `Hudud statistikasi (<10 yashirilgan): ${String(areaStats.total_screenings ?? 0)} ta`
                : `Hudud jami: ${String(areaStats?.total_screenings ?? 0)} (Yashil: ${String(areaStats?.green ?? 0)}, Qizil: ${String(areaStats?.red ?? 0)})`}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="glass-panel flex flex-col gap-2.5 rounded-[26px] p-5">
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <UserCheck className="h-4 w-4 text-[var(--primary)]" />
                Ruxsatli bemorlar ({docPatients.length})
              </h4>
              {docPatients.map((pt) => (
                <button
                  key={pt.profile_id}
                  type="button"
                  onClick={() => handleOpenPatientChart(pt.profile_id)}
                  className="glass-sub flex items-center justify-between rounded-xl p-3 text-left text-xs"
                >
                  <div>
                    <p className="font-bold">{pt.display_name}</p>
                    <p className="text-[11px] text-[var(--muted)]">{pt.location_label || '-'}</p>
                  </div>
                  <span className="rounded-full bg-[var(--primary)]/15 px-2.5 py-0.5 font-bold uppercase text-[var(--primary)]">
                    {pt.latest_overall || '-'}
                  </span>
                </button>
              ))}
            </div>

            <div className="glass-panel flex flex-col gap-3 rounded-[26px] p-5">
              {!selectedPatient ? (
                <p className="my-auto text-center text-xs text-[var(--muted)]">
                  Kartani ko‘rish uchun bemorni tanlang.
                </p>
              ) : (
                <>
                  <h4 className="text-base font-extrabold">{selectedPatient.profile.display_name}</h4>
                  <div className="glass-sub rounded-2xl p-3 text-xs whitespace-pre-line">
                    <span className="mb-1 flex items-center gap-1 font-bold text-[var(--primary)]">
                      <Sparkles className="h-3.5 w-3.5" />
                      AI Dalilli Qoralama:
                    </span>
                    {selectedPatient.ai_draft_summary}
                  </div>
                  <form onSubmit={handleSaveClinicalReview} className="space-y-2.5">
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value as typeof reviewStatus)}
                      className="glass-sub w-full rounded-xl px-3 py-2 text-xs font-bold outline-none"
                    >
                      <option value="reviewed">Ko‘rib chiqildi (reviewed)</option>
                      <option value="retest_requested">Qayta test so‘raldi</option>
                      <option value="appointment_recommended">Uchrashuv tavsiya qilindi</option>
                      <option value="closed">Murojaat yopildi</option>
                    </select>
                    <textarea
                      rows={3}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Tekshiruvchi izohi va tavsiyasi..."
                      className="glass-sub w-full rounded-xl p-3 text-xs outline-none"
                    />
                    {reviewSaved && (
                      <p className="flex items-center gap-1 text-xs font-bold text-emerald-500">
                        <CheckCircle2 className="h-4 w-4" />
                        Tekshiruv xulosasi saqlandi ✓
                      </p>
                    )}
                    <button type="submit" className="glass-cta flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold">
                      <ClipboardCheck className="h-4 w-4" />
                      Tekshiruvchi xulosasini tasdiqlash
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

