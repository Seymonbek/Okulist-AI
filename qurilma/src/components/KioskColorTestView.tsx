import { motion } from 'framer-motion'
import { ArrowLeft, HelpCircle, LogOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { playCue, playKioskPrompt, stopKioskSpeech } from '../lib/tts'
import type { ColorPlateRecord, ColorTestResultPayload, LangCode } from '../types'
import { BrandMark } from './BrandMark'

interface ColorPlateSpec {
  digit: string
  choices3: [string, string, string]
  axis: 'control' | 'protan_deutan' | 'tritan'
  isControl?: boolean
  fgPalette: [number, number, number][]
  bgPalette: [number, number, number][]
}

const PLATES: ColorPlateSpec[] = [
  {
    digit: '7',
    choices3: ['2', '7', '9'],
    axis: 'control',
    isControl: true,
    fgPalette: [[230, 82, 34], [210, 70, 28], [242, 102, 46]],
    bgPalette: [[56, 152, 134], [74, 170, 150], [44, 132, 114]],
  },
  {
    digit: '8',
    choices3: ['8', '3', '6'],
    axis: 'protan_deutan',
    fgPalette: [[218, 108, 48], [234, 126, 62], [198, 92, 38]],
    bgPalette: [[98, 154, 86], [118, 172, 102], [82, 138, 72]],
  },
  {
    digit: '3',
    choices3: ['3', '5', '8'],
    axis: 'protan_deutan',
    fgPalette: [[194, 88, 66], [212, 104, 82], [176, 78, 56]],
    bgPalette: [[102, 154, 88], [122, 168, 104], [88, 138, 76]],
  },
  {
    digit: '5',
    choices3: ['2', '5', '8'],
    axis: 'protan_deutan',
    fgPalette: [[210, 112, 54], [224, 128, 68], [192, 98, 46]],
    bgPalette: [[124, 156, 74], [142, 168, 92], [108, 140, 62]],
  },
  {
    digit: '2',
    choices3: ['2', '5', '9'],
    axis: 'protan_deutan',
    fgPalette: [[168, 122, 108], [184, 136, 120], [154, 108, 96]],
    bgPalette: [[116, 148, 122], [132, 162, 138], [102, 132, 110]],
  },
  {
    digit: '6',
    choices3: ['3', '6', '8'],
    axis: 'protan_deutan',
    fgPalette: [[98, 146, 164], [114, 160, 178], [86, 132, 150]],
    bgPalette: [[172, 138, 156], [186, 152, 170], [156, 124, 142]],
  },
  {
    digit: '4',
    choices3: ['1', '4', '9'],
    axis: 'tritan',
    fgPalette: [[124, 120, 186], [140, 136, 200], [110, 106, 170]],
    bgPalette: [[154, 168, 96], [168, 182, 110], [140, 154, 84]],
  },
  {
    digit: '9',
    choices3: ['3', '6', '9'],
    axis: 'protan_deutan',
    fgPalette: [[206, 94, 96], [220, 110, 112], [188, 82, 84]],
    bgPalette: [[118, 148, 108], [134, 164, 124], [104, 134, 94]],
  },
]

function drawCirclePackedPlate(canvas: HTMLCanvasElement, plate: ColorPlateSpec) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const size = canvas.width
  const center = size / 2
  const plateRadius = size * 0.46

  const mask = document.createElement('canvas')
  mask.width = size
  mask.height = size
  const mctx = mask.getContext('2d')!
  mctx.fillStyle = '#000'
  mctx.fillRect(0, 0, size, size)
  mctx.fillStyle = '#fff'
  mctx.font = `800 ${Math.round(size * 0.56)}px Inter, sans-serif`
  mctx.textAlign = 'center'
  mctx.textBaseline = 'middle'
  mctx.fillText(plate.digit, center, center + size * 0.02)
  const maskData = mctx.getImageData(0, 0, size, size).data

  let seed = plate.digit.charCodeAt(0) * 997 + size
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }

  ctx.clearRect(0, 0, size, size)
  const placed: Array<{ x: number; y: number; r: number }> = []
  const radii = [10, 8, 6.2, 4.5, 3.2]

  for (const r of radii) {
    const attempts = r > 7 ? 750 : 1200
    for (let i = 0; i < attempts; i++) {
      const ang = rand() * Math.PI * 2
      const dist = Math.sqrt(rand()) * (plateRadius - r - 2)
      const x = center + Math.cos(ang) * dist
      const y = center + Math.sin(ang) * dist
      if (x < 0 || x >= size || y < 0 || y >= size) continue

      let collides = false
      for (const p of placed) {
        const dx = p.x - x
        const dy = p.y - y
        if (dx * dx + dy * dy < (p.r + r + 1.5) * (p.r + r + 1.5)) {
          collides = true
          break
        }
      }
      if (collides) continue
      placed.push({ x, y, r })

      const px = Math.min(size - 1, Math.max(0, Math.round(x)))
      const py = Math.min(size - 1, Math.max(0, Math.round(y)))
      const insideDigit = maskData[(py * size + px) * 4] > 128

      const pal = insideDigit ? plate.fgPalette : plate.bgPalette
      const base = pal[Math.floor(rand() * pal.length)]
      const lumShift = Math.round((rand() - 0.5) * 20)
      const rgb = [
        Math.min(248, Math.max(12, base[0] + lumShift)),
        Math.min(248, Math.max(12, base[1] + lumShift)),
        Math.min(248, Math.max(12, base[2] + lumShift)),
      ]

      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
      ctx.fill()
    }
  }
}

interface KioskColorTestViewProps {
  lang: LangCode
  voiceEnabled: boolean
  onBack: () => void
  onExit: () => void
  onComplete: (result: ColorTestResultPayload) => void
}

export function KioskColorTestView({
  lang,
  voiceEnabled,
  onBack,
  onExit,
  onComplete,
}: KioskColorTestViewProps) {
  const isRu = lang === 'ru'
  const [plateIdx, setPlateIdx] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const recordsRef = useRef<ColorPlateRecord[]>([])

  const plate = PLATES[plateIdx]

  useEffect(() => {
    playKioskPrompt('color_intro', lang, voiceEnabled)
    return () => stopKioskSpeech()
  }, [lang, voiceEnabled])

  useEffect(() => {
    if (canvasRef.current) {
      drawCirclePackedPlate(canvasRef.current, plate)
    }
  }, [plate])

  const submitChoice = useCallback(
    (choice: string | null) => {
      const correct = choice === plate.digit
      playCue(correct ? 'ok' : 'miss')
      recordsRef.current.push({
        digit: plate.digit,
        answered: choice,
        correct,
        axis: plate.axis,
        isControl: plate.isControl,
      })

      if (plateIdx + 1 < PLATES.length) {
        setPlateIdx((i) => i + 1)
        return
      }

      const recs = recordsRef.current
      const controlPassed = recs[0]?.correct ?? true
      const diagnosticRecs = recs.slice(1)
      const correctCount = diagnosticRecs.filter((r) => r.correct).length
      const errors = diagnosticRecs.length - correctCount
      playCue('done')
      onComplete({
        controlPassed,
        correct: correctCount,
        total: diagnosticRecs.length,
        errors,
        plates: recs,
      })
    },
    [onComplete, plate, plateIdx],
  )

  return (
    <div className="relative z-10 flex min-h-full w-full flex-col justify-between bg-white px-6 py-4 text-[#14243A] sm:px-10">
      {/* Header (NO microphone anywhere on Color Test per K4 rules!) */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={38} />
          <span className="font-display text-lg font-extrabold">
            OKULIST <span className="text-[#008F87]">AI</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="rounded-lg bg-[#DDF4F0] px-3 py-1 text-xs font-extrabold text-[#008F87]">
            {isRu ? `Шаг 4 из 5 • Цветовой тест (${plateIdx + 1}/${PLATES.length})` : `4-qadam / 5 • Rang testi (${plateIdx + 1}/${PLATES.length})`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#14243A]"
          >
            <ArrowLeft size={14} />
            <span>{isRu ? 'Назад' : 'Orqaga'}</span>
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#14243A]"
          >
            <HelpCircle size={14} className="text-[#008F87]" />
            <span>{isRu ? 'Помощь' : 'Yordam'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#B42318]"
          >
            <LogOut size={14} />
            <span>{isRu ? 'Выход' : 'Testdan chiqish'}</span>
          </button>
        </div>
      </header>

      {/* Main Split matching 01_qurilma_va_testlar.png Step 3: Left Plate | Right 2x2 Big Choices + Ko'rmadim */}
      <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 py-4 md:grid-cols-12">
        <div className="flex flex-col items-center justify-center md:col-span-6">
          <motion.div
            key={plateIdx}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.18 }}
            className="rounded-full border border-slate-200 bg-white p-4 shadow-md"
          >
            <canvas ref={canvasRef} width={320} height={320} className="h-[280px] w-[280px] sm:h-[320px] sm:w-[320px]" />
          </motion.div>
        </div>

        <div className="space-y-4 md:col-span-6">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-[#14243A]">
              {isRu ? 'Какую цифру вы видите?' : 'Qaysi raqamni ko‘ryapsiz?'}
            </h2>
            <p className="mt-1 text-base text-[var(--muted)]">
              {isRu ? 'Смотрите обоими глазами и нажмите на вариант.' : 'Ikkala ko‘z bilan qarab, ekranga bosing.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {plate.choices3.map((digit) => (
              <motion.button
                key={digit}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => submitChoice(digit)}
                className="flex min-h-[104px] items-center justify-center rounded-2xl border-2 border-[#008F87]/35 bg-white font-mono-num text-4xl font-extrabold text-[#14243A] shadow-xs transition hover:border-[#008F87] hover:bg-[#DDF4F0]/50"
              >
                {digit}
              </motion.button>
            ))}

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => submitChoice(null)}
              className="flex min-h-[104px] items-center justify-center rounded-2xl border-2 border-slate-200 bg-[#F7FAF9] font-display text-xl font-bold text-[#14243A] transition hover:border-slate-300 hover:bg-slate-100"
            >
              {isRu ? 'Не вижу' : 'Ko‘rmadim'}
            </motion.button>
          </div>
        </div>
      </div>

      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <h3 className="font-display text-xl font-extrabold text-[#14243A]">
              {isRu ? 'Инструкция цветового теста' : 'Rang testi yo‘riqnomasi'}
            </h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {isRu
                ? 'Выберите цифру, которую видите внутри круга. Если цифра не видна, нажмите «Не вижу».'
                : 'Doira ichida ko‘rgan raqamingizni bosing. Agar aniq ko‘rinmasa «Ko‘rmadim» tugmasini bosing.'}
            </p>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="mt-5 min-h-[48px] w-full rounded-2xl bg-[#008F87] font-bold text-white"
            >
              {isRu ? 'Понятно' : 'Tushunarli'}
            </button>
          </div>
        </div>
      )}

      {confirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <h3 className="font-display text-xl font-extrabold text-[#14243A]">
              {isRu ? 'Выйти из теста?' : 'Testdan chiqasizmi?'}
            </h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {isRu ? 'Текущая сессия будет отменена.' : 'Chiqilsa, joriy skrining sessiyasi bekor qilinadi.'}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[48px] flex-1 rounded-2xl border border-slate-200 bg-white font-bold text-[#14243A]"
              >
                {isRu ? 'Продолжить' : 'Davom etish'}
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[48px] flex-1 rounded-2xl bg-[#B42318] font-bold text-white"
              >
                {isRu ? 'Выйти' : 'Ha, chiqish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
