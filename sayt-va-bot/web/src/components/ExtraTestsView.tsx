import { Check, Grid, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { playVoiceAnnouncement, stopVoiceAnnouncement } from '../lib/tts'
import type { LangCode } from '../types'

interface AstigmatismTestViewProps {
  lang: LangCode
  onComplete: (res: { unequal_lines: boolean; hour_direction?: number }) => void
}

export function AstigmatismTestView({ lang, onComplete }: AstigmatismTestViewProps) {
  const [unequal, setUnequal] = useState<boolean | null>(null)
  const [hour, setHour] = useState<number>(12)

  useEffect(() => {
    playVoiceAnnouncement('test_astig', lang, 'Astigmatizm tekshiruvi.', false)
    return () => stopVoiceAnnouncement()
  }, [lang])

  const rays = Array.from({ length: 12 }, (_, idx) => idx * 15)

  return (
    <div className="glass-panel rounded-[28px] p-5">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-[var(--primary)]" />
        <h2 className="text-lg font-bold">
          {lang === 'ru' ? 'Тест на астигматизм' : 'Astigmatizm skriningi'}
        </h2>
      </div>
      <p className="text-sm text-[var(--muted)]">
        {lang === 'ru'
          ? 'Посмотрите на центр. Все ли линии одинаково тёмные и чёткие?'
          : "Markazga qarang. Barcha chiziqlar bir xil qoramtir va ravshan ko'rinyaptimi?"}
      </p>

      <div className="my-5 flex justify-center rounded-2xl bg-white p-4">
        <svg width="220" height="220" viewBox="-110 -110 220 220" aria-label="Astigmatism dial">
          {rays.map((deg) => (
            <line
              key={deg}
              x1="0"
              y1="-95"
              x2="0"
              y2="95"
              stroke="#000"
              strokeWidth="2.5"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="14" fill="#fff" />
          <circle cx="0" cy="0" r="4" fill="#0F766E" />
        </svg>
      </div>

      {unequal === null ? (
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => onComplete({ unequal_lines: false })}
            className="min-h-[54px] w-full rounded-2xl bg-[var(--primary)] px-5 font-semibold text-white"
          >
            {lang === 'ru' ? 'Да, все линии одинаковые' : 'Ha, hammasi bir xil ravshan'}
          </button>
          <button
            type="button"
            onClick={() => setUnequal(true)}
            className="min-h-[54px] w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-5 font-semibold"
          >
            {lang === 'ru' ? 'Нет, некоторые линии темнее/чётче' : "Ba'zi chiziqlar qorayroq / ravshanroq"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold text-[var(--muted)]">
            {lang === 'ru'
              ? 'Какое направление (по часам) кажется темнее?'
              : "Qaysi soat yo'nalishi qoraroq ko'rindi?"}
          </p>
          <div className="grid grid-cols-6 gap-2">
            {[12, 1, 2, 3, 4, 5].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHour(h)}
                className={`min-h-[44px] rounded-xl border font-bold ${
                  hour === h
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--bg)]'
                }`}
              >
                {h}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onComplete({ unequal_lines: true, hour_direction: hour })}
            className="min-h-[54px] w-full rounded-2xl bg-[var(--primary)] px-5 font-semibold text-white"
          >
            {lang === 'ru' ? 'Сохранить' : 'Saqlash'}
          </button>
        </div>
      )}
    </div>
  )
}

interface AmslerTestViewProps {
  lang: LangCode
  onComplete: (res: { has_anomaly: boolean; cells: string[] }) => void
}

export function AmslerTestView({ lang, onComplete }: AmslerTestViewProps) {
  const [marked, setMarked] = useState<string[]>([])
  const gridCells = 10 // 10x10 interactive tap zones over 20x20 fine grid

  useEffect(() => {
    playVoiceAnnouncement('test_amsler', lang, 'Markaziy ko‘rish testi.', false)
    return () => stopVoiceAnnouncement()
  }, [lang])

  const toggleCell = (key: string) => {
    setMarked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  return (
    <div className="glass-panel rounded-[28px] p-5">
      <div className="mb-2 flex items-center gap-2">
        <Grid className="h-5 w-5 text-[var(--primary)]" />
        <h2 className="text-lg font-bold">
          {lang === 'ru' ? 'Сетка Амслера' : "Amsler to'ri (markaziy ko'rish)"}
        </h2>
      </div>
      <p className="text-sm text-[var(--muted)]">
        {lang === 'ru'
          ? 'Смотрите на точку в центре. Если линии волнистые, прерываются или есть тёмные пятна — нажмите на эти зоны.'
          : "Markazdagi nuqtaga qarang. Chiziqlar egilgan, to'lqinsimon yoki xira/qora joy bo'lsa — o'sha katakni bosing."}
      </p>

      <div className="my-4 flex justify-center">
        <div
          className="relative grid h-[240px] w-[240px] border-2 border-black bg-white"
          style={{
            gridTemplateColumns: `repeat(${gridCells}, 1fr)`,
            gridTemplateRows: `repeat(${gridCells}, 1fr)`,
          }}
        >
          {Array.from({ length: gridCells * gridCells }, (_, i) => {
            const r = Math.floor(i / gridCells)
            const c = i % gridCells
            const key = `${r}-${c}`
            const isMarked = marked.includes(key)
            return (
              <button
                key={key}
                type="button"
                aria-label={`Grid cell ${r},${c}`}
                onClick={() => toggleCell(key)}
                className={`border-[0.5px] border-black/45 transition-colors ${
                  isMarked ? 'bg-red-500/45' : 'bg-transparent'
                }`}
              />
            )
          })}
          <span className="pointer-events-none absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black" />
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => onComplete({ has_anomaly: marked.length > 0, cells: marked })}
          className={`min-h-[54px] w-full rounded-2xl px-5 font-semibold text-white ${
            marked.length > 0 ? 'bg-[var(--bad)]' : 'bg-[var(--primary)]'
          }`}
        >
          {marked.length > 0
            ? lang === 'ru'
              ? `Отмечено искажений: ${marked.length} — Далее`
              : `Buzilgan joy belgilandi (${marked.length}) — Davom etish`
            : lang === 'ru'
              ? 'Все линии ровные — Далее'
              : 'Barcha chiziqlar tekis — Davom etish'}
        </button>
      </div>
    </div>
  )
}

interface NearVisionTestViewProps {
  lang: LangCode
  pxPerMm: number
  onComplete: (res: { difficulty: boolean; smallest_n: string }) => void
}

export function NearVisionTestView({ lang, pxPerMm, onComplete }: NearVisionTestViewProps) {
  const [selectedN, setSelectedN] = useState<string>('N8')

  useEffect(() => {
    playVoiceAnnouncement('test_near', lang, 'Yaqinni ko‘rish testi.', false)
    return () => stopVoiceAnnouncement()
  }, [lang])
  const rows = [
    { label: 'N14', mm: 2.2 },
    { label: 'N10', mm: 1.6 },
    { label: 'N8', mm: 1.3 },
    { label: 'N6', mm: 1.0 },
  ]

  return (
    <div className="glass-panel rounded-[28px] p-5">
      <h2 className="text-lg font-bold">
        {lang === 'ru' ? 'Зрение вблизи (40 см)' : "Yaqinni ko'rish (40 sm)"}
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {lang === 'ru'
          ? 'Держите экран на расстоянии ~40 см. Выберите самую мелкую строку, которую читаете свободно.'
          : "Telefonni ko'zdan ~40 sm uzoqlikda tuting. Qiynalmay o'qiy oladigan eng kichik satrni tanlang."}
      </p>

      <div className="my-4 flex flex-col gap-2.5">
        {rows.map((r) => {
          const px = Math.max(10, Math.round(r.mm * pxPerMm * 1.3))
          const active = selectedN === r.label
          return (
            <button
              key={r.label}
              type="button"
              onClick={() => setSelectedN(r.label)}
              className={`flex items-center justify-between rounded-2xl border p-3.5 text-left ${
                active
                  ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <span style={{ fontSize: `${px}px` }} className="font-medium leading-snug">
                {lang === 'ru'
                  ? 'Ясный утренний свет помогает глазам меньше уставать.'
                  : "Yorug' xonada o'qish ko'zni kamroq charchatadi."}
              </span>
              <span className="ml-3 shrink-0 text-xs font-bold text-[var(--muted)]">{r.label}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => onComplete({ difficulty: selectedN === 'N14' || selectedN === 'N10', smallest_n: selectedN })}
        className="min-h-[54px] w-full rounded-2xl bg-[var(--primary)] px-5 font-semibold text-white"
      >
        {lang === 'ru' ? 'Подтвердить' : 'Tasdiqlash'}
      </button>
    </div>
  )
}

interface SurveyViewProps {
  lang: LangCode
  onComplete: (res: { screen_hours: number; dry_eyes: boolean; headache: boolean }) => void
}

export function SurveyView({ lang, onComplete }: SurveyViewProps) {
  const [hours, setHours] = useState(5)
  const [dryEyes, setDryEyes] = useState(false)
  const [headache, setHeadache] = useState(false)

  return (
    <div className="glass-panel rounded-[28px] p-5">
      <h2 className="text-lg font-bold">
        {lang === 'ru' ? 'Короткая анкета (по желанию)' : 'Qisqa anketa (ixtiyoriy)'}
      </h2>

      <div className="mt-4 flex flex-col gap-4">
        <label className="text-sm font-semibold">
          {lang === 'ru'
            ? `Время за экраном в день: ${hours} ч`
            : `Kuniga ekran vaqti: ${hours} soat`}
          <input
            type="range"
            min={0}
            max={16}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="mt-2 h-2.5 w-full cursor-pointer accent-[var(--primary)]"
          />
        </label>

        {[
          {
            label:
              lang === 'ru'
                ? 'Бывает сухость, жжение или усталость глаз'
                : "Ko'z qurishi, achishishi yoki tez charchashi",
            val: dryEyes,
            set: setDryEyes,
          },
          {
            label:
              lang === 'ru'
                ? 'Частые головные боли после чтения/экрана'
                : "O'qish yoki ekrandan keyin bosh og'rig'i",
            val: headache,
            set: setHeadache,
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => item.set(!item.val)}
            className={`flex min-h-[52px] items-center justify-between rounded-2xl border px-4 text-left text-sm font-medium ${
              item.val
                ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                : 'border-[var(--border)] bg-[var(--bg)]'
            }`}
          >
            <span>{item.label}</span>
            {item.val && <Check className="h-4 w-4 text-[var(--primary)]" />}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onComplete({ screen_hours: hours, dry_eyes: dryEyes, headache })}
          className="mt-2 min-h-[56px] w-full rounded-2xl bg-[var(--primary)] px-6 font-bold text-white"
        >
          {lang === 'ru' ? 'Завершить и показать результат' : "Natijani ko'rish"}
        </button>
      </div>
    </div>
  )
}

