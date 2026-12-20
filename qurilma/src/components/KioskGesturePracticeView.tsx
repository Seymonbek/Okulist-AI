import { motion } from 'framer-motion'
import { ArrowLeft, Check, Hand, LogOut, SkipForward } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import { useHandGesture } from '../hooks/useHandGesture'
import { markKioskActivity } from '../lib/activity'
import type { GestureLabel } from '../lib/handGesture'
import { nextRingDirection } from '../lib/optotype'
import { playCue, speakDynamicText, stopKioskSpeech } from '../lib/tts'
import type { LangCode, RingDirection } from '../types'
import { BrandMark } from './BrandMark'
import { GestureCameraPanel, gestureName } from './GestureCameraPanel'
import { RingSvg } from './OptotypeSvg'

interface KioskGesturePracticeViewProps {
  lang: LangCode
  voiceEnabled: boolean
  onBack: () => void
  onExit: () => void
  onDone: () => void
}

type PracticeTarget = RingDirection | 'open'
/** Ikki marta yo'nalish ko'rsatish + bir marta ochiq kaft («ko'rinmayapti»). Natijaga qo'shilmaydi. */
const POINT_STEPS = 2
const NO_HAND_HINT_MS = 20000

function practicePrompt(lang: LangCode): string {
  return lang === 'ru'
    ? 'Сначала потренируемся. Поднимите руку до плеча и покажите пальцем, куда открыто кольцо. Держите палец, пока круг не заполнится.'
    : "Avval mashq qilamiz. Qo'lingizni yelka balandligida ko'taring va barmog'ingiz bilan halqaning ochiq tomonini ko'rsating. Doira to'lguncha barmog'ingizni ushlab turing."
}

function openPalmPrompt(lang: LangCode): string {
  return lang === 'ru'
    ? 'Если кольцо не видно, вытяните вперёд открытую ладонь, подальше от лица. Попробуйте сейчас.'
    : "Halqa ko'rinmasa, ochiq kaftingizni yuzdan uzoqroq, oldinga cho'zib ko'rsating. Hozir sinab ko'ring."
}

export function KioskGesturePracticeView({ lang, voiceEnabled, onBack, onExit, onDone }: KioskGesturePracticeViewProps) {
  const isRu = lang === 'ru'
  const [doneCount, setDoneCount] = useState(0)
  const [target, setTarget] = useState<PracticeTarget>(() => nextRingDirection([]))
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [showStaffHint, setShowStaffHint] = useState(false)
  const busyRef = useRef(false)
  const lastHandAtRef = useRef(performance.now())
  const previewRef = useRef<HTMLCanvasElement | null>(null)

  // Yuz o'rni kerak: qo'l uning atrofida qidiriladi, ko'zni yopgan qo'l chetlatiladi
  const eyeGuard = useFaceEyeGuard({ enabled: true, requiredCoveredEye: 'OS', intervalMs: 300 })

  useEffect(() => {
    speakDynamicText(practicePrompt(lang), lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [lang, voiceEnabled])

  const onGesture = useCallback(
    (label: GestureLabel) => {
      if (busyRef.current) return
      markKioskActivity()
      if (label === target) {
        busyRef.current = true
        playCue('ok')
        setFeedback({ ok: true, text: isRu ? 'Верно! ✓' : 'To‘g‘ri! ✓' })
        window.setTimeout(() => {
          busyRef.current = false
          setFeedback(null)
          const next = doneCount + 1
          setDoneCount(next)
          if (next >= POINT_STEPS + 1) {
            playCue('done')
            onDone()
            return
          }
          if (next === POINT_STEPS) {
            setTarget('open')
            speakDynamicText(openPalmPrompt(lang), lang, voiceEnabled)
          } else {
            setTarget(nextRingDirection([target as RingDirection]))
          }
        }, 900)
      } else {
        playCue('miss')
        setFeedback({
          ok: false,
          text:
            target === 'open'
              ? isRu ? 'Покажите открытую ладонь (все пальцы)' : 'Ochiq kaftni ko‘rsating (barcha barmoqlar)'
              : isRu
                ? `Вы показали «${gestureName(label, true)}». Кольцо открыто: «${gestureName(target, true)}»`
                : `Siz «${gestureName(label, false)}» ko‘rsatdingiz. Halqa «${gestureName(target, false)}» tomonga ochiq`,
        })
        window.setTimeout(() => setFeedback(null), 2200)
      }
    },
    [doneCount, isRu, lang, onDone, target, voiceEnabled],
  )

  const hand = useHandGesture({
    enabled: true,
    active: feedback === null || !feedback.ok,
    faceRectPxRef: eyeGuard.faceRectPxRef,
    previewCanvasRef: previewRef,
    onGesture,
  })

  // 20 s qo'l ko'rinmasa — xodimga maslahat (pult/strelkalar bilan davom etish)
  useEffect(() => {
    if (hand.handVisible) lastHandAtRef.current = performance.now()
  }, [hand.handVisible])
  useEffect(() => {
    const id = window.setInterval(() => {
      if (performance.now() - lastHandAtRef.current > NO_HAND_HINT_MS) setShowStaffHint(true)
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const stepTotal = POINT_STEPS + 1

  return (
    <div className="relative z-10 mx-auto flex h-full max-w-5xl flex-col justify-between px-6 py-5 sm:px-10">
      <video ref={eyeGuard.videoRef} playsInline muted className="hidden" aria-hidden="true" />
      <video ref={hand.videoRef} playsInline muted className="hidden" aria-hidden="true" />
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <span className="font-display text-xl font-extrabold text-[#14243A]">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-sm font-bold text-[var(--muted)]">
            {isRu ? 'Тренировка' : 'Mashq'} • {Math.min(doneCount + 1, stepTotal)}/{stepTotal}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[#14243A]"
          >
            <ArrowLeft size={16} />
            <span>{isRu ? 'Назад' : 'Orqaga'}</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[#B42318]"
          >
            <LogOut size={16} />
            <span>{isRu ? 'Выход' : 'Chiqish'}</span>
          </button>
        </div>
      </header>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="kiosk-card my-auto grid grid-cols-2 items-center gap-6 rounded-3xl p-7">
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="font-display text-2xl font-extrabold text-[#14243A]">
            {target === 'open'
              ? isRu
                ? 'Кольцо не видно? Вытяните открытую ладонь вперёд'
                : 'Halqa ko‘rinmasa — ochiq kaftni oldinga cho‘zing'
              : isRu
                ? 'Покажите пальцем, куда открыто кольцо'
                : 'Barmog‘ingiz bilan halqaning ochiq tomonini ko‘rsating'}
          </h2>
          <div className="flex h-[190px] w-[190px] items-center justify-center rounded-3xl border-2 border-slate-200 bg-[#F7FAF9]">
            {target === 'open' ? (
              <Hand size={120} strokeWidth={1.6} className="text-[#14243A]" aria-label={isRu ? 'Открытая ладонь' : 'Ochiq kaft'} />
            ) : (
              <RingSvg direction={target} sizePx={140} />
            )}
          </div>
          <div className="flex gap-2" aria-hidden="true">
            {Array.from({ length: stepTotal }).map((_, i) => (
              <span
                key={i}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                  i < doneCount ? 'bg-[#008F87] text-white' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {i < doneCount ? <Check size={14} /> : i + 1}
              </span>
            ))}
          </div>
          {feedback && (
            <div className={`rounded-full px-5 py-2 text-sm font-extrabold text-white ${feedback.ok ? 'bg-emerald-600' : 'bg-amber-600'}`}>
              {feedback.text}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-3">
          <GestureCameraPanel lang={lang} state={hand} canvasRef={previewRef} size={230} />
          <p className="max-w-[300px] text-center text-xs font-semibold text-[var(--muted)]">
            {isRu
              ? 'Видео не сохраняется и никуда не отправляется — всё распознаётся на этом устройстве.'
              : 'Video saqlanmaydi va hech qayerga yuborilmaydi — hammasi shu qurilmaning o‘zida aniqlanadi.'}
          </p>
        </div>
      </motion.div>

      <div className="flex min-h-[52px] flex-wrap items-center justify-center gap-3">
        {(showStaffHint || hand.status === 'unavailable') && (
          <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            {isRu
              ? 'Для сотрудника: рука не видна. Можно продолжить — ответы вводятся стрелками или пультом.'
              : 'Xodim uchun: qo‘l ko‘rinmayapti. Davom etish mumkin — javoblar strelkalar yoki pult bilan kiritiladi.'}
          </span>
        )}
        <button
          type="button"
          onClick={onDone}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[var(--muted)] hover:text-[#14243A]"
        >
          <SkipForward size={14} />
          <span>{isRu ? 'Пропустить тренировку' : 'Mashqni o‘tkazib yuborish'}</span>
        </button>
      </div>
    </div>
  )
}
