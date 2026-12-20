import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hand, Loader2 } from 'lucide-react'
import type { MutableRefObject } from 'react'
import type { HandGestureState } from '../hooks/useHandGesture'
import type { GestureLabel } from '../lib/handGesture'
import type { LangCode } from '../types'

const ICONS = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight, open: Hand } as const

export function gestureName(label: GestureLabel, isRu: boolean): string {
  const uz = { up: 'tepa', down: 'past', left: 'chap', right: 'o‘ng', open: 'ko‘rinmayapti' }
  const ru = { up: 'вверх', down: 'вниз', left: 'влево', right: 'вправо', open: 'не вижу' }
  return (isRu ? ru : uz)[label]
}

interface GestureCameraPanelProps {
  lang: LangCode
  state: HandGestureState
  canvasRef: MutableRefObject<HTMLCanvasElement | null>
  /** Pauza: ko'z yopilmagan va hokazo — ishora qabul qilinmaydi */
  paused?: boolean
  size?: number
}

/**
 * Qo'l ishorasi oynasi: bemor o'zini oynadagidek ko'radi, barmoq chizig'i va ushlab turish
 * halqasi bilan. Bu oyna faqat bemor NIMANI ko'rsatayotganini ko'rsatadi, to'g'ri javobni emas.
 */
export function GestureCameraPanel({ lang, state, canvasRef, paused = false, size = 200 }: GestureCameraPanelProps) {
  const isRu = lang === 'ru'
  const R = size / 2 - 6
  const C = 2 * Math.PI * R
  const Icon = state.current ? ICONS[state.current] : null

  let text: string
  let tone: 'muted' | 'ok' | 'warn' = 'muted'
  if (state.status === 'loading') {
    text = isRu ? 'Готовим распознавание руки…' : 'Qo‘lni aniqlash tayyorlanmoqda…'
  } else if (state.status === 'unavailable') {
    text = isRu ? 'Рука не распознаётся — сотрудник нажимает стрелки' : 'Qo‘l aniqlanmayapti — xodim strelkalarni bossin'
    tone = 'warn'
  } else if (paused) {
    text = isRu ? 'Пауза' : 'Pauza'
    tone = 'warn'
  } else if (state.current) {
    text = `${gestureName(state.current, isRu)} — ${isRu ? 'держите' : 'ushlab turing'}`
    tone = 'ok'
  } else if (state.ambiguous) {
    text = isRu ? 'Покажите прямее: вверх, вниз, влево или вправо' : 'To‘g‘riroq ko‘rsating: tepa, past, chap yoki o‘ng'
    tone = 'warn'
  } else if (!state.handVisible) {
    text = isRu ? 'Поднимите руку до плеча, сбоку от лица' : 'Qo‘lingizni yelka balandligida, yuzning yonida ko‘tarin'
  } else {
    text = isRu ? 'Покажите пальцем, куда открыто кольцо' : 'Barmog‘ingiz bilan halqaning ochiq tomonini ko‘rsating'
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <canvas
          ref={canvasRef}
          width={size * 2}
          height={size * 2}
          className="h-full w-full rounded-full bg-slate-900 object-cover"
          aria-label={isRu ? 'Камера: ваша рука' : 'Kamera: qo‘lingiz'}
        />
        {state.status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 size={34} className="animate-spin text-white/80" />
          </div>
        )}
        <svg className="pointer-events-none absolute inset-0" width={size} height={size} aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={8} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={R}
            fill="none"
            stroke="#00C2B2"
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={`${C * state.progress} ${C}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        {Icon && !paused && (
          <div className="absolute -bottom-2 left-1/2 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full bg-[#008F87] text-white shadow-lg">
            <Icon size={24} />
          </div>
        )}
      </div>
      <span
        role="status"
        className={`mt-1 max-w-[320px] rounded-full px-4 py-1 text-center text-sm font-extrabold ${
          tone === 'ok'
            ? 'bg-[#DDF4F0] text-[#008F87]'
            : tone === 'warn'
              ? 'bg-amber-100 text-amber-900'
              : 'bg-slate-100 text-slate-700'
        }`}
      >
        {text}
      </span>
    </div>
  )
}
