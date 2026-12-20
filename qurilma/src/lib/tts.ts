import { getKioskCredentials } from './kioskApi'
import type { LangCode } from '../types'

export type KioskPromptKey =
  | 'welcome'
  | 'prep_od'
  | 'va_od'
  | 'prep_os'
  | 'va_os'
  | 'color_intro'
  | 'result_qr'

let sharedAudioCtx: AudioContext | null = null
let activeHtmlAudio: HTMLAudioElement | null = null
let speakingUntilTs = 0

/** Ilova bo'ylab yagona AudioContext: tugma bosilganda (unlockKioskAudio) uyg'otiladi,
 * mikrofon tahlili ham shundan foydalanadi — yangi kontekst iPad'da teginishsiz "uxlab" qolardi. */
export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

/** Call inside any button tap so iPadOS Safari unlocks HTMLAudioElement & WebAudio playback. */
export function unlockKioskAudio(): void {
  getAudioContext()
  if (typeof window === 'undefined') return
  if (!activeHtmlAudio) {
    activeHtmlAudio = new Audio()
    activeHtmlAudio.preload = 'auto'
  }
}

export function isKioskSpeaking(): boolean {
  if (activeHtmlAudio && !activeHtmlAudio.paused && !activeHtmlAudio.ended) {
    return true
  }
  return Date.now() < speakingUntilTs
}

export function playCue(kind: 'ready' | 'ok' | 'miss' | 'done'): void {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const tones: Record<typeof kind, Array<{ f: number; d: number; delay: number; gain: number }>> = {
    ready: [{ f: 587.3, d: 0.08, delay: 0, gain: 0.08 }],
    ok: [
      { f: 659.2, d: 0.07, delay: 0, gain: 0.09 },
      { f: 880, d: 0.1, delay: 0.06, gain: 0.08 },
    ],
    miss: [{ f: 349.2, d: 0.11, delay: 0, gain: 0.07 }],
    done: [
      { f: 523.25, d: 0.09, delay: 0, gain: 0.09 },
      { f: 659.25, d: 0.09, delay: 0.08, gain: 0.09 },
      { f: 783.99, d: 0.16, delay: 0.16, gain: 0.09 },
    ],
  }

  for (const t of tones[kind]) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(t.f, now + t.delay)
    g.gain.setValueAtTime(0.001, now + t.delay)
    g.gain.exponentialRampToValueAtTime(t.gain, now + t.delay + 0.015)
    g.gain.exponentialRampToValueAtTime(0.001, now + t.delay + t.d)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now + t.delay)
    osc.stop(now + t.delay + t.d + 0.02)
  }
}

export function stopKioskSpeech(): void {
  speakingUntilTs = 0
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause()
      activeHtmlAudio.currentTime = 0
    } catch {
      // Ignore audio reset errors
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore
    }
  }
}

/**
 * Play crystal-clear pre-rendered neural Uzbek (uz-UZ-MadinaNeural) / Russian voice prompt,
 * falling back to Server 1 /api/kiosk/tts or browser SpeechSynthesis only for custom text.
 */
export function playKioskPrompt(
  promptKey: KioskPromptKey,
  lang: LangCode,
  enabled: boolean = true,
  fallbackText?: string,
): void {
  if (!enabled || typeof window === 'undefined') return
  stopKioskSpeech()

  const folder = lang === 'ru' ? 'ru' : 'uz'
  const src = `/audio/${folder}/${promptKey}.mp3`
  playAudioUrl(src, () => {
    if (fallbackText) {
      speakDynamicText(fallbackText, lang, enabled)
    }
  })
}

export function speakDynamicText(text: string, lang: LangCode, enabled: boolean = true): void {
  if (!enabled || typeof window === 'undefined' || !text.trim()) return
  stopKioskSpeech()
  const creds = getKioskCredentials()
  const apiUrl = `${creds.apiBaseUrl}/api/kiosk/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text)}`
  playAudioUrl(apiUrl, () => {
    // Only fall back to SpeechSynthesis if Russian or if server TTS unreachable
    if ('speechSynthesis' in window && lang === 'ru') {
      try {
        const utt = new SpeechSynthesisUtterance(text)
        utt.lang = 'ru-RU'
        utt.rate = 0.94
        speakingUntilTs = Date.now() + Math.min(5000, text.length * 75)
        utt.onend = () => {
          speakingUntilTs = Date.now() + 280
        }
        window.speechSynthesis.speak(utt)
      } catch {
        // Ignore
      }
    }
  })
}

function playAudioUrl(url: string, onFail?: () => void): void {
  try {
    if (!activeHtmlAudio) {
      activeHtmlAudio = new Audio()
    }
    const audio = activeHtmlAudio
    audio.src = url
    audio.volume = 1.0
    speakingUntilTs = Date.now() + 4500

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        speakingUntilTs = Date.now() + Math.ceil(audio.duration * 1000) + 320
      }
    }
    audio.onended = () => {
      // Hold 320ms post-speech guard so room echo doesn't trigger the kiosk mic
      speakingUntilTs = Date.now() + 320
    }
    audio.onerror = () => {
      speakingUntilTs = 0
      onFail?.()
    }

    const p = audio.play()
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        speakingUntilTs = 0
        onFail?.()
      })
    }
  } catch {
    speakingUntilTs = 0
    onFail?.()
  }
}

/** Backward-compatible alias if dynamic text spoken directly */
export function speakKioskPrompt(text: string, lang: LangCode, enabled: boolean = true): void {
  speakDynamicText(text, lang, enabled)
}
