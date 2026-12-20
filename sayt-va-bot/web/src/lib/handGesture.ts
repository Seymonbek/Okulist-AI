import type { Direction as RingDirection } from '../types'

/**
 * Qo'l ishorasini aniqlash (Landolt halqasi testi, "Qo'l bilan ko'rsatish" usuli).
 *
 * MediaPipe Hand Landmarker har bir qo'l uchun 21 ta nuqta beradi (0..1, kadr bo'yicha):
 *   0 bilak; 1-4 bosh barmoq; 5-8 ko'rsatkich (5 asos, 6, 7, 8 uchi); 9-12 o'rta;
 *   13-16 nomsiz; 17-20 jimjiloq.
 *
 * Ishoralar:
 *   - ko'rsatkich barmoq cho'zilgan, qolganlari bukilgan → yo'nalish (tepa/past/chap/o'ng);
 *   - to'rt barmoq ham cho'zilgan (ochiq kaft) → «ko'rinmayapti».
 *
 * Ko'zgu: kamera kadri ko'zgulanmagan — bemor O'Z o'ngini ko'rsatsa, kadrda barmoq chapga qaraydi.
 * Bemor ekranga qarab turgani uchun uning o'ngi = ekrandagi halqaning o'ng tomoni.
 */

export interface HandPoint {
  x: number
  y: number
}

export type GestureLabel = RingDirection | 'open'

export type HandClassification =
  | { kind: 'point'; direction: RingDirection; angleDeg: number }
  | { kind: 'point_ambiguous'; angleDeg: number }
  | { kind: 'open' }
  | { kind: 'none' }

/** Yo'nalish o'qidan shuncha gradusgacha og'ish qabul qilinadi; diagonal atrofi — "o'lik zona". */
export const DIRECTION_TOLERANCE_DEG = 30

const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
} as const

function dist(a: HandPoint, b: HandPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Barmoq to'g'riligi: asosdan uchigacha to'g'ri masofa / bo'g'imlar bo'ylab uzunlik (1 = tik to'g'ri). */
export function fingerStraightness(lm: HandPoint[], finger: readonly number[]): number {
  const [a, b, c, d] = finger.map((i) => lm[i])
  const chain = dist(a, b) + dist(b, c) + dist(c, d)
  return chain > 0 ? dist(a, d) / chain : 0
}

/** Barmoq bukilgan: egri yoki uchi bilakka bo'g'imdan yaqinroq. */
function fingerCurled(lm: HandPoint[], finger: readonly number[]): boolean {
  const s = fingerStraightness(lm, finger)
  const tip = lm[finger[3]]
  const pip = lm[finger[1]]
  return s < 0.8 || dist(lm[0], tip) < dist(lm[0], pip)
}

function fingerExtended(lm: HandPoint[], finger: readonly number[]): boolean {
  return fingerStraightness(lm, finger) > 0.86 && dist(lm[0], lm[finger[3]]) > dist(lm[0], lm[finger[1]])
}

/** Kaft o'lchami (bilakdan o'rta barmoq asosigacha) — barmoq uzunligini solishtirish uchun. */
function palmSize(lm: HandPoint[]): number {
  return dist(lm[0], lm[9])
}

/**
 * Burchak (bemor nuqtai nazarida): 0° = o'ng, 90° = tepa, 180° = chap, -90° = past.
 * mirrored=false: kadr ko'zgulanmagan (iPad old kamerasining xom kadri).
 */
export function pointingAngleDeg(lm: HandPoint[], mirrored = false): number {
  const base = lm[5]
  const tip = lm[8]
  const dx = (tip.x - base.x) * (mirrored ? 1 : -1)
  const dy = -(tip.y - base.y)
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

export function angleToDirection(angleDeg: number, tol = DIRECTION_TOLERANCE_DEG): RingDirection | null {
  const a = ((angleDeg % 360) + 540) % 360 - 180 // -180..180
  if (Math.abs(a) <= tol) return 'right'
  if (Math.abs(a - 90) <= tol) return 'up'
  if (Math.abs(a + 90) <= tol) return 'down'
  if (180 - Math.abs(a) <= tol) return 'left'
  return null
}

export function classifyHand(lm: HandPoint[], mirrored = false): HandClassification {
  if (!lm || lm.length < 21) return { kind: 'none' }
  const palm = palmSize(lm)
  if (palm <= 0) return { kind: 'none' }

  const others = [FINGERS.middle, FINGERS.ring, FINGERS.pinky]
  const indexExt = fingerExtended(lm, FINGERS.index)
  const othersExt = others.filter((f) => fingerExtended(lm, f)).length
  const othersCurled = others.filter((f) => fingerCurled(lm, f)).length

  // Ochiq kaft: to'rt barmoq ham cho'zilgan
  if (indexExt && othersExt === 3) return { kind: 'open' }

  // Ko'rsatish: ko'rsatkich cho'zilgan, kamida ikki barmoq bukilgan.
  // Barmoq kameraga qarab turgan bo'lsa (qisqa ko'rinadi) — yo'nalish ishonchsiz, qabul qilinmaydi.
  const indexLen = dist(lm[5], lm[8])
  if (indexExt && othersCurled >= 2 && indexLen > palm * 0.45) {
    const angleDeg = pointingAngleDeg(lm, mirrored)
    const direction = angleToDirection(angleDeg)
    return direction ? { kind: 'point', direction, angleDeg } : { kind: 'point_ambiguous', angleDeg }
  }
  return { kind: 'none' }
}

/** Ochiq kaft yuzdan kamida shuncha (yuz o'lchamiga nisbatan) chetda bo'lishi kerak */
export const OPEN_PALM_FACE_MARGIN = 0.7

export interface FaceRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

function handCenter(lm: HandPoint[]): HandPoint {
  const ids = [0, 5, 9, 13, 17]
  return {
    x: ids.reduce((s, i) => s + lm[i].x, 0) / ids.length,
    y: ids.reduce((s, i) => s + lm[i].y, 0) / ids.length,
  }
}

/**
 * Qo'l yuz ustida yoki yonida (ko'zni yopib turgan qo'l): kaft markazi yuz to'rtburchagi
 * (`margin` qadar kengaytirilgan) ichida.
 */
export function isHandOnFace(lm: HandPoint[], face: FaceRect | null, margin = 0.1): boolean {
  if (!face) return false
  const c = handCenter(lm)
  const padX = (face.x1 - face.x0) * margin
  const padY = (face.y1 - face.y0) * margin
  return c.x >= face.x0 - padX && c.x <= face.x1 + padX && c.y >= face.y0 - padY && c.y <= face.y1 + padY
}

/**
 * Kadrdagi qo'llardan javob beradigan bittasini tanlaydi.
 * Yuzni (ko'zni) yopib turgan qo'l e'tiborsiz qoladi. Ikki qo'l ikki xil ishora qilsa — noaniq.
 */
export function pickGesture(
  hands: HandPoint[][],
  face: FaceRect | null,
  mirrored = false,
): { label: GestureLabel | null; classification: HandClassification; handIndex: number } {
  const found: Array<{ label: GestureLabel; c: HandClassification; i: number }> = []
  let ambiguous: { c: HandClassification; i: number } | null = null
  hands.forEach((lm, i) => {
    if (isHandOnFace(lm, face)) return
    const c = classifyHand(lm, mirrored)
    if (c.kind === 'point') found.push({ label: c.direction, c, i })
    // Ochiq kaft = «ko'rinmayapti» faqat yuzdan UZOQDA: ko'zni yopib turgan kaft ham ochiq kaft
    // bo'lib ko'rinadi va yuz chegarasidan biroz chiqib turishi mumkin — u javob emas.
    else if (c.kind === 'open' && !isHandOnFace(lm, face, OPEN_PALM_FACE_MARGIN)) found.push({ label: 'open', c, i })
    else if (c.kind === 'point_ambiguous' && !ambiguous) ambiguous = { c, i }
  })
  const labels = new Set(found.map((f) => f.label))
  if (labels.size === 1) return { label: found[0].label, classification: found[0].c, handIndex: found[0].i }
  if (labels.size > 1) return { label: null, classification: { kind: 'none' }, handIndex: -1 }
  const amb = ambiguous as { c: HandClassification; i: number } | null
  if (amb) return { label: null, classification: amb.c, handIndex: amb.i }
  return { label: null, classification: { kind: 'none' }, handIndex: -1 }
}

/**
 * Ushlab turish: ishora HOLD_MS davomida bir xil tursa — javob qabul qilinadi.
 * Javobdan keyin qo'l tushirilishi yoki ishora o'zgarishi shart (RELEASE_MS) — bitta ishora
 * ikki marta hisoblanmaydi. Qisqa uzilish (GAP_MS gacha, masalan bitta kadr tanilmasa) hisobni buzmaydi.
 */
export const HOLD_MS = 900
export const RELEASE_MS = 350
export const GAP_MS = 250

export interface DwellState {
  current: GestureLabel | null
  since: number
  lastSeen: number
  armed: boolean
  firedLabel: GestureLabel | null
  releaseSince: number | null
}

export function initialDwell(): DwellState {
  return { current: null, since: 0, lastSeen: 0, armed: true, firedLabel: null, releaseSince: null }
}

export interface DwellStep {
  state: DwellState
  /** 0..1 — ekrandagi to'lib boradigan halqa uchun */
  progress: number
  fired: GestureLabel | null
}

export function stepDwell(s: DwellState, label: GestureLabel | null, now: number): DwellStep {
  if (!s.armed) {
    // Javobdan keyin: o'sha ishoradan boshqa holat RELEASE_MS davom etsa — qayta tayyor
    if (label === s.firedLabel) {
      return { state: { ...s, releaseSince: null, lastSeen: now }, progress: 0, fired: null }
    }
    const releaseSince = s.releaseSince ?? now
    if (now - releaseSince >= RELEASE_MS) {
      const armed: DwellState = { ...initialDwell() }
      return stepDwell(armed, label, now)
    }
    return { state: { ...s, releaseSince }, progress: 0, fired: null }
  }

  if (label === null) {
    if (s.current !== null && now - s.lastSeen <= GAP_MS) {
      return { state: s, progress: Math.min(1, (s.lastSeen - s.since) / HOLD_MS), fired: null }
    }
    return { state: { ...s, current: null }, progress: 0, fired: null }
  }

  const sameAsBefore = label === s.current && now - s.lastSeen <= GAP_MS
  const since = sameAsBefore ? s.since : now
  const next: DwellState = { ...s, current: label, since, lastSeen: now }
  const progress = Math.min(1, (now - since) / HOLD_MS)
  if (progress >= 1) {
    return {
      state: { ...next, armed: false, firedLabel: label, releaseSince: null, current: null },
      progress: 1,
      fired: label,
    }
  }
  return { state: next, progress, fired: null }
}
