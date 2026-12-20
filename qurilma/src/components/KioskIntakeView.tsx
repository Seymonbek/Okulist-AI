import { motion } from 'framer-motion'
import { ArrowLeft, Check, Delete, Space } from 'lucide-react'
import { useState } from 'react'
import { unlockKioskAudio } from '../lib/tts'
import type { LangCode } from '../types'
import { BrandMark } from './BrandMark'

interface KioskIntakeViewProps {
  lang: LangCode
  onBack: () => void
  onSubmit: (data: { patientName: string }) => void
}

const ROW_1 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'G‘']
const ROW_2 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'O‘']
const ROW_3 = ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Sh', 'Ch']

function validatePatientName(raw: string, isRu: boolean): string | null {
  const trimmed = raw.trim()
  if (trimmed.length < 2) {
    return isRu ? 'Введите имя (минимум 2 буквы).' : 'Ismingizni kiriting (kamida 2 ta harf).'
  }
  if (trimmed.length > 80) {
    return isRu ? 'Имя не должно превышать 80 символов.' : 'Ism 80 belgidan oshmasligi kerak.'
  }
  if (/^\d+$/.test(trimmed)) {
    return isRu ? 'Имя не может состоять только из цифр.' : 'Ism faqat raqamlardan iborat bo‘lmasin.'
  }
  return null
}

export function KioskIntakeView({ lang, onBack, onSubmit }: KioskIntakeViewProps) {
  const isRu = lang === 'ru'
  const [name, setName] = useState('')
  const [consentChecked, setConsentChecked] = useState(false)
  const [uppercase, setUppercase] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const appendChar = (char: string) => {
    setErrorMsg('')
    if (name.length >= 80) return
    const val = uppercase ? char : char.toLowerCase()
    setName((prev) => prev + val)
    if (uppercase && name.length === 0) {
      setUppercase(false)
    }
  }

  const handleBackspace = () => {
    setErrorMsg('')
    setName((prev) => prev.slice(0, -1))
  }

  const handleSpace = () => {
    setErrorMsg('')
    if (name.length > 0 && !name.endsWith(' ') && name.length < 80) {
      setName((prev) => prev + ' ')
      setUppercase(true)
    }
  }

  const handleSubmit = () => {
    unlockKioskAudio()
    const validationErr = validatePatientName(name, isRu)
    if (validationErr) {
      setErrorMsg(validationErr)
      return
    }
    if (!consentChecked) {
      setErrorMsg(
        isRu
          ? 'Пожалуйста, подтвердите согласие на сохранение результата.'
          : 'Iltimos, skrining natijasini saqlashga rozilik belgisini qo‘ying.',
      )
      return
    }
    onSubmit({ patientName: name.trim() })
  }

  // Ismsiz: klaviaturada ism terish ~15–20 s oladi. Natija baribir QR orqali Telegram'ga boradi.
  const handleSkipName = () => {
    unlockKioskAudio()
    if (!consentChecked) {
      setErrorMsg(
        isRu
          ? 'Пожалуйста, подтвердите согласие на сохранение результата.'
          : 'Iltimos, skrining natijasini saqlashga rozilik belgisini qo‘ying.',
      )
      return
    }
    onSubmit({ patientName: '' })
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-5xl flex-col justify-between px-6 py-5 sm:px-10">
      {/* Header matching Mockup 01 */}
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <span className="font-display text-xl font-extrabold text-[#14243A]">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-sm font-bold text-[var(--muted)]">
            {isRu ? 'Шаг 1 из 5 • Имя' : '1-qadam / 5 • Ism'}
          </span>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[#14243A] hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
          <span>{isRu ? 'Назад' : 'Orqaga'}</span>
        </button>
      </header>

      {/* Main Centered Name + Touch Keyboard Card (matching 01_qurilma_va_testlar.png Step 1) */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="kiosk-card my-auto flex w-full flex-col items-center rounded-3xl px-6 py-6 sm:px-9 sm:py-7"
      >
        <h2 className="font-display text-3xl font-extrabold text-[#14243A] sm:text-4xl">
          {isRu ? 'Введите ваше имя' : 'Ismingizni kiriting'}
        </h2>
        <p className="mt-1.5 text-center text-base text-[var(--muted)]">
          {isRu
            ? 'Позже вы сохраните результат в своём профиле в Telegram-боте.'
            : 'Natijani keyin Telegram botda o‘z profilingizga saqlaysiz.'}
        </p>

        {/* Big Name Field */}
        <div className="mt-4 w-full max-w-2xl">
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setErrorMsg('')
              setName(e.target.value)
            }}
            maxLength={80}
            placeholder={isRu ? 'Имя (например: Азиза)' : 'Ismingiz (masalan: Aziza)'}
            className="h-16 w-full rounded-2xl border-2 border-[#008F87]/50 bg-white px-5 text-center font-display text-2xl font-bold text-[#14243A] outline-none focus:border-[#008F87] focus:ring-4 focus:ring-[#DDF4F0]"
          />

          {/* Consent Checkbox */}
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2.5 text-sm font-medium text-[var(--muted)]">
            <button
              type="button"
              role="checkbox"
              aria-checked={consentChecked}
              onClick={() => {
                setErrorMsg('')
                setConsentChecked((c) => !c)
              }}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
                consentChecked ? 'border-[#008F87] bg-[#008F87] text-white' : 'border-slate-300 bg-white'
              }`}
            >
              {consentChecked && <Check size={15} />}
            </button>
            <span>
              {isRu
                ? 'Я согласен(на) на временное сохранение результата скрининга для передачи в мой Telegram.'
                : 'Skrining natijasini Telegram profilimga yuborish uchun saqlanishiga roziman.'}
            </span>
          </label>

          {errorMsg && (
            <div className="mt-2.5 rounded-xl bg-red-50 px-4 py-2 text-center text-sm font-bold text-[#B42318]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Built-in Kiosk Touch QWERTY Keyboard matching Mockup 01 */}
        <div className="mt-5 w-full max-w-3xl space-y-2 rounded-2xl border border-[var(--border)] bg-[#F7FAF9] p-3 sm:p-4">
          <div className="grid grid-cols-11 gap-1.5">
            {ROW_1.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => appendChar(k)}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white font-display text-lg font-bold text-[#14243A] shadow-xs active:bg-[#DDF4F0]"
              >
                {uppercase ? k : k.toLowerCase()}
              </button>
            ))}
          </div>

          <div className="mx-auto grid max-w-[92%] grid-cols-10 gap-1.5">
            {ROW_2.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => appendChar(k)}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white font-display text-lg font-bold text-[#14243A] shadow-xs active:bg-[#DDF4F0]"
              >
                {uppercase ? k : k.toLowerCase()}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setUppercase((u) => !u)}
              className={`flex h-12 w-14 items-center justify-center rounded-xl border font-bold shadow-xs ${
                uppercase ? 'border-[#008F87] bg-[#DDF4F0] text-[#008F87]' : 'border-slate-200 bg-white text-[#14243A]'
              }`}
            >
              ⇧
            </button>
            <div className="grid flex-1 grid-cols-9 gap-1.5">
              {ROW_3.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => appendChar(k)}
                  className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white font-display text-base font-bold text-[#14243A] shadow-xs active:bg-[#DDF4F0]"
                >
                  {uppercase ? k : k.toLowerCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleBackspace}
              className="flex h-12 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-[#14243A] shadow-xs active:bg-slate-200"
              aria-label="O'chirish"
            >
              <Delete size={19} />
            </button>
          </div>

          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleSpace}
              className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-display text-base font-bold text-[#14243A] shadow-xs active:bg-[#DDF4F0]"
            >
              <Space size={18} />
              <span>{isRu ? 'Пробел' : 'Bo‘shliq'}</span>
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              className="flex h-14 min-w-[200px] items-center justify-center rounded-xl bg-[#008F87] px-8 font-display text-lg font-extrabold text-white shadow-md hover:bg-[#007770]"
            >
              {isRu ? 'Продолжить' : 'Davom etish'}
            </button>
          </div>
          <button
            type="button"
            onClick={handleSkipName}
            className="mx-auto mt-1 min-h-[44px] rounded-xl px-5 text-sm font-bold text-[var(--muted)] underline-offset-4 hover:text-[#14243A] hover:underline"
          >
            {isRu ? 'Продолжить без имени' : 'Ismsiz davom etish'}
          </button>
        </div>
      </motion.div>

      <div className="text-center text-xs text-[var(--muted)]">
        {isRu
          ? 'Телефон или паспортные данные не запрашиваются.'
          : 'Telefon raqami yoki pasport ma’lumotlari so‘ralmaydi.'}
      </div>
    </div>
  )
}
