import { AlertTriangle, Camera, CheckCircle2, Eye, Ruler } from 'lucide-react'
import { useEffect } from 'react'
import { useFaceEyeGuard } from '../hooks/useFaceEyeGuard'
import type { EyeCoverGuardStatus } from '../lib/faceEyeGuard'
import type { LangCode } from '../types'

interface EyeCoverGuardBannerProps {
  lang: LangCode
  /** Which eye MUST be covered: 'OS' when testing right eye (OD), 'OD' when testing left eye (OS) */
  requiredCoveredEye: 'OD' | 'OS'
  targetDistanceCm: number
  onStatusChange?: (status: EyeCoverGuardStatus, distanceCm: number | null) => void
}

export function EyeCoverGuardBanner({
  lang,
  requiredCoveredEye,
  targetDistanceCm,
  onStatusChange,
}: EyeCoverGuardBannerProps) {
  const isRu = lang === 'ru'
  const { videoRef, reading } = useFaceEyeGuard({
    enabled: true,
    requiredCoveredEye,
    intervalMs: 220,
  })

  const eyeLabel =
    requiredCoveredEye === 'OS'
      ? isRu
        ? 'левый глаз'
        : 'chap ko‘zingizni'
      : isRu
        ? 'правый глаз'
        : 'o‘ng ko‘zingizni'

  useEffect(() => {
    onStatusChange?.(reading.status, reading.distanceCm)
  }, [onStatusChange, reading.distanceCm, reading.status])

  const statusText = (() => {
    switch (reading.status) {
      case 'initializing':
        return isRu ? 'Запуск камеры и детектора...' : 'Kamera va ko‘z nazorati ishga tushmoqda...'
      case 'ok':
        return isRu ? `Отлично! ${eyeLabel} прикрыт.` : `A’lo! ${eyeLabel} yopildi.`
      case 'wrong_eye':
        return isRu
          ? `Закрыт не тот глаз — прикройте ${eyeLabel}.`
          : `Noto‘g‘ri ko‘z yopildi — iltimos, ${eyeLabel} yoping.`
      case 'turn_straight':
        return isRu
          ? 'Держите голову прямо перед камерой.'
          : 'Boshni burmasdan kameraga to‘g‘ri qarang.'
      case 'both_open':
        return isRu
          ? `Оба глаза открыты — прикройте ${eyeLabel}.`
          : `Ikkala ko‘z ochiq — ${eyeLabel} kaft bilan yoping.`
      case 'no_face':
        return isRu
          ? 'Лицо не видно в кадре. Встаньте напротив камеры.'
          : 'Yuzingiz kamerada ko‘rinmayapti. Kameraga qarang.'
      case 'unavailable':
        return isRu
          ? 'Камера недоступна — подтвердите вручную.'
          : 'Kamera ishlamadi — qo‘lda tasdiqlab davom etishingiz mumkin.'
    }
  })()

  const toneClass =
    reading.status === 'ok'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : reading.status === 'wrong_eye' || reading.status === 'both_open'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'

  // ±12 sm: kompyuterda 60–70 sm oralig'i shunga to'g'ri keladi
  const distDelta = reading.distanceCm !== null ? reading.distanceCm - targetDistanceCm : 0
  const distOk = reading.distanceCm !== null && Math.abs(distDelta) <= 12

  return (
    <div className={`glass-panel flex flex-col items-center gap-3 rounded-[24px] border p-4 sm:flex-row sm:justify-between ${toneClass}`}>
      <div className="flex items-center gap-3">
        <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-black/80">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full -scale-x-100 object-cover"
          />
          {reading.status === 'unavailable' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white">
              <Camera className="h-5 w-5 opacity-70" />
            </div>
          )}
        </div>

        <div className="text-left">
          <div className="flex items-center gap-1.5 text-sm font-extrabold">
            {reading.status === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : reading.status === 'wrong_eye' || reading.status === 'both_open' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <Eye className="h-4 w-4 shrink-0" />
            )}
            <span>{statusText}</span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold">
            {reading.distanceCm !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                  distOk
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                <Ruler className="h-3 w-3" />
                {isRu ? `Дистанция: ~${reading.distanceCm} см` : `Masofa: ~${reading.distanceCm} sm`}
                {' · '}
                {isRu ? `цель ${targetDistanceCm} см` : `maqsad ${targetDistanceCm} sm`}
              </span>
            )}
            {reading.status !== 'unavailable' && reading.status !== 'initializing' && reading.status !== 'no_face' && (
              <span
                className={`rounded-full px-2.5 py-0.5 ${
                  reading.calibrated
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                }`}
              >
                {reading.calibrated
                  ? isRu ? '✓ Калибровка готова' : '✓ Kalibrlandi'
                  : isRu
                    ? 'Сначала 1 сек. смотрите в камеру обоими глазами'
                    : 'Avval 1 soniya ikkala ko‘z bilan kameraga qarang'}
              </span>
            )}
            {reading.distanceCm !== null && !distOk && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-800 dark:text-amber-300">
                {distDelta > 0
                  ? isRu ? 'Сядьте немного ближе' : 'Biroz yaqinroq o‘tiring'
                  : isRu ? 'Отодвиньтесь немного дальше' : 'Biroz uzoqroq o‘tiring'}
              </span>
            )}
                {!reading.brightnessOk && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-800 dark:text-amber-300">
                {isRu ? 'Свет слабоват' : 'Xona yorug‘ligi pastroq'}
              </span>
            )}
            {reading.status !== 'initializing' && reading.status !== 'unavailable' && (
              <>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    reading.leftClosed
                      ? 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
                      : 'bg-slate-500/10 text-[var(--muted)]'
                  }`}
                >
                  {isRu ? 'Левый' : 'Chap'}: {reading.leftClosed ? (isRu ? 'закрыт' : 'yopiq') : isRu ? 'открыт' : 'ochiq'} ({reading.leftBlinkPct}%)
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    reading.rightClosed
                      ? 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
                      : 'bg-slate-500/10 text-[var(--muted)]'
                  }`}
                >
                  {isRu ? 'Правый' : 'O‘ng'}: {reading.rightClosed ? (isRu ? 'закрыт' : 'yopiq') : isRu ? 'открыт' : 'ochiq'} ({reading.rightBlinkPct}%)
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

