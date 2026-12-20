import { m } from 'framer-motion'
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react'
import type { Overall } from '../types'

interface ResultRingProps {
  severity: Overall
  label: string
}

const CONFIG: Record<
  Overall,
  { color: string; progress: number; Icon: typeof CheckCircle2 }
> = {
  green: { color: 'var(--ok)', progress: 1, Icon: CheckCircle2 },
  yellow: { color: 'var(--warn)', progress: 0.68, Icon: AlertTriangle },
  red: { color: 'var(--bad)', progress: 0.42, Icon: ShieldAlert },
  emergency: { color: 'var(--emergency)', progress: 1, Icon: ShieldAlert },
  // Natija hisoblanmadi: rangli baho bermaymiz, qayta sinov kerak
  invalid: { color: 'var(--muted)', progress: 0.25, Icon: HelpCircle },
  incomplete: { color: 'var(--muted)', progress: 0.25, Icon: HelpCircle },
}

export function ResultRing({ severity, label }: ResultRingProps) {
  const { color, progress, Icon } = CONFIG[severity]
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - progress)

  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <div className="relative flex h-36 w-36 items-center justify-center">
        <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth="10"
          />
          <m.circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
          />
        </svg>
        <div
          className="absolute flex h-20 w-20 items-center justify-center rounded-full"
          style={{ color }}
        >
          <Icon className="h-11 w-11" />
        </div>
      </div>
      <span
        className="rounded-full px-4 py-1.5 text-sm font-bold tracking-wide"
        style={{
          color,
          border: `1.5px solid ${color}`,
          backgroundColor: 'var(--surface)',
        }}
      >
        {label}
      </span>
    </div>
  )
}

