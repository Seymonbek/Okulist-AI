import { CheckCircle2, Eye, Keyboard, RotateCcw, Trophy, Type } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { completeEyeExercise } from '../lib/api'
import { playCue } from '../lib/tts'
import {
  TYPING_SESSION_SECONDS,
  compareChars,
  computeStats,
  isWordCorrect,
  loadBestWpm,
  normalizeTyping,
  pickWords,
  saveBestWpm,
  type TypingLevel,
  type TypingStats,
  type WordAttempt,
} from '../lib/typingPractice'
import type { ExerciseSummary, LangCode } from '../types'

interface TypingPracticeStageProps {
  lang: LangCode
  profileId: string
  isOffline: boolean
  accent: string
  onSummaryUpdated: (next: ExerciseSummary) => void
  onSuggestRest: () => void
}

type Phase = 'ready' | 'running' | 'finished'

const FONT_SIZES = [28, 36, 44, 56] as const

const LEVELS: Array<{ key: TypingLevel; uz: string; ru: string }> = [
  { key: 'easy', uz: 'Oson', ru: 'Легко' },
  { key: 'medium', uz: 'O‘rta', ru: 'Средне' },
  { key: 'hard', uz: 'Qiyin', ru: 'Сложно' },
]

export function TypingPracticeStage({
  lang,
  profileId,
  isOffline,
  accent,
  onSummaryUpdated,
  onSuggestRest,
}: TypingPracticeStageProps) {
  const isRu = lang === 'ru'
  const wordsLang = isRu ? 'ru' : 'uz'
  const [level, setLevel] = useState<TypingLevel>('easy')
  const [fontIdx, setFontIdx] = useState(1)
  const [phase, setPhase] = useState<Phase>('ready')
  const [words, setWords] = useState<string[]>(() => pickWords(wordsLang, 'easy', 200))
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [attempts, setAttempts] = useState<WordAttempt[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [stats, setStats] = useState<TypingStats | null>(null)
  const [best, setBest] = useState(() => loadBestWpm('easy', wordsLang))
  const [newRecord, setNewRecord] = useState(false)
  const [saved, setSaved] = useState(false)
  const startRef = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const attemptsRef = useRef<WordAttempt[]>([])
  attemptsRef.current = attempts

  const target = words[index] ?? ''
  const { states, extra } = useMemo(() => compareChars(target, typed), [target, typed])
  const remaining = Math.max(0, TYPING_SESSION_SECONDS - elapsed)
  const liveStats = useMemo(() => computeStats(attempts, Math.max(elapsed, 1)), [attempts, elapsed])

  const reset = useCallback(
    (nextLevel: TypingLevel = level) => {
      setPhase('ready')
      setWords(pickWords(wordsLang, nextLevel, 200))
      setIndex(0)
      setTyped('')
      setAttempts([])
      setElapsed(0)
      setStats(null)
      setNewRecord(false)
      setSaved(false)
      setBest(loadBestWpm(nextLevel, wordsLang))
      window.setTimeout(() => inputRef.current?.focus(), 0)
    },
    [level, wordsLang],
  )

  const finish = useCallback(() => {
    const final = computeStats(attemptsRef.current, TYPING_SESSION_SECONDS)
    setStats(final)
    setPhase('finished')
    playCue('ok', false)
    const record = final.wordsCorrect > 0 && saveBestWpm(level, wordsLang, final.wpm)
    setNewRecord(record)
    if (record) setBest(final.wpm)
    if (!isOffline && profileId && final.wordsCorrect > 0) {
      completeEyeExercise({
        profile_id: profileId,
        exercise_code: 'typing',
        duration_seconds: TYPING_SESSION_SECONDS,
        cycles_completed: Math.min(50, Math.max(1, final.wordsCorrect)),
      })
        .then((summary) => {
          setSaved(true)
          onSummaryUpdated(summary)
        })
        .catch(() => undefined)
    }
  }, [isOffline, level, onSummaryUpdated, profileId, wordsLang])

  // Taymer: birinchi harf yozilganda boshlanadi
  useEffect(() => {
    if (phase !== 'running') return
    const id = window.setInterval(() => {
      const sec = Math.floor((performance.now() - startRef.current) / 1000)
      setElapsed(Math.min(sec, TYPING_SESSION_SECONDS))
      if (sec >= TYPING_SESSION_SECONDS) {
        window.clearInterval(id)
        finish()
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [finish, phase])

  const submitWord = (value: string) => {
    const attempt = { target, typed: value.trim() }
    if (!attempt.typed) return
    setAttempts((prev) => [...prev, attempt])
    if (!isWordCorrect(attempt.target, attempt.typed)) playCue('wrong', false)
    setIndex((i) => i + 1)
    setTyped('')
  }

  const handleChange = (value: string) => {
    if (phase === 'finished') return
    if (phase === 'ready') {
      if (!value.trim()) return
      startRef.current = performance.now()
      setPhase('running')
    }
    // Bo'shliq so'zni yakunlaydi, faqat ko'p so'zli namunada (masalan "dam olish") bo'shliq o'rnida emas
    if (value.endsWith(' ')) {
      const before = normalizeTyping(value.slice(0, -1))
      const tgt = normalizeTyping(target)
      const spaceBelongsToWord = tgt.startsWith(before) && tgt[before.length] === ' '
      if (!spaceBelongsToWord) {
        submitWord(value)
        return
      }
    }
    // So'z to'liq to'g'ri yozilsa, avtomatik keyingisiga o'tadi
    if (isWordCorrect(target, value)) {
      setAttempts((prev) => [...prev, { target, typed: value }])
      setIndex((i) => i + 1)
      setTyped('')
      return
    }
    setTyped(value)
  }

  const fontSize = FONT_SIZES[fontIdx]
  const upcoming = words.slice(index + 1, index + 4)

  return (
    <div className="flex flex-col gap-4">
      {/* Daraja va shrift */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5" role="radiogroup" aria-label={isRu ? 'Уровень' : 'Daraja'}>
          {LEVELS.map((l) => (
            <button
              key={l.key}
              type="button"
              role="radio"
              aria-checked={level === l.key}
              disabled={phase === 'running'}
              onClick={() => {
                setLevel(l.key)
                reset(l.key)
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                level === l.key ? 'border-transparent text-white' : 'border-[var(--border)]'
              }`}
              style={level === l.key ? { backgroundColor: accent } : undefined}
            >
              {isRu ? l.ru : l.uz}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <Type className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
            disabled={fontIdx === 0}
            aria-label={isRu ? 'Уменьшить шрифт' : 'Shriftni kichraytirish'}
            className="glass-sub h-8 w-8 rounded-full text-xs font-extrabold disabled:opacity-40"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => setFontIdx((i) => Math.min(FONT_SIZES.length - 1, i + 1))}
            disabled={fontIdx === FONT_SIZES.length - 1}
            aria-label={isRu ? 'Увеличить шрифт' : 'Shriftni kattalashtirish'}
            className="glass-sub h-8 w-8 rounded-full text-sm font-extrabold disabled:opacity-40"
          >
            A+
          </button>
        </div>
      </div>

      {/* Ko'rsatkichlar */}
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: isRu ? 'Время' : 'Vaqt', value: `${remaining}s` },
          // Birinchi soniyalarda tezlik shishib ko'rinadi: 5 soniyadan keyin ko'rsatiladi
          { label: isRu ? 'Слов/мин' : 'So‘z/daq', value: phase === 'ready' || elapsed < 5 ? '—' : String(liveStats.wpm) },
          { label: isRu ? 'Точность' : 'Aniqlik', value: attempts.length ? `${liveStats.accuracy}%` : '—' },
          { label: isRu ? 'Рекорд' : 'Rekord', value: best ? String(best) : '—' },
        ].map((item) => (
          <div key={item.label} className="glass-sub rounded-2xl px-2 py-2">
            <span className="block text-[10px] font-semibold text-[var(--muted)]">{item.label}</span>
            <span className="tabular-nums text-base font-extrabold">{item.value}</span>
          </div>
        ))}
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{ width: `${(elapsed / TYPING_SESSION_SECONDS) * 100}%`, backgroundColor: accent }}
        />
      </div>

      {phase !== 'finished' ? (
        <>
          {/* Joriy so'z — harfma-harf rang */}
          <div
            className="glass-sub flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[24px] px-4 py-5 text-center"
            onClick={() => inputRef.current?.focus()}
          >
            <div
              className="font-mono font-extrabold tracking-wide break-all"
              style={{ fontSize, lineHeight: 1.15 }}
              aria-live="polite"
              aria-label={target}
            >
              {Array.from(target).map((ch, i) => (
                <span
                  key={`${index}-${i}`}
                  className={
                    states[i] === 'correct'
                      ? 'text-emerald-600'
                      : states[i] === 'wrong'
                        ? 'rounded bg-red-500/15 text-red-600'
                        : i === typed.length
                          ? 'border-b-4 text-[var(--text)]'
                          : 'text-[var(--muted)]'
                  }
                  style={states[i] === 'pending' && i === typed.length ? { borderColor: accent } : undefined}
                >
                  {ch === ' ' ? ' ' : ch}
                </span>
              ))}
              {extra > 0 && <span className="text-red-600">{'·'.repeat(extra)}</span>}
            </div>
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm font-semibold text-[var(--muted)]">
              {upcoming.map((w, i) => (
                <span key={`${index}-up-${i}`} style={{ opacity: 0.85 - i * 0.2 }}>
                  {w}
                </span>
              ))}
            </div>
          </div>

          <input
            ref={inputRef}
            value={typed}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                submitWord(typed)
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="next"
            inputMode="text"
            aria-label={isRu ? 'Введите слово' : 'So‘zni yozing'}
            placeholder={
              phase === 'ready'
                ? isRu
                  ? 'Печатайте здесь'
                  : 'Shu yerga yozing'
                : ''
            }
            className="min-h-[52px] w-full rounded-2xl border-2 bg-[var(--surface)] px-4 text-center font-mono text-lg font-bold outline-none"
            style={{ borderColor: accent }}
          />
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            {isRu
              ? 'Пробел или Enter — следующее слово. Правильное слово засчитывается автоматически.'
              : 'Probel yoki Enter — keyingi so‘z. To‘g‘ri yozilgan so‘z o‘zi qabul qilinadi. o‘ va g‘ uchun \' yetarli.'}
          </p>
        </>
      ) : (
        stats && (
          <div className="glass-sub flex flex-col items-center gap-3 rounded-[24px] p-5 text-center">
            {newRecord ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-600">
                <Trophy className="h-4 w-4" /> {isRu ? 'Новый рекорд!' : 'Yangi rekord!'}
              </span>
            ) : (
              <CheckCircle2 className="h-7 w-7 text-emerald-500" />
            )}
            <div className="tabular-nums text-4xl font-extrabold" style={{ color: accent }}>
              {stats.wpm}
              <span className="ml-1 text-base font-bold text-[var(--muted)]">{isRu ? 'слов/мин' : 'so‘z/daq'}</span>
            </div>
            <div className="grid w-full grid-cols-3 gap-2 text-xs">
              <div>
                <span className="block text-[var(--muted)]">{isRu ? 'Точность' : 'Aniqlik'}</span>
                <b className="text-base">{stats.accuracy}%</b>
              </div>
              <div>
                <span className="block text-[var(--muted)]">{isRu ? 'Верных слов' : 'To‘g‘ri so‘z'}</span>
                <b className="text-base">
                  {stats.wordsCorrect}/{stats.wordsTotal}
                </b>
              </div>
              <div>
                <span className="block text-[var(--muted)]">{isRu ? 'Ошибок' : 'Xatolar'}</span>
                <b className="text-base">{stats.errors}</b>
              </div>
            </div>
            {saved && (
              <p className="text-xs font-bold text-emerald-600">
                {isRu ? 'Результат сохранён в профиль ✓' : 'Natija profilingizga saqlandi ✓'}
              </p>
            )}
            <div className="mt-1 rounded-2xl bg-[var(--primary)]/10 px-4 py-2.5 text-xs font-semibold">
              {isRu
                ? 'Глаза поработали на близком расстоянии — дайте им 20 секунд отдыха вдаль.'
                : 'Ko‘zlaringiz yaqin masofada ishladi — endi 20 soniya uzoqqa qarab dam bering.'}
            </div>
            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={() => reset()}
                className="glass-cta flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-bold"
              >
                <RotateCcw className="h-4 w-4" /> {isRu ? 'Ещё раз' : 'Yana bir bor'}
              </button>
              <button
                type="button"
                onClick={onSuggestRest}
                className="glass-sub flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-bold"
              >
                <Eye className="h-4 w-4" /> 20-20-20
              </button>
            </div>
          </div>
        )
      )}
    </div>
  )
}
