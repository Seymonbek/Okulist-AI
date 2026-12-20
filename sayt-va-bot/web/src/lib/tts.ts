import type { LangCode } from '../types'

export type VoicePromptKey =
  | 'welcome_intake'
  | 'mic_check'
  | 'prep_mobile'
  | 'prep_desktop'
  | 'test_od_letters'
  | 'test_od_echart'
  | 'cover_right'
  | 'test_os_letters'
  | 'test_os_echart'
  | 'test_color'
  | 'test_astig'
  | 'test_amsler'
  | 'test_near'
  | 'results_green'
  | 'results_attention'
  | 'repeat_prompt'

let audioCtx: AudioContext | null = null
let activeAudioEl: HTMLAudioElement | null = null
let playbackGen = 0
let pendingTimer: number | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined)
  }
  return audioCtx
}

/** Play a warm, pleasant harmonic WebAudio chime cue */
export function playCue(kind: 'listen' | 'ok' | 'wrong' | 'retry', muted = false): void {
  if (muted) return
  const ctx = getCtx()
  if (!ctx) return

  const playNote = (freq: number, startOffset: number, dur: number, vol: number, type: OscillatorType = 'triangle') => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.connect(gain)
    gain.connect(ctx.destination)
    const t0 = ctx.currentTime + startOffset
    osc.frequency.setValueAtTime(freq, t0)
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.start(t0)
    osc.stop(t0 + dur + 0.01)
  }

  if (kind === 'ok') {
    // Warm ascending major chime (C5 -> E5)
    playNote(523.25, 0, 0.14, 0.06, 'triangle')
    playNote(659.25, 0.07, 0.18, 0.06, 'sine')
  } else if (kind === 'wrong') {
    // Gentle descending two-note cue (E4 -> C4)
    playNote(329.63, 0, 0.14, 0.055, 'triangle')
    playNote(261.63, 0.09, 0.2, 0.055, 'sine')
  } else if (kind === 'retry') {
    playNote(370, 0, 0.16, 0.045, 'sine')
  } else {
    playNote(587.33, 0, 0.12, 0.04, 'sine')
  }
}

/** Kutilayotgan e'lonning yakunlovchisi: to'xtatilganda ham va'da albatta bajariladi */
let pendingFinish: (() => void) | null = null

export function stopVoiceAnnouncement(): void {
  playbackGen += 1
  // Avval to'xtatilgan e'lonning va'dasi hech qachon bajarilmasdi — test ekrani
  // «ovoz tugashini» abadiy kutib, «Pauza»da qolardi (harf testi ham shu sabab to'xtardi).
  const finishPending = pendingFinish
  pendingFinish = null
  if (finishPending) finishPending()
  if (pendingTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingTimer)
    pendingTimer = null
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null
      activeAudioEl.onerror = null
      activeAudioEl.pause()
      activeAudioEl.src = ''
    } catch {
      // ignore
    }
    activeAudioEl = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }
  }
}

/**
 * Play strictly ONE consistent neural MP3 voice announcement (/audio/{uz|ru}/{key}.mp3).
 * Uses a generation counter + 80ms debounce so React StrictMode double-mounts or rapid
 * screen switches NEVER play two overlapping or conflicting voices.
 */
export function playVoiceAnnouncement(
  key: VoicePromptKey,
  lang: LangCode,
  _fallbackText = '',
  muted = false,
): Promise<void> {
  if (muted || typeof window === 'undefined') {
    return Promise.resolve()
  }

  stopVoiceAnnouncement()
  const myGen = playbackGen

  const folder = lang === 'ru' ? 'ru' : 'uz'
  const url = `/audio/${folder}/${key}.mp3`

  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      if (pendingFinish === finish) pendingFinish = null
      resolve()
    }
    pendingFinish = finish

    pendingTimer = window.setTimeout(() => {
      pendingTimer = null
      if (myGen !== playbackGen) {
        finish()
        return
      }

      const safetyTimer = window.setTimeout(finish, 11000)

      try {
        const audio = new Audio(url)
        activeAudioEl = audio

        audio.onended = () => {
          window.clearTimeout(safetyTimer)
          if (activeAudioEl === audio) activeAudioEl = null
          finish()
        }
        audio.onerror = () => {
          window.clearTimeout(safetyTimer)
          if (activeAudioEl === audio) activeAudioEl = null
          finish()
        }

        const p = audio.play()
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            window.clearTimeout(safetyTimer)
            if (activeAudioEl === audio) activeAudioEl = null
            finish()
          })
        }
      } catch {
        window.clearTimeout(safetyTimer)
        finish()
      }
    }, 80)
  })
}
