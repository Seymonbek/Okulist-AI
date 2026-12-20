import { ArrowLeft, BarChart3, Eye, Loader2, Mic, RefreshCw, ScanEye, Trash2, UserRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import { useVoiceCommand } from '../hooks/useVoiceCommand'
import { getValidationStats, postValidationRecords, type ValidationRate, type ValidationStats } from '../lib/api'
import type { LangCode } from '../types'

/**
 * Aniqlikni o'lchash (haqiqiy odamlarda). Foizlar faqat shu yerda yig'ilgan sinovlardan
 * hisoblanadi — taxmin yoki sun'iy ma'lumot emas.
 */

export const VALIDATION_PARTICIPANT_KEY = 'okulist_validation_participant'

export function getValidationParticipant(): string | null {
  try {
    return window.sessionStorage.getItem(VALIDATION_PARTICIPANT_KEY)
  } catch {
    return null
  }
}

interface Props {
  lang: LangCode
  canSave: boolean
  onBack: () => void
  onOpenEyeScan: () => void
}

// Ovozli sinov uchun Sivtsev harflari ("Ы" yo'q: uni ovoz tizimlari ko'pincha eshitmaydi)
const VOICE_LETTERS = ['Ш', 'Б', 'М', 'Н', 'К']
const VOICE_TRIALS = 10
const VOICE_TIMEOUT_MS = 8000
const COVER_SEQUENCE_PER_STATE = 3
const COVER_PREP_MS = 3500
const COVER_SAMPLE_MS = 1500

type CoverState = 'left' | 'right' | 'none'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function RateView({ label, rate, ru }: { label: string; rate: ValidationRate | undefined; ru: boolean }) {
  if (!rate || !rate.n) {
    return (
      <div className="rounded-xl bg-[var(--bg)] px-3 py-2.5">
        <p className="text-xs text-[var(--muted)]">{label}</p>
        <p className="text-sm font-bold text-[var(--muted)]">{ru ? 'нет данных' : "ma'lumot yo'q"}</p>
      </div>
    )
  }
  return (
    <div className="rounded-xl bg-[var(--bg)] px-3 py-2.5">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="text-lg font-extrabold">
        {rate.pct}%<span className="ml-1.5 text-xs font-semibold text-[var(--muted)]">n={rate.n}</span>
      </p>
      {rate.ci95 && (
        <p className="text-[11px] text-[var(--muted)]">
          95% {ru ? 'ДИ' : 'oraliq'}: {rate.ci95[0]}–{rate.ci95[1]}%
        </p>
      )}
    </div>
  )
}

// ───────────────────────── Ovoz ─────────────────────────

function VoiceProtocol({ lang, onDone }: { lang: LangCode; onDone: (items: { shown: string; heard: string | null }[]) => void }) {
  const ru = lang === 'ru'
  const [seq] = useState(() => Array.from({ length: VOICE_TRIALS }, (_, i) => VOICE_LETTERS[(i + Math.floor(Math.random() * 5)) % 5]))
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState<{ shown: string; heard: string | null }[]>([])
  const [flash, setFlash] = useState<string | null>(null)
  const doneRef = useRef(false)
  const shown = seq[idx]
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const record = useCallback(
    (heard: string | null) => {
      if (doneRef.current) return
      const next = [...results, { shown, heard }]
      setResults(next)
      setFlash(heard ? `${ru ? 'Распознано' : 'Tanildi'}: ${heard}` : ru ? 'Нет ответа' : "Javob yo'q")
      window.setTimeout(() => setFlash(null), 700)
      if (next.length >= seq.length) {
        doneRef.current = true
        onDoneRef.current(next)
      } else {
        setIdx((i) => i + 1)
      }
    },
    [results, ru, seq.length, shown],
  )

  const voice = useVoiceCommand({
    enabled: true,
    paused: flash !== null,
    vocab: 'sivtsev',
    lang,
    sessionId: null,
    expected: shown,
    trialKey: `val-${idx}`,
    onRecognized: (label) => record(label.toUpperCase()),
  })

  useEffect(() => {
    const id = window.setTimeout(() => record(null), VOICE_TIMEOUT_MS)
    return () => window.clearTimeout(id)
  }, [idx, record])

  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <p className="text-sm text-[var(--muted)]">
        {ru ? 'Прочитайте букву вслух обычным голосом.' : "Harfni oddiy ovozda o'qing."} {idx + 1}/{seq.length}
      </p>
      <div className="flex h-40 w-40 items-center justify-center rounded-3xl border border-[var(--border)] bg-white text-7xl font-extrabold text-black">
        {shown}
      </div>
      <p className="min-h-5 text-sm font-bold">
        {flash ?? (voice.micDenied ? (ru ? 'Нет доступа к микрофону' : "Mikrofonga ruxsat yo'q") : voice.isListeningSpeech ? (ru ? 'Слушаю…' : 'Tinglayapman…') : '')}
      </p>
      {voice.micDenied && (
        <button type="button" onClick={() => voice.requestPermission()} className="glass-cta min-h-[44px] rounded-xl px-5 text-sm font-bold">
          {ru ? 'Разрешить микрофон' : 'Mikrofonga ruxsat berish'}
        </button>
      )}
    </div>
  )
}

// ───────────────────────── Ko'z yopilishi ─────────────────────────

function CoverProtocol({ lang, onDone }: { lang: LangCode; onDone: (items: { instructed: CoverState; detected: string; frames: number }[]) => void }) {
  const ru = lang === 'ru'
  const [seq] = useState<CoverState[]>(() =>
    shuffle((['left', 'right', 'none'] as CoverState[]).flatMap((s) => Array(COVER_SEQUENCE_PER_STATE).fill(s))),
  )
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState<'prep' | 'sample'>('prep')
  const guard = useFaceEyeGuard({ enabled: true, requiredCoveredEye: 'OS', intervalMs: 120 })
  const readingRef = useRef(guard.reading)
  readingRef.current = guard.reading
  const resultsRef = useRef<{ instructed: CoverState; detected: string; frames: number }[]>([])
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (idx >= seq.length) return
    let cancelled = false
    const votes: string[] = []
    let sampler: number | null = null
    const t1 = window.setTimeout(() => {
      if (cancelled) return
      setPhase('sample')
      sampler = window.setInterval(() => {
        const r = readingRef.current
        const d =
          r.status === 'no_face' || r.status === 'initializing' || r.status === 'unavailable'
            ? 'unknown'
            : r.leftClosed && !r.rightClosed
              ? 'left'
              : r.rightClosed && !r.leftClosed
                ? 'right'
                : 'none'
        votes.push(d)
      }, 120)
    }, COVER_PREP_MS)
    const t2 = window.setTimeout(() => {
      if (cancelled) return
      if (sampler) window.clearInterval(sampler)
      const counts = votes.reduce<Record<string, number>>((acc, v) => ({ ...acc, [v]: (acc[v] ?? 0) + 1 }), {})
      const detected = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'
      resultsRef.current.push({ instructed: seq[idx], detected, frames: votes.length })
      setPhase('prep')
      if (idx + 1 >= seq.length) onDoneRef.current(resultsRef.current)
      setIdx((i) => i + 1)
    }, COVER_PREP_MS + COVER_SAMPLE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      if (sampler) window.clearInterval(sampler)
    }
  }, [idx, seq])

  const cur = seq[Math.min(idx, seq.length - 1)]
  const text =
    cur === 'left'
      ? ru ? 'Закройте ЛЕВЫЙ глаз ладонью' : 'CHAP ko‘zni kaft bilan yoping'
      : cur === 'right'
        ? ru ? 'Закройте ПРАВЫЙ глаз ладонью' : 'O‘NG ko‘zni kaft bilan yoping'
        : ru ? 'Оба глаза открыты' : 'Ikkala ko‘z ochiq'
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <video ref={guard.videoRef} playsInline muted className="h-40 w-56 -scale-x-100 rounded-2xl bg-black object-cover" />
      <p className="text-sm text-[var(--muted)]">
        {Math.min(idx + 1, seq.length)}/{seq.length} · {guard.reading.calibrated ? (ru ? 'калибровано' : 'kalibrlandi') : ru ? 'калибровка…' : 'kalibrlanmoqda…'}
      </p>
      <p className="text-2xl font-extrabold">{text}</p>
      <p className="text-sm font-semibold text-[var(--muted)]">{phase === 'prep' ? (ru ? 'Приготовьтесь…' : 'Tayyorlaning…') : ru ? 'Измеряем…' : "O'lchanmoqda…"}</p>
    </div>
  )
}

// ───────────────────────── asosiy ─────────────────────────

export function ValidationView({ lang, canSave, onBack, onOpenEyeScan }: Props) {
  const ru = lang === 'ru'
  const [participant, setParticipant] = useState(() => getValidationParticipant() ?? '')
  const [stats, setStats] = useState<ValidationStats | null>(null)
  const [mode, setMode] = useState<'menu' | 'voice' | 'cover'>('menu')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const pValid = /^[A-Za-z0-9_-]{1,40}$/.test(participant)

  const loadStats = useCallback(() => {
    getValidationStats().then(setStats).catch(() => setStats(null))
  }, [])
  useEffect(loadStats, [loadStats])

  useEffect(() => {
    try {
      if (pValid) window.sessionStorage.setItem(VALIDATION_PARTICIPANT_KEY, participant.toUpperCase())
    } catch {
      // sessionStorage yo'q
    }
  }, [pValid, participant])

  const save = useCallback(
    async (kind: 'voice_letter' | 'eye_cover', payloads: Record<string, unknown>[]) => {
      setMode('menu')
      setBusy(true)
      try {
        const r = await postValidationRecords(participant.toUpperCase(), payloads.map((payload) => ({ kind, payload })))
        setMsg(ru ? `Сохранено: ${r.saved}` : `Saqlandi: ${r.saved}`)
        loadStats()
      } catch (e) {
        setMsg(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
    },
    [loadStats, participant, ru],
  )

  const v = stats?.voice_letter
  const c = stats?.eye_cover
  const s = stats?.eye_scan

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label={ru ? 'Назад' : 'Orqaga'} className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{ru ? 'Измерение точности' : "Aniqlikni o'lchash"}</h1>
          <p className="text-sm text-[var(--muted)]">
            {ru ? 'Проценты считаются только по реальным проверкам на этой странице.' : "Foizlar faqat shu sahifadagi haqiqiy sinovlardan hisoblanadi."}
          </p>
        </div>
      </div>

      <div className="glass-panel grid gap-4 rounded-[22px] p-5 sm:grid-cols-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold"><Mic className="h-4 w-4 text-[var(--primary)]" />{ru ? 'Распознавание букв' : 'Harf tanish (ovoz)'}</h2>
          <div className="mt-2 grid gap-2">
            <RateView ru={ru} label={ru ? `Точность · участников ${v?.participants ?? 0}` : `Aniqlik · ${v?.participants ?? 0} kishi`} rate={v?.overall} />
          </div>
          {v?.top_confusions?.length ? (
            <p className="mt-1.5 text-[11px] text-[var(--muted)]">{ru ? 'Путает' : 'Adashtiradi'}: {v.top_confusions.slice(0, 3).map((x) => `${x.pair} (${x.count})`).join(', ')}</p>
          ) : null}
        </div>
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold"><Eye className="h-4 w-4 text-[var(--primary)]" />{ru ? 'Закрытие глаза' : "Ko'z yopilishi"}</h2>
          <div className="mt-2 grid gap-2">
            <RateView ru={ru} label={ru ? `Точность · участников ${c?.participants ?? 0}` : `Aniqlik · ${c?.participants ?? 0} kishi`} rate={c?.overall} />
            <RateView ru={ru} label={ru ? 'Ложно «закрыт» (опасная ошибка)' : 'Ochiq ko‘zni «yopiq» deyish (xavfli xato)'} rate={c?.false_cover} />
          </div>
        </div>
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold"><ScanEye className="h-4 w-4 text-[var(--primary)]" />{ru ? 'Сканер глаз' : "Ko'z skaneri"}</h2>
          <div className="mt-2 grid gap-2">
            <RateView ru={ru} label={ru ? `Телефон: чувствительность · ${s?.n_scans ?? 0} снимков` : `Telefon: sezgirlik · ${s?.n_scans ?? 0} skan`} rate={s?.phone.sensitivity} />
            <RateView ru={ru} label={ru ? 'Телефон: специфичность' : "Telefon: o'ziga xoslik"} rate={s?.phone.specificity} />
            <RateView ru={ru} label={ru ? 'ИИ: чувствительность' : 'AI: sezgirlik'} rate={s?.ai.sensitivity} />
            <RateView ru={ru} label={ru ? 'ИИ: специфичность' : "AI: o'ziga xoslik"} rate={s?.ai.specificity} />
          </div>
        </div>
        <button type="button" onClick={loadStats} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-bold sm:col-span-3">
          <RefreshCw className="h-4 w-4" />
          {ru ? 'Обновить' : 'Yangilash'}
        </button>
      </div>

      <div className="glass-panel flex flex-col gap-4 rounded-[22px] p-5">
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          <span className="flex items-center gap-2"><UserRound className="h-4 w-4" />{ru ? 'Код участника (не имя!)' : "Ishtirokchi kodi (ism emas!)"}</span>
          <input
            value={participant}
            onChange={(e) => setParticipant(e.target.value.trim().slice(0, 40))}
            placeholder="P01"
            className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base"
          />
        </label>
        {!canSave && (
          <p className="text-sm text-[var(--warn)]">{ru ? 'Чтобы сохранять результаты, войдите в аккаунт (демо не сохраняет).' : "Natijani saqlash uchun hisobga kiring (demo rejim saqlamaydi)."}</p>
        )}

        {mode === 'menu' && (
          <div className="grid gap-3 sm:grid-cols-3">
            <button type="button" disabled={!pValid || !canSave || busy} onClick={() => { setMsg(''); setMode('voice') }} className="glass-cta inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-50">
              <Mic className="h-4 w-4" />{ru ? '1. Голос (10 букв)' : '1. Ovoz (10 harf)'}
            </button>
            <button type="button" disabled={!pValid || !canSave || busy} onClick={() => { setMsg(''); setMode('cover') }} className="glass-cta inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-50">
              <Eye className="h-4 w-4" />{ru ? '2. Закрытие глаза (9)' : "2. Ko'z yopilishi (9)"}
            </button>
            <button type="button" disabled={!pValid || !canSave || busy} onClick={onOpenEyeScan} className="glass-cta inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-50">
              <ScanEye className="h-4 w-4" />{ru ? '3. Сканер глаз' : "3. Ko'z skaneri"}
            </button>
          </div>
        )}
        {busy && <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--primary)]" />}
        {msg && <p className="text-center text-sm font-semibold">{msg}</p>}

        {mode === 'voice' && <VoiceProtocol lang={lang} onDone={(items) => void save('voice_letter', items)} />}
        {mode === 'cover' && <CoverProtocol lang={lang} onDone={(items) => void save('eye_cover', items)} />}
        {mode !== 'menu' && (
          <button type="button" onClick={() => setMode('menu')} className="mx-auto min-h-[44px] rounded-xl border border-[var(--border)] px-5 text-sm font-bold">
            {ru ? 'Отмена (не сохранять)' : 'Bekor qilish (saqlanmaydi)'}
          </button>
        )}

        {pValid && canSave && mode === 'menu' && (
          <button
            type="button"
            onClick={async () => {
              const { deleteValidationParticipant } = await import('../lib/api')
              const r = await deleteValidationParticipant(participant.toUpperCase()).catch(() => null)
              setMsg(r ? (ru ? `Удалено: ${r.deleted}` : `O'chirildi: ${r.deleted}`) : 'Xato')
              loadStats()
            }}
            className="mx-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold text-[var(--bad)]"
          >
            <Trash2 className="h-4 w-4" />
            {ru ? `Удалить записи ${participant.toUpperCase()} (ошибочный тест)` : `${participant.toUpperCase()} yozuvlarini o'chirish (xato sinov)`}
          </button>
        )}
      </div>

      <div className="glass-panel rounded-[22px] p-5 text-sm text-[var(--muted)]">
        <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]"><BarChart3 className="h-4 w-4" />{ru ? 'Протокол' : 'Tartib'}</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>{ru ? 'Каждому участнику — код P01, P02… Имя не вводится.' : 'Har bir ishtirokchiga kod: P01, P02… Ism kiritilmaydi.'}</li>
          <li>{ru ? 'Голос: участник читает букву правильно — проверяется только распознавание речи.' : "Ovoz: ishtirokchi harfni to'g'ri o'qiydi — faqat ovoz tanish tekshiriladi."}</li>
          <li>{ru ? 'Глаз: участник выполняет команду, вы следите, что он сделал это правильно.' : "Ko'z: ishtirokchi buyruqni bajaradi, siz to'g'ri bajarganini kuzatasiz."}</li>
          <li>{ru ? 'Сканер: истинное состояние отмечает тот, кто осмотрел глаз (лучше — офтальмолог).' : "Skaner: haqiqiy holatni ko'zni ko'rgan odam belgilaydi (eng yaxshisi — okulist)."}</li>
        </ol>
      </div>
    </div>
  )
}
