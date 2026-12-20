import { Activity, BarChart3, Bot, CalendarDays, ClipboardCheck, Eye, FileSpreadsheet, LogOut, RefreshCw, ShieldCheck, Stethoscope, Users } from 'lucide-react'
import { formatDate } from '../lib/dateFormat'
import { useEffect, useMemo, useState } from 'react'
import { askAdminAssistant, downloadAdminSessionsXlsx, getAdminOverview, type AdminAssistantTopic, type AdminOverview } from '../lib/api'
import type { LangCode, User } from '../types'
import { BrandMark } from './BrandMark'
import { CareAndChatView } from './CareAndChatView'

interface AdminPortalProps {
  user: User
  profileId: string
  lang: LangCode
  onLogout: () => void
}

const severityItems = [
  { key: 'green', label: 'Yaxshi', color: '#0b9d80' },
  { key: 'yellow', label: 'E’tibor', color: '#e7ad43' },
  { key: 'red', label: 'Tekshiruv kerak', color: '#e36b62' },
  { key: 'emergency', label: 'Shoshilinch', color: '#9e617c' },
  { key: 'unknown', label: 'Baholanmagan', color: '#aab5b6' },
] as const

const assistantTopics: Array<{ key: AdminAssistantTopic; label: string }> = [
  { key: 'overview', label: 'Umumiy holat' },
  { key: 'trend', label: 'O‘sish dinamikasi' },
  { key: 'risk', label: 'E’tibor talab qiladiganlar' },
  { key: 'demographics', label: 'Demografiya' },
  { key: 'devices', label: 'Qurilma va Mini App' },
]

const number = (value: number) => new Intl.NumberFormat('uz-UZ').format(value)

function SummaryCard({ label, value, note, icon: Icon }: { label: string; value: number | string; note: string; icon: typeof Users }) {
  return <div className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_12px_38px_rgba(13,70,68,.04)]">
    <div className="mb-5 flex items-center justify-between gap-2 text-[var(--muted)]"><span className="text-xs font-bold">{label}</span><Icon className="h-5 w-5 text-[var(--primary)]" /></div>
    <p className="text-3xl font-extrabold tracking-tight text-[var(--text)]">{value}</p>
    <p className="mt-1 text-xs text-[var(--muted)]">{note}</p>
  </div>
}

function TrendChart({ rows, days }: { rows: AdminOverview['daily']; days: number }) {
  const grouped = useMemo(() => {
    const size = days === 7 ? 1 : days === 30 ? 3 : 7
    const groups: Array<{ label: string; users: number; screenings: number }> = []
    for (let i = 0; i < rows.length; i += size) {
      const part = rows.slice(i, i + size)
      groups.push({ label: part[0]?.date.slice(5) ?? '', users: part.reduce((sum, row) => sum + row.users, 0), screenings: part.reduce((sum, row) => sum + row.screenings, 0) })
    }
    return groups
  }, [days, rows])
  const max = Math.max(1, ...grouped.flatMap((row) => [row.users, row.screenings]))
  return <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-extrabold">Faollik dinamikasi</h2><p className="mt-1 text-xs text-[var(--muted)]">Yangi foydalanuvchilar va yakunlangan skrininglar · {days} kun</p></div><div className="flex gap-3 text-[11px] font-semibold"><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#20a895]" />Skrining</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#afdcd6]" />Yangi</span></div></div>
    <div className="mt-7 flex h-44 items-end gap-1.5 border-b border-[var(--border)] sm:gap-2" role="img" aria-label="Kunlik yangi foydalanuvchilar va skrininglar diagrammasi">
      {grouped.map((row) => <div key={row.label} className="group flex h-full min-w-0 flex-1 items-end justify-center gap-0.5" title={`${row.label}: ${row.screenings} skrining, ${row.users} yangi foydalanuvchi`}>
        <div className="w-[42%] min-w-[3px] rounded-t-md bg-[#20a895] transition-all" style={{ height: `${Math.max(row.screenings ? 5 : 0, row.screenings / max * 100)}%` }} />
        <div className="w-[42%] min-w-[3px] rounded-t-md bg-[#afdcd6] transition-all" style={{ height: `${Math.max(row.users ? 5 : 0, row.users / max * 100)}%` }} />
      </div>)}
    </div>
    <div className="mt-2 flex gap-1.5 text-[9px] font-medium text-[var(--muted)] sm:gap-2">{grouped.map((row) => <span key={row.label} className="min-w-0 flex-1 text-center">{row.label}</span>)}</div>
  </div>
}

function HorizontalStat({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  return <div className="space-y-1.5"><div className="flex justify-between gap-2 text-xs"><span className="text-[var(--muted)]">{label}</span><strong className="tabular-nums">{number(value)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-[var(--mint-soft)]"><div className="h-full rounded-full" style={{ width: `${total ? value / total * 100 : 0}%`, background: color }} /></div></div>
}

export function AdminPortal({ user, profileId, lang, onLogout }: AdminPortalProps) {
  const [tab, setTab] = useState<'analytics' | 'reviewer'>('analytics')
  const [days, setDays] = useState<7 | 30 | 90>(30)
  // Excel: barcha testlar sana va vaqti bilan (anonim, faqat admin)
  const [exporting, setExporting] = useState<null | 7 | 30 | 90 | 365>(null)
  const [exportError, setExportError] = useState('')
  const exportXlsx = async (period: 7 | 30 | 90 | 365) => {
    setExporting(period)
    setExportError('')
    try {
      await downloadAdminSessionsXlsx(period)
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Excel yuklanmadi')
    } finally {
      setExporting(null)
    }
  }
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<AdminOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [assistant, setAssistant] = useState<{ answer: string; source: string; topic: AdminAssistantTopic } | null>(null)
  const [assistantBusy, setAssistantBusy] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getAdminOverview(days).then((result) => { if (active) setData(result) }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Statistika yuklanmadi') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [days, revision])

  const ask = async (topic: AdminAssistantTopic) => {
    if (assistantBusy) return
    setAssistantBusy(true)
    try {
      const result = await askAdminAssistant(topic, days)
      setAssistant({ ...result, topic })
    } catch (err) {
      setAssistant({ answer: err instanceof Error ? err.message : 'Tahlilni olishda xatolik', source: 'error', topic })
    } finally { setAssistantBusy(false) }
  }

  const severityTotal = data ? Object.values(data.breakdown).reduce((a, b) => a + b, 0) : 0
  let ringFrom = 0
  const ring = severityItems.map((item) => { const value = data?.breakdown[item.key] ?? 0; const to = ringFrom + (severityTotal ? value / severityTotal * 100 : 0); const part = `${item.color} ${ringFrom}% ${to}%`; ringFrom = to; return part }).join(', ')

  return <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--text)]">
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7"><div className="flex items-center gap-3"><BrandMark className="h-10 w-10" /><div><p className="font-display text-base font-extrabold leading-tight">Okulist AI</p><p className="text-[11px] font-semibold text-[var(--primary)]">Boshqaruv markazi · Super Admin</p></div></div><div className="flex items-center gap-2"><span className="hidden rounded-full bg-[var(--mint-soft)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] sm:inline-flex"><ShieldCheck className="mr-1.5 h-4 w-4" />Tekshiruvchi</span><button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-bold hover:bg-[var(--mint-soft)]"><LogOut className="h-4 w-4" />Chiqish</button></div></div></header>
    <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-xs font-bold uppercase tracking-[.16em] text-[var(--primary)]">Platforma statistikasi</p><h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Ko‘rish skriningi nazorati</h1><p className="mt-2 text-sm text-[var(--muted)]">Haqiqiy yozuvlar · tashxis emas · O‘zbekiston vaqti</p></div><div className="flex gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5"><button type="button" onClick={() => setTab('analytics')} className={`rounded-xl px-3 py-2 text-xs font-bold ${tab === 'analytics' ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'}`}><BarChart3 className="mr-1.5 inline h-4 w-4" />Tahlil</button><button type="button" onClick={() => setTab('reviewer')} className={`rounded-xl px-3 py-2 text-xs font-bold ${tab === 'reviewer' ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'}`}><Stethoscope className="mr-1.5 inline h-4 w-4" />Tekshiruvchi</button></div></div>

      {tab === 'reviewer' ? <><p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-relaxed text-[var(--muted)]">Tekshiruvchi faqat bemor ruxsat bergan kartalarni ko‘radi. Statistikadagi “Ko‘rib chiqish kerak” soni esa barcha yakunlangan skrininglar holatini bildiradi.</p><CareAndChatView lang={lang} user={user} profileId={profileId} isOffline={false} initialTab="doctor_panel" reviewerOnly onBack={() => setTab('analytics')} /></> : <>
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">{([7, 30, 90] as const).map((value) => <button key={value} type="button" onClick={() => { setDays(value); setAssistant(null) }} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${days === value ? 'bg-[var(--mint-soft)] text-[var(--primary)]' : 'text-[var(--muted)]'}`}>{value} kun</button>)}</div><button type="button" onClick={() => setRevision((n) => n + 1)} disabled={loading} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Yangilash</button></div>
        {error && <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {loading && !data ? <div className="rounded-2xl bg-[var(--surface)] p-10 text-center text-[var(--muted)]">Statistika yuklanmoqda…</div> : data && <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Asosiy ko‘rsatkichlar">
            <SummaryCard label="Ro‘yxatdan o‘tganlar" value={number(data.total_users)} note="Bemor akkauntlari · jami" icon={Users} />
            <SummaryCard label="Skrininglar" value={number(data.period_sessions)} note={`Yakunlangan · so‘nggi ${days} kun`} icon={Eye} />
            <SummaryCard label="Tekshiruvdan o‘tganlar" value={number(data.screened_profiles_period)} note="Noyob profil · tanlangan davr" icon={Activity} />
            <SummaryCard label="Ko‘rib chiqish kerak" value={number(data.awaiting_review)} note="Skrininglar · bemorlar soni emas" icon={ClipboardCheck} />
          </section>
          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]"><TrendChart rows={data.daily} days={days} /><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-[var(--primary)]" /><h2 className="text-base font-extrabold">Davr xulosasi</h2></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[var(--mint-soft)]/70 p-3"><p className="text-xs text-[var(--muted)]">Yangi foydalanuvchi</p><strong className="text-2xl">{number(data.new_users_period)}</strong></div><div className="rounded-2xl bg-[var(--mint-soft)]/70 p-3"><p className="text-xs text-[var(--muted)]">Bugungi skrining</p><strong className="text-2xl">{number(data.today_sessions)}</strong></div><div className="rounded-2xl bg-[var(--mint-soft)]/70 p-3"><p className="text-xs text-[var(--muted)]">Boshlangan test</p><strong className="text-2xl">{number(data.started_sessions_period)}</strong></div><div className="rounded-2xl bg-[var(--mint-soft)]/70 p-3"><p className="text-xs text-[var(--muted)]">Yakunlash ulushi</p><strong className="text-2xl">{data.completion_rate}%</strong></div></div><p className="mt-4 text-[11px] leading-relaxed text-[var(--muted)]">Davr O‘zbekiston vaqti bo‘yicha. Yakunlash ulushi shu davrda boshlangan testlar asosida hisoblanadi.</p></div></div>
          <div className="grid gap-4 lg:grid-cols-3"><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><h2 className="text-base font-extrabold">Skrining darajalari</h2><p className="mt-1 text-xs text-[var(--muted)]">Tashxis emas · {days} kun</p><div className="mt-5 flex items-center gap-5"><div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full" style={{ background: severityTotal ? `conic-gradient(${ring})` : '#dcebe7' }}><div className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full bg-[var(--surface)]"><strong className="text-xl">{number(severityTotal)}</strong><span className="text-[10px] text-[var(--muted)]">jami</span></div></div><div className="min-w-0 flex-1 space-y-1.5">{severityItems.map((item) => <div key={item.key} className="flex justify-between gap-2 text-[11px]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: item.color }} />{item.label}</span><strong>{number(data.breakdown[item.key])}</strong></div>)}</div></div></div><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><h2 className="text-base font-extrabold">Jins bo‘yicha</h2><p className="mt-1 text-xs text-[var(--muted)]">Profil egasi ko‘rsatgan ma’lumot · jami</p><div className="mt-6 space-y-4"><HorizontalStat label="Ayol" value={data.gender.female} total={data.total_profiles} color="#20a895" /><HorizontalStat label="Erkak" value={data.gender.male} total={data.total_profiles} color="#6d9fc9" /><HorizontalStat label="Ko‘rsatilmagan" value={data.gender.undisclosed} total={data.total_profiles} color="#b4bec0" /></div></div><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><h2 className="text-base font-extrabold">Yosh guruhlari</h2><p className="mt-1 text-xs text-[var(--muted)]">Tug‘ilgan yil kiritilgan profillar · jami</p><div className="mt-5 space-y-2.5"><HorizontalStat label="18 yoshgacha" value={data.age.under_18} total={data.total_profiles} color="#91d2bd" /><HorizontalStat label="18–39" value={data.age['18_39']} total={data.total_profiles} color="#27af9b" /><HorizontalStat label="40–59" value={data.age['40_59']} total={data.total_profiles} color="#e4b465" /><HorizontalStat label="60+" value={data.age['60_plus']} total={data.total_profiles} color="#c78d94" /><HorizontalStat label="Ko‘rsatilmagan" value={data.age.unknown} total={data.total_profiles} color="#b4bec0" /></div></div></div>
          <div className="grid gap-4 xl:grid-cols-[1fr_1.25fr]"><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><div className="flex items-center gap-2"><Bot className="h-5 w-5 text-[var(--primary)]" /><h2 className="text-base font-extrabold">AI tahlilchi</h2></div><p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">Faqat jamlangan sonlar tahlil qilinadi. Shaxsiy bemor ma’lumotlari modelga yuborilmaydi.</p><div className="mt-4 flex flex-wrap gap-2">{assistantTopics.map((item) => <button key={item.key} type="button" disabled={assistantBusy} onClick={() => ask(item.key)} className={`rounded-full border px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${assistant?.topic === item.key ? 'border-[var(--primary)] bg-[var(--mint-soft)] text-[var(--primary)]' : 'border-[var(--border)] hover:border-[var(--primary)]'}`}>{item.label}</button>)}</div><div className="mt-4 min-h-24 rounded-2xl bg-[var(--mint-soft)]/65 p-4 text-sm leading-relaxed">{assistantBusy ? 'Jamlangan ma’lumotlar tahlil qilinmoqda…' : assistant ? <><p>{assistant.answer}</p><p className="mt-2 text-[11px] font-bold text-[var(--muted)]">{assistant.source === 'ai_aggregate' ? 'AI · anonim jamlangan ma’lumot' : assistant.source === 'local_aggregate' ? 'Mahalliy avtomatik xulosa' : 'Xatolik'}</p></> : 'Tahlil mavzusini tanlang.'}</div></div><div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><h2 className="text-base font-extrabold">Skrining manbasi</h2><p className="mt-1 text-xs text-[var(--muted)]">Yakunlangan testlar · {days} kun</p><div className="mt-6 space-y-4"><HorizontalStat label="Sayt va Mini App" value={data.sources.web_miniapp} total={data.period_sessions} color="#20a895" /><HorizontalStat label="Klinika qurilmasi" value={data.sources.kiosk} total={data.period_sessions} color="#6d9fc9" /></div><h3 className="mt-7 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">Qurilmalar · {data.kiosk_devices.length}</h3><div className="mt-2 max-h-44 space-y-2 overflow-y-auto">{data.kiosk_devices.length ? data.kiosk_devices.map((device) => <div key={device.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--mint-soft)]/60 px-3 py-2 text-xs"><span className="truncate font-semibold">{device.display_name} · {device.device_code}</span><span className="shrink-0 text-[var(--muted)]">{device.last_seen_at ? formatDate(device.last_seen_at, false, 'short') : 'Aloqa yo‘q'}</span></div>) : <p className="text-xs text-[var(--muted)]">Qurilma ro‘yxati bo‘sh.</p>}</div></div></div>
          <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-extrabold">So‘nggi skrininglar</h2><p className="mt-1 text-xs text-[var(--muted)]">Faqat admin uchun · yakunlangan 12 ta yozuv · to‘liq ro‘yxat Excel’da</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void exportXlsx(days)} disabled={exporting !== null} className="glass-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold disabled:opacity-60"><FileSpreadsheet className="h-4 w-4" />{exporting === days ? 'Tayyorlanmoqda…' : `Excel yuklab olish (${days} kun)`}</button><button type="button" onClick={() => void exportXlsx(365)} disabled={exporting !== null} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold disabled:opacity-60">{exporting === 365 ? 'Tayyorlanmoqda…' : '1 yillik'}</button></div></div>{exportError && <p className="mt-2 text-xs font-semibold text-[var(--bad)]">{exportError}</p>}<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="border-b border-[var(--border)] text-[var(--muted)]"><tr><th className="py-2 font-semibold">Profil</th><th className="py-2 font-semibold">Manba</th><th className="py-2 font-semibold">Daraja</th><th className="py-2 text-right font-semibold">Sana va vaqt</th></tr></thead><tbody>{data.recent_sessions.map((row) => <tr key={row.session_id} className="border-b border-[var(--border)]/60"><td className="py-3 font-semibold">{row.display_name}</td><td className="py-3 text-[var(--muted)]">{row.source === 'kiosk' ? 'Qurilma' : 'Mini App'}</td><td className="py-3">{severityItems.find((item) => item.key === row.overall)?.label ?? 'Baholanmagan'}</td><td className="py-3 text-right text-[var(--muted)]">{row.finished_at ? formatDate(row.finished_at, false, 'dateTime') : '—'}</td></tr>)}</tbody></table>{!data.recent_sessions.length && <p className="py-5 text-center text-xs text-[var(--muted)]">Hali yakunlangan skrining yo‘q.</p>}</div></div>
        </>}
      </>}
    </main>
  </div>
}
