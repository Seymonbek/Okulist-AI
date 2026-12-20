import { motion } from 'framer-motion'
import { Building2, ScanEye, Eye, Mic, Palette, Play, ShieldCheck, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { playKioskPrompt, unlockKioskAudio } from '../lib/tts'
import type { LangCode } from '../types'
import { BrandMark } from './BrandMark'

interface KioskIdleViewProps {
  lang: LangCode
  clinicName: string
  deviceCode: string
  todayCount: number
  distanceCm: number
  apiOnline: boolean | null
  connectionIssue: 'auth' | 'route' | 'network' | null
  voiceEnabled: boolean
  onChangeLang: (lang: LangCode) => void
  onToggleVoice: () => void
  onStart: () => void
  onRetryConnection: () => void
  onOpenAdmin: () => void
}

export function KioskIdleView({
  lang,
  clinicName,
  deviceCode,
  todayCount,
  distanceCm,
  apiOnline,
  connectionIssue,
  voiceEnabled,
  onChangeLang,
  onToggleVoice,
  onStart,
  onRetryConnection,
  onOpenAdmin,
}: KioskIdleViewProps) {
  const isRu = lang === 'ru'
  const holdTimerRef = useRef<number | null>(null)
  const [holdingAdmin, setHoldingAdmin] = useState(false)
  const [micReady, setMicReady] = useState<'checking' | 'ready' | 'missing'>('checking')

  useEffect(() => {
    let active = true
    if (!navigator.mediaDevices?.enumerateDevices) {
      setMicReady('ready')
      return
    }
    navigator.mediaDevices
      .enumerateDevices()
      .then((devs) => {
        if (!active) return
        const hasAudioIn = devs.some((d) => d.kind === 'audioinput')
        setMicReady(hasAudioIn ? 'ready' : 'missing')
      })
      .catch(() => {
        if (active) setMicReady('ready')
      })
    return () => {
      active = false
    }
  }, [])

  const startHold = () => {
    setHoldingAdmin(true)
    holdTimerRef.current = window.setTimeout(() => {
      setHoldingAdmin(false)
      onOpenAdmin()
    }, 3500)
  }

  const cancelHold = () => {
    setHoldingAdmin(false)
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-6xl flex-col justify-between px-6 py-5 sm:px-10 sm:py-7">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          className="flex cursor-pointer select-none items-center gap-3.5 rounded-2xl px-1 py-0.5 transition"
          title={isRu ? 'Удерживайте 4 сек для настроек клиники' : 'Klinika sozlamalari uchun 4 soniya bosib turing'}
        >
          <div className="relative">
            <BrandMark size={48} />
            {holdingAdmin && (
              <span className="absolute -inset-1 animate-ping rounded-2xl border-2 border-[var(--primary)] opacity-60" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-2xl font-extrabold tracking-tight text-[var(--text)]">
                OKULIST <span className="text-[var(--primary)]">AI</span>
              </span>
              <span className="rounded-full bg-[var(--primary-soft)] px-3 py-0.5 text-xs font-bold text-[var(--primary)]">
                Oftalmologik skrining
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Building2 size={13} />
              <span className="font-semibold">{clinicName}</span>
              <span>•</span>
              <span>{deviceCode}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Device readiness badges: internet & mic */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
              apiOnline ? 'bg-[#DDF4F0] text-[#008F87]' : apiOnline === null ? 'bg-slate-100 text-slate-600' : 'bg-red-50 text-[#B42318]'
            }`}
          >
            {apiOnline === false ? <WifiOff size={14} /> : <Wifi size={14} />}
            <span>
              {apiOnline
                ? isRu ? 'Сеть ок' : 'Internet tayyor'
                : apiOnline === null
                  ? isRu ? 'Подключение…' : 'Ulanmoqda…'
                  : isRu ? 'Нет сети' : 'Ulanish yo‘q'}
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
              micReady === 'missing' ? 'bg-red-50 text-[#B42318]' : 'bg-[#DDF4F0] text-[#008F87]'
            }`}
          >
            <Mic size={14} />
            <span>{micReady === 'missing' ? (isRu ? 'Нет микрофона' : 'Mikrofon yo‘q') : isRu ? 'Микрофон ок' : 'Mikrofon tayyor'}</span>
          </span>

          <button
            type="button"
            onClick={() => {
              unlockKioskAudio()
              if (!voiceEnabled) playKioskPrompt('welcome', lang, true)
              onToggleVoice()
            }}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-4 text-xs font-bold text-[var(--text)] transition hover:bg-slate-50"
          >
            {voiceEnabled ? <Volume2 size={15} className="text-[var(--primary)]" /> : <VolumeX size={15} />}
            <span>{voiceEnabled ? (isRu ? 'Голос' : 'Ovoz') : isRu ? 'Тихо' : 'Ovozsiz'}</span>
          </button>

          <div className="flex rounded-xl border border-[var(--border)] bg-white p-1">
            <button
              type="button"
              onClick={() => onChangeLang('uz-latn')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition ${
                lang === 'uz-latn' ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'
              }`}
            >
              O‘zbek
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('ru')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition ${
                lang === 'ru' ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted)]'
              }`}
            >
              Русский
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="my-auto grid grid-cols-1 items-center gap-7 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7"
        >
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#DDF4F0] px-4 py-1.5 text-sm font-bold text-[#008F87]">
            <ShieldCheck size={16} />
            <span>
              {isRu
                ? `~2 минуты • дистанция ${(distanceCm / 100).toFixed(1).replace('.0', '')} м (${distanceCm} см)`
                : `~2 daqiqa • masofa ${(distanceCm / 100).toFixed(1).replace('.0', '')} metr (${distanceCm} sm)`}
            </span>
          </div>

          <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-[#14243A] sm:text-5xl">
            {isRu ? 'Начните проверку зрения' : 'Ko‘rish skriningini boshlang'}
          </h1>

          <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--muted)]">
            {isRu
              ? 'Пройдите проверку зрения, цветовой тест и сканирование глаз, посмотрите результат на экране и сохраните PDF-отчёт в Telegram по QR-коду.'
              : 'Ko‘rish va rang testlaridan o‘ting, ko‘zlaringizni skanerlang, yakunda natijangizni ekranda ko‘ring va QR kod orqali Telegram botda PDF hisobotni oling.'}
          </p>

          {apiOnline === false && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#B42318]">
              <span>{connectionIssue === 'auth'
                ? (isRu ? 'Код или ключ устройства неверный. Проверьте настройки клиники.' : 'Qurilma ID yoki kaliti mos emas. Klinika sozlamalarini tekshiring.')
                : connectionIssue === 'route'
                  ? (isRu ? 'Адрес API настроен неверно.' : 'Server API manzili noto‘g‘ri sozlangan.')
                  : (isRu ? 'Нет связи с сервером.' : 'Serverga ulanish yo‘q.')}</span>
              <button type="button" onClick={onRetryConnection} className="rounded-lg bg-white px-3 py-2 text-[#14243A]">
                {isRu ? 'Повторить' : 'Qayta urinish'}
              </button>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                unlockKioskAudio()
                onStart()
              }}
              disabled={!apiOnline}
              className="flex min-h-[68px] items-center gap-4 rounded-2xl bg-[#008F87] px-10 py-4 font-display text-2xl font-bold text-white shadow-lg shadow-[#008F87]/25 transition hover:bg-[#007770] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play size={24} fill="currentColor" />
              <span>{isRu ? 'Начать' : 'Boshlash'}</span>
            </motion.button>

            <button
              type="button"
              onClick={() => {
                unlockKioskAudio()
                playKioskPrompt('welcome', lang, true)
              }}
              className="flex min-h-[68px] items-center gap-2.5 rounded-2xl border-2 border-[#008F87]/25 bg-white px-6 py-4 text-base font-bold text-[#008F87] transition hover:bg-[#DDF4F0]/50"
            >
              <Volume2 size={20} />
              <span>{isRu ? 'Голосовая инструкция' : 'Ovozli yo‘riqnoma'}</span>
            </button>
          </div>
        </motion.div>

        {/* Right 3 Preview Tiles matching 01 storyboard */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="grid gap-3.5 lg:col-span-5"
        >
          <div className="kiosk-card flex items-center gap-4 rounded-2xl p-4.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DDF4F0] text-[#008F87]">
              <Mic size={22} />
            </div>
            <div>
              <div className="font-display text-base font-bold text-[#14243A]">
                {isRu ? '1. Тест букв — голосом' : '1. Harf testi — ovoz bilan'}
              </div>
              <div className="text-sm text-[var(--muted)]">
                {isRu ? 'Назовите видимую букву вслух' : 'Ko‘ringan harfni baland ayting'}
              </div>
            </div>
          </div>

          <div className="kiosk-card flex items-center gap-4 rounded-2xl p-4.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DDF4F0] text-[#008F87]">
              <Palette size={22} />
            </div>
            <div>
              <div className="font-display text-base font-bold text-[#14243A]">
                {isRu ? '2. Цветовой тест — касанием' : '2. Rang testi — ekranga bosib'}
              </div>
              <div className="text-sm text-[var(--muted)]">
                {isRu ? 'Выберите цифру на цветном круге' : 'Rangli doiradagi sonni tanlang'}
              </div>
            </div>
          </div>

          <div className="kiosk-card flex items-center gap-4 rounded-2xl p-4.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DDF4F0] text-[#008F87]">
              <ScanEye size={22} />
            </div>
            <div>
              <div className="font-display text-base font-bold text-[#14243A]">
                {isRu ? '3. Сканирование глаз' : '3. Ko‘z skaneri'}
              </div>
              <div className="text-sm text-[var(--muted)]">
                {isRu ? 'Затем общий итог и QR-код' : 'So‘ng umumiy xulosa va QR kod'}
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--muted)]">
        <div className="flex items-center gap-2 font-medium text-[#14243A]">
          <Eye size={16} className="text-[#008F87]" />
          <span>
            {isRu
              ? 'Эта проверка не заменяет диагноз врача.'
              : 'Bu tekshiruv shifokor tashxisini almashtirmaydi.'}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span>{isRu ? `Сегодня проверок: ${todayCount}` : `Bugungi ko‘riklar: ${todayCount}`}</span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] px-2 font-semibold text-[var(--muted)] hover:text-[#008F87]"
          >
            {isRu ? 'Настройки клиники (PIN)' : 'Klinika kalibrlash (PIN)'}
          </button>
        </div>
      </footer>
    </div>
  )
}
