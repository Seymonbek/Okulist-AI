import { combinedStatus, type ScanSummary } from '../lib/scanSummary'
import { motion } from 'framer-motion'
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Info,
  RefreshCw,
  Volume2,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { pollKioskClaimStatus } from '../lib/kioskApi'
import { playKioskPrompt, stopKioskSpeech, unlockKioskAudio } from '../lib/tts'
import type { KioskFinishResponse, LangCode, SeverityLevel } from '../types'
import { BrandMark } from './BrandMark'
import { RingSvg } from './OptotypeSvg'

interface KioskResultQrViewProps {
  lang: LangCode
  scan: ScanSummary | null
  result: KioskFinishResponse
  letterSkipped: boolean
  /** Ko'rish testi harflar yoki Landolt halqalari bilan o'tkazildi (sarlavha va belgi shunga mos) */
  ringsMode?: boolean
  voiceEnabled: boolean
  onNextPatient: () => void
}

function getHeadline(level: SeverityLevel, lang: LangCode): string {
  const isRu = lang === 'ru'
  switch (level) {
    case 'green':
      return isRu ? 'Показатели в норме' : 'Ko‘rsatkichlar me’yorda'
    case 'yellow':
    case 'red':
      return isRu ? 'Рекомендуется осмотр окулиста' : 'Okulist ko‘rigi tavsiya etiladi'
    case 'emergency':
      return isRu ? 'Срочный осмотр офтальмолога' : 'Shoshilinch okulist ko‘rigi zarur'
    default:
      return isRu ? 'Скрининг не завершён полностью' : 'Skrining to‘liq yakunlanmadi'
  }
}

export function KioskResultQrView({
  lang,
  result,
  scan,
  letterSkipped,
  ringsMode = false,
  voiceEnabled,
  onNextPatient,
}: KioskResultQrViewProps) {
  const isRu = lang === 'ru'
  const [claimed, setClaimed] = useState(false)
  const [claimAccepted, setClaimAccepted] = useState(false)
  const [showCodePanel, setShowCodePanel] = useState(false)
  // Telegram kodi 5 daqiqa amal qiladi: yangi telefonda Telegram'ni ochib, PIN kiritishga vaqt yetsin
  const [countdown, setCountdown] = useState(150)

  const od = result.eye_metrics?.OD
  const os = result.eye_metrics?.OS
  const colorRes = result.eye_metrics?.color

  const status = combinedStatus(result.overall, scan)
  const headline = getHeadline(status, lang)

  useEffect(() => {
    playKioskPrompt('result_qr', lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [lang, voiceEnabled])

  // K6: Poll Telegram claim status every 2 seconds -> switches cleanly to K7
  useEffect(() => {
    if (claimed) return
    const poller = window.setInterval(async () => {
      try {
        const st = await pollKioskClaimStatus(result.claim.token)
        if (st.claimed) setClaimAccepted(true)
        if (st.delivered) {
          setClaimed(true)
          setCountdown(5)
        }
      } catch {
        // Ignore transient network hiccups
      }
    }, 2000)
    return () => clearInterval(poller)
  }, [claimed, result.claim.token])

  // Ekranga tegilsa — kamida 60 s qoladi (bemor QR/PIN bilan ovora)
  useEffect(() => {
    const bump = () => setCountdown((c) => Math.max(c, 60))
    window.addEventListener('pointerdown', bump, { passive: true })
    return () => window.removeEventListener('pointerdown', bump)
  }, [])

  // Botda tasdiqlangach PDF yetib kelguncha taymer to'xtaydi
  const holdRef = useRef(false)
  holdRef.current = claimAccepted && !claimed

  // Privacy auto-clear timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (holdRef.current) return
      setCountdown((prev) => {
        if (prev <= 1) {
          window.setTimeout(onNextPatient, 0)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [onNextPatient])

  const letterSummary =
    !letterSkipped && (od?.decimal !== undefined || os?.decimal !== undefined)
      ? `OD: ${od?.decimal ?? '—'} • OS: ${os?.decimal ?? '—'}`
      : isRu
        ? 'Неполный тест'
        : 'Yakunlanmadi'

  const colorSummary =
    colorRes?.severity === 'green'
      ? isRu
        ? 'Цвета различаются нормально'
        : 'Ranglar me’yorda'
      : colorRes?.severity === 'invalid'
        ? isRu
          ? 'Условия не выполнены'
          : 'Qayta tekshiruv zarur'
        : isRu
          ? 'Рекомендуется уточнить у врача'
          : 'Kuzatuv tavsiya etiladi'

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-6xl flex-col justify-between px-6 py-4 sm:px-10 sm:py-6">
      {/* Header matching 03_natija_va_qr_bitta_ekranda.png */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
        <div className="flex items-center gap-3.5">
          <BrandMark size={42} />
          <span className="font-display text-2xl font-extrabold tracking-tight text-[#14243A]">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-2xl font-light text-slate-300">|</span>
          <h1 className="font-display text-2xl font-bold text-[#14243A]">
            {isRu ? 'Результат проверки' : 'Tekshiruv natijasi'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            unlockKioskAudio()
            playKioskPrompt('result_qr', lang, true)
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-4 text-xs font-bold text-[#008F87] hover:bg-[#DDF4F0]/50"
        >
          <Volume2 size={15} />
          <span>{isRu ? 'Озвучить' : 'Ovozda eshitish'}</span>
        </button>
      </header>

      {/* Main Split Grid: Left (~55%) Result Summary | Right (~45%) QR Code + Bot Claim */}
      <main className="my-auto grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <motion.section
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="kiosk-card flex flex-col justify-between rounded-3xl p-6 sm:p-7 lg:col-span-7"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#DDF4F0] px-4 py-1.5 text-sm font-bold text-[#14243A]">
              <ClipboardCheck size={16} className="text-[#008F87]" />
              <span>{isRu ? 'Общий итог скрининга' : 'Umumiy skrining xulosasi'}</span>
            </div>

            {/* Headline Card Row */}
            <div className="mt-5 flex items-center gap-5">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#DDF4F0] text-[#008F87]">
                <ClipboardCheck size={42} strokeWidth={2.1} />
              </div>
              <div>
                <h2 className="font-display text-3xl font-extrabold leading-tight text-[#14243A] sm:text-4xl">
                  {headline}
                </h2>
                <p className="mt-1.5 text-base text-[var(--muted)]">{isRu ? 'Зрение и цвет' : 'Ko‘rish va rang'} — {result.summary_text}</p>
              </div>
            </div>

            <section className="mt-5 rounded-2xl border border-[var(--border)] bg-slate-50 p-4">
              <h3 className="text-lg font-bold">{isRu ? 'Сканирование глаз' : 'Ko‘z skaneri'}</h3>
              <p className="mt-1">{scan?.text ?? (isRu ? 'Пропущено. Глаза по фото не оценены.' : 'O‘tkazib yuborildi. Ko‘z surati baholanmadi.')}</p>
              {scan?.advice && <p className="mt-1 font-bold">{scan.advice}</p>}
              <p className="mt-2 text-sm text-[var(--muted)]">{isRu ? 'Это не диагноз. Скан доступен только на экране. PDF содержит тесты зрения и цвета.' : 'Bu tashxis emas. Skaner natijasi faqat ekranda. PDFda ko‘rish va rang testlari beriladi.'}</p>
            </section>
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-white px-4 py-3.5 shadow-xs">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DDF4F0] font-display text-2xl font-extrabold text-[#14243A]">
                    {ringsMode ? <RingSvg direction="right" sizePx={26} /> : 'A'}
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-[#14243A]">
                      {ringsMode ? (isRu ? 'Тест колец (Ландольт)' : 'Halqa testi (Landolt)') : isRu ? 'Тест букв' : 'Harf testi'}
                    </div>
                    <div className="font-mono-num text-xs font-semibold text-[var(--muted)]">{letterSummary}</div>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold ${
                    letterSkipped ? 'bg-amber-50 text-amber-800' : 'bg-[#DDF4F0] text-[#008F87]'
                  }`}
                >
                  {!letterSkipped && <Check size={15} />}
                  <span>
                    {letterSkipped
                      ? isRu
                        ? 'Пропущено'
                        : 'O‘tkazilgan'
                      : isRu
                        ? 'Завершено'
                        : 'Yakunlandi'}
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-white px-4 py-3.5 shadow-xs">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F7FAF9]">
                    <span
                      className="h-7 w-7 rounded-full"
                      style={{
                        background:
                          'conic-gradient(#EF4444 0deg 120deg, #3B82F6 120deg 240deg, #10B981 240deg 360deg)',
                      }}
                    />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-[#14243A]">
                      {isRu ? 'Цветовой тест' : 'Rang testi'}
                    </div>
                    <div className="text-xs font-semibold text-[var(--muted)]">{colorSummary}</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DDF4F0] px-3.5 py-1.5 text-sm font-bold text-[#008F87]">
                  <Check size={15} />
                  <span>{isRu ? 'Завершено' : 'Yakunlandi'}</span>
                </span>
              </div>
            </div>
          </div>

          {status === result.overall && result.ai_explanation && (
            <div className="mt-4 rounded-2xl border border-[#008F87]/25 bg-[#F2FBF9] px-4 py-3 text-xs leading-relaxed text-[#14243A]">
              <div className="mb-1 font-display font-extrabold text-[#008F87]">
                {ringsMode
                  ? isRu ? 'AI-анализ (по кольцам и цветам):' : 'AI Tahlil (halqa va rang natijasi):'
                  : isRu ? 'AI-анализ (по буквам и цветам):' : 'AI Tahlil (harf va rang natijasi):'}
              </div>
              <p>{result.ai_explanation}</p>
            </div>
          )}

          <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#DDF4F0]/75 px-4 py-3 text-sm font-semibold text-[#14243A]">
            <Info size={18} className="shrink-0 text-[#008F87]" />
            <span>
              {isRu
                ? 'Точный диагноз подтверждает офтальмолог.'
                : 'Aniq tashxisni okulist tasdiqlaydi.'}
            </span>
          </div>
        </motion.section>

        {/* RIGHT COLUMN */}
        <motion.section
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="kiosk-card flex flex-col items-center justify-between rounded-3xl p-6 text-center sm:p-7 lg:col-span-5"
        >
          <h3 className="font-display text-2xl font-extrabold text-[#14243A]">
            {isRu ? 'Сохраните результат в телефон' : 'Natijani telefoningizga oling'}
          </h3>

          {claimed ? (
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="my-auto flex w-full flex-col items-center rounded-3xl bg-[#DDF4F0] px-6 py-9 text-center"
            >
              <CheckCircle2 size={56} className="text-[#008F87]" />
              <div className="mt-4 font-display text-2xl font-extrabold text-[#14243A]">
                {isRu ? 'Результат отправлен в профиль!' : 'Natija profilingizga yuborildi.'}
              </div>
              <p className="mt-2 text-sm font-medium text-[var(--muted)]">
                {isRu
                  ? 'PDF-отчёт уже в Telegram-боте. Экран очистится через 5 секунд.'
                  : 'PDF hisobot Telegram botda yuborildi. Ekran birozdan so‘ng tozalanadi.'}
              </p>
            </motion.div>
          ) : (
            <>
              {/* Teal-framed QR with radiating accent ticks matching Mockup 03 */}
              <div className="relative my-3 flex items-center justify-center">
                <div className="mr-3 hidden flex-col gap-3 sm:flex" aria-hidden="true">
                  <span className="h-1 w-5 rotate-12 rounded-full bg-[#008F87]" />
                  <span className="h-1 w-6 rounded-full bg-[#008F87]" />
                  <span className="h-1 w-5 -rotate-12 rounded-full bg-[#008F87]" />
                </div>

                <div className="rounded-3xl border-[3px] border-[#008F87] bg-white p-3.5 shadow-sm">
                  <QRCodeSVG
                    value={result.claim.qr_url}
                    size={196}
                    level="M"
                    includeMargin={false}
                    bgColor="#FFFFFF"
                    fgColor="#14243A"
                  />
                </div>

                <div className="ml-3 hidden flex-col gap-3 sm:flex" aria-hidden="true">
                  <span className="h-1 w-5 -rotate-12 rounded-full bg-[#008F87]" />
                  <span className="h-1 w-6 rounded-full bg-[#008F87]" />
                  <span className="h-1 w-5 rotate-12 rounded-full bg-[#008F87]" />
                </div>
              </div>

              <p className="max-w-xs text-sm font-medium leading-snug text-[#14243A]">
                {isRu
                  ? 'Сканируйте QR → подтвердите → введите PIN → получите PDF.'
                  : 'QRni skanerlang → tasdiqlang → PINni kiriting → PDFni oling.'}
              </p>

              <div className="mt-3 rounded-2xl border border-[#008F87]/25 bg-[#DDF4F0]/70 px-6 py-2.5">
                <div className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  {isRu ? 'PIN подтверждения' : 'Tasdiqlash PINi'}
                </div>
                <div className="font-mono-num mt-0.5 text-3xl font-extrabold tracking-[0.25em] text-[#14243A]">
                  {result.claim.pin}
                </div>
              </div>

              <div className="mt-3 w-full space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowCodePanel((v) => !v)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#008F87] bg-white px-5 text-base font-bold text-[#14243A] transition hover:bg-[#DDF4F0]/40"
                >
                  <Download size={18} className="text-[#008F87]" />
                  <span>{isRu ? 'Получить по коду' : 'Kod orqali olish'}</span>
                </button>

                {showCodePanel && (
                  <div className="rounded-2xl border border-[#008F87]/30 bg-[#F7FAF9] px-4 py-2.5 text-xs text-[var(--muted)]">
                    <div>
                      @{result.claim.bot_username}{' '}
                      {isRu ? 'ботига юборинг:' : 'botiga quyidagi kodni yuboring:'}
                    </div>
                    <div className="mt-1 font-mono-num text-lg font-extrabold tracking-wider text-[#14243A]">
                      /claim {result.claim.short_code}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#008F87]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#008F87]" />
                  <span>{claimAccepted ? (isRu ? 'Отправляем PDF…' : 'PDF yuborilmoqda…') : (isRu ? 'Подтвердите в боте…' : 'Botda tasdiqlang…')}</span>
                </div>
              </div>
            </>
          )}
        </motion.section>
      </main>

      {/* Bottom Footer matching 03_natija_va_qr_bitta_ekranda.png */}
      <footer className="sticky bottom-0 z-20 flex flex-wrap items-center justify-center gap-4 bg-white/90 py-2 backdrop-blur">
        <button
          type="button"
          onClick={onNextPatient}
          className="inline-flex min-h-[54px] items-center gap-2.5 rounded-2xl bg-[#008F87] px-8 font-display text-lg font-extrabold text-white shadow-md hover:bg-[#007770]"
        >
          <RefreshCw size={18} />
          <span>{isRu ? 'Новая проверка' : 'Yangi tekshiruv'}</span>
        </button>

        <span className="hidden text-slate-300 sm:inline">|</span>

        <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--muted)]">
          <Clock size={16} />
          <span>
            {isRu
                ? `Результат автоматически скроется (${countdown} с)`
                : `Natija ekrandan avtomatik o‘chadi (${countdown}s).`}
          </span>
        </span>
      </footer>
    </div>
  )
}
