/**
 * Ko'z rasmi tahlili (tashqi ko'rinish skriningi).
 *
 * Model: Google MediaPipe FaceLandmarker (478 nuqta, shu jumladan iris 468–477) —
 * saytda ko'z yopilishi nazorati uchun allaqachon yuklanadi. Tasdiqlangan, brauzerda
 * ishlaydigan "ko'z kasalligi" klassifikatori yo'q (ochiq modellar fundus yoki
 * tekshirilmagan Kaggle rasmlarida o'qitilgan), shuning uchun bu yerda faqat
 * O'LCHANADIGAN belgilar hisoblanadi:
 *
 *  - MRD1 / MRD2 (qovoq chetidan qorachiq markazigacha, mm) — ptoz va qovoq retraksiyasi.
 *    O'lchov birligi: odam irisi (limbus) diametri ~11.7 mm (populyatsiya o'rtachasi).
 *  - Hirschberg testi: ekran yorug'ligining shox pardadagi aksi (refleks) iris markaziga
 *    nisbatan, BURUN tomonga yo'naltirilgan o'qda (kappa burchagi ikkala ko'zda bir xil
 *    burunga siljitadi — kadr o'qida solishtirilsa, sog' ko'zda ham "farq" chiqardi).
 *    Koeffitsient ~22 prizma dioptriyasi/mm (smartfon, iris markazi asosida — EyeTurn).
 *    Refleks topilmasa — iris markazining ko'z yorig'i o'rtasiga nisbatan holati.
 *  - Ko'z oqi (sklera) qizarishi va sarg'ayishi — CIELAB a* va b*, ikki ko'z farqi.
 *  - Qorachiq xiraligi (leykokoriya / yetilgan katarakta belgisi) — qorachiq va iris yorqinligi.
 *
 * Natija TASHXIS EMAS: chegaralar adabiyotdagi normalarga asoslangan, lekin bemorlarda
 * klinik tasdiqlanmagan. Rasm qurilmadan chiqmaydi.
 */

export const IRIS_DIAMETER_MM = 11.7

export interface Pt {
  x: number
  y: number
}

export interface Pixels {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

export type Side = 'OD' | 'OS'
export type FindingLevel = 'ok' | 'borderline' | 'attention' | 'unknown'

// MediaPipe face mesh indekslari. OD — odamning o'ng ko'zi (kadrda chapda, oynalanmagan).
const EYE = {
  OD: {
    outer: 33,
    inner: 133,
    upper: [33, 246, 161, 160, 159, 158, 157, 173, 133],
    lower: [33, 7, 163, 144, 145, 153, 154, 155, 133],
  },
  OS: {
    outer: 263,
    inner: 362,
    upper: [263, 466, 388, 387, 386, 385, 384, 398, 362],
    lower: [263, 249, 390, 373, 374, 380, 381, 382, 362],
  },
} as const

const IRIS_A = { center: 468, ring: [469, 470, 471, 472] }
const IRIS_B = { center: 473, ring: [474, 475, 476, 477] }

export interface EyeGeometry {
  side: Side
  irisCenter: Pt
  irisRadiusPx: number
  mmPerPx: number
  outer: Pt
  inner: Pt
  upperLid: Pt[]
  lowerLid: Pt[]
  /** Qovoq chetidan qorachiq markazigacha (mm) */
  mrd1: number
  mrd2: number
  fissureHeightMm: number
  fissureWidthMm: number
  /** Iris markazining ko'z yorig'i o'rtasidan gorizontal siljishi, kadr o'qida (mm) — qarash yo'nalishi */
  irisOffsetXmm: number
  /** Xuddi shu siljish, burun tomoni musbat (mm). Yaqin nuqtaga qaraganda ikkala ko'z teng burunga buriladi */
  irisOffsetNasalMm: number
  /** Kadr x o'qidan burun o'qiga o'tkazish ishorasi (+1 yoki −1) */
  nasalSign: number
}

export interface EyeColorStats {
  scleraPixels: number
  scleraL: number
  scleraA: number
  scleraB: number
  pupilL: number
  irisL: number
  /** Shox pardadagi yorug'lik aksi (kadr pikselida) yoki null */
  reflex: Pt | null
  sharpness: number
}

export interface EyeMeasure extends EyeGeometry, EyeColorStats {}

export interface Finding {
  id: 'ptosis' | 'retraction' | 'alignment' | 'redness' | 'yellow' | 'pupil'
  level: FindingLevel
  /** Asosiy o'lchangan qiymat(lar) — UI matn bilan ko'rsatadi */
  values: Partial<Record<Side | 'diff' | 'deg', number>>
  /** alignment uchun: qaysi usul ishlatildi */
  method?: 'reflex' | 'iris'
  /**
   * Natijaning barqarorligi: bir necha kadrdan nechtasi shu xulosaga keldi.
   * high ≥80%, medium ≥60%, low — kadrlar bir-biriga zid (qayta olish kerak).
   */
  stability?: 'high' | 'medium' | 'low'
  /** Shu xulosaga kelgan kadrlar ulushi (0..1) */
  agreement?: number
}

/** Bosh holati (gradus): MediaPipe yuz transformatsiya matritsasidan. */
export interface HeadPose {
  yaw: number
  pitch: number
  roll: number
}

/** 4x4 transformatsiya matritsasi (ustun bo'yicha, MediaPipe) → burilish burchaklari. */
export function poseFromMatrix(data: ArrayLike<number>): HeadPose {
  const m = (r: number, c: number) => data[c * 4 + r]
  const deg = 180 / Math.PI
  const sy = Math.hypot(m(0, 0), m(1, 0))
  return {
    yaw: Math.atan2(-m(2, 0), sy) * deg,
    pitch: Math.atan2(m(2, 1), m(2, 2)) * deg,
    roll: Math.atan2(m(1, 0), m(0, 0)) * deg,
  }
}

export interface QualityIssue {
  id:
    | 'no_face'
    | 'too_far'
    | 'dark'
    | 'bright'
    | 'blurry'
    | 'tilted'
    | 'turned'
    | 'head_pitch'
    | 'eyes_closed'
    | 'not_looking'
}

export interface EyePhotoReport {
  eyes: Record<Side, EyeMeasure>
  findings: Finding[]
  quality: QualityIssue[]
  /** 0..100 — natijaga ishonch (rasm sifati asosida) */
  confidence: number
  pose?: HeadPose
  /** Tahlilda ishlatilgan kadrlar soni (pirpiratganlari tashlab yuborilgandan keyin) */
  framesUsed?: number
}

/** Hirschberg koeffitsienti: prizma dioptriyasi / mm (smartfon, iris markazi asosida) */
export const HIRSCHBERG_PD_PER_MM = 22

/** Bosh burilishi/egilishi chegarasi (gradus): undan katta bo'lsa qovoq va iris holati buziladi. */
export const MAX_YAW_DEG = 12
export const MAX_PITCH_DEG = 12
/** Iris radiusi kamida shuncha piksel: 11.7 mm / 28 px ≈ 0.2 mm/px aniqlik. */
export const MIN_IRIS_RADIUS_PX = 14

// ───────────────────────── geometriya ─────────────────────────

function toPx(p: Pt, w: number, h: number): Pt {
  return { x: p.x * w, y: p.y * h }
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Polilinyani x bo'yicha interpolatsiya qilib, shu x dagi y ni topadi. */
export function polylineYAt(line: Pt[], x: number): number {
  const pts = [...line].sort((a, b) => a.x - b.x)
  if (x <= pts[0].x) return pts[0].y
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (x <= b.x) {
      const t = b.x === a.x ? 0 : (x - a.x) / (b.x - a.x)
      return a.y + t * (b.y - a.y)
    }
  }
  return pts[pts.length - 1].y
}

function centroid(pts: Pt[]): Pt {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p.x
    y += p.y
  }
  return { x: x / pts.length, y: y / pts.length }
}

/**
 * Normallashtirilgan (0..1) landmark'lardan ikki ko'z geometriyasini hisoblaydi.
 * Iris guruhlari ko'zga yaqinligi bo'yicha biriktiriladi (indeks tartibiga tayanmaymiz).
 */
export function computeEyeGeometry(
  landmarks: Pt[],
  width: number,
  height: number,
): Record<Side, EyeGeometry> | null {
  if (landmarks.length < 478) return null
  const P = (i: number) => toPx(landmarks[i], width, height)

  const irisGroups = [IRIS_A, IRIS_B].map((g) => {
    const c = P(g.center)
    const ring = g.ring.map(P)
    const r = ring.reduce((s, p) => s + dist(p, c), 0) / ring.length
    return { c, r }
  })

  const out = {} as Record<Side, EyeGeometry>
  for (const side of ['OD', 'OS'] as Side[]) {
    const e = EYE[side]
    const outer = P(e.outer)
    const inner = P(e.inner)
    const upperLid = e.upper.map(P)
    const lowerLid = e.lower.map(P)
    const mid = centroid([...upperLid, ...lowerLid])
    const iris = irisGroups.reduce((best, g) => (dist(g.c, mid) < dist(best.c, mid) ? g : best))
    if (!(iris.r > 0)) return null
    const mmPerPx = IRIS_DIAMETER_MM / (2 * iris.r)

    // Bosh biroz qiyshiq bo'lsa ham to'g'ri o'lchash uchun ko'z o'qiga burib hisoblaymiz
    const ang = Math.atan2(inner.y - outer.y, inner.x - outer.x)
    const flip = Math.cos(ang) < 0 ? Math.PI : 0
    const rot = (p: Pt): Pt => {
      const a = -(ang + flip)
      const dx = p.x - outer.x
      const dy = p.y - outer.y
      return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }
    }
    const ic = rot(iris.c)
    const upY = polylineYAt(upperLid.map(rot), ic.x)
    const loY = polylineYAt(lowerLid.map(rot), ic.x)
    const mrd1 = (ic.y - upY) * mmPerPx
    const mrd2 = (loY - ic.y) * mmPerPx
    const widthPx = dist(outer, inner)
    const midX = (rot(outer).x + rot(inner).x) / 2

    out[side] = {
      side,
      irisCenter: iris.c,
      irisRadiusPx: iris.r,
      mmPerPx,
      outer,
      inner,
      upperLid,
      lowerLid,
      mrd1,
      mrd2,
      fissureHeightMm: mrd1 + mrd2,
      fissureWidthMm: widthPx * mmPerPx,
      // rot() ko'zni faqat tekislaydi (flip tufayli x doim kadrning o'ng tomoniga o'sadi) —
      // demak (ic.x - midX) kadr o'qidagi siljish. Burun o'qiga ishora bilan o'tkaziladi.
      irisOffsetXmm: (ic.x - midX) * mmPerPx,
      irisOffsetNasalMm: (ic.x - midX) * mmPerPx * (inner.x >= outer.x ? 1 : -1),
      nasalSign: inner.x >= outer.x ? 1 : -1,
    }
  }
  return out
}

// ───────────────────────── rang ─────────────────────────

/** sRGB (0..255) → CIELAB (D65). */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const R = lin(r)
  const G = lin(g)
  const B = lin(b)
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(X)
  const fy = f(Y)
  const fz = f(Z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

function insidePolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function median(values: number[]): number {
  if (!values.length) return NaN
  const s = [...values].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function percentile(values: number[], q: number): number {
  if (!values.length) return NaN
  const s = [...values].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]
}

/** Ko'z hududidagi rang va yorqinlik ko'rsatkichlari. */
export function measureEyeColor(px: Pixels, g: EyeGeometry): EyeColorStats {
  const poly = [...g.upperLid, ...[...g.lowerLid].reverse()]
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of poly) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  x0 = Math.max(0, Math.floor(x0))
  y0 = Math.max(0, Math.floor(y0))
  x1 = Math.min(px.width - 1, Math.ceil(x1))
  y1 = Math.min(px.height - 1, Math.ceil(y1))

  const { irisCenter: c, irisRadiusPx: r } = g
  const sclera: [number, number, number][] = []
  const pupilL: number[] = []
  const irisL: number[] = []
  const irisDisk: { x: number; y: number; L: number }[] = []
  const gray = (i: number) => 0.299 * px.data[i] + 0.587 * px.data[i + 1] + 0.114 * px.data[i + 2]

  let lapSum = 0
  let lapSq = 0
  let lapN = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = { x: x + 0.5, y: y + 0.5 }
      if (!insidePolygon(p, poly)) continue
      const i = (y * px.width + x) * 4
      const lab = rgbToLab(px.data[i], px.data[i + 1], px.data[i + 2])
      const d = dist(p, c) / r
      if (d > 1.12) sclera.push(lab)
      else if (d < 0.3) pupilL.push(lab[0])
      else if (d > 0.45 && d < 0.85) irisL.push(lab[0])
      if (d < 0.95) irisDisk.push({ x: p.x, y: p.y, L: lab[0] })
      if (x > 0 && y > 0 && x < px.width - 1 && y < px.height - 1) {
        const w = px.width * 4
        const lap = 4 * gray(i) - gray(i - 4) - gray(i + 4) - gray(i - w) - gray(i + w)
        lapSum += lap
        lapSq += lap * lap
        lapN++
      }
    }
  }

  // Sklera: kiprik/soya (qorong'i) va yaltirash (juda yorug') piksellarini chiqarib tashlaymiz
  const Ls = sclera.map((v) => v[0])
  const lo = percentile(Ls, 0.35)
  const hi = percentile(Ls, 0.97)
  const clean = sclera.filter((v) => v[0] >= lo && v[0] <= hi)

  // Refleks: iris diskidagi eng yorug' kichik dog'
  let reflex: Pt | null = null
  if (irisDisk.length > 20) {
    const maxL = Math.max(...irisDisk.map((p) => p.L))
    const thr = Math.max(80, maxL - 8)
    const spot = irisDisk.filter((p) => p.L >= thr)
    const areaFrac = spot.length / irisDisk.length
    if (spot.length >= 2 && areaFrac < 0.12) reflex = centroid(spot)
  }
  const noHighlight = (vals: number[]) => {
    const cut = percentile(vals, 0.85)
    return median(vals.filter((v) => v <= cut))
  }

  const lapMean = lapN ? lapSum / lapN : 0
  return {
    scleraPixels: clean.length,
    scleraL: median(clean.map((v) => v[0])),
    scleraA: median(clean.map((v) => v[1])),
    scleraB: median(clean.map((v) => v[2])),
    pupilL: noHighlight(pupilL),
    irisL: noHighlight(irisL),
    reflex,
    sharpness: lapN ? lapSq / lapN - lapMean * lapMean : 0,
  }
}

// ───────────────────────── xulosalar ─────────────────────────

const round1 = (v: number) => Math.round(v * 10) / 10

function worst(...levels: FindingLevel[]): FindingLevel {
  const order: FindingLevel[] = ['unknown', 'ok', 'borderline', 'attention']
  return levels.reduce((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a), 'unknown')
}

/**
 * Chegaralar (adabiyot):
 *  - MRD1 normasi ~4–5 mm; ≤2 mm — ptoz; ikki ko'z farqi ≥2 mm klinik ahamiyatli.
 *    MediaPipe aniqligini (~0.5 mm) hisobga olib chegaralar biroz kengroq olingan.
 *  - MRD1 > 6.5 mm — yuqori qovoq retraksiyasi (masalan, qalqonsimon bez oftalmopatiyasi).
 *  - Hirschberg: refleks farqi × 22 Δ/mm. ≥0.45 mm (~10Δ) — chegaraviy, ≥0.7 mm (~15Δ) — og'ish.
 *    Shaxsiy koeffitsient ±4.5Δ farq qiladi — shuning uchun natija "belgi", aniq burchak emas.
 */
export function buildFindings(eyes: Record<Side, EyeMeasure>): Finding[] {
  const { OD, OS } = eyes
  const findings: Finding[] = []

  const lidLevel = (mrd1: number): FindingLevel =>
    !Number.isFinite(mrd1) ? 'unknown' : mrd1 <= 2 ? 'attention' : mrd1 <= 2.7 ? 'borderline' : 'ok'
  const mrdDiff = Math.abs(OD.mrd1 - OS.mrd1)
  findings.push({
    id: 'ptosis',
    level: worst(
      lidLevel(OD.mrd1),
      lidLevel(OS.mrd1),
      mrdDiff >= 2 ? 'attention' : mrdDiff >= 1.3 ? 'borderline' : 'ok',
    ),
    values: { OD: round1(OD.mrd1), OS: round1(OS.mrd1), diff: round1(mrdDiff) },
  })

  const retr = (v: number): FindingLevel => (v > 7 ? 'attention' : v > 6.2 ? 'borderline' : 'ok')
  findings.push({
    id: 'retraction',
    level: worst(retr(OD.mrd1), retr(OS.mrd1)),
    values: { OD: round1(OD.mrd1), OS: round1(OS.mrd1) },
  })

  // Ko'zlar parallelligi
  if (OD.reflex && OS.reflex) {
    // Burun o'qi: x musbat = burun tomoni. Kappa va konvergensiya ikkala ko'zda bir xil — ayirmada yo'qoladi
    const off = (e: EyeMeasure) => ({
      x: (e.reflex!.x - e.irisCenter.x) * e.mmPerPx * e.nasalSign,
      y: (e.reflex!.y - e.irisCenter.y) * e.mmPerPx,
    })
    const a = off(OD)
    const b = off(OS)
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    findings.push({
      id: 'alignment',
      method: 'reflex',
      level: d >= 0.7 ? 'attention' : d >= 0.45 ? 'borderline' : 'ok',
      values: { diff: round1(d), deg: Math.round(d * HIRSCHBERG_PD_PER_MM) },
    })
  } else {
    // Refleks yo'q: iris holati, burun o'qida (yaqin nuqtaga qarash — konvergensiya — ikkala
    // ko'zni teng burunga buradi va ayirmada yo'qoladi). Yorig' assimetriyasi ta'sir qiladi — chegara kengroq
    const d = Math.abs(OD.irisOffsetNasalMm - OS.irisOffsetNasalMm)
    findings.push({
      id: 'alignment',
      method: 'iris',
      level: d >= 1.6 ? 'attention' : d >= 1.0 ? 'borderline' : 'ok',
      values: { diff: round1(d) },
    })
  }

  // Qizarish: mutlaq a* va ikki ko'z farqi (farq yorug'lik rangiga kam bog'liq)
  const enough = OD.scleraPixels >= 40 && OS.scleraPixels >= 40
  const redAbs = (a: number): FindingLevel => (a >= 15 ? 'attention' : a >= 10 ? 'borderline' : 'ok')
  const redDiff = Math.abs(OD.scleraA - OS.scleraA)
  findings.push({
    id: 'redness',
    level: enough
      ? worst(redAbs(OD.scleraA), redAbs(OS.scleraA), redDiff >= 6 ? 'attention' : redDiff >= 4 ? 'borderline' : 'ok')
      : 'unknown',
    values: { OD: round1(OD.scleraA), OS: round1(OS.scleraA), diff: round1(redDiff) },
  })

  // Sarg'ayish: iliq chiroq ham b* ni oshiradi — shuning uchun faqat "chegaraviy" darajada
  const yb = Math.max(OD.scleraB, OS.scleraB)
  findings.push({
    id: 'yellow',
    level: enough ? (yb >= 28 ? 'borderline' : 'ok') : 'unknown',
    values: { OD: round1(OD.scleraB), OS: round1(OS.scleraB) },
  })

  // Qorachiq: sog' ko'zda qorachiq irisdan qorong'iroq (yoki teng) bo'ladi
  const pupilLevel = (e: EyeMeasure): FindingLevel => {
    if (!Number.isFinite(e.pupilL) || !Number.isFinite(e.irisL)) return 'unknown'
    const d = e.pupilL - e.irisL
    if (e.pupilL >= 45 && d >= 10) return 'attention'
    if (e.pupilL >= 35 && d >= 4) return 'borderline'
    return 'ok'
  }
  const pDiff = Math.abs(OD.pupilL - OS.pupilL)
  findings.push({
    id: 'pupil',
    level: worst(pupilLevel(OD), pupilLevel(OS), pDiff >= 15 ? 'borderline' : 'ok'),
    values: { OD: round1(OD.pupilL - OD.irisL), OS: round1(OS.pupilL - OS.irisL), diff: round1(pDiff) },
  })

  return findings
}

export function assessQuality(eyes: Record<Side, EyeMeasure>, pose?: HeadPose): QualityIssue[] {
  const { OD, OS } = eyes
  const q: QualityIssue[] = []
  if (Math.min(OD.irisRadiusPx, OS.irisRadiusPx) < MIN_IRIS_RADIUS_PX) q.push({ id: 'too_far' })
  const L = Math.min(OD.scleraL, OS.scleraL)
  if (Number.isFinite(L) && L < 42) q.push({ id: 'dark' })
  if (Number.isFinite(L) && L > 96) q.push({ id: 'bright' })
  if (Math.min(OD.sharpness, OS.sharpness) < 25) q.push({ id: 'blurry' })
  const tilt =
    (Math.atan2(OS.irisCenter.y - OD.irisCenter.y, OS.irisCenter.x - OD.irisCenter.x) * 180) / Math.PI
  const tiltAbs = Math.min(Math.abs(tilt), Math.abs(180 - Math.abs(tilt)))
  if (tiltAbs > 8) q.push({ id: 'tilted' })
  const wr = OD.fissureWidthMm / OS.fissureWidthMm
  if (wr < 0.8 || wr > 1.25 || (pose && Math.abs(pose.yaw) > MAX_YAW_DEG)) q.push({ id: 'turned' })
  if (pose && Math.abs(pose.pitch) > MAX_PITCH_DEG) q.push({ id: 'head_pitch' })
  if (Math.min(OD.fissureHeightMm, OS.fissureHeightMm) < 5.5) q.push({ id: 'eyes_closed' })
  if (Math.abs((OD.irisOffsetXmm + OS.irisOffsetXmm) / 2) > 2.2) q.push({ id: 'not_looking' })
  return q
}

/** Bitta kadrni tahlil qiladi. */
export function analyzeFrame(px: Pixels, landmarks: Pt[], pose?: HeadPose): EyePhotoReport | null {
  const geo = computeEyeGeometry(landmarks, px.width, px.height)
  if (!geo) return null
  const eyes = {
    OD: { ...geo.OD, ...measureEyeColor(px, geo.OD) },
    OS: { ...geo.OS, ...measureEyeColor(px, geo.OS) },
  }
  const quality = assessQuality(eyes, pose)
  return {
    eyes,
    findings: buildFindings(eyes),
    quality,
    confidence: Math.max(10, 100 - quality.length * 22),
    pose,
    framesUsed: 1,
  }
}

/**
 * Bir necha kadr natijasini birlashtiradi: har bir son ko'rsatkich bo'yicha mediana —
 * bitta pirpiratish yoki xira kadr natijani buzmaydi. Rasm uchun eng tiniq kadr olinadi.
 */
export function combineFrames(reports: EyePhotoReport[]): { report: EyePhotoReport; bestIndex: number } | null {
  if (!reports.length) return null
  // 1) Pirpiratgan yoki ko'z yarim yumilgan kadrlar: yorig' balandligi eng kattasining 70% dan kam
  const fissure = (r: EyePhotoReport) => Math.min(r.eyes.OD.fissureHeightMm, r.eyes.OS.fissureHeightMm)
  const maxFissure = Math.max(...reports.map(fissure))
  let kept = reports.map((r, i) => ({ r, i })).filter(({ r }) => fissure(r) >= maxFissure * 0.7)
  // 2) Sifatsiz kadrlar (xira, bosh burilgan/egilgan) — yetarlicha yaxshisi qolsa tashlanadi
  const bad = new Set<QualityIssue['id']>(['blurry', 'turned', 'head_pitch', 'tilted'])
  const clean = kept.filter(({ r }) => !r.quality.some((q) => bad.has(q.id)))
  if (clean.length >= 2) kept = clean

  const sharp = (r: EyePhotoReport) => Math.min(r.eyes.OD.sharpness, r.eyes.OS.sharpness)
  let best = kept[0]
  for (const k of kept) if (sharp(k.r) > sharp(best.r)) best = k
  const base = best.r
  const numericKeys: (keyof EyeColorStats | 'mrd1' | 'mrd2' | 'fissureHeightMm' | 'irisOffsetXmm' | 'irisOffsetNasalMm')[] = [
    'mrd1',
    'mrd2',
    'fissureHeightMm',
    'irisOffsetXmm',
    'irisOffsetNasalMm',
    'scleraL',
    'scleraA',
    'scleraB',
    'pupilL',
    'irisL',
  ]
  const eyes = {} as Record<Side, EyeMeasure>
  for (const side of ['OD', 'OS'] as Side[]) {
    const merged: EyeMeasure = { ...base.eyes[side] }
    for (const k of numericKeys) {
      const vals = kept.map(({ r }) => r.eyes[side][k] as number).filter(Number.isFinite)
      ;(merged as unknown as Record<string, number>)[k] = median(vals)
    }
    eyes[side] = merged
  }
  // Refleks faqat ko'pchilik kadrda topilgan bo'lsa ishonchli
  const withReflex = kept.filter(({ r }) => r.eyes.OD.reflex && r.eyes.OS.reflex).length
  if (withReflex * 2 < kept.length) {
    eyes.OD = { ...eyes.OD, reflex: null }
    eyes.OS = { ...eyes.OS, reflex: null }
  }
  const poses = kept.map(({ r }) => r.pose).filter((p): p is HeadPose => Boolean(p))
  const pose = poses.length
    ? {
        yaw: median(poses.map((p) => p.yaw)),
        pitch: median(poses.map((p) => p.pitch)),
        roll: median(poses.map((p) => p.roll)),
      }
    : undefined
  const quality = assessQuality(eyes, pose)
  const findings = buildFindings(eyes).map((f) => withStability(f, kept.map(({ r }) => r)))
  return {
    bestIndex: best.i,
    report: {
      eyes,
      findings,
      quality,
      confidence: Math.max(10, 100 - quality.length * 22),
      pose,
      framesUsed: kept.length,
    },
  }
}

const abnormalLevel = (l: FindingLevel) => l === 'borderline' || l === 'attention'

/**
 * Har bir kadrning o'z xulosasi bilan solishtiradi. Kadrlar zid bo'lsa (masalan, 3 tasida
 * ptoz bor, 3 tasida yo'q) — natija "barqaror emas" deb belgilanadi, foydalanuvchiga
 * qayta olish taklif qilinadi. Bitta kadrli tahlil (yuklangan rasm) — "medium".
 */
export function withStability(f: Finding, frames: EyePhotoReport[]): Finding {
  if (frames.length < 3) return { ...f, stability: 'medium', agreement: 1 }
  const target = abnormalLevel(f.level)
  const votes = frames
    .map((r) => r.findings.find((x) => x.id === f.id)?.level)
    .filter((l): l is FindingLevel => Boolean(l) && l !== 'unknown')
  if (!votes.length) return { ...f, stability: 'low', agreement: 0 }
  const agreement = votes.filter((l) => abnormalLevel(l) === target).length / votes.length
  const stability = agreement >= 0.8 ? 'high' : agreement >= 0.6 ? 'medium' : 'low'
  return { ...f, stability, agreement: Math.round(agreement * 100) / 100 }
}

export function overallLevel(findings: Finding[]): FindingLevel {
  return worst(...findings.map((f) => f.level))
}
