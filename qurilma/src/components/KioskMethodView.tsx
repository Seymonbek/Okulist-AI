import { motion } from 'framer-motion'
import { ArrowLeft, Hand, Mic, Volume2 } from 'lucide-react'
import { useEffect } from 'react'
import { speakDynamicText, stopKioskSpeech, unlockKioskAudio } from '../lib/tts'
import type { LangCode, TestMethod } from '../types'
import { BrandMark } from './BrandMark'
import { RingSvg } from './OptotypeSvg'

interface KioskMethodViewProps {
  lang: LangCode
  voiceEnabled: boolean
  selected: TestMethod
  /** Qo'l ishorasi rejimi hali tayyor bo'lmasa — karta ko'rinadi, lekin tanlanmaydi */
  gestureAvailable: boolean
  onBack: () => void
  onSelect: (method: TestMethod) => void
}

/**
 * Tekshirish usulini tanlash. Tanlovchi harfni bilmasligi mumkin: kartalar rasmli,
 * yo'riqnoma ovoz bilan o'qiladi va har karta qanday javob berilishini belgi bilan ko'rsatadi.
 */
export function methodPrompt(lang: LangCode): string {
  return lang === 'ru'
    ? 'Если знаете буквы, нажмите левую карточку. Если букв не знаете, нажмите среднюю: будете называть, куда открыто кольцо. Если трудно говорить, нажмите правую: будете показывать рукой.'
    : "Harflarni bilsangiz, chapdagi kartani bosing. Harflarni bilmasangiz, o'rtadagisini bosing: halqaning ochiq tomonini aytasiz. Gapirish qiyin bo'lsa, o'ngdagisini bosing: qo'lingiz bilan ko'rsatasiz."
}

export function KioskMethodView({
  lang,
  voiceEnabled,
  selected,
  gestureAvailable,
  onBack,
  onSelect,
}: KioskMethodViewProps) {
  const isRu = lang === 'ru'

  useEffect(() => {
    speakDynamicText(methodPrompt(lang), lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [lang, voiceEnabled])

  const choose = (m: TestMethod) => {
    unlockKioskAudio()
    onSelect(m)
  }

  const cardBase =
    'flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-3xl border-2 bg-white px-5 py-6 text-center transition active:scale-[0.98]'
  const cardClass = (m: TestMethod) =>
    `${cardBase} ${selected === m ? 'border-[#008F87] ring-4 ring-[#DDF4F0]' : 'border-[var(--border)] hover:border-[#008F87]'}`

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-5xl flex-col justify-between px-6 py-5 sm:px-10">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <span className="font-display text-xl font-extrabold text-[#14243A]">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-sm font-bold text-[var(--muted)]">
            {isRu ? 'Способ проверки' : 'Tekshirish usuli'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => speakDynamicText(methodPrompt(lang), lang, true)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[#008F87] hover:bg-slate-50"
          >
            <Volume2 size={16} />
            <span>{isRu ? 'Послушать' : 'Eshitish'}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[#14243A] hover:bg-slate-50"
          >
            <ArrowLeft size={16} />
            <span>{isRu ? 'Назад' : 'Orqaga'}</span>
          </button>
        </div>
      </header>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="my-auto w-full">
        <h2 className="text-center font-display text-3xl font-extrabold text-[#14243A] sm:text-4xl">
          {isRu ? 'Как будем проверять?' : 'Qanday tekshiramiz?'}
        </h2>
        <p className="mt-1.5 text-center text-base text-[var(--muted)]">
          {isRu ? 'Нажмите удобный для вас способ' : 'O‘zingizga qulay usulni bosing'}
        </p>

        <div className={`mt-6 grid gap-4 ${gestureAvailable ? 'grid-cols-3' : 'mx-auto max-w-3xl grid-cols-2'}`}>
          <button type="button" onClick={() => choose('letters')} className={cardClass('letters')}>
            <div className="flex h-[88px] items-center font-display text-6xl font-extrabold tracking-[0.15em] text-[#14243A]">
              Ш Б
            </div>
            <div className="font-display text-xl font-extrabold text-[#14243A]">{isRu ? 'Буквы' : 'Harflar'}</div>
            <div className="text-sm font-semibold text-[var(--muted)]">
              {isRu ? 'Называете букву' : 'Harfni aytasiz'}
            </div>
            <Mic size={26} className="text-[#008F87]" aria-hidden="true" />
          </button>

          <button type="button" onClick={() => choose('rings_voice')} className={cardClass('rings_voice')}>
            <div className="flex h-[88px] items-center">
              <RingSvg direction="right" sizePx={80} />
            </div>
            <div className="font-display text-xl font-extrabold text-[#14243A]">{isRu ? 'Кольца' : 'Halqalar'}</div>
            <div className="text-sm font-semibold text-[var(--muted)]">
              {isRu ? 'Говорите, куда открыто' : 'Ochiq tomonini aytasiz'}
            </div>
            <Mic size={26} className="text-[#008F87]" aria-hidden="true" />
          </button>

          {/* Qo'l ishorasi rejimi tayyor bo'lmaguncha karta ko'rsatilmaydi (demoda "tugallanmagan" ko'rinmasin) */}
          {gestureAvailable && (
          <button
            type="button"
            onClick={() => gestureAvailable && choose('rings_gesture')}
            aria-disabled={!gestureAvailable}
            className={`${cardClass('rings_gesture')} ${gestureAvailable ? '' : 'cursor-not-allowed opacity-55'}`}
          >
            <div className="flex h-[88px] items-center">
              <RingSvg direction="up" sizePx={80} />
            </div>
            <div className="font-display text-xl font-extrabold text-[#14243A]">{isRu ? 'Кольца' : 'Halqalar'}</div>
            <div className="text-sm font-semibold text-[var(--muted)]">
              {isRu ? 'Показываете рукой' : 'Qo‘l bilan ko‘rsatasiz'}
            </div>
            {gestureAvailable ? (
              <Hand size={26} className="text-[#008F87]" aria-hidden="true" />
            ) : (
              <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">
                {isRu ? 'Скоро' : 'Tez orada'}
              </span>
            )}
          </button>
          )}
        </div>
      </motion.div>

      <div className="text-center text-xs text-[var(--muted)]">
        {isRu
          ? 'Обе части — из таблицы Головина–Сивцева, которой пользуются офтальмологи.'
          : 'Ikkalasi ham ko‘z shifokorlari ishlatadigan Golovin–Sivtsev jadvalidan.'}
      </div>
    </div>
  )
}
