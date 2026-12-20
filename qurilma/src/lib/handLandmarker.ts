// MediaPipe Hand Landmarker faqat "Qo'l bilan ko'rsatish" usuli tanlanganda yuklanadi.
import type { HandLandmarker } from '@mediapipe/tasks-vision'

/**
 * Model avval o'z serverimizdan olinadi (qurilma/public/models/hand_landmarker.bin —
 * Google'ning hand_landmarker.task fayli, nomi .bin qilingan). U yerda bo'lmasa — Google'dan.
 */
const LOCAL_MODEL_URL = '/models/hand_landmarker.bin'
const REMOTE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const LOCAL_WASM_URL = '/mediapipe/wasm'
const CDN_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
const GPU_INIT_TIMEOUT_MS = 10000

let sharedPromise: Promise<HandLandmarker> | null = null

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error(`${label}: ${ms} ms timeout`)), ms)
    p.then(
      (v) => {
        window.clearTimeout(id)
        resolve(v)
      },
      (e) => {
        window.clearTimeout(id)
        reject(e)
      },
    )
  })
}

async function localModelAvailable(): Promise<boolean> {
  try {
    const res = await fetch(LOCAL_MODEL_URL, { method: 'HEAD' })
    const type = res.headers.get('content-type') || ''
    // SPA serveri yo'q faylga index.html qaytarishi mumkin — u model emas
    return res.ok && !type.includes('text/html')
  } catch {
    return false
  }
}

export async function getSharedHandLandmarker(): Promise<HandLandmarker> {
  if (!sharedPromise) {
    sharedPromise = (async () => {
      const modelUrl = (await localModelAvailable()) ? LOCAL_MODEL_URL : REMOTE_MODEL_URL
      const create = async (delegate: 'GPU' | 'CPU', wasmUrl: string) => {
        const { HandLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
        const vision = await FilesetResolver.forVisionTasks(wasmUrl)
        return HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        })
      }
      try {
        return await withTimeout(create('GPU', LOCAL_WASM_URL), GPU_INIT_TIMEOUT_MS, 'GPU')
      } catch (err) {
        console.warn("[handGesture] GPU ishga tushmadi, CPU sinab ko'rilmoqda:", err)
      }
      try {
        return await create('CPU', LOCAL_WASM_URL)
      } catch (err) {
        console.warn("[handGesture] lokal WASM ishlamadi, CDN sinab ko'rilmoqda:", err)
        return await create('CPU', CDN_WASM_URL)
      }
    })().catch((err) => {
      sharedPromise = null
      throw err
    })
  }
  return sharedPromise
}

export interface PxRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface SquareCrop {
  x: number
  y: number
  size: number
}

/**
 * Qo'l qidiriladigan kvadrat (video pikselida).
 *
 * 1,5 m dan qo'l butun kadrda juda kichik: model kadrni 192 px ga kichraytirganda qo'l yo'qolib
 * qoladi. Shuning uchun yuz atrofidagi (yelka balandligigacha) hudud kesib olinadi: kenglik
 * yuzning ~5 baravari, markaz yuzdan biroz pastda — qo'l yelka balandligida, yuz yonida bo'ladi.
 * Yuz topilmasa — kadr markazidagi eng katta kvadrat.
 */
export function handCropRegion(face: PxRect | null, vw: number, vh: number): SquareCrop {
  const full = Math.min(vw, vh)
  if (!face || face.x1 <= face.x0) {
    return { x: (vw - full) / 2, y: (vh - full) / 2, size: full }
  }
  const fw = face.x1 - face.x0
  const size = Math.max(Math.min(full, 320), Math.min(full, fw * 5))
  const cx = (face.x0 + face.x1) / 2
  const cy = (face.y0 + face.y1) / 2 + fw * 0.6
  return {
    size,
    x: Math.max(0, Math.min(vw - size, cx - size / 2)),
    y: Math.max(0, Math.min(vh - size, cy - size / 2)),
  }
}
