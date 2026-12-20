import { CheckCircle2, Lock, Mic, Ruler, Server, ShieldAlert, Volume2, X } from 'lucide-react'
import { useState } from 'react'
import {
  getKioskCredentials,
  saveKioskCredentials,
  updateKioskCalibration,
  verifyKioskAdminPin,
} from '../lib/kioskApi'
import { playKioskPrompt, unlockKioskAudio } from '../lib/tts'
import type { KioskBootstrapConfig, LangCode } from '../types'

interface KioskAdminModalProps {
  config: KioskBootstrapConfig
  onClose: () => void
  onUpdated: (next: KioskBootstrapConfig) => void
}

// Standard ISO/IEC 7810 ID-1 bank card width = 85.60 mm
const CARD_WIDTH_MM = 85.6

export function KioskAdminModal({ config, onClose, onUpdated }: KioskAdminModalProps) {
  const initialCreds = getKioskCredentials()
  const [pin, setPin] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [stats, setStats] = useState<{ today_count: number; total_count: number } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')

  const [apiBaseUrl, setApiBaseUrl] = useState(initialCreds.apiBaseUrl)
  const [kioskId, setKioskId] = useState(initialCreds.kioskId)
  const [kioskKey, setKioskKey] = useState(initialCreds.kioskKey)

  const [clinicName, setClinicName] = useState(config.clinic_name)
  const [distanceMm, setDistanceMm] = useState(config.distance_mm)
  const [defaultLang, setDefaultLang] = useState<LangCode>(config.default_lang)
  const [cardWidthPx, setCardWidthPx] = useState(() => Math.round(config.px_per_mm * CARD_WIDTH_MM))
  const [micStatus, setMicStatus] = useState<string>('')

  const computedPxPerMm = Number((cardWidthPx / CARD_WIDTH_MM).toFixed(2))

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const pendingCredentials = { apiBaseUrl, kioskId, kioskKey }
      const res = await verifyKioskAdminPin(pin, pendingCredentials)
      saveKioskCredentials(pendingCredentials)
      setStats({ today_count: res.today_count, total_count: res.total_count })
      setUnlocked(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN noto‘g‘ri yoki serverga ulanib bo‘lmadi')
    }
  }

  const handleSaveCalibration = async () => {
    setSaving(true)
    setError('')
    setSavedNotice('')
    try {
      saveKioskCredentials({ apiBaseUrl, kioskId, kioskKey })
      const next = await updateKioskCalibration(pin, {
        px_per_mm: computedPxPerMm,
        distance_mm: distanceMm,
        clinic_name: clinicName,
        default_lang: defaultLang,
      })
      onUpdated(next)
      setSavedNotice('Kalibrlash va klinika sozlamalari saqlandi ✓')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik')
    } finally {
      setSaving(false)
    }
  }

  const testMicrophone = async () => {
    setMicStatus('Tekshirilmoqda...')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      setMicStatus('Mikrofon ishlayapti ✓')
    } catch {
      setMicStatus('Mikrofonga ruxsat berilmagan ✕')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Lock size={20} className="text-[var(--primary)]" />
            <h2 className="font-display text-xl font-extrabold">Klinika Admin va Kalibrlash Paneli</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X size={20} />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-bold text-slate-500">Server 1 API URL</label>
                <input
                  type="text"
                  value={apiBaseUrl}
                  onChange={(e) => setApiBaseUrl(e.target.value)}
                  placeholder="Bo'sh = lokal proxy (/api)"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">X-Kiosk-Id</label>
                <input
                  type="text"
                  value={kioskId}
                  onChange={(e) => setKioskId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">X-Kiosk-Key</label>
                <input
                  type="password"
                  value={kioskKey}
                  onChange={(e) => setKioskKey(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono-num text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500">Klinika Admin PIN</label>
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="mt-1 w-full rounded-2xl border border-slate-300 px-4 py-3 text-center font-mono-num text-2xl font-bold tracking-widest"
                autoFocus
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
                <ShieldAlert size={16} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-[var(--primary)] py-3.5 font-display text-base font-bold text-white"
            >
              Panelni ochish
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-6">
            {stats && (
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-emerald-50 p-4">
                <div>
                  <div className="text-xs font-semibold text-emerald-800">Bugungi tekshiruvlar</div>
                  <div className="font-mono-num text-2xl font-extrabold text-emerald-950">{stats.today_count}</div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-emerald-800">Jami qurilma ko‘riklari</div>
                  <div className="font-mono-num text-2xl font-extrabold text-emerald-950">{stats.total_count}</div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-500">Klinika / Shifoxona nomi</label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500">Standart til</label>
                <select
                  value={defaultLang}
                  onChange={(e) => setDefaultLang(e.target.value as LangCode)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold"
                >
                  <option value="uz-latn">O‘zbek (Lotin)</option>
                  <option value="ru">Русский</option>
                </select>
              </div>
            </div>

            {/* Distance preset */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <Server size={14} />
                <span>Stend masofasi (1.5 m iPad stendi uchun tavsiya etiladi)</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {[1000, 1500, 2000].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDistanceMm(d)}
                    className={`rounded-xl border py-2.5 font-mono-num text-sm font-bold ${
                      distanceMm === d
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {(d / 1000).toFixed(1).replace('.0', '')} m ({d / 10} sm)
                  </button>
                ))}
              </div>
            </div>

            {/* Bank Card Optical Ruler Calibration + Apple iPad A16 11" 1-tap preset */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-700">
                  <Ruler size={15} className="text-[var(--primary)]" />
                  <span>Ekran kalibrlash (85.6 mm karta)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCardWidthPx(Math.round(5.2 * CARD_WIDTH_MM))}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[var(--primary)] hover:bg-emerald-100"
                  >
                    iPad A16 11&quot; (5.20 px/mm)
                  </button>
                  <span className="font-mono-num text-xs font-extrabold text-[var(--primary)]">
                    {computedPxPerMm} px/mm
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Haqiqiy bank yoki ID kartani ekran ustiga qo‘ying va pastdagi slayder bilan yashil to‘rtburchak kengligini kartaga tenglang.
              </p>

              <div className="my-4 flex justify-center overflow-x-auto">
                <div
                  style={{ width: `${cardWidthPx}px`, height: `${Math.round(cardWidthPx * 0.63)}px` }}
                  className="flex shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-[var(--primary)] bg-emerald-500/15 font-mono-num text-xs font-bold text-[var(--primary)]"
                >
                  85.6 mm ({cardWidthPx} px)
                </div>
              </div>

              <input
                type="range"
                min={240}
                max={680}
                value={cardWidthPx}
                onChange={(e) => setCardWidthPx(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={testMicrophone}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
                >
                  <Mic size={15} className="text-[var(--primary)]" />
                  <span>Mikrofonni tekshirish {micStatus ? `(${micStatus})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockKioskAudio()
                    playKioskPrompt('welcome', defaultLang, true)
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-[var(--primary)]"
                >
                  <Volume2 size={15} />
                  <span>O‘zbek ovozini eshitib ko‘rish</span>
                </button>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveCalibration}
                className="rounded-2xl bg-[var(--primary)] px-6 py-3 font-display text-sm font-bold text-white shadow-md disabled:opacity-60"
              >
                {saving ? 'Saqlanmoqda...' : 'Server 1 ga saqlash'}
              </button>
            </div>

            {savedNotice && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
                <CheckCircle2 size={17} />
                <span>{savedNotice}</span>
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
                {error}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
