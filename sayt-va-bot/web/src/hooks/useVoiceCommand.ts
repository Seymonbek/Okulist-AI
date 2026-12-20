import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LangCode, VocabType } from '../types'
import { sendSttCommand } from '../lib/api'
import { matchVocab } from '../lib/vocabMatcher'
import { downsampleTo16k, encodeWav16k } from '../lib/wavCapture'

export type VoiceStatusState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'recognized'
  | 'unrecognized'
  | 'permission_denied'
  | 'connection_error'
  | 'paused'

interface UseVoiceCommandOptions {
  enabled: boolean
  paused?: boolean
  vocab: VocabType
  lang: LangCode
  sessionId: string | null
  allowCloudVoice?: boolean
  expected?: string
  trialKey?: string
  onRecognized: (label: string, rawText: string) => void
  onUnrecognized?: (rawText: string) => void
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  maxAlternatives?: number
  lang: string
  onresult: ((ev: {
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>
  }) => void) | null
  onerror: ((ev: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

// Qurilma bilan bir xil sozlamalar (16 kHz namunada)
const PRE_ROLL_SAMPLES = 5200 // ~325 ms: harfning boshi kesilmaydi
const MIN_UTT_SAMPLES = 4400 // 275 ms: qisqa harflar ham tushib qolmaydi
const MAX_UTT_SAMPLES = 30000 // ~1,9 s
const SILENCE_HOLD_SAMPLES = 4400 // 275 ms sukunat — gap tugadi
const VAD_START_MIN = 0.015
const VAD_START_MAX = 0.05
const VAD_CONTINUE_MIN = 0.011
const VAD_CONTINUE_MAX = 0.035

export function useVoiceCommand({
  enabled,
  paused = false,
  vocab,
  lang,
  sessionId,
  allowCloudVoice = false,
  expected,
  trialKey,
  onRecognized,
  onUnrecognized,
}: UseVoiceCommandOptions) {
  const [micReady, setMicReady] = useState(false)
  const [micDenied, setMicDenied] = useState(false)
  const [isListeningSpeech, setIsListeningSpeech] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [volumeLevel, setVolumeLevel] = useState(0)
  const [lastTranscript, setLastTranscript] = useState('')
  const [recognizedLabel, setRecognizedLabel] = useState<string | null>(null)
  const [voiceState, setVoiceState] = useState<VoiceStatusState>('idle')
  const [srLocaleIndex, setSrLocaleIndex] = useState(0)
  const [micAttempt, setMicAttempt] = useState(0)

  const streamRef = useRef<MediaStream | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const isSpeakingRef = useRef(false)
  const cooldownUntilRef = useRef(0)
  const acceptedTrialRef = useRef<string | null>(null)
  const activeTrialRef = useRef(trialKey ?? expected ?? vocab)
  const activeRef = useRef(true)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  const onRecognizedRef = useRef(onRecognized)
  const onUnrecognizedRef = useRef(onUnrecognized)
  const expectedRef = useRef(expected)
  onRecognizedRef.current = onRecognized
  onUnrecognizedRef.current = onUnrecognized
  expectedRef.current = expected

  const srLocales = useMemo(
    () =>
      vocab === 'sivtsev' || lang === 'ru'
        ? ['ru-RU', 'en-US']
        : ['uz-UZ', 'ru-RU', 'en-US'],
    [lang, vocab],
  )
  const activeTrial = trialKey ?? expected ?? vocab
  if (activeTrialRef.current !== activeTrial) {
    activeTrialRef.current = activeTrial
    acceptedTrialRef.current = null
    cooldownUntilRef.current = Date.now() + 250
  }

  useEffect(() => {
    activeRef.current = true
    return () => { activeRef.current = false }
  }, [])

  useEffect(() => {
    setLastTranscript('')
    setRecognizedLabel(null)
    setVoiceState((previous) =>
      previous === 'recognized' || previous === 'unrecognized' ? 'listening' : previous,
    )
  }, [activeTrial])

  const markMatched = useCallback((label: string, rawText: string) => {
    if (!activeRef.current || !enabledRef.current) return
    if (acceptedTrialRef.current === activeTrialRef.current) return
    acceptedTrialRef.current = activeTrialRef.current
    cooldownUntilRef.current = Date.now() + 650
    setIsListeningSpeech(false)
    setRecognizedLabel(label)
    setVoiceState('recognized')
    window.setTimeout(() => {
      setRecognizedLabel(null)
      setVoiceState((prev) => (prev === 'recognized' ? 'listening' : prev))
    }, 850)
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    onRecognizedRef.current(label, rawText)
  }, [])

  const cleanup = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    recognitionRef.current = null

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    recorderRef.current = null

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined)
      audioCtxRef.current = null
    }
    analyserRef.current = null
    isSpeakingRef.current = false
    setIsListeningSpeech(false)
    setMicReady(false)
    setVolumeLevel(0)
  }, [])

  useEffect(() => {
    if (!enabled) {
      cleanup()
      setVoiceState('idle')
      return
    }
    let cancelled = false
    setVoiceState('requesting_permission')
    setMicDenied(false)

    async function startMic() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicDenied(true)
        setVoiceState('permission_denied')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop())
          return
        }
        streamRef.current = stream
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        const ctx = new Ctx()
        audioCtxRef.current = ctx
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        src.connect(analyser)
        analyserRef.current = analyser

        setMicDenied(false)
        setMicReady(true)
        setVoiceState(paused ? 'paused' : 'listening')
      } catch {
        setMicDenied(true)
        setVoiceState('permission_denied')
      }
    }

    startMic()
    return () => {
      cancelled = true
      cleanup()
    }
  }, [cleanup, enabled, micAttempt])

  // Layer A: Browser SpeechRecognition with interimResults + automatic locale fallback
  useEffect(() => {
    if (!enabled || !micReady || paused) {
      try {
        recognitionRef.current?.stop()
      } catch {
        // ignore
      }
      return
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition
    if (!SR) return

    let stopped = false
    const activeLocale = srLocales[srLocaleIndex % srLocales.length]
    const rec = new SR()
    rec.continuous = true
    rec.interimResults = false
    rec.maxAlternatives = 5
    rec.lang = activeLocale

    rec.onresult = (event) => {
      if (Date.now() < cooldownUntilRef.current) return
      const latest = event.results[event.results.length - 1]
      if (!latest?.isFinal || acceptedTrialRef.current === activeTrialRef.current) return

      const alts: string[] = []
      for (let i = 0; i < latest.length; i++) {
        const txt = latest[i]?.transcript?.trim()
        if (txt) alts.push(txt)
      }
      if (alts.length === 0) return
      setLastTranscript(alts[0])

      for (const alt of alts) {
        const matched = matchVocab(alt, vocab)
        if (matched.label && matched.confidence >= 0.78) {
          markMatched(matched.label, alt)
          return
        }
      }
      setVoiceState('unrecognized')
      onUnrecognizedRef.current?.(alts[0])
    }

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicDenied(true)
        setVoiceState('permission_denied')
      } else if (ev.error === 'network') {
        setVoiceState('connection_error')
      } else if (ev.error === 'language-not-supported') {
        setSrLocaleIndex((idx) => Math.min(idx + 1, srLocales.length - 1))
      }
    }

    rec.onend = () => {
      if (!stopped && enabled && !paused) {
        window.setTimeout(() => {
          try {
            rec.start()
          } catch {
            // ignore
          }
        }, 200)
      }
    }

    try {
      rec.start()
      recognitionRef.current = rec
    } catch {
      // ignore
    }

    return () => {
      stopped = true
      try {
        rec.stop()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
  }, [enabled, markMatched, micReady, paused, srLocaleIndex, srLocales, vocab])

  // Layer B (qurilmadagi usul): doimiy PCM yozish + 0,3 s oldingi ovoz (pre-roll) + energiya VAD
  // -> 16 kHz WAV -> server (Gemini/Whisper). Avval MediaRecorder ovoz boshlangani SEZILGANDAN keyin
  // yoqilardi va qisqa harflarning ("N", "T", "K") boshi kesilib qolardi.
  useEffect(() => {
    if (!enabled || !micReady || paused) return
    const ctx = audioCtxRef.current
    const stream = streamRef.current
    if (!ctx || !stream) return

    let cancelled = false
    const source = ctx.createMediaStreamSource(stream)
    const processor = ctx.createScriptProcessor(2048, 1, 1)
    const silentGain = ctx.createGain()
    silentGain.gain.value = 0
    source.connect(processor)
    processor.connect(silentGain)
    silentGain.connect(ctx.destination)
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined)

    let preRoll = new Float32Array(0)
    let activeChunks: Float32Array[] = []
    let activeLength = 0
    let speechActive = false
    let speechOnsetFrames = 0
    let silenceAfterSpeech = 0
    let noiseFloor = 0.012
    let utteranceTrial = activeTrialRef.current
    let inFlight = false
    // Server javob berguncha aytilgan oxirgi gap saqlanadi va oldingisi tanilmasa yuboriladi
    let pending: { samples: Float32Array; trial: string } | null = null

    const stale = (trial: string) =>
      cancelled ||
      !activeRef.current ||
      !enabledRef.current ||
      trial !== activeTrialRef.current ||
      acceptedTrialRef.current === trial

    const dispatch = async (samples: Float32Array, trial: string): Promise<void> => {
      if (stale(trial)) return
      if (inFlight) {
        pending = { samples, trial }
        return
      }
      inFlight = true
      setIsProcessing(true)
      setVoiceState('processing')
      try {
        const res = await sendSttCommand(encodeWav16k(samples), vocab, sessionId, expectedRef.current, allowCloudVoice)
        if (stale(trial)) return
        if (res.raw_transcript) setLastTranscript(res.raw_transcript)
        const verified = matchVocab(res.raw_transcript || '', vocab)
        const sttConfirmed =
          res.label && res.confidence >= 0.78 && (res.label === verified.label || verified.label === null)
        if (sttConfirmed && res.label) {
          markMatched(res.label, res.raw_transcript || res.label)
        } else {
          setVoiceState('unrecognized')
          if (res.raw_transcript) onUnrecognizedRef.current?.(res.raw_transcript)
        }
      } catch {
        if (!stale(trial)) setVoiceState('connection_error')
      } finally {
        inFlight = false
        setIsProcessing(false)
        const next = pending
        pending = null
        // Javob qabul qilingan bo'lsa, navbatdagi gap shu harfning takrori — tashlanadi
        if (next && !stale(next.trial)) void dispatch(next.samples, next.trial)
      }
    }

    processor.onaudioprocess = (ev) => {
      if (cancelled || !enabledRef.current) return
      const pcm16 = downsampleTo16k(ev.inputBuffer.getChannelData(0), ctx.sampleRate)
      let sumSq = 0
      for (let i = 0; i < pcm16.length; i++) sumSq += pcm16[i] * pcm16[i]
      const rms = Math.sqrt(sumSq / pcm16.length)
      setVolumeLevel(Math.min(1, rms * 9))

      if (Date.now() < cooldownUntilRef.current || acceptedTrialRef.current === activeTrialRef.current) {
        speechActive = false
        speechOnsetFrames = 0
        activeChunks = []
        activeLength = 0
        silenceAfterSpeech = 0
        if (isSpeakingRef.current) {
          isSpeakingRef.current = false
          setIsListeningSpeech(false)
        }
        return
      }

      if (!speechActive) {
        if (rms < noiseFloor * 1.4) noiseFloor = noiseFloor * 0.94 + rms * 0.06
        const combined = new Float32Array(Math.min(PRE_ROLL_SAMPLES, preRoll.length + pcm16.length))
        const keep = Math.max(0, combined.length - pcm16.length)
        if (keep > 0) combined.set(preRoll.subarray(preRoll.length - keep), 0)
        combined.set(pcm16.subarray(Math.max(0, pcm16.length - combined.length)), keep)
        preRoll = combined

        const startThreshold = Math.min(VAD_START_MAX, Math.max(VAD_START_MIN, noiseFloor * 2.2))
        if (rms > startThreshold) {
          speechOnsetFrames++
          if (speechOnsetFrames >= 2) {
            speechActive = true
            speechOnsetFrames = 0
            silenceAfterSpeech = 0
            utteranceTrial = activeTrialRef.current
            activeChunks = [preRoll, new Float32Array(pcm16)]
            activeLength = preRoll.length + pcm16.length
            isSpeakingRef.current = true
            setIsListeningSpeech(true)
          }
        } else {
          speechOnsetFrames = 0
        }
        return
      }

      activeChunks.push(new Float32Array(pcm16))
      activeLength += pcm16.length
      const continueThreshold = Math.min(VAD_CONTINUE_MAX, Math.max(VAD_CONTINUE_MIN, noiseFloor * 1.6))
      silenceAfterSpeech = rms < continueThreshold ? silenceAfterSpeech + pcm16.length : 0

      if (
        activeLength >= MAX_UTT_SAMPLES ||
        (activeLength >= MIN_UTT_SAMPLES && silenceAfterSpeech >= SILENCE_HOLD_SAMPLES)
      ) {
        speechActive = false
        isSpeakingRef.current = false
        setIsListeningSpeech(false)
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
        void dispatch(merged, utteranceTrial)
      }
    }

    return () => {
      cancelled = true
      processor.onaudioprocess = null
      try {
        source.disconnect()
        processor.disconnect()
        silentGain.disconnect()
      } catch {
        // ignore
      }
      isSpeakingRef.current = false
    }
  }, [enabled, markMatched, micReady, paused, sessionId, vocab, allowCloudVoice])

  const requestPermission = useCallback(() => {
    setMicDenied(false)
    setVoiceState('requesting_permission')
    setMicAttempt((n) => n + 1)
  }, [])

  const retryListening = useCallback(() => {
    cooldownUntilRef.current = 0
    setLastTranscript('')
    setRecognizedLabel(null)
    if (micDenied || !micReady) {
      requestPermission()
      return
    }
    setVoiceState(paused ? 'paused' : 'listening')
    try {
      recognitionRef.current?.stop()
    } catch {
      // onend restarts automatically
    }
  }, [micDenied, micReady, paused, requestPermission])

  const effectiveVoiceState: VoiceStatusState = !enabled
    ? 'idle'
    : micDenied
      ? 'permission_denied'
      : paused
        ? 'paused'
        : isProcessing
          ? 'processing'
          : isListeningSpeech
            ? 'listening'
            : voiceState

  return {
    micReady,
    micDenied,
    isListeningSpeech,
    isProcessing,
    volumeLevel,
    lastTranscript,
    recognizedLabel,
    voiceState: effectiveVoiceState,
    requestPermission,
    retryListening,
  }
}
