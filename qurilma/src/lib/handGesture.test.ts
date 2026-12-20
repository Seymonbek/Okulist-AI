import { describe, expect, it } from 'vitest'
import {
  GAP_MS,
  HOLD_MS,
  RELEASE_MS,
  angleToDirection,
  classifyHand,
  initialDwell,
  isHandOnFace,
  pickGesture,
  stepDwell,
  type DwellState,
  type GestureLabel,
  type HandPoint,
} from './handGesture'

/**
 * Sun'iy qo'l: bemor nuqtai nazarida `angleDeg` tomonga qaragan (0 = bemorning o'ngi, 90 = tepa).
 * Kadr ko'zgulanmagan: bemorning o'ngi kadrda chapda (x teskari), y pastga o'sadi.
 */
function makeHand(
  pose: 'point' | 'open' | 'fist',
  angleDeg: number,
  opts: { cx?: number; cy?: number; scale?: number } = {},
): HandPoint[] {
  const { cx = 0.5, cy = 0.6, scale = 0.25 } = opts
  const r = (angleDeg * Math.PI) / 180
  const u = { x: Math.cos(r), y: Math.sin(r) } // barmoq yo'nalishi (bemor tizimi)
  const v = { x: -u.y, y: u.x } // kaft kengligi
  const P = (a: number, b: number) => ({ x: a * u.x + b * v.x, y: a * u.y + b * v.y })
  const pts: Array<{ x: number; y: number }> = []
  pts[0] = P(0, 0)
  // bosh barmoq (har doim bir oz yon tomonda)
  pts[1] = P(0.1, 0.12); pts[2] = P(0.18, 0.2); pts[3] = P(0.24, 0.24); pts[4] = P(0.28, 0.27)
  const offsets = [0.12, 0.04, -0.04, -0.12]
  const extended = pose === 'open' ? [true, true, true, true] : pose === 'point' ? [true, false, false, false] : [false, false, false, false]
  offsets.forEach((off, f) => {
    const base = 5 + f * 4
    pts[base] = P(0.4, off)
    if (extended[f]) {
      pts[base + 1] = P(0.52, off); pts[base + 2] = P(0.6, off); pts[base + 3] = P(0.67, off)
    } else {
      pts[base + 1] = P(0.5, off); pts[base + 2] = P(0.48, off); pts[base + 3] = P(0.42, off * 0.8)
    }
  })
  // bemor tizimi → kadr: x teskari (ko'zgulanmagan), y pastga
  return pts.map((p) => ({ x: cx - p.x * scale, y: cy - p.y * scale }))
}

describe("qo'l ishorasi: yo'nalish", () => {
  it("to'rt asosiy yo'nalish (bemor nuqtai nazarida)", () => {
    expect(classifyHand(makeHand('point', 0))).toMatchObject({ kind: 'point', direction: 'right' })
    expect(classifyHand(makeHand('point', 90))).toMatchObject({ kind: 'point', direction: 'up' })
    expect(classifyHand(makeHand('point', 180))).toMatchObject({ kind: 'point', direction: 'left' })
    expect(classifyHand(makeHand('point', -90))).toMatchObject({ kind: 'point', direction: 'down' })
  })

  it("ko'zgu: bemor o'z o'ngini ko'rsatsa, kadrda barmoq chapga qaraydi", () => {
    const h = makeHand('point', 0)
    expect(h[8].x).toBeLessThan(h[5].x)
    expect(classifyHand(h)).toMatchObject({ direction: 'right' })
    // ko'zgulangan kadr berilsa, mirrored=true bilan bir xil natija
    const mirrored = h.map((p) => ({ x: 1 - p.x, y: p.y }))
    expect(classifyHand(mirrored, true)).toMatchObject({ direction: 'right' })
  })

  it("biroz qiyshiq ko'rsatish qabul qilinadi (±25°)", () => {
    expect(classifyHand(makeHand('point', 25))).toMatchObject({ direction: 'right' })
    expect(classifyHand(makeHand('point', 115))).toMatchObject({ direction: 'up' })
    expect(classifyHand(makeHand('point', -110))).toMatchObject({ direction: 'down' })
    expect(classifyHand(makeHand('point', 205))).toMatchObject({ direction: 'left' })
  })

  it("diagonal (o'lik zona) — javob emas", () => {
    expect(classifyHand(makeHand('point', 45)).kind).toBe('point_ambiguous')
    expect(classifyHand(makeHand('point', -135)).kind).toBe('point_ambiguous')
    expect(angleToDirection(44)).toBe(null)
    expect(angleToDirection(-46)).toBe(null)
  })

  it("o'lcham va kadrdagi joyiga bog'liq emas", () => {
    for (const scale of [0.08, 0.2, 0.4]) {
      for (const [cx, cy] of [[0.2, 0.3], [0.8, 0.7]]) {
        expect(classifyHand(makeHand('point', 90, { cx, cy, scale }))).toMatchObject({ direction: 'up' })
      }
    }
  })
})

describe("qo'l ishorasi: ochiq kaft va boshqalar", () => {
  it("ochiq kaft — «ko'rinmayapti»", () => {
    expect(classifyHand(makeHand('open', 90)).kind).toBe('open')
    expect(classifyHand(makeHand('open', 80)).kind).toBe('open')
  })

  it("musht yoki noto'liq qo'l — javob emas", () => {
    expect(classifyHand(makeHand('fist', 90)).kind).toBe('none')
    expect(classifyHand([]).kind).toBe('none')
    expect(classifyHand(makeHand('point', 90).slice(0, 10)).kind).toBe('none')
  })
})

describe("ikki qo'l: ko'zni yopgan qo'l e'tiborsiz", () => {
  const face = { x0: 0.35, y0: 0.1, x1: 0.65, y1: 0.45 }

  it("yuz ustidagi qo'l «yuzda» deb aniqlanadi", () => {
    expect(isHandOnFace(makeHand('open', 90, { cx: 0.5, cy: 0.35, scale: 0.2 }), face)).toBe(true)
    expect(isHandOnFace(makeHand('point', 0, { cx: 0.2, cy: 0.7, scale: 0.2 }), face)).toBe(false)
  })

  it("ko'zni yopgan ochiq kaft + ko'rsatayotgan qo'l → faqat ko'rsatilgan yo'nalish", () => {
    const covering = makeHand('open', 90, { cx: 0.5, cy: 0.35, scale: 0.2 })
    const pointing = makeHand('point', 180, { cx: 0.8, cy: 0.7, scale: 0.2 })
    expect(pickGesture([covering, pointing], face).label).toBe('left')
    expect(pickGesture([pointing, covering], face).label).toBe('left')
  })

  it("ko'zni yopgan kaft yuz chegarasidan biroz chiqib tursa ham «ko'rinmayapti» deb olinmaydi", () => {
    // kaft markazi yuz to'rtburchagidan tashqarida, lekin yonida (ko'zni yon tomondan yopgan)
    const covering = makeHand('open', 90, { cx: 0.29, cy: 0.36, scale: 0.2 })
    expect(isHandOnFace(covering, face)).toBe(false)
    expect(pickGesture([covering], face).label).toBe(null)
    // ko'rsatkich barmoq esa yuz yonida ham qabul qilinadi
    const pointing = makeHand('point', 0, { cx: 0.3, cy: 0.45, scale: 0.2 })
    expect(isHandOnFace(pointing, face)).toBe(false)
    expect(pickGesture([covering, pointing], face).label).toBe('right')
  })

  it("yuzdan uzoqda (oldinga cho'zilgan) ochiq kaft — «ko'rinmayapti»", () => {
    const far = makeHand('open', 90, { cx: 0.85, cy: 0.95, scale: 0.2 })
    expect(pickGesture([far], face).label).toBe('open')
  })

  it("yuz noma'lum bo'lsa va ikki qo'l ikki xil ishora qilsa — noaniq", () => {
    const a = makeHand('point', 0, { cx: 0.2 })
    const b = makeHand('point', 90, { cx: 0.8 })
    expect(pickGesture([a, b], null).label).toBe(null)
  })

  it("qo'l yo'q — javob yo'q", () => {
    expect(pickGesture([], face).label).toBe(null)
  })
})

function feed(seq: Array<[GestureLabel | null, number]>, s0: DwellState = initialDwell()) {
  let s = s0
  const fired: Array<[GestureLabel, number]> = []
  let lastProgress = 0
  for (const [label, t] of seq) {
    const r = stepDwell(s, label, t)
    s = r.state
    lastProgress = r.progress
    if (r.fired) fired.push([r.fired, t])
  }
  return { fired, state: s, lastProgress }
}
const frames = (label: GestureLabel | null, from: number, to: number, step = 100) => {
  const out: Array<[GestureLabel | null, number]> = []
  for (let t = from; t <= to; t += step) out.push([label, t])
  return out
}

describe('ushlab turish (tasodifiy harakat javob bo\'lmasin)', () => {
  it(`ishora ${HOLD_MS} ms ushlab turilsa — bitta javob`, () => {
    const r = feed(frames('up', 0, 1500))
    expect(r.fired).toEqual([['up', HOLD_MS]])
  })

  it("qisqa ishora (yarim soniya) — javob emas", () => {
    expect(feed([...frames('left', 0, 500), ...frames(null, 600, 1500)]).fired).toEqual([])
  })

  it("ishora o'zgarsa — hisob boshidan", () => {
    const r = feed([...frames('up', 0, 600), ...frames('right', 700, 1700)])
    expect(r.fired).toEqual([['right', 700 + HOLD_MS]])
  })

  it(`bitta kadr tushib qolsa (≤${GAP_MS} ms) hisob buzilmaydi`, () => {
    const seq = [...frames('down', 0, 400), [null, 500] as [null, number], ...frames('down', 600, 1200)]
    expect(feed(seq).fired).toEqual([['down', HOLD_MS]])
  })

  it('javobdan keyin qo\'l tushirilmasa — ikkinchi marta hisoblanmaydi', () => {
    expect(feed(frames('up', 0, 5000)).fired.length).toBe(1)
  })

  it(`qo'l tushirilib (${RELEASE_MS} ms), keyin yana ko'rsatilsa — yangi javob`, () => {
    const seq = [...frames('up', 0, 1000), ...frames(null, 1100, 1600), ...frames('up', 1700, 2800)]
    const r = feed(seq)
    expect(r.fired.map((f) => f[0])).toEqual(['up', 'up'])
  })

  it("javobdan keyin darhol boshqa ishoraga o'tish ham qayta tayyorlaydi", () => {
    const seq = [...frames('up', 0, 1000), ...frames('open', 1100, 2600)]
    const r = feed(seq)
    expect(r.fired.map((f) => f[0])).toEqual(['up', 'open'])
  })

  it("to'lib borish (progress) 0 dan 1 gacha o'sadi", () => {
    expect(feed(frames('right', 0, 450, 50)).lastProgress).toBeCloseTo(0.5, 2)
  })
})

import { handCropRegion } from './handLandmarker'

describe("qo'l qidiriladigan hudud (kadrdan kesish)", () => {
  it('yuz topilmasa — kadr markazidagi kvadrat', () => {
    expect(handCropRegion(null, 1280, 720)).toEqual({ x: 280, y: 0, size: 720 })
  })

  it("1,5 m dagi kichik yuz: hudud yuzdan ~5 baravar katta, yuzni va yelka balandligini qamraydi", () => {
    const face = { x0: 600, y0: 200, x1: 680, y1: 300 } // yuz ~80 px
    const c = handCropRegion(face, 1280, 720)
    expect(c.size).toBe(400)
    expect(c.x).toBeLessThanOrEqual(600)
    expect(c.x + c.size).toBeGreaterThanOrEqual(680)
    expect(c.y).toBeLessThanOrEqual(200)
    expect(c.y + c.size).toBeGreaterThan(300 + 80) // yelka/ko'krak balandligi ham ichida
  })

  it('juda kichik yuzda ham hudud 320 px dan kichik bo\'lmaydi, kadrdan chiqmaydi', () => {
    for (const face of [
      { x0: 5, y0: 5, x1: 25, y1: 30 },
      { x0: 1250, y0: 690, x1: 1275, y1: 715 },
      { x0: 600, y0: 300, x1: 630, y1: 340 },
    ]) {
      const c = handCropRegion(face, 1280, 720)
      expect(c.size).toBeGreaterThanOrEqual(320)
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.x + c.size).toBeLessThanOrEqual(1280)
      expect(c.y + c.size).toBeLessThanOrEqual(720)
    }
  })
})
