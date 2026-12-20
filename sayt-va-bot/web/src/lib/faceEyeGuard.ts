// MediaPipe (~0.5 MB) faqat test boshlanganda yuklanadi: asosiy sahifa tezroq ochiladi.
import type { FaceLandmarker, FaceLandmarkerResult, FilesetResolver } from '@mediapipe/tasks-vision'

export type EyeCoverGuardStatus =
  | 'initializing'
  | 'ok'
  | 'both_open'
  | 'wrong_eye'
  | 'turn_straight'
  | 'no_face'
  | 'unavailable'

export interface EyeGuardReading {
  status: EyeCoverGuardStatus
  distanceCm: number | null
  brightnessOk: boolean
  leftClosed: boolean
  rightClosed: boolean
  leftBlinkPct: number
  rightBlinkPct: number
  /** Sozlash uchun xom ko'rsatkichlar (faqat lokal rejimda ekranda ko'rsatiladi) */
  debug?: EyeClosureSignals
  /** Shaxsiy kalibrlash tayyor (ochiq ko'z bazasi yig'ilgan) */
  calibrated?: boolean
}

export interface EyeGuardFilterState {
  emaLeftBlink: number
  emaRightBlink: number
  emaLeftEar: number
  emaRightEar: number
  stableStatus: EyeCoverGuardStatus
  candidateStatus: EyeCoverGuardStatus
  candidateCount: number
  distanceCm: number | null
  /** Oxirgi kadrdagi yuz chegarasi (tahlil qilingan kesim ichida, 0–1) — kesimni kuzatish uchun */
  faceBox: FaceBox | null
}

export interface FaceBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Kamera kadridan kesib olinadigan kvadrat (video pikselida). */
export interface CropRegion {
  x: number
  y: number
  size: number
}

/** Kesim o'lchami yuz kengligidan shuncha katta: bosh qimirlasa ham yuz kesimdan chiqmaydi. */
const CROP_FACE_SCALE = 2.6
const CROP_MIN_PX = 160

/**
 * Keyingi kadr uchun kesim.
 *
 * Nega kerak: iPad old kamerasi juda keng burchakli. 1,5 m dan butun kadrda yuz ~20 px,
 * ko'z 2–3 px bo'ladi — qovoq yoki kaftni ajratib bo'lmaydi. Yuz atrofini kesib,
 * kattalashtirib tahlil qilsak, ko'z ~30–40 px bo'ladi.
 *
 * Yuz topilsa — kesim yuzga ergashadi (silliq). Topilmasa — navbat bilan qidiriladi:
 * butun kadr (yaqin turganda) va markaz qismlari (uzoq turganda).
 */
export function nextCropRegion(
  prev: CropRegion | null,
  face: FaceBox | null,
  videoW: number,
  videoH: number,
  missCount: number,
  /** Yuz yaqinda (~1 s ichida) ko'rilgan bo'lsa: kesim joyida qoladi, qidiruvga sakramaydi */
  holdPrev = false,
): CropRegion {
  // Kaft ko'zni yopganda yoki bosh burilganda yuz bir lahza yo'qolishi mumkin — kesim sakrasa,
  // keyingi kadrlarda yuz yana kichik ko'rinib, "pauza" uzayadi. Shuning uchun avval kutamiz.
  if (!face && prev && holdPrev) return prev
  const full = Math.min(videoW, videoH)
  // O'lcham chegaralanganda ham markaz saqlanadi (aks holda kesim yuzdan surilib ketadi)
  const clamp = (c: CropRegion): CropRegion => {
    const size = Math.round(Math.max(Math.min(CROP_MIN_PX, full), Math.min(full, c.size)))
    const cx = c.x + c.size / 2
    const cy = c.y + c.size / 2
    return {
      size,
      x: Math.max(0, Math.min(videoW - size, cx - size / 2)),
      y: Math.max(0, Math.min(videoH - size, cy - size / 2)),
    }
  }
  if (face && prev) {
    const fw = (face.x1 - face.x0) * prev.size
    const fh = (face.y1 - face.y0) * prev.size
    const cx = prev.x + ((face.x0 + face.x1) / 2) * prev.size
    const cy = prev.y + ((face.y0 + face.y1) / 2) * prev.size
    const target = Math.max(fw, fh) * CROP_FACE_SCALE
    // Silliqlash: kesim sakramasin (landmarker kuzatuvi uzilmaydi)
    const size = prev.size * 0.6 + target * 0.4
    const pcx = prev.x + prev.size / 2
    const pcy = prev.y + prev.size / 2
    const ncx = pcx * 0.5 + cx * 0.5
    const ncy = pcy * 0.5 + cy * 0.5
    return clamp({ size, x: ncx - size / 2, y: ncy - size / 2 })
  }
  // Qidiruv: butun balandlik (markaz), markazning 60% va 35% i — navbat bilan
  const fractions = [1, 0.6, 0.35]
  const size = full * fractions[missCount % fractions.length]
  return clamp({ size, x: (videoW - size) / 2, y: (videoH - size) / 2 })
}

export function createInitialFilterState(): EyeGuardFilterState {
  return {
    emaLeftBlink: 0,
    emaRightBlink: 0,
    emaLeftEar: 0.28,
    emaRightEar: 0.28,
    stableStatus: 'initializing',
    candidateStatus: 'initializing',
    candidateCount: 0,
    distanceCm: null,
    faceBox: null,
  }
}

/**
 * Ko'z aniqlash ko'rsatkichlarini ekranga chiqarish (iPad'da sozlash uchun).
 * Yoqish: manzilga `?debug=1` qo'shib oching, o'chirish: `?debug=0`. Qurilmada eslab qolinadi.
 */
export function isEyeDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search).get('debug')
    if (q === '1') localStorage.setItem('okulist_eye_debug', '1')
    if (q === '0') localStorage.removeItem('okulist_eye_debug')
    return import.meta.env.DEV || localStorage.getItem('okulist_eye_debug') === '1'
  } catch {
    return Boolean(import.meta.env.DEV)
  }
}

let sharedLandmarkerPromise: Promise<FaceLandmarker> | null = null
let warmFilesetPromise: Promise<WasmFileset> | null = null

type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>

// .bin: Cloudflare bu kengaytmani standart keshlaydi (.task esa har safar Sidneydan yuklanardi)
const MODEL_URL = '/models/face_landmarker.bin'

// WASM 14,6 MB (siqilganda ~4 MB). 15-dekabr o'lchovi (Toshkent tarmog'i): o'z serverimizdan
// (Sidney; Cloudflare .wasm ni keshlamaydi) 213 s da ham to'liq kelmadi, jsDelivr CDN dan 4–12 s.
// Shuning uchun avval CDN; u bloklangan yoki sekin bo'lsa — o'z serverimiz (zaxira).
const LOCAL_WASM_URL = '/mediapipe/wasm'
const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
/** CDN dan WASM shu vaqt ichida to'liq kelmasa, o'z serverimizga o'tamiz. */
const CDN_FETCH_TIMEOUT_MS = 40000
/** GPU ishga tushishi ba'zi Windows/iPad drayverlarida qotadi: shundan keyin CPU sinab ko'riladi.
 *  Bu vaqtga endi yuklab olish kirmaydi: fayllar oldindan keshga olinadi. Avval WASM 10 s da
 *  yuklanib ulgurmasa, "GPU ishlamadi" deb xuddi shu 14 MB qaytadan yuklanardi. */
const GPU_INIT_TIMEOUT_MS = 6000
/** GPU bir marta qotib qolgan kompyuterda keyingi safar to'g'ridan-to'g'ri CPU ishlatiladi (7 kun). */
const GPU_FAIL_KEY = 'okulist_face_gpu_failed_at'
const GPU_FAIL_TTL_MS = 7 * 24 * 3600 * 1000

function gpuRecentlyFailed(): boolean {
  try {
    const t = Number(localStorage.getItem(GPU_FAIL_KEY))
    return t > 0 && Date.now() - t < GPU_FAIL_TTL_MS
  } catch {
    return false
  }
}

function rememberGpuFailure(): void {
  try {
    localStorage.setItem(GPU_FAIL_KEY, String(Date.now()))
  } catch {
    /* maxfiy rejim: eslab qolinmaydi */
  }
}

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

/** Faylni to'liq yuklab brauzer keshiga qo'yadi (MediaPipe keyin uni keshdan oladi). */
async function fetchFully(url: string, timeoutMs?: number): Promise<void> {
  const ctrl = new AbortController()
  const id = timeoutMs ? window.setTimeout(() => ctrl.abort(), timeoutMs) : 0
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'same-origin' })
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
    await res.arrayBuffer()
  } finally {
    if (id) window.clearTimeout(id)
  }
}

/**
 * Kamera tahlili fayllarini (WASM + yuz modeli) oldindan yuklaydi — bir marta.
 * Test ekrani ochilishi bilan chaqirish mumkin: odam yo'riqnomani o'qiguncha fayllar tayyor bo'ladi.
 */
export function prefetchFaceAssets(): Promise<WasmFileset> {
  if (!warmFilesetPromise) {
    warmFilesetPromise = (async () => {
      const { FilesetResolver } = await import('@mediapipe/tasks-vision')
      // Model Cloudflare keshidan keladi; xato bo'lsa MediaPipe o'zi qayta so'raydi
      const model = fetchFully(MODEL_URL).catch(() => undefined)
      let fileset: WasmFileset
      try {
        fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL)
        await fetchFully(fileset.wasmBinaryPath, CDN_FETCH_TIMEOUT_MS)
      } catch (err) {
        console.warn('[faceEyeGuard] CDN dan WASM kelmadi, o\'z serverimizdan olinadi:', err)
        fileset = await FilesetResolver.forVisionTasks(LOCAL_WASM_URL)
        await fetchFully(fileset.wasmBinaryPath).catch(() => undefined)
      }
      await model
      return fileset
    })().catch((err) => {
      warmFilesetPromise = null
      throw err
    })
  }
  return warmFilesetPromise
}

export async function getSharedFaceLandmarker(): Promise<FaceLandmarker> {
  if (!sharedLandmarkerPromise) {
    const create = async (delegate: 'GPU' | 'CPU', vision: WasmFileset) => {
      const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        // Ko'z rasmi tahlili bosh burilishi/egilishini shu matritsadan oladi
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      })
    }
    sharedLandmarkerPromise = (async () => {
      const vision = await prefetchFaceAssets()
      if (!gpuRecentlyFailed()) {
        try {
          return await withTimeout(create('GPU', vision), GPU_INIT_TIMEOUT_MS, 'GPU')
        } catch (err) {
          rememberGpuFailure()
          console.warn('[faceEyeGuard] GPU ishga tushmadi, CPU sinab ko\'rilmoqda:', err)
        }
      }
      try {
        return await create('CPU', vision)
      } catch (err) {
        const other = vision.wasmBinaryPath.startsWith(MEDIAPIPE_WASM_URL) ? LOCAL_WASM_URL : MEDIAPIPE_WASM_URL
        console.warn('[faceEyeGuard] WASM ishlamadi, boshqa manba sinab ko\'rilmoqda:', other, err)
        const { FilesetResolver } = await import('@mediapipe/tasks-vision')
        return await create('CPU', await FilesetResolver.forVisionTasks(other))
      }
    })().catch((err) => {
      // Keyingi urinishda qaytadan yuklansin (aks holda xato abadiy keshda qoladi)
      sharedLandmarkerPromise = null
      throw err
    })
  }
  return sharedLandmarkerPromise
}

function dist2d(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function getBlendshapeScore(result: FaceLandmarkerResult, name: string): number {
  const cats = result.faceBlendshapes?.[0]?.categories
  if (!cats) return 0
  const hit = cats.find((c) => c.categoryName === name)
  return hit ? hit.score : 0
}

function sampleRegionStats(
  ctx: CanvasRenderingContext2D,
  cxNorm: number,
  cyNorm: number,
  w: number,
  h: number,
): { mean: number; std: number; contrast: number } {
  const boxSize = Math.max(12, Math.round(w * 0.08))
  const x0 = Math.max(0, Math.min(w - boxSize, Math.round(cxNorm * w - boxSize / 2)))
  const y0 = Math.max(0, Math.min(h - boxSize, Math.round(cyNorm * h - boxSize / 2)))
  const img = ctx.getImageData(x0, y0, boxSize, boxSize).data
  let sum = 0
  let sumSq = 0
  const count = img.length / 4
  const hist = new Uint32Array(256)
  for (let i = 0; i < img.length; i += 4) {
    const lum = 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2]
    sum += lum
    sumSq += lum * lum
    hist[Math.min(255, Math.round(lum))] += 1
  }
  if (count <= 0) return { mean: 0, std: 0, contrast: 0 }
  const mean = sum / count
  // Qorong'i nuqtalar kontrasti: ochiq ko'zda qorachiq/kiprik medianadan ancha qora,
  // kaftda esa hamma piksel bir xil teri rangida (yorug'lik qanday bo'lmasin).
  const pct = (q: number) => {
    const target = q * count
    let acc = 0
    for (let v = 0; v < 256; v++) {
      acc += hist[v]
      if (acc >= target) return v
    }
    return 255
  }
  const p10 = pct(0.1)
  const median = pct(0.5)
  const contrast = median > 0 ? (median - p10) / median : 0
  return { mean, std: Math.sqrt(Math.max(0, sumSq / count - mean * mean)), contrast }
}

function applyHysteresis(
  state: EyeGuardFilterState,
  rawStatus: EyeCoverGuardStatus,
  requiredStreak = 2,
): EyeCoverGuardStatus {
  if (state.stableStatus === 'initializing') {
    state.stableStatus = rawStatus
    state.candidateStatus = rawStatus
    state.candidateCount = 0
    return rawStatus
  }
  if (rawStatus === state.stableStatus) {
    state.candidateStatus = rawStatus
    state.candidateCount = 0
    return state.stableStatus
  }
  if (rawStatus === state.candidateStatus) {
    state.candidateCount += 1
  } else {
    state.candidateStatus = rawStatus
    state.candidateCount = 1
  }
  if (state.candidateCount >= requiredStreak) {
    state.stableStatus = rawStatus
    state.candidateCount = 0
  }
  return state.stableStatus
}

export interface EyeClosureSignals {
  leftBlink: number
  rightBlink: number
  leftEar: number
  rightEar: number
  leftStd: number
  rightStd: number
  /** Ko'z atrofining o'rtacha yorqinligi (0–255). Kaft soya tashlaydi yoki teri rangida tekis bo'ladi. */
  leftMean?: number
  rightMean?: number
  /** Qorong'i nuqtalar kontrasti (0–1): ochiq ko'zda yuqori, kaft ostida past */
  leftContrast?: number
  rightContrast?: number
}

/**
 * Qaysi ko'z yopiqligini faqat IKKI KO'ZNI SOLISHTIRIB aniqlaydi.
 *
 * Eski qoida mutlaq chegaralarga tayangan edi (blink ≥ 0.36 yoki EAR < 0.2 — bittasi yetardi).
 * 1,5 m masofada ko'z ~10 px bo'lib, EAR shovqinli; bir ko'z qisilganda ikkinchisining blink
 * qiymati ham ko'tariladi. Natijada noto'g'ri ko'z yopilsa ham "to'g'ri" deb qabul qilinardi.
 * Endi ko'z faqat ikkinchisidan aniq ko'proq yopiq bo'lsa (yoki kaft bilan to'silgan bo'lsa)
 * yopiq hisoblanadi.
 */
/**
 * Shaxsiy kalibrlash: odamning OCHIQ ko'zi qanday ko'rinishi (tadqiqot: personalized blink
 * threshold, online "open-eye" klasteri). Ko'zi tor odamda ochiq ko'z ham blink ~0.3, EAR ~0.18
 * bo'lishi mumkin — umumiy chegara uni "yarim yumuq" deb adashtiradi. Bazaviy qiymat ikkala ko'z
 * ochiq va bir xil turgan kadrlardan yig'iladi va keyingi ekranlarga (o'ng → chap ko'z) o'tadi.
 */
export interface OpenEyeBaseline {
  n: number
  leftBlink: number
  rightBlink: number
  leftEar: number
  rightEar: number
}

export const BASELINE_MIN_FRAMES = 8

export function createBaseline(): OpenEyeBaseline {
  return { n: 0, leftBlink: 0, rightBlink: 0, leftEar: 0, rightEar: 0 }
}

/** Kadr "ikkala ko'z ochiq" bo'lsa bazaga qo'shadi (dastlab o'rtacha, keyin sekin EMA). */
export function updateBaseline(b: OpenEyeBaseline, s: EyeClosureSignals): boolean {
  const bothOpen =
    s.leftBlink < 0.5 &&
    s.rightBlink < 0.5 &&
    Math.abs(s.leftBlink - s.rightBlink) < 0.12 &&
    Math.abs(s.leftEar - s.rightEar) < 0.05 &&
    s.leftEar > 0.08 &&
    s.rightEar > 0.08
  if (!bothOpen) return false
  // Dastlabki kadrlar teng og'irlikda, keyin 3% — sekin yangilanadi (yorug'lik o'zgarsa moslashadi)
  const a = b.n < 20 ? 1 / (b.n + 1) : 0.03
  b.leftBlink += (s.leftBlink - b.leftBlink) * a
  b.rightBlink += (s.rightBlink - b.rightBlink) * a
  b.leftEar += (s.leftEar - b.leftEar) * a
  b.rightEar += (s.rightEar - b.rightEar) * a
  b.n += 1
  return true
}

/** Sahifa davomida umumiy: o'ng ko'z testidan chap ko'z ekraniga o'tganda kalibrlash yo'qolmaydi */
export const sharedOpenEyeBaseline: OpenEyeBaseline = createBaseline()

/**
 * Bazaga nisbatan: blink — ochiq holatdan yopiqqa qancha yo'l bosilgan (0..1),
 * EAR — ochiq ko'zdagi qiymatga nisbatan, umumiy 0.28 shkalasiga keltiriladi.
 */
function normalizeToBaseline(s: EyeClosureSignals, b: OpenEyeBaseline): EyeClosureSignals {
  const nb = (v: number, base: number) => Math.max(0, Math.min(1, (v - base) / Math.max(0.2, 1 - base)))
  const ne = (v: number, base: number) => (base > 0.05 ? (v / base) * 0.28 : v)
  return {
    ...s,
    leftBlink: nb(s.leftBlink, b.leftBlink),
    rightBlink: nb(s.rightBlink, b.rightBlink),
    leftEar: ne(s.leftEar, b.leftEar),
    rightEar: ne(s.rightEar, b.rightEar),
  }
}

export function classifyEyeClosure(
  raw: EyeClosureSignals,
  baseline?: OpenEyeBaseline | null,
): { leftClosed: boolean; rightClosed: boolean } {
  // Bazaga keltirish faqat qovoq signallariga (blink/EAR) ta'sir qiladi; kaft belgisi (piksel) o'zgarmaydi
  const s = baseline && baseline.n >= BASELINE_MIN_FRAMES ? normalizeToBaseline(raw, baseline) : raw
  const blinkDiff = s.leftBlink - s.rightBlink // + : chap ko'proq yopiq
  const earDiff = s.rightEar - s.leftEar // + : chap ko'proq yopiq
  // Kaft bilan to'silgan ko'z: atrofi bir xil rangli (teksturasi past), ochiq ko'z — teksturali
  // Kaft — tekis (tekstura past) yoki soyali (qorong'iroq) bo'ladi. Ikkala belgi ham NISBIY:
  // yuzning bir tomoni derazadan yoritilgan bo'lsa ham, ikkinchi ko'z bilan solishtiriladi.
  const lm = s.leftMean ?? 0
  const rm = s.rightMean ?? 0
  const lc = s.leftContrast
  const rc = s.rightContrast
  const coveredBy = (
    std: number,
    otherStd: number,
    mean: number,
    otherMean: number,
    contrast: number | undefined,
    otherContrast: number | undefined,
  ) =>
    (otherStd > 10 && std < otherStd * 0.6) ||
    (otherMean > 40 && mean < otherMean * 0.72 && std < otherStd * 0.85) ||
    // Kaft yorug'da bo'lsa ham qorachiq/kiprik qorasi yo'qoladi
    (contrast !== undefined && otherContrast !== undefined && otherContrast > 0.25 && contrast < otherContrast * 0.55)
  const leftCovered = coveredBy(s.leftStd, s.rightStd, lm, rm, lc, rc)
  const rightCovered = coveredBy(s.rightStd, s.leftStd, rm, lm, rc, lc)
  // Kaft belgisi (piksel tahlili) faqat bitta tomonda bo'lsa — u ustun turadi. Sabab: ko'z
  // nuqtalari kaft ostida taxmin qilinadi va MediaPipe "ko'z yumildi" qiymatlari ishonchsiz
  // (ayniqsa yorug'lik bir tomondan tushganda); avval ular qarama-qarshi chiqsa ikkala ko'z
  // ham "ochiq" deb hisoblanib, test to'xtab qolardi.
  if (leftCovered !== rightCovered) return { leftClosed: leftCovered, rightClosed: rightCovered }
  if (leftCovered && rightCovered) return { leftClosed: false, rightClosed: false }
  const leftLid = (s.leftBlink >= 0.45 && blinkDiff >= 0.22) || (earDiff >= 0.07 && blinkDiff >= 0.1)
  const rightLid = (s.rightBlink >= 0.45 && blinkDiff <= -0.22) || (earDiff <= -0.07 && blinkDiff <= -0.1)
  if (leftLid && rightLid) return { leftClosed: false, rightClosed: false }
  return { leftClosed: leftLid, rightClosed: rightLid }
}

/**
 * Evaluates a single video frame with temporal EMA smoothing & hysteresis
 * to avoid flickering while accurately distinguishing Left vs Right eye cover.
 */
export function evaluateFaceFrame(
  landmarker: FaceLandmarker,
  /** Yuz atrofidan kesib, kattalashtirilgan kadr (useFaceEyeGuard tayyorlaydi) */
  source: HTMLCanvasElement,
  canvasCtx: CanvasRenderingContext2D,
  sampleW: number,
  sampleH: number,
  requiredCoveredEye: 'OD' | 'OS',
  filter: EyeGuardFilterState,
  /** Kesim o'lchami va kamera kadri kengligi (video pikselida) — masofani hisoblash uchun */
  geometry: { cropPx: number; frameWidthPx: number },
): EyeGuardReading {
  const frame = canvasCtx.getImageData(0, 0, sampleW, sampleH).data
  let lumTotal = 0
  for (let i = 0; i < frame.length; i += 16) {
    lumTotal += 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2]
  }
  const avgLum = lumTotal / (frame.length / 16)
  const brightnessOk = avgLum >= 36

  const result = landmarker.detectForVideo(source, performance.now())
  const landmarks = result.faceLandmarks?.[0]
  filter.faceBox = null
  if (landmarks && landmarks.length >= 468) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0
    for (const p of landmarks) {
      if (p.x < x0) x0 = p.x
      if (p.x > x1) x1 = p.x
      if (p.y < y0) y0 = p.y
      if (p.y > y1) y1 = p.y
    }
    filter.faceBox = { x0, y0, x1, y1 }
  }
  if (!landmarks || landmarks.length < 468) {
    const status = applyHysteresis(filter, 'no_face', 3)
    return {
      status,
      distanceCm: filter.distanceCm,
      brightnessOk,
      leftClosed: false,
      rightClosed: false,
      leftBlinkPct: Math.round(filter.emaLeftBlink * 100),
      rightBlinkPct: Math.round(filter.emaRightBlink * 100),
    }
  }

  // Subject's right eye (OD): outer 33, inner 133, top 159, bottom 145
  const rightEyeW = dist2d(landmarks[33], landmarks[133])
  const rightEyeH = dist2d(landmarks[159], landmarks[145])
  const rawRightEar = rightEyeW > 0 ? rightEyeH / rightEyeW : 0.28

  // Subject's left eye (OS): inner 362, outer 263, top 386, bottom 374
  const leftEyeW = dist2d(landmarks[362], landmarks[263])
  const leftEyeH = dist2d(landmarks[386], landmarks[374])
  const rawLeftEar = leftEyeW > 0 ? leftEyeH / leftEyeW : 0.28

  const rawBlinkLeft = getBlendshapeScore(result, 'eyeBlinkLeft')
  const rawBlinkRight = getBlendshapeScore(result, 'eyeBlinkRight')

  // Silliqlash: avval 0.45 edi — qo'l olinganini ~1 s kech sezardi. 0.6 tezroq, lekin titramaydi.
  const alpha = 0.6
  filter.emaLeftBlink = filter.emaLeftBlink * (1 - alpha) + rawBlinkLeft * alpha
  filter.emaRightBlink = filter.emaRightBlink * (1 - alpha) + rawBlinkRight * alpha
  filter.emaLeftEar = filter.emaLeftEar * (1 - alpha) + rawLeftEar * alpha
  filter.emaRightEar = filter.emaRightEar * (1 - alpha) + rawRightEar * alpha

  const leftCenter = {
    x: (landmarks[362].x + landmarks[263].x) / 2,
    y: (landmarks[386].y + landmarks[374].y) / 2,
  }
  const rightCenter = {
    x: (landmarks[33].x + landmarks[133].x) / 2,
    y: (landmarks[159].y + landmarks[145].y) / 2,
  }

  const leftStats = sampleRegionStats(canvasCtx, leftCenter.x, leftCenter.y, sampleW, sampleH)
  const rightStats = sampleRegionStats(canvasCtx, rightCenter.x, rightCenter.y, sampleW, sampleH)
  const leftStd = leftStats.std
  const rightStd = rightStats.std

  const noseBridge = landmarks[168]
  const eyeSpan = dist2d(leftCenter, rightCenter)
  // Kaft bilan yopilgan ko'z nuqtalari taxminiy — bosh burilgandek ko'rinadi.
  // Bir tomon aniq yopilgan bo'lsa, burilish tekshirilmaydi.
  const oneSideCovered = (() => {
    const pre = classifyEyeClosure({
      leftBlink: 0, rightBlink: 0, leftEar: 0.28, rightEar: 0.28,
      leftStd, rightStd, leftMean: leftStats.mean, rightMean: rightStats.mean,
      leftContrast: leftStats.contrast, rightContrast: rightStats.contrast,
    })
    return pre.leftClosed !== pre.rightClosed
  })()
  if (noseBridge && eyeSpan > 0.02 && !oneSideCovered) {
    const dLeft = Math.abs(leftCenter.x - noseBridge.x)
    const dRight = Math.abs(rightCenter.x - noseBridge.x)
    const yawAsym = Math.abs(dLeft - dRight) / eyeSpan
    if (yawAsym > 0.26) {
      const status = applyHysteresis(filter, 'turn_straight', 2)
      return {
        status,
        distanceCm: filter.distanceCm,
        brightnessOk,
        leftClosed: false,
        rightClosed: false,
        leftBlinkPct: Math.round(filter.emaLeftBlink * 100),
        rightBlinkPct: Math.round(filter.emaRightBlink * 100),
      }
    }
  }

  const leftBlink = filter.emaLeftBlink
  const rightBlink = filter.emaRightBlink
  const leftEar = filter.emaLeftEar
  const rightEar = filter.emaRightEar

  const signals: EyeClosureSignals = {
    leftBlink,
    rightBlink,
    leftEar,
    rightEar,
    leftStd,
    rightStd,
    leftMean: leftStats.mean,
    rightMean: rightStats.mean,
    leftContrast: leftStats.contrast,
    rightContrast: rightStats.contrast,
  }
  // Kalibrlash faqat kaft hech bir ko'zni yopmagan kadrlardan yig'iladi
  if (!oneSideCovered) updateBaseline(sharedOpenEyeBaseline, signals)
  const { leftClosed, rightClosed } = classifyEyeClosure(signals, sharedOpenEyeBaseline)

  // Distance estimation via IPD (~63 mm) and typical front-cam focal (~0.88 * frameWidth)
  const rawIpdNorm =
    leftClosed && !rightClosed && noseBridge
      ? Math.abs(rightCenter.x - noseBridge.x) * 2
      : rightClosed && !leftClosed && noseBridge
        ? Math.abs(leftCenter.x - noseBridge.x) * 2
        : eyeSpan

  const ipdPx = rawIpdNorm * geometry.cropPx
  const focalPx = 0.88 * geometry.frameWidthPx
  if (ipdPx > 8) {
    const rawCm = Math.max(25, Math.min(300, Math.round((6.3 * focalPx) / ipdPx)))
    filter.distanceCm =
      filter.distanceCm === null ? rawCm : Math.round(filter.distanceCm * 0.72 + rawCm * 0.28)
  }

  let rawStatus: EyeCoverGuardStatus = 'both_open'
  if (requiredCoveredEye === 'OS') {
    if (leftClosed && !rightClosed) rawStatus = 'ok'
    else if (rightClosed && !leftClosed) rawStatus = 'wrong_eye'
    else rawStatus = 'both_open'
  } else {
    if (rightClosed && !leftClosed) rawStatus = 'ok'
    else if (leftClosed && !rightClosed) rawStatus = 'wrong_eye'
    else rawStatus = 'both_open'
  }

  // Require 2 consecutive matching frames to leave 'ok', 2 to enter 'ok'
  const status = applyHysteresis(filter, rawStatus, 2)

  return {
    status,
    distanceCm: filter.distanceCm,
    brightnessOk,
    leftClosed,
    rightClosed,
    leftBlinkPct: Math.round(leftBlink * 100),
    rightBlinkPct: Math.round(rightBlink * 100),
    debug: signals,
    calibrated: sharedOpenEyeBaseline.n >= BASELINE_MIN_FRAMES,
  }
}
