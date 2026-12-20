import { handCropRegion, type PxRect, type SquareCrop } from './handLandmarker'

/**
 * Qo'l oynasi uchun silliq "kamera operatori".
 *
 * Muammo: kesim har kadrda yuz chegarasidan qayta hisoblanardi. Yuz chegarasi har kadrda
 * bir necha piksel titraydi, kesim esa yuzdan 5 baravar katta — natijada oyna doim
 * kattalashib-kichrayib turardi. Kaft ko'zni yopganda yuz bir lahza yo'qolsa, oyna
 * butun kadrga sakrab ketardi.
 *
 * Yechim (oddiy kamera operatori kabi):
 *  - O'lcham qulflanadi: faqat odam sezilarli yaqinlashsa/uzoqlashsa (>18%) asta o'zgaradi.
 *  - O'rin "o'lik zona" bilan: bosh bir oz qimirlasa — oyna joyida; ko'proq siljisa — yumshoq ergashadi.
 *  - Yuz yo'qolsa — oyna 1,5 s joyida turadi, keyin sekin butun kadrga qaytadi (sakramaydi).
 *  - Hamma harakat vaqtga bog'liq (dt), shuning uchun kadr tezligi o'zgarsa ham bir xil silliq.
 */

export interface FramingState {
  crop: SquareCrop | null
  /** Yuz oxirgi marta ko'rilgan vaqt (ms) */
  lastFaceAt: number | null
  lastT: number | null
  /** Hozir o'lcham o'zgarmoqda (gisterezis: boshlash chegarasi katta, to'xtash chegarasi kichik) */
  resizing: boolean
  /** Hozir oyna surilmoqda */
  moving: boolean
}

export const FRAMING = {
  /** O'lcham farqi shundan oshsa — o'lcham o'zgara boshlaydi */
  SIZE_START: 0.18,
  /** Farq shundan kichrayganda — o'lcham yana qulflanadi */
  SIZE_STOP: 0.03,
  /** Markaz siljishi (oyna o'lchamiga nisbatan) shundan oshsa — oyna ergasha boshlaydi */
  MOVE_START: 0.1,
  MOVE_STOP: 0.02,
  /** Silliqlik vaqt doimiylari (ms): kattaroq — sekinroq va yumshoqroq */
  TAU_SIZE_MS: 700,
  TAU_MOVE_MS: 450,
  /** Yuz yo'qolganda oyna shuncha vaqt joyida qoladi */
  LOST_HOLD_MS: 1500,
  /** Keyin butun kadrga shunday sekin qaytadi */
  TAU_LOST_MS: 1200,
  /** Juda uzun pauza (masalan, sahifa fonda edi) — bitta qadamni cheklash */
  MAX_DT_MS: 250,
} as const

export function initialFraming(): FramingState {
  return { crop: null, lastFaceAt: null, lastT: null, resizing: false, moving: false }
}

function fullFrame(vw: number, vh: number): SquareCrop {
  const full = Math.min(vw, vh)
  return { x: (vw - full) / 2, y: (vh - full) / 2, size: full }
}

function clampCrop(cx: number, cy: number, size: number, vw: number, vh: number): SquareCrop {
  const s = Math.max(1, Math.min(Math.min(vw, vh), size))
  return {
    size: s,
    x: Math.max(0, Math.min(vw - s, cx - s / 2)),
    y: Math.max(0, Math.min(vh - s, cy - s / 2)),
  }
}

const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau)

/**
 * Bitta qadam. `face` — yuzning video pikselidagi o'rni (yo'q bo'lsa null).
 * Natija har doim kadr ichida.
 */
export function stepFraming(
  prev: FramingState,
  face: PxRect | null,
  vw: number,
  vh: number,
  now: number,
): FramingState {
  const hasFace = Boolean(face && face.x1 > face.x0 && face.y1 > face.y0)
  const lastFaceAt = hasFace ? now : prev.lastFaceAt

  // Birinchi kadr: yuz bo'lsa — darhol to'g'ri joyga, bo'lmasa — butun kadr
  if (!prev.crop) {
    const crop = hasFace ? handCropRegion(face, vw, vh) : fullFrame(vw, vh)
    return { crop, lastFaceAt, lastT: now, resizing: false, moving: false }
  }

  const dt = Math.min(FRAMING.MAX_DT_MS, Math.max(0, prev.lastT === null ? 0 : now - prev.lastT))
  const cur = prev.crop
  const curCx = cur.x + cur.size / 2
  const curCy = cur.y + cur.size / 2

  let target: SquareCrop
  let tauSize: number = FRAMING.TAU_SIZE_MS
  let tauMove: number = FRAMING.TAU_MOVE_MS
  let resizing = prev.resizing
  let moving = prev.moving

  if (hasFace) {
    target = handCropRegion(face, vw, vh)
  } else if (lastFaceAt !== null && now - lastFaceAt < FRAMING.LOST_HOLD_MS) {
    // Yuz bir lahza yo'qoldi (kaft ko'zni yopdi, bosh burildi) — oyna joyida turadi
    return { ...prev, lastFaceAt, lastT: now, resizing: false, moving: false }
  } else {
    // Uzoq vaqt yuz yo'q — sekin butun kadrga (odamni qayta topish uchun)
    target = fullFrame(vw, vh)
    tauSize = FRAMING.TAU_LOST_MS
    tauMove = FRAMING.TAU_LOST_MS
    resizing = true
    moving = true
  }

  // O'lcham: gisterezis bilan qulflangan
  const sizeDiff = Math.abs(target.size / cur.size - 1)
  if (!resizing && sizeDiff > FRAMING.SIZE_START) resizing = true
  else if (resizing && sizeDiff < FRAMING.SIZE_STOP) resizing = false
  const size = resizing ? cur.size + (target.size - cur.size) * ease(dt, tauSize) : cur.size

  // O'rin: o'lik zona bilan
  const tCx = target.x + target.size / 2
  const tCy = target.y + target.size / 2
  const offset = Math.hypot(tCx - curCx, tCy - curCy) / cur.size
  if (!moving && offset > FRAMING.MOVE_START) moving = true
  else if (moving && offset < FRAMING.MOVE_STOP) moving = false
  const k = moving ? ease(dt, tauMove) : 0
  const cx = curCx + (tCx - curCx) * k
  const cy = curCy + (tCy - curCy) * k

  return { crop: clampCrop(cx, cy, size, vw, vh), lastFaceAt, lastT: now, resizing, moving }
}
