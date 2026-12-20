import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react'

interface VoiceStatusBarProps {
  micReady: boolean
  micDenied: boolean
  isProcessing: boolean
  volumeLevel: number
  lastTranscript: string
  muted: boolean
  onToggleMute: () => void
  inverted?: boolean
  listeningLabel: string
  micDeniedLabel: string
  processingLabel: string
}

export function VoiceStatusBar({
  micReady,
  micDenied,
  isProcessing,
  volumeLevel,
  lastTranscript,
  muted,
  onToggleMute,
  inverted = false,
  listeningLabel,
  micDeniedLabel,
  processingLabel,
}: VoiceStatusBarProps) {
  const barOffsets = [0.45, 0.75, 1, 0.85, 0.55]
  const surfaceClass = inverted
    ? 'border-white/20 bg-white/10 text-white backdrop-blur-md'
    : 'glass-panel text-[var(--text)]'

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-xs ${surfaceClass}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            micDenied
              ? 'bg-red-500/15 text-red-500'
              : micReady
                ? 'glass-cta text-white'
                : 'bg-neutral-500/20 text-current'
          }`}
        >
          {micDenied ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 font-semibold">
            <span className="truncate">
              {micDenied
                ? micDeniedLabel
                : isProcessing
                  ? processingLabel
                  : listeningLabel}
            </span>
            {micReady && !micDenied && (
              <div className="flex h-4 items-center gap-0.5" aria-hidden="true">
                {barOffsets.map((mult, idx) => {
                  const h = Math.max(4, Math.round(4 + volumeLevel * 12 * mult))
                  return (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[var(--primary-2)] transition-[height] duration-75"
                      style={{ height: `${h}px` }}
                    />
                  )
                })}
              </div>
            )}
          </div>
          {lastTranscript && (
            <p className="truncate text-[11px] opacity-75">“{lastTranscript}”</p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleMute}
        aria-label="Toggle sound cues"
        className="glass-sub flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  )
}
