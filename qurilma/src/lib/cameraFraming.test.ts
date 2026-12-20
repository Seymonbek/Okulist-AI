import { describe, expect, it } from 'vitest'
import { FRAMING, initialFraming, stepFraming, type FramingState } from './cameraFraming'
import { handCropRegion, type PxRect } from './handLandmarker'
import { nextCropRegion } from './faceEyeGuard'

const VW = 1280
const VH = 720
const DT = 33 // ~30 kadr/s

/** Oddiy takrorlanadigan "tasodif" (testlar har safar bir xil bo'lsin) */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

/** 1,5 m dagi yuz: ~55 px kenglik (iPad old kamerasi, 1280×720) */
function faceAt(cx: number, cy: number, w = 55): PxRect {
  return { x0: cx - w / 2, y0: cy - w * 0.65, x1: cx + w / 2, y1: cy + w * 0.65 }
}

function run(
  frames: number,
  faceFn: (i: number) => PxRect | null,
  start: FramingState = initialFraming(),
  t0 = 0,
) {
  let st = start
  const crops = []
  for (let i = 0; i < frames; i++) {
    st = stepFraming(st, faceFn(i), VW, VH, t0 + i * DT)
    crops.push(st.crop!)
  }
  return { st, crops, tEnd: t0 + frames * DT }
}

function maxStep(crops: { x: number; y: number; size: number }[]) {
  let pos = 0
  let size = 0
  for (let i = 1; i < crops.length; i++) {
    pos = Math.max(pos, Math.hypot(crops[i].x - crops[i - 1].x, crops[i].y - crops[i - 1].y))
    size = Math.max(size, Math.abs(crops[i].size - crops[i - 1].size))
  }
  return { pos, size }
}

describe("qo'l oynasi: silliq kadrlash", () => {
  it('birinchi kadrda yuz bo\'lsa — darhol to\'g\'ri joyga (kutmasdan)', () => {
    const face = faceAt(640, 300)
    const st = stepFraming(initialFraming(), face, VW, VH, 0)
    expect(st.crop).toEqual(handCropRegion(face, VW, VH))
  })

  it("yuz chegarasi titrasa (±4 px) — oyna QIMIRLAMAYDI (o'ynamaydi)", () => {
    const r = rng(7)
    const jitter = () => (r() - 0.5) * 8
    const { crops } = run(300, () => {
      const f = faceAt(640, 300, 55 + jitter())
      return { x0: f.x0 + jitter(), y0: f.y0 + jitter(), x1: f.x1 + jitter(), y1: f.y1 + jitter() }
    })
    const settled = crops.slice(10)
    const sizes = settled.map((c) => c.size)
    const xs = settled.map((c) => c.x)
    expect(Math.max(...sizes) - Math.min(...sizes)).toBe(0)
    expect(Math.max(...xs) - Math.min(...xs)).toBe(0)
  })

  it("eski usul bilan solishtirish: eski kesim xuddi shu titrashda o'nlab piksel sakrardi", () => {
    const r = rng(7)
    const jitter = () => (r() - 0.5) * 8
    const old = Array.from({ length: 300 }, () => {
      const f = faceAt(640, 300, 55 + jitter())
      return handCropRegion({ x0: f.x0 + jitter(), y0: f.y0 + jitter(), x1: f.x1 + jitter(), y1: f.y1 + jitter() }, VW, VH)
    })
    // yuz 55 px → kesim 320 (minimal) bo'lgani uchun o'lcham emas, o'rin titraydi; kattaroq yuzda o'lcham ham
    expect(maxStep(old).pos).toBeGreaterThan(3)
  })

  it("kaft ko'zni yopib yuz 1 soniya yo'qolsa — oyna joyida turadi, butun kadrga sakramaydi", () => {
    const face = faceAt(640, 300)
    const a = run(30, () => face)
    const before = a.st.crop!
    const b = run(30, () => null, a.st, a.tEnd) // ~1 s yuz yo'q
    for (const c of b.crops) expect(c).toEqual(before)
    // yuz qaytdi — hech qanday sakrash yo'q
    const c = run(30, () => face, b.st, b.tEnd)
    expect(maxStep([before, ...c.crops]).pos).toBe(0)
    expect(maxStep([before, ...c.crops]).size).toBe(0)
  })

  it('odam uzoq vaqt ketsa — oyna sekin (sakramasdan) butun kadrga qaytadi', () => {
    const a = run(30, () => faceAt(640, 300))
    const b = run(150, () => null, a.st, a.tEnd) // ~5 s
    const last = b.crops[b.crops.length - 1]
    expect(last.size).toBeGreaterThan(690) // deyarli butun kadr (720): 1,5 s kutish + ~3,5 s sekin qaytish
    const steps = maxStep([a.st.crop!, ...b.crops])
    expect(steps.size).toBeLessThan(15) // bir kadrda 15 px dan kam o'zgaradi
    expect(steps.pos).toBeLessThan(15)
  })

  it('odam yon tomonga 80 px siljisa — oyna yumshoq ergashadi va yetib boradi', () => {
    const a = run(30, () => faceAt(640, 300))
    const b = run(60, () => faceAt(720, 300), a.st, a.tEnd) // 2 s
    const target = handCropRegion(faceAt(720, 300), VW, VH)
    const last = b.crops[b.crops.length - 1]
    expect(Math.abs(last.x - target.x)).toBeLessThan(target.size * FRAMING.MOVE_STOP + 1)
    expect(maxStep([a.st.crop!, ...b.crops]).pos).toBeLessThan(10) // sakrash yo'q
  })

  it("bosh 20 px qimirlasa (o'lik zona) — oyna umuman siljimaydi", () => {
    const a = run(30, () => faceAt(640, 300))
    const b = run(60, (i) => faceAt(640 + (i % 20 < 10 ? 20 : -20), 300), a.st, a.tEnd)
    for (const c of b.crops) expect(c).toEqual(a.st.crop)
  })

  it("odam 1,5 m dan 0,9 m ga yaqinlashsa (yuz 55→92 px) — o'lcham silliq kattalashadi", () => {
    const a = run(30, () => faceAt(640, 300, 55))
    const b = run(90, () => faceAt(640, 300, 92), a.st, a.tEnd) // 3 s
    const target = handCropRegion(faceAt(640, 300, 92), VW, VH)
    const last = b.crops[b.crops.length - 1]
    expect(Math.abs(last.size / target.size - 1)).toBeLessThan(FRAMING.SIZE_START)
    expect(maxStep([a.st.crop!, ...b.crops]).size).toBeLessThan(15)
  })

  it('kadr tezligi o\'zgarsa ham natija bir xil silliq, kesim doim kadr ichida', () => {
    let st = initialFraming()
    const r = rng(3)
    let t = 0
    for (let i = 0; i < 400; i++) {
      t += 10 + r() * 200 // 10–210 ms orasida tartibsiz
      const face = r() < 0.15 ? null : faceAt(100 + r() * 1080, 80 + r() * 560, 30 + r() * 120)
      st = stepFraming(st, face, VW, VH, t)
      const c = st.crop!
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.x + c.size).toBeLessThanOrEqual(VW + 1e-6)
      expect(c.y + c.size).toBeLessThanOrEqual(VH + 1e-6)
      expect(c.size).toBeGreaterThan(0)
    }
  })
})

describe("ko'z kesimi: yuz bir lahza yo'qolganda", () => {
  it('yaqinda yuz ko\'rilgan bo\'lsa — kesim joyida qoladi', () => {
    const prev = { x: 500, y: 100, size: 180 }
    expect(nextCropRegion(prev, null, VW, VH, 1, true)).toEqual(prev)
    expect(nextCropRegion(prev, null, VW, VH, 4, true)).toEqual(prev)
  })

  it("kutish tugagach — odatdagi qidiruv (eski xatti-harakat o'zgarmagan)", () => {
    const prev = { x: 500, y: 100, size: 180 }
    expect(nextCropRegion(prev, null, VW, VH, 1, false)).toEqual(nextCropRegion(null, null, VW, VH, 1))
    expect(nextCropRegion(prev, null, VW, VH, 1)).toEqual(nextCropRegion(null, null, VW, VH, 1))
  })
})
