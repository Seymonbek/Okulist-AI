import { useCallback, useEffect, useRef, useState } from 'react'
import { sendKioskSttChunk } from '../lib/kioskApi'
import { markKioskActivity } from '../lib/activity'
import { acquireMicStream } from '../lib/media'
import { getAudioContext, isKioskSpeaking } from '../lib/tts'
import { matchDirectionCommand } from '../lib/directionMatcher'
import { matchLetterCommand } from '../lib/vocabMatcher'
import type { LangCode, LetterAlphabet } from '../types'

export type VoiceStatusState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'recognized'
  | 'unrecognized'
  | 'permission_denied'
  | 'unsupported'

export interface UseVoiceCommandOptions {
  lang: LangCode
  alphabet?: LetterAlphabet
  /** 'letters' — harf testi (avvalgidek); 'directions' — Landolt halqasi: tepa/past/o'ng/chap */
  vocab?: 'letters' | 'directions'
  sessionId: string | null
  expectedLabel?: string
  /** Mikrofon oqimi va tanish tizimi ishlaydi (test ekrani ochiq) */
  enabled: boolean
  /**
   * Javob qabul qilinadimi. Pauzada (ko'z yopilmagan, yordam oynasi) false bo'ladi, lekin
   * mikrofon O'CHMAYDI: avval har pauzada qayta ochilardi va iPad'da ovoz yo'qolib qolardi.
   */
  listening?: boolean
  /** O'zgarsa, mikrofon qaytadan ulanadi («Qayta urinish» tugmasi) */
  retryKey?: number
  onCommand: (label: string, confidence: number, source: 'browser' | 'server_stt', rawText?: string) => void
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence?: number
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike | undefined
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionInstanceLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null
  onerror: ((ev: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstanceLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstanceLike
    webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Brauzer natijasi server qabul qilgan javobdan keyin shu vaqt ichida kelsa, takror hisoblanmaydi. */
const BROWSER_DEDUP_MS = 1500
/** Oraliq (interim) natija shuncha vaqt o'zgarmasa qabul qilinadi. */
const INTERIM_STABLE_MS = 350
/**
 * Javobdan keyin mikrofon shuncha vaqt eshitmaydi. Test ekrani natijani 780 ms ko'rsatadi,
 * shuning uchun bundan qisqa: keyingi harf chiqishi bilan eshitish tayyor bo'ladi.
 */
const POST_ANSWER_COOLDOWN_MS = 650
/** Ovoz boshlanishi/davomi chegaralari (RMS, 16 kHz). Eski qiymatlar: start ≥0.018 (×2.6 shovqin), davom ≥0.013. */
const VAD_START_MIN = 0.015
const VAD_START_MAX = 0.05
const VAD_CONTINUE_MIN = 0.011
const VAD_CONTINUE_MAX = 0.035
/** Brauzer tanish tizimining qayta urinib bo'lmaydigan xatolari (ruxsat yo'q, mikrofon band). */
const FATAL_SR_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'])

/** Resample arbitrary AudioContext sampleRate buffer cleanly down to 16 kHz mono. */
function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input
  const ratio = inputSampleRate / 16000
  const newLength = Math.max(1, Math.round(input.length / ratio))
  const output = new Float32Array(newLength)
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    let count = 0
    for (let j = start; j < end; j++) {
      sum += input[j]
      count++
    }
    output[i] = count > 0 ? sum / count : input[Math.min(input.length - 1, start)]
  }
  return output
}

/** Encode mono 16 kHz Float32 PCM into a clean standard 16-bit RIFF WAVE Blob (~20-40 KB). */
function encodeWav16k(samples: Float32Array): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header length
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, 16000, true) // 16 kHz
  view.setUint32(28, 16000 * 2, true) // byte rate
  view.setUint16(32, 2, true) // block align
  view.setUint16(34, 16, true) // 16-bit
  writeStr(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
    offset += 2
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

/**
 * Precision Klinik Kiosk Voice Engine:
 * - Pre-roll 320ms ring buffer + RMS speech endpointing -> Direct 16kHz Mono WAV -> Server 1 Whisper STT
 * - Preserves 100% of crisp starting consonants (K, T, D, Z, R) across iPadOS Safari & Chrome
 * - Echo guard skips capturing while Kiosk TTS audio is speaking
 */
export function useVoiceCommand({
  lang,
  alphabet = 'latin',
  vocab = 'letters',
  sessionId,
  expectedLabel,
  enabled,
  listening = true,
  retryKey = 0,
  onCommand,
}: UseVoiceCommandOptions) {
  const [state, setState] = useState<VoiceStatusState>('idle')
  const [micLevel, setMicLevel] = useState(0)
  const [lastLabel, setLastLabel] = useState<string | null>(null)
  const [lastTranscript, setLastTranscript] = useState<string>('')

  // enabledRef — javob qabul qilish ruxsati (oqim ochiq + pauza yo'q)
  const enabledRef = useRef(enabled && listening)
  enabledRef.current = enabled && listening
  // Pauzadan chiqqanda eski (pauza paytidagi) ovoz bo'laklari javob bo'lib ketmasin
  const resumedAtRef = useRef(0)
  const wasListeningRef = useRef(listening)
  if (listening && !wasListeningRef.current) resumedAtRef.current = Date.now()
  wasListeningRef.current = listening
  const sessionIdRef = useRef(sessionId)
  sessionIdRef.current = sessionId
  const expectedRef = useRef(expectedLabel)
  expectedRef.current = expectedLabel
  const onCommandRef = useRef(onCommand)
  onCommandRef.current = onCommand
  const stateRef = useRef(state)
  stateRef.current = state

  const cooldownUntilRef = useRef(0)
  // Bitta aytilgan harf ikki marta hisoblanmasligi uchun: brauzer va server bir xil gapni
  // alohida taniydi, kech kelgan server javobi keyingi harfga yozilib qolmasin.
  const acceptedAtRef = useRef(0)
  // Server "UNKNOWN" (shovqin yoki «ko'rinmayapti») qaytargan harf: birinchi marta «Qayta ayting»
  const unknownForExpectedRef = useRef<string | null>(null)
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const sinkRef = useRef<GainNode | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null)
  const inFlightServerRef = useRef(false)

  const mapTranscriptToCommand = useCallback((raw: string): string | null => {
    if (vocab === 'directions') {
      const dm = matchDirectionCommand(raw)
      if (!dm) return null
      return dm.type === 'direction' ? dm.direction : dm.command
    }
    const match = matchLetterCommand(raw, alphabet)
    if (!match) return null
    return match.type === 'letter' ? match.letter : match.command
  }, [alphabet, vocab])

  const normalizeServerLabel = useCallback((serverLabel: string | null, rawText: string): string | null => {
    if (serverLabel === 'unknown') {
      // Gemini "UNKNOWN" ni shovqinda ham beradi: bir harfga birinchi marta — qayta so'raymiz,
      // ikkinchi marta — «ko'rinmadi». Shunda tanilmagan ovoz bemorga xato bo'lib yozilmaydi.
      const expected = expectedRef.current ?? ''
      if (unknownForExpectedRef.current === expected) return 'CANNOT_SEE'
      unknownForExpectedRef.current = expected
      return null
    }
    if (serverLabel) return serverLabel
    if (rawText) return mapTranscriptToCommand(rawText)
    return null
  }, [mapTranscriptToCommand])

  const stopAll = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null
        recognitionRef.current.stop()
      } catch {
        // Ignore
      }
      recognitionRef.current = null
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect()
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null
      processorRef.current = null
    }
    // AudioContext va mikrofon oqimi umumiy (lib/tts, lib/media): yopilmaydi, faqat uziladi
    for (const node of [sourceNodeRef.current, sinkRef.current]) {
      try {
        node?.disconnect()
      } catch {
        // Ignore
      }
    }
    sourceNodeRef.current = null
    sinkRef.current = null
    setMicLevel(0)
  }, [])

  useEffect(() => {
    if (!enabled) {
      stopAll()
      setState('idle')
      return
    }

    let cancelled = false
    let wakeCleanup: (() => void) | null = null

    const accept = (
      label: string,
      confidence: number,
      source: 'browser' | 'server_stt',
      transcript: string,
      cooldownMs: number,
    ) => {
      acceptedAtRef.current = Date.now()
      cooldownUntilRef.current = Date.now() + cooldownMs
      unknownForExpectedRef.current = null
      markKioskActivity()
      setLastLabel(label)
      setLastTranscript(transcript)
      setState('recognized')
      onCommandRef.current(label, confidence, source, transcript)
      setTimeout(() => {
        if (!cancelled && enabledRef.current) setState('listening')
      }, 480)
    }

    async function bootVoice() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setState('unsupported')
        return
      }

      setState('requesting_permission')
      let stream: MediaStream
      try {
        stream = await acquireMicStream()
      } catch {
        if (!cancelled) setState('permission_denied')
        return
      }

      if (cancelled) return
      setState('listening')

      // Fast browser SpeechRecognition with 5 alternatives alongside server Gemini/Whisper STT
      const SR = getSpeechRecognitionCtor()
      if (SR) {
        const startSR = () => {
          if (cancelled) return
          try {
            const rec = new SR()
            // O'zbekcha harf nomlari ruscha bilan bir xil (ka, el, te, ze, er, en, de),
            // shuning uchun lotin jadvali uchun ham ru-RU en-US dan ancha aniq.
            rec.lang = 'ru-RU'
            rec.continuous = true
            rec.interimResults = true
            rec.maxAlternatives = 5
            let interimTimer: number | undefined
            rec.onresult = (ev) => {
              if (!enabledRef.current || isKioskSpeaking() || Date.now() < cooldownUntilRef.current) return
              // Pauza paytida boshlangan gap — javob emas
              if (Date.now() - resumedAtRef.current < 400) return
              // Server shu gapni yaqinda qabul qilgan bo'lsa, brauzer natijasi takror hisoblanmaydi.
              if (Date.now() - acceptedAtRef.current < BROWSER_DEDUP_MS) return
              const lastIdx = ev.results.length - 1
              const item = ev.results[lastIdx]
              if (!item) return
              window.clearTimeout(interimTimer)
              for (let a = 0; a < item.length; a++) {
                const alt = item[a]
                const transcript = alt?.transcript?.trim()
                if (!transcript) continue
                const mapped = mapTranscriptToCommand(transcript)
                if (!mapped) continue
                if (item.isFinal) {
                  accept(mapped, alt?.confidence ?? 0.85, 'browser', transcript, POST_ANSWER_COOLDOWN_MS)
                  return
                }
                // iPad Safari uzluksiz rejimda "final" ni kech beradi: qisqa oraliq natija
                // 350 ms o'zgarmay tursa, uni qabul qilamiz.
                if (a === 0 && transcript.split(/\s+/).length <= 2) {
                  interimTimer = window.setTimeout(() => {
                    if (cancelled || !enabledRef.current || isKioskSpeaking()) return
                    if (Date.now() < cooldownUntilRef.current) return
                    if (Date.now() - acceptedAtRef.current < BROWSER_DEDUP_MS) return
                    accept(mapped, (alt?.confidence ?? 0.8) * 0.95, 'browser', transcript, POST_ANSWER_COOLDOWN_MS)
                  }, INTERIM_STABLE_MS)
                }
                return
              }
            }
            let srFatal = false
            rec.onerror = (ev) => {
              const code = ev?.error || 'unknown'
              // iPad Safari mikrofonni bir vaqtda ikki joyda ishlatishda xato berishi mumkin:
              // jim yutmaymiz, sababini konsolga yozamiz. Server orqali tanish ishlashda davom etadi.
              if (code !== 'no-speech' && code !== 'aborted') console.warn('[voice] brauzer tanishi xatosi:', code)
              if (FATAL_SR_ERRORS.has(code)) srFatal = true
            }
            rec.onend = () => {
              if (!cancelled && !srFatal) {
                setTimeout(startSR, 250)
              }
            }
            rec.start()
            recognitionRef.current = rec
          } catch {
            // Whisper PCM WAV pipeline handles all platforms reliably
          }
        }
        startSR()
      }

      // Precision Pre-Roll Ring Buffer + Speech-End Detector -> Direct 16kHz WAV -> Server 1 Whisper
      try {
        const ctx = getAudioContext()
        if (!ctx) throw new Error('AudioContext yo\'q')
        if (ctx.state !== 'running') {
          await ctx.resume().catch(() => {})
        }
        // iPad teginishsiz audio'ni uyg'otmasligi mumkin: birinchi teginishda uyg'otamiz
        const wake = () => {
          if (ctx.state !== 'running') ctx.resume().catch(() => {})
        }
        window.addEventListener('pointerdown', wake, { passive: true })
        wakeCleanup = () => window.removeEventListener('pointerdown', wake)

        const source = ctx.createMediaStreamSource(stream)
        const processor = ctx.createScriptProcessor(2048, 1, 1)
        const silentGain = ctx.createGain()
        silentGain.gain.value = 0
        source.connect(processor)
        processor.connect(silentGain)
        silentGain.connect(ctx.destination)
        processorRef.current = processor
        sourceNodeRef.current = source
        sinkRef.current = silentGain

        const PRE_ROLL_TARGET = 5200 // ~325 ms at 16 kHz
        const MIN_UTT_SAMPLES = 4400 // 275 ms min utterance so short letters ('N', 'K', 'T') aren't dropped
        const MAX_UTT_SAMPLES = 30000 // ~1.9 s max utterance
        const SILENCE_HOLD_SAMPLES = 4400 // 275 ms trailing silence ends utterance

        let preRoll = new Float32Array(0)
        let activeChunks: Float32Array[] = []
        let activeLength = 0
        let speechActive = false
        let speechOnsetFrames = 0
        let silenceAfterSpeech = 0
        let noiseFloor = 0.012
        let utteranceStartedAt = 0
        // Server javob berguncha aytilgan gap yo'qolmaydi: oxirgisi saqlanadi va
        // server oldingi gapni tanimasa, darhol shu yuboriladi.
        let pendingUtterance: { samples: Float32Array; startedAt: number } | null = null

        const dispatchWavUtterance = async (samples: Float32Array, startedAt: number): Promise<void> => {
          if (cancelled || !enabledRef.current) return
          if (inFlightServerRef.current) {
            pendingUtterance = { samples, startedAt }
            return
          }
          inFlightServerRef.current = true
          let accepted = false
          setState('processing')
          try {
            const wavBlob = encodeWav16k(samples)
            const fd = new FormData()
            fd.append('audio', wavBlob, 'utterance.wav')
            if (vocab === 'directions') {
              // Server lug'ati: up/down/left/right/unknown (Whisper; o'zbekcha va ruscha so'zlar)
              fd.append('vocab', 'directions')
              fd.append('lang', lang === 'ru' ? 'ru' : 'uz')
            } else {
              fd.append('vocab', alphabet === 'sivtsev' ? 'sivtsev' : 'letters')
              fd.append('lang', alphabet === 'sivtsev' ? 'ru' : lang)
            }
            if (sessionIdRef.current) fd.append('session_id', sessionIdRef.current)
            if (expectedRef.current) fd.append('expected', expectedRef.current)

            const res = await sendKioskSttChunk(fd)
            if (cancelled || !enabledRef.current) return
            // Pauzadan oldin aytilgan gap: javob sifatida olinmaydi
            if (startedAt < resumedAtRef.current) {
              if (stateRef.current === 'processing') setState('listening')
              return
            }
            // Bu gap davomida (yoki undan keyin) brauzer allaqachon javob bergan: tashlab yuboramiz.
            if (acceptedAtRef.current >= startedAt) {
              if (stateRef.current === 'processing') setState('listening')
              return
            }
            setLastTranscript(res.raw_transcript || '')

            const resolved = normalizeServerLabel(res.label, res.raw_transcript || '')
            if (resolved) {
              accepted = true
              accept(resolved, res.confidence || 0.85, 'server_stt', res.raw_transcript || resolved, POST_ANSWER_COOLDOWN_MS)
            } else if ((res.raw_transcript || '').trim().length > 0) {
              setState('unrecognized')
              setTimeout(() => {
                if (!cancelled && enabledRef.current && stateRef.current === 'unrecognized') {
                  setState('listening')
                }
              }, 700)
            } else {
              if (!cancelled && enabledRef.current) setState('listening')
            }
          } catch {
            if (!cancelled && enabledRef.current) setState('listening')
          } finally {
            inFlightServerRef.current = false
            const next = pendingUtterance
            pendingUtterance = null
            // Javob qabul qilingan bo'lsa, kutish paytidagi gap — o'sha harfning takrori:
            // yuborilsa, keyingi harfga noto'g'ri javob bo'lib qolardi. Shuning uchun tashlanadi.
            if (next && !accepted && acceptedAtRef.current < next.startedAt && !cancelled && enabledRef.current) {
              void dispatchWavUtterance(next.samples, next.startedAt)
            }
          }
        }

        processor.onaudioprocess = (ev) => {
          if (cancelled) return
          const raw = ev.inputBuffer.getChannelData(0)
          const pcm16 = downsampleTo16k(raw, ctx.sampleRate)

          // Compute RMS level for visual meter & VAD
          let sumSq = 0
          for (let i = 0; i < pcm16.length; i++) sumSq += pcm16[i] * pcm16[i]
          const rms = Math.sqrt(sumSq / pcm16.length)
          setMicLevel(Math.min(1, rms * 11))

          // Pauza, TTS yo'riqnomasi yoki javobdan keyingi qisqa tanaffus: yozib olinmaydi
          if (!enabledRef.current || isKioskSpeaking() || Date.now() < cooldownUntilRef.current) {
            speechActive = false
            speechOnsetFrames = 0
            activeChunks = []
            activeLength = 0
            silenceAfterSpeech = 0
            return
          }

          if (!speechActive) {
            if (rms < noiseFloor * 1.4) {
              noiseFloor = noiseFloor * 0.94 + rms * 0.06
            }
            // Append to rolling pre-roll buffer
            const combined = new Float32Array(Math.min(PRE_ROLL_TARGET, preRoll.length + pcm16.length))
            const keepFromPre = Math.max(0, combined.length - pcm16.length)
            if (keepFromPre > 0) {
              combined.set(preRoll.subarray(preRoll.length - keepFromPre), 0)
            }
            combined.set(pcm16, keepFromPre)
            preRoll = combined

            // 1,5 m masofadan gapirilgani uchun sezgirroq; shovqinda chegara cheksiz o'smaydi (aks holda past ovoz eshitilmaydi)
            const startThreshold = Math.min(VAD_START_MAX, Math.max(VAD_START_MIN, noiseFloor * 2.2))
            if (rms > startThreshold) {
              speechOnsetFrames++
              if (speechOnsetFrames >= 2) {
                speechActive = true
                utteranceStartedAt = Date.now() - Math.round((preRoll.length / 16000) * 1000)
                speechOnsetFrames = 0
                silenceAfterSpeech = 0
                activeChunks = [preRoll, new Float32Array(pcm16)]
                activeLength = preRoll.length + pcm16.length
              }
            } else {
              speechOnsetFrames = 0
            }
            return
          }

          // Actively recording spoken letter
          activeChunks.push(new Float32Array(pcm16))
          activeLength += pcm16.length

          const continueThreshold = Math.min(VAD_CONTINUE_MAX, Math.max(VAD_CONTINUE_MIN, noiseFloor * 1.6))
          if (rms < continueThreshold) {
            silenceAfterSpeech += pcm16.length
          } else {
            silenceAfterSpeech = 0
          }

          const shouldFinalize =
            activeLength >= MAX_UTT_SAMPLES ||
            (activeLength >= MIN_UTT_SAMPLES && silenceAfterSpeech >= SILENCE_HOLD_SAMPLES)

          if (shouldFinalize) {
            speechActive = false
            const merged = new Float32Array(activeLength)
            let cursor = 0
            for (const c of activeChunks) {
              merged.set(c, cursor)
              cursor += c.length
            }
            activeChunks = []
            activeLength = 0
            silenceAfterSpeech = 0
            preRoll = new Float32Array(0)
            void dispatchWavUtterance(merged, utteranceStartedAt)
          }
        }
      } catch {
        setState('unsupported')
      }
    }

    bootVoice()

    return () => {
      cancelled = true
      wakeCleanup?.()
      stopAll()
    }
  }, [alphabet, enabled, lang, mapTranscriptToCommand, normalizeServerLabel, retryKey, stopAll, vocab])

  return {
    state,
    micLevel,
    lastLabel,
    lastTranscript,
  }
}
