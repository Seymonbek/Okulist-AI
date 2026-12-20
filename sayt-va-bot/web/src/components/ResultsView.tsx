import { m } from 'framer-motion'
import { statusLabel } from '../lib/localEvaluator'
import { formatDate } from '../lib/dateFormat'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  FileDown,
  RotateCcw,
  Send,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { translations } from '../i18n/translations'
import { downloadReportPdf, sendReportToTelegram } from '../lib/api'
import { playVoiceAnnouncement, stopVoiceAnnouncement } from '../lib/tts'
import type { LangCode, SessionEvaluation, Severity } from '../types'
import { ReferralLoopCard } from './EcosystemViews'
import { ResultRing } from './ResultRing'

interface ResultsViewProps {
  lang: LangCode
  evaluation: SessionEvaluation
  isOfflineFallback: boolean
  isDemo?: boolean
  onRetake: () => void
  onOpenExercises?: () => void
  onHome: () => void
}

const BADGE_COLOR: Record<Severity, string> = {
  green: 'var(--ok)',
  yellow: 'var(--warn)',
  red: 'var(--bad)',
  emergency: 'var(--emergency)',
}

export function ResultsView({
  lang,
  evaluation,
  isOfflineFallback,
  isDemo = false,
  onRetake,
  onOpenExercises,
  onHome,
}: ResultsViewProps) {
  const t = translations[lang]
  const od = evaluation.eye_metrics.OD
  const os = evaluation.eye_metrics.OS
  const [downloading, setDownloading] = useState(false)
  const [downloadErr, setDownloadErr] = useState<string | null>(null)
  const [sendingTg, setSendingTg] = useState(false)
  const [sentTgOk, setSentTgOk] = useState(false)
  const [sendTgErr, setSendTgErr] = useState<string | null>(null)

  useEffect(() => {
    const key = evaluation.overall === 'green' ? 'results_green' : 'results_attention'
    playVoiceAnnouncement(key, lang, evaluation.summary_text, false)
    return () => stopVoiceAnnouncement()
  }, [evaluation.overall, evaluation.summary_text, lang])

  const handleDownloadPdf = async () => {
    if (isOfflineFallback || evaluation.session_id === 'local-offline') return
    setDownloading(true)
    setDownloadErr(null)
    try {
      await downloadReportPdf(evaluation.session_id)
    } catch (err) {
      setDownloadErr(
        err instanceof Error
          ? err.message
          : lang === 'ru'
            ? 'Не удалось скачать PDF.'
            : "PDF hisobotni yuklab bo'lmadi.",
      )
    } finally {
      setDownloading(false)
    }
  }

  const handleSendTg = async () => {
    if (isOfflineFallback || evaluation.session_id === 'local-offline') return
    setSendingTg(true)
    setSendTgErr(null)
    try {
      await sendReportToTelegram(evaluation.session_id)
      setSentTgOk(true)
    } catch (err) {
      setSentTgOk(false)
      setSendTgErr(
        err instanceof Error && err.message.includes('ulaning')
          ? lang === 'ru'
            ? 'Сначала свяжите аккаунт с ботом @okulistAI_bot (/code в Профиле).'
            : "Avval «Profilim» bo'limida @okulistAI_bot ga /code yuborib profilingizni ulang."
          : lang === 'ru'
            ? 'Не удалось отправить в Telegram.'
            : 'Telegramga yuborib bo‘lmadi.',
      )
    } finally {
      setSendingTg(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{t.resultsTitle}</h1>
          <p className="text-xs font-medium text-[var(--muted)]">
            {lang === 'ru' ? 'Дата теста: ' : 'Test sanasi: '}
            {formatDate(new Date(), lang === 'ru', 'long')}
          </p>
        </div>
        <ResultRing
          severity={evaluation.overall}
          label={statusLabel(lang, evaluation.overall)}
        />
      </div>

      {/* Mandatory non-diagnostic disclaimer (Spec 0.1 & Handoff Image 2 Panel 5) */}
      <div className="glass-panel flex items-start gap-2.5 rounded-2xl border-[var(--primary)]/20 bg-[var(--mint-soft)]/70 p-3.5 text-xs font-medium">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
        <div>
          <p className="font-semibold text-[var(--text)]">{evaluation.disclaimer}</p>
          {evaluation.doctor_review_required && (
            <p className="mt-0.5 text-[var(--muted)]">{t.doctorConfirmBadge}</p>
          )}
          {isDemo ? (
            <p className="mt-0.5 text-[var(--muted)]">{lang === 'ru' ? 'Это пример результата. Он не является медицинским заключением и не сохраняется.' : 'Bu namunaviy natija. Tibbiy xulosa emas va serverga saqlanmaydi.'}</p>
          ) : isOfflineFallback && <p className="mt-0.5 text-[var(--muted)]">{t.offlineNote}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr] lg:items-start">
        {/* Left Column: Completed Modules, Metrics, Advice Cards */}
        <div className="flex flex-col gap-4">
          <div className="glass-panel rounded-[24px] p-5">
            {(od || os || evaluation.cards.some((c) => c.id.includes('color'))) && (
              <div className="mb-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(od || os) && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--mint-soft)] text-sm font-extrabold text-[var(--primary)]">A</span>
                      <div>
                        <p className="text-xs font-extrabold">{lang === 'ru' ? 'Тест букв' : 'Harf testi'}</p>
                        <p className="text-[11px] text-[var(--muted)]">{lang === 'ru' ? 'Выполнен' : 'Bajarildi'}</p>
                      </div>
                    </div>
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--amber-soft)] text-xs font-extrabold text-[var(--warn)]">12</span>
                    <div>
                      <p className="text-xs font-extrabold">{lang === 'ru' ? 'Скрининг' : 'Tekshiruv'}</p>
                      <p className="text-[11px] text-[var(--muted)]">{lang === 'ru' ? 'Завершено' : 'Yakunlandi'}</p>
                    </div>
                  </div>
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                </div>
              </div>
            )}
            <p className="text-sm font-semibold leading-relaxed text-[var(--text)]">
              {evaluation.summary_text}
            </p>

            {!isOfflineFallback && evaluation.session_id !== 'local-offline' && (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadPdf}
                  className="glass-cta inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  <FileDown className="h-4 w-4" />
                  {downloading
                    ? lang === 'ru'
                      ? 'Подготовка PDF...'
                      : 'PDF tayyorlanmoqda...'
                    : lang === 'ru'
                      ? 'Скачать PDF'
                      : 'PDF yuklab olish'}
                </button>
                <button
                  type="button"
                  disabled={sendingTg || sentTgOk}
                  onClick={handleSendTg}
                  className="glass-sub inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold text-[var(--accent-sky)] transition-colors duration-150 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {sentTgOk
                    ? lang === 'ru'
                      ? 'Отправлено ✓'
                      : 'Botga yuborildi ✓'
                    : sendingTg
                      ? '...'
                      : lang === 'ru'
                        ? 'В Telegram'
                        : 'Botga yuborish'}
                </button>
              </div>
            )}
            {sendTgErr && (
              <p className="mt-2 text-xs font-semibold text-[var(--warn)]">{sendTgErr}</p>
            )}
            {downloadErr && (
              <p className="mt-2 text-xs font-semibold text-[var(--bad)]">{downloadErr}</p>
            )}
          </div>

          {(od || os) && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: t.rightEyeLabel, metric: od },
                { label: t.leftEyeLabel, metric: os },
              ].map(
                ({ label, metric }) =>
                  metric && (
                    <div key={label} className="glass-panel rounded-[22px] p-4">
                      <p className="text-xs font-semibold text-[var(--muted)]">{label}</p>
                      <p
                        className="tabular-nums mt-1 text-3xl font-extrabold"
                        style={{ color: BADGE_COLOR[metric.severity] }}
                      >
                        {metric.decimal.toFixed(2)}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                        <m.div
                          className="h-full rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, Math.round(metric.decimal * 100))}%` }}
                          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            backgroundColor: BADGE_COLOR[metric.severity],
                          }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[var(--muted)]">
                        <span className="tabular-nums">
                          logMAR: <strong>{metric.logmar.toFixed(1)}</strong>
                        </span>
                        <span className="tabular-nums">
                          {t.snellenLabel}: <strong>{metric.snellen}</strong>
                        </span>
                      </div>
                    </div>
                  ),
              )}
            </div>
          )}

          {/* AI Personalized Screening Summary */}
          {evaluation.ai_explanation && (
            <div className="glass-panel rounded-[22px] p-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                  <Sparkles className="h-4 w-4" />
                  {lang === 'ru' ? 'AI-анализ результатов' : 'Okulist AI tahlili va xulosa'}
                </span>
                <span className="glass-sub rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-[var(--muted)]">
                  {evaluation.ai_source || 'rule_interpreter'}
                </span>
              </div>
              <p className="text-sm leading-relaxed">{evaluation.ai_explanation}</p>
            </div>
          )}

          <h3 className="mt-1 text-base font-bold">{t.adviceHeading}</h3>
          <div className="flex flex-col gap-3">
            {evaluation.cards.map((card) => (
              <div
                key={card.id}
                className="glass-panel rounded-[22px] p-4"
                style={{ borderLeft: `5px solid ${BADGE_COLOR[card.severity]}` }}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  {t.cardDetected}
                </p>
                <p className="mt-0.5 text-sm font-semibold">{card.what_detected}</p>

                <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  {t.cardMeaning}
                </p>
                <p className="mt-0.5 text-sm text-[var(--muted)]">{card.what_it_could_mean}</p>

                <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  {t.cardActions}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                  {card.actions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
                  <span className="glass-sub inline-flex items-center gap-1 rounded-full px-2.5 py-1">
                    <CalendarClock className="h-3.5 w-3.5 text-[var(--primary)]" />
                    {t.cardTimeframe}: <strong>{card.timeframe}</strong>
                  </span>
                  <span className="glass-sub inline-flex items-center gap-1 rounded-full px-2.5 py-1">
                    <Stethoscope className="h-3.5 w-3.5 text-[var(--primary)]" />
                    {t.cardSpecialist}: <strong>{card.specialist}</strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: M1 Referral Loop + Actions */}
        <div className="flex flex-col gap-4">
          <ReferralLoopCard
            lang={lang}
            sessionId={evaluation.session_id}
            isOffline={isOfflineFallback}
          />

          {onOpenExercises && (
            <button
              type="button"
              onClick={onOpenExercises}
              className="glass-panel flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[20px] border border-[var(--primary)]/35 px-6 text-sm font-bold text-[var(--primary)]"
            >
              <Sparkles className="h-4 w-4" />
              {lang === 'ru'
                ? 'Снять усталость: Гимнастика для глаз'
                : "Ko'zni dam oldirish mashqlarini boshlash"}
            </button>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onRetake}
              className="glass-cta flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[20px] px-6 font-semibold transition-transform duration-150 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              {t.retakeBtn}
            </button>
            <button
              type="button"
              onClick={onHome}
              className="glass-panel min-h-[54px] w-full rounded-[20px] px-6 font-semibold text-[var(--text)]"
            >
              {t.appTitle}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
