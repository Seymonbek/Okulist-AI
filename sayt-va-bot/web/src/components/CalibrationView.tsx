import { CheckCircle2, CreditCard, Mic, Ruler, Sun } from 'lucide-react'
import { useState } from 'react'
import { useVoiceCommand } from '../hooks/useVoiceCommand'
import { translations } from '../i18n/translations'
import {
  assessOptotypeRenderability,
  calcOptotypeHeightPx,
  calcPxPerMm,
  DESKTOP_DISTANCE_MM,
} from '../lib/optotype'
import type { LangCode } from '../types'
import { VoiceStatusBar } from './VoiceStatusBar'

interface CalibrationViewProps {
  lang: LangCode
  initialPxPerMm?: number
  voiceEnabled: boolean
  onToggleVoice: (val: boolean) => void
  onConfirm: (pxPerMm: number, distanceMm: number) => void
  onBack: () => void
}

export function CalibrationView({
  lang,
  initialPxPerMm,
  voiceEnabled,
  onToggleVoice,
  onConfirm,
  onBack,
}: CalibrationViewProps) {
  const t = translations[lang]
  const [cardWidthPx, setCardWidthPx] = useState<number>(() =>
    initialPxPerMm ? Math.round(initialPxPerMm * 85.6) : 324,
  )
  const [micTestedOk, setMicTestedOk] = useState(false)
  const [muted, setMuted] = useState(false)

  const pxPerMm = calcPxPerMm(cardWidthPx)
  const heightAt0 = calcOptotypeHeightPx(0.0, DESKTOP_DISTANCE_MM, pxPerMm)
  const renderCheck = assessOptotypeRenderability(heightAt0)

  const voice = useVoiceCommand({
    enabled: voiceEnabled,
    vocab: 'letters',
    lang,
    sessionId: null,
    expected: 'A',
    onRecognized: (label) => {
      if (label === 'A') {
        setMicTestedOk(true)
      }
    },
  })

  return (
    <div className="flex flex-col gap-4">
      {/* Step 1: Voice & Mic check */}
      <div className="glass-panel rounded-[26px] p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Mic className="h-5 w-5 text-[var(--primary)]" />
            <h2 className="text-lg font-bold">
              {lang === 'ru' ? 'Голосовое управление' : 'Ovozli boshqaruv (mikrofon)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onToggleVoice(!voiceEnabled)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-150 ${
              voiceEnabled
                ? 'glass-cta'
                : 'glass-sub text-[var(--muted)]'
            }`}
          >
            {voiceEnabled
              ? lang === 'ru'
                ? 'Голос: ВКЛ'
                : 'Ovoz: YOQILGAN'
              : lang === 'ru'
                ? 'Только кнопки'
                : 'Faqat tugmalar'}
          </button>
        </div>

        {voiceEnabled && (
          <div className="flex flex-col gap-2.5">
            <VoiceStatusBar
              micReady={voice.micReady}
              micDenied={voice.micDenied}
              isProcessing={voice.isProcessing}
              volumeLevel={voice.volumeLevel}
              lastTranscript={voice.lastTranscript}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              listeningLabel={
                micTestedOk
                  ? lang === 'ru'
                    ? 'Отлично! Микрофон слышит букву «А»'
                    : 'Ajoyib! Mikrofon «A» harfini eshitdi'
                  : lang === 'ru'
                    ? 'Проверка: скажите «А»'
                    : 'Sinov: baland ovozda «A» deb ayting'
              }
              micDeniedLabel={
                lang === 'ru'
                  ? 'Нет доступа к микрофону — используйте кнопки'
                  : 'Mikrofon ruxsati yo‘q — tugmalar ishlaydi'
              }
              processingLabel={lang === 'ru' ? 'Проверка...' : 'Tekshirilmoqda...'}
            />
            <p className="text-[11px] text-[var(--muted)]">
              {lang === 'ru'
                ? 'Подсказка произношения: А · О · У · Ка · Эл · Тэ · Зет · Эр · Эн · Дэ'
                : 'Talaffuz: A (a) · O (o) · U (u) · K (ka) · L (el) · T (te) · Z (zet) · R (er) · N (en) · D (de)'}
            </p>
            {micTestedOk && (
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ok)]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {lang === 'ru'
                    ? 'Голосовой ввод готов!'
                    : 'Ovozli javob berish muvaffaqiyatli tekshirildi!'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 2: Screen calibration */}
      <div className="glass-panel rounded-[26px] p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-[var(--primary)]" />
            <h2 className="text-lg font-bold">{t.calibrationTitle}</h2>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setCardWidthPx(324)}
              className="glass-sub rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              {lang === 'ru' ? 'ПК' : 'Kompyuter'}
            </button>
            <button
              type="button"
              onClick={() => setCardWidthPx(340)}
              className="glass-sub rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              {lang === 'ru' ? 'Телефон' : 'Telefon'}
            </button>
          </div>
        </div>
        <p className="text-sm text-[var(--muted)]">{t.calibrationCardHint}</p>

        <div className="glass-sub my-4 flex flex-col items-center justify-center rounded-2xl p-4">
          <div
            className="flex items-center justify-center rounded-xl border-2 border-dashed border-[var(--primary)] bg-[var(--primary)]/12 text-xs font-semibold text-[var(--primary)]"
            style={{
              width: `${cardWidthPx}px`,
              maxWidth: '100%',
              height: `${Math.round(cardWidthPx * (53.98 / 85.6))}px`,
            }}
          >
            85.6 mm × 54.0 mm
          </div>
        </div>

        <label className="block text-sm font-medium" htmlFor="card-width-slider">
          {t.calibrationSliderLabel}:{' '}
          <span className="tabular-nums font-bold">{cardWidthPx} px</span> ({pxPerMm.toFixed(2)}{' '}
          px/mm)
        </label>
        <input
          id="card-width-slider"
          type="range"
          min={180}
          max={440}
          step={1}
          value={cardWidthPx}
          onChange={(e) => setCardWidthPx(Number(e.target.value))}
          className="mt-2 h-2.5 w-full cursor-pointer accent-[var(--primary)]"
        />

        {renderCheck.lowDetailWarning && (
          <p className="mt-3 rounded-xl bg-[var(--warn)]/15 p-3 text-xs font-medium">
            {t.calibrationSmallWarning}
          </p>
        )}
      </div>

      {/* Step 3: Distance & Brightness */}
      <div className="glass-panel rounded-[26px] p-5">
        <div className="mb-1.5 flex items-center gap-2">
          <Ruler className="h-5 w-5 text-[var(--primary)]" />
          <h3 className="text-base font-bold">{t.calibrationDistanceTitle}</h3>
        </div>
        <p className="text-sm text-[var(--muted)]">{t.calibrationDistanceBody}</p>
        <div className="glass-sub mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium">
          <Sun className="h-4 w-4 shrink-0 text-[var(--warn)]" />
          <span>{t.calibrationBrightnessTip}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onBack}
          className="glass-panel min-h-[54px] w-full rounded-[20px] px-6 font-semibold"
        >
          {t.back}
        </button>
        <button
          type="button"
          onClick={() => onConfirm(pxPerMm, DESKTOP_DISTANCE_MM)}
          className="glass-cta min-h-[54px] w-full rounded-[20px] px-6 font-bold transition-transform duration-150 active:scale-[0.98]"
        >
          {t.continueBtn}
        </button>
      </div>
    </div>
  )
}
