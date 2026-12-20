import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import {
  classifyHand,
  initialDwell,
  pickGesture,
  stepDwell,
  type FaceRect,
  type GestureLabel,
  type HandClassification,
  type HandPoint,
} from '../lib/handGesture'
import { initialFraming, stepFraming, type FramingState } from '../lib/cameraFraming'
import { getSharedHandLandmarker, type PxRect, type SquareCrop } from '../lib/handLandmarker'
import { acquireCameraStream } from '../lib/media'

export type HandGestureStatus = 'loading' | 'ready' | 'unavailable'

interface UseHandGestureOptions {
  enabled: boolean
  /** false bo'lsa (pauza: ko'z yopilmagan, yordam oynasi) — kuzatadi, lekin javob bermaydi */
  active: boolean
  /** useFaceEyeGuard dan: yuzning kadrdagi o'rni (qo'l shu atrofda qidiriladi, ko'zni yopgan qo'l chetlatiladi) */
  faceRectPxRef?: MutableRefObject<PxRect | null>
  /** Kichik ko'rinish oynasi (ixtiyoriy): bemor o'zini oynadagidek ko'radi, barmoq chizig'i bilan */
  previewCanvasRef?: MutableRefObject<HTMLCanvasElement | null>
  onGesture: (label: GestureLabel) => void
  intervalMs?: number
}

export interface HandGestureState {
  status: HandGestureStatus
  /** Hozir ko'rsatilayotgan ishora (ushlab turilmoqda) */
  current: GestureLabel | null
  /** 0..1 — ushlab turish halqasi */
  progress: number
  /** Kadrda qo'l bormi (ko'zni yopgan qo'ldan tashqari) */
  handVisible: boolean
  /** Barmoq diagonalga qaragan — "to'g'riroq ko'rsating" deyish uchun */
  ambiguous: boolean
}

const CANVAS_PX = 384

declare global {
  interface Window {
    /** Faqat ishlab chiqish (DEV) rejimida: avtomatik sinov uchun soxta ishora */
    __okulistFakeGesture?: GestureLabel | null
  }
}

export function useHandGesture({
  enabled,
  active,
  faceRectPxRef,
  previewCanvasRef,
  onGesture,
  intervalMs = 110,
}: UseHandGestureOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, setState] = useState<HandGestureState>({
    status: enabled ? 'loading' : 'unavailable',
    current: null,
    progress: 0,
    handVisible: false,
    ambiguous: false,
  })
  const onGestureRef = useRef(onGesture)
  onGestureRef.current = onGesture
  const activeRef = useRef(active)
  activeRef.current = active
  const dwellRef = useRef(initialDwell())

  // Pauzadan chiqqanda eski ushlab turish hisobi davom etmasin
  useEffect(() => {
    if (!active) dwellRef.current = initialDwell()
  }, [active])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let timerId: number | null = null
    const canvas = document.createElement('canvas')
    canvas.width = CANVAS_PX
    canvas.height = CANVAS_PX
    const ctx = canvas.getContext('2d', { willReadFrequently: false })

    const publish = (next: Partial<HandGestureState>) => {
      setState((prev) => {
        const merged = { ...prev, ...next }
        const same =
          merged.status === prev.status &&
          merged.current === prev.current &&
          Math.abs(merged.progress - prev.progress) < 0.02 &&
          merged.handVisible === prev.handVisible &&
          merged.ambiguous === prev.ambiguous
        return same ? prev : merged
      })
    }

    const handleLabel = (label: GestureLabel | null, now: number) => {
      if (!activeRef.current) {
        dwellRef.current = initialDwell()
        return { current: label, progress: 0 }
      }
      const step = stepDwell(dwellRef.current, label, now)
      dwellRef.current = step.state
      if (step.fired) onGestureRef.current(step.fired)
      return { current: step.fired ?? step.state.current, progress: step.progress }
    }

    // Kadrlash (silliq "kamera operatori") va oxirgi topilgan qo'l nuqtalari — video pikselida.
    // Oyna har kadrda (requestAnimationFrame) silliq chiziladi, qo'l modeli esa o'z ritmida ishlaydi:
    // ikkalasi bir xil kadrlash holatidan foydalanadi, shuning uchun nuqtalar tasvirdan siljimaydi.
    let framing: FramingState = initialFraming()
    let rafId: number | null = null
    let lastDrawAt = 0
    let drawn: {
      hands: HandPoint[][]
      chosen: number
      classification: HandClassification
    } = { hands: [], chosen: -1, classification: { kind: 'none' } }

    const updateFraming = (v: HTMLVideoElement, now: number): SquareCrop | null => {
      if (!v.videoWidth || !v.videoHeight) return framing.crop
      framing = stepFraming(framing, faceRectPxRef?.current ?? null, v.videoWidth, v.videoHeight, now)
      return framing.crop
    }

    const drawPreview = (video: HTMLVideoElement, crop: SquareCrop) => {
      const pc = previewCanvasRef?.current
      const pctx = pc?.getContext('2d')
      if (!pc || !pctx) return
      const W = pc.width
      const H = pc.height
      const toX = (x: number) => ((x - crop.x) / crop.size) * W
      const toY = (y: number) => ((y - crop.y) / crop.size) * H
      pctx.save()
      // Oynadagidek (selfie): bemor o'ng qo'lini ko'tarsa — ekranda ham o'ngda
      pctx.translate(W, 0)
      pctx.scale(-1, 1)
      pctx.drawImage(video, crop.x, crop.y, crop.size, crop.size, 0, 0, W, H)
      const { hands, chosen, classification } = drawn
      hands.forEach((lm, i) => {
        const main = i === chosen
        pctx.fillStyle = main ? '#00C2B2' : 'rgba(255,255,255,0.55)'
        for (const p of lm) {
          pctx.beginPath()
          pctx.arc(toX(p.x), toY(p.y), main ? 3 : 2, 0, Math.PI * 2)
          pctx.fill()
        }
        if (main && (classification.kind === 'point' || classification.kind === 'point_ambiguous')) {
          pctx.strokeStyle = classification.kind === 'point' ? '#00C2B2' : '#F59E0B'
          pctx.lineWidth = 5
          pctx.beginPath()
          pctx.moveTo(toX(lm[5].x), toY(lm[5].y))
          pctx.lineTo(toX(lm[8].x), toY(lm[8].y))
          pctx.stroke()
        }
      })
      pctx.restore()
    }

    // ~30 kadr/s: oyna tekis harakatlanadi, iPad protsessoriga og'irlik qilmaydi
    const renderLoop = (now: number) => {
      if (cancelled) return
      rafId = window.requestAnimationFrame(renderLoop)
      if (now - lastDrawAt < 30) return
      lastDrawAt = now
      const v = videoRef.current
      if (!v || v.readyState < 2) return
      const crop = updateFraming(v, now)
      if (crop) drawPreview(v, crop)
    }

    async function start() {
      let media: MediaStream
      try {
        media = await acquireCameraStream()
      } catch (err) {
        console.warn("[handGesture] kamera ochilmadi:", err)
        if (!cancelled) publish({ status: 'unavailable' })
        return
      }
      if (cancelled) return
      const video = videoRef.current
      if (video) {
        video.srcObject = media
        await video.play().catch(() => undefined)
      }
      if (cancelled) return
      // Oyna darhol jonli tasvirni ko'rsatadi (qo'l modeli yuklanayotganda ham bemor o'zini ko'radi)
      rafId = window.requestAnimationFrame(renderLoop)

      // Avtomatik sinov (faqat lokal ishlab chiqishda): model o'rniga soxta ishora
      if (import.meta.env.DEV && window.__okulistFakeGesture !== undefined) {
        publish({ status: 'ready' })
        timerId = window.setInterval(() => {
          if (cancelled) return
          const label = window.__okulistFakeGesture ?? null
          const r = handleLabel(label, performance.now())
          publish({ ...r, handVisible: label !== null, ambiguous: false })
        }, intervalMs)
        return
      }

      let landmarker
      try {
        landmarker = await getSharedHandLandmarker()
      } catch (err) {
        console.warn("[handGesture] qo'l modeli yuklanmadi:", err)
        if (!cancelled) publish({ status: 'unavailable' })
        return
      }
      if (cancelled) return
      publish({ status: 'ready' })

      timerId = window.setInterval(() => {
        const v = videoRef.current
        if (cancelled || !ctx || !v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return
        try {
          const now = performance.now()
          const face = faceRectPxRef?.current ?? null
          // Qo'l modeli ham oyna ko'rsatayotgan silliq kesimni oladi: kesim sakramaydi,
          // shuning uchun model qo'lni kadrdan-kadrga uzluksiz kuzatadi
          const crop = updateFraming(v, now)
          if (!crop) return
          ctx.drawImage(v, crop.x, crop.y, crop.size, crop.size, 0, 0, CANVAS_PX, CANVAS_PX)
          const result = landmarker.detectForVideo(canvas, now)
          const hands: HandPoint[][] = (result.landmarks ?? []).map((lm) => lm.map((p) => ({ x: p.x, y: p.y })))
          const faceInCrop: FaceRect | null = face
            ? {
                x0: (face.x0 - crop.x) / crop.size,
                y0: (face.y0 - crop.y) / crop.size,
                x1: (face.x1 - crop.x) / crop.size,
                y1: (face.y1 - crop.y) / crop.size,
              }
            : null
          const pick = pickGesture(hands, faceInCrop)
          const r = handleLabel(pick.label, now)
          const visibleIdx = pick.handIndex >= 0 ? pick.handIndex : hands.findIndex((lm) => classifyHand(lm).kind !== 'none')
          drawn = {
            // Video pikseliga o'tkaziladi: oyna kesimi keyingi kadrlarda biroz o'zgarsa ham nuqtalar qo'lda qoladi
            hands: hands.map((lm) => lm.map((p) => ({ x: crop.x + p.x * crop.size, y: crop.y + p.y * crop.size }))),
            chosen: visibleIdx,
            classification: pick.classification,
          }
          publish({
            ...r,
            handVisible: hands.length > 0,
            ambiguous: pick.classification.kind === 'point_ambiguous',
          })
        } catch {
          // vaqtinchalik kadr xatosi — keyingi kadrda davom etadi
        }
      }, intervalMs)
    }

    publish({ status: 'loading' })
    start()
    return () => {
      cancelled = true
      if (timerId !== null) window.clearInterval(timerId)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (videoRef.current) videoRef.current.srcObject = null
      dwellRef.current = initialDwell()
    }
  }, [enabled, faceRectPxRef, intervalMs, previewCanvasRef])

  return { videoRef, ...state }
}
