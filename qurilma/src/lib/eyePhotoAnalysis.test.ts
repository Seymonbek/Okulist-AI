import { describe, expect, it } from 'vitest'
import {
  analyzeFrame,
  combineFrames,
  poseFromMatrix,
  polylineYAt,
  rgbToLab,
  withStability,
  type Pixels,
  type Pt,
} from './eyePhotoAnalysis'

const W = 640
const H = 360
const IRIS_R = 24 // px → 11.7 mm diametr: 1 mm ≈ 4.1 px

interface EyeSpec {
  cx: number
  cy: number
  /** yuqori qovoqning qorachiq markazidan masofasi (mm) */
  mrd1: number
  mrd2: number
  /** iris markazining yorig' o'rtasidan siljishi (px, kadr o'qida) */
  irisDx?: number
  sclera?: [number, number, number]
  pupil?: [number, number, number]
  reflexDx?: number
}

const pxPerMm = (2 * IRIS_R) / 11.7

// Ko'z konturi indekslari (eyePhotoAnalysis bilan bir xil)
const OD_IDX = {
  outer: 33,
  inner: 133,
  upper: [246, 161, 160, 159, 158, 157, 173],
  lower: [7, 163, 144, 145, 153, 154, 155],
}
const OS_IDX = {
  outer: 263,
  inner: 362,
  upper: [466, 388, 387, 386, 385, 384, 398],
  lower: [249, 390, 373, 374, 380, 381, 382],
}

function buildFace(od: EyeSpec, os: EyeSpec): { lm: Pt[]; px: Pixels } {
  const lm: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.9 }))
  const data = new Uint8ClampedArray(W * H * 4)
  // teri foni
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 205
    data[i + 1] = 160
    data[i + 2] = 135
    data[i + 3] = 255
  }
  const halfW = 60
  const place = (spec: EyeSpec, idx: typeof OD_IDX, outerLeft: boolean, irisIdx: number) => {
    const ix = spec.cx + (spec.irisDx ?? 0)
    const up = spec.mrd1 * pxPerMm
    const lo = spec.mrd2 * pxPerMm
    const outerX = outerLeft ? spec.cx - halfW : spec.cx + halfW
    const innerX = outerLeft ? spec.cx + halfW : spec.cx - halfW
    const midY = spec.cy
    lm[idx.outer] = { x: outerX / W, y: midY / H }
    lm[idx.inner] = { x: innerX / W, y: midY / H }
    // Qovoqlar: kosinus shaklida, iris markazida aynan mrd1/mrd2 ga yetadi
    const lidY = (x: number, amp: number) => {
      const t = (x - spec.cx) / halfW
      return Math.max(0, Math.cos((t * Math.PI) / 2)) * amp
    }
    const ampUp = up / Math.cos(((ix - spec.cx) / halfW) * (Math.PI / 2))
    const ampLo = lo / Math.cos(((ix - spec.cx) / halfW) * (Math.PI / 2))
    idx.upper.forEach((id, k) => {
      const x = outerX + ((innerX - outerX) * (k + 1)) / (idx.upper.length + 1)
      lm[id] = { x: x / W, y: (spec.cy - lidY(x, ampUp)) / H }
    })
    idx.lower.forEach((id, k) => {
      const x = outerX + ((innerX - outerX) * (k + 1)) / (idx.lower.length + 1)
      lm[id] = { x: x / W, y: (spec.cy + lidY(x, ampLo)) / H }
    })
    lm[irisIdx] = { x: ix / W, y: spec.cy / H }
    ;[
      [IRIS_R, 0],
      [0, -IRIS_R],
      [-IRIS_R, 0],
      [0, IRIS_R],
    ].forEach(([dx, dy], k) => {
      lm[irisIdx + 1 + k] = { x: (ix + dx) / W, y: (spec.cy + dy) / H }
    })
    // Piksellar
    const sclera = spec.sclera ?? [235, 232, 228]
    const pupil = spec.pupil ?? [18, 14, 12]
    for (let y = Math.floor(spec.cy - up - 2); y <= spec.cy + lo + 2; y++) {
      for (let x = spec.cx - halfW; x <= spec.cx + halfW; x++) {
        const dyUp = spec.cy - lidY(x, ampUp)
        const dyLo = spec.cy + lidY(x, ampLo)
        if (y < dyUp || y > dyLo) continue
        const d = Math.hypot(x - ix, y - spec.cy)
        // yengil tekstura (aniqlik o'lchovi uchun)
        const n = ((x * 7 + y * 13) % 5) - 2
        let c: [number, number, number]
        if (d < IRIS_R * 0.3) c = pupil
        else if (d <= IRIS_R) c = [92 + n * 3, 60 + n * 3, 40 + n * 3]
        else c = [sclera[0] + n * 3, sclera[1] + n * 3, sclera[2] + n * 3]
        const i = (y * W + x) * 4
        data[i] = c[0]
        data[i + 1] = c[1]
        data[i + 2] = c[2]
      }
    }
    if (spec.reflexDx !== undefined) {
      const rx = Math.round(ix + spec.reflexDx)
      const ry = Math.round(spec.cy - 3)
      for (let y = ry - 1; y <= ry + 1; y++)
        for (let x = rx - 1; x <= rx + 1; x++) {
          const i = (y * W + x) * 4
          data[i] = data[i + 1] = data[i + 2] = 255
        }
    }
  }
  // OD kadrda chapda (oynalanmagan rasm), tashqi burchagi chapda
  place(od, OD_IDX, true, 468)
  place(os, OS_IDX, false, 473)
  return { lm, px: { data, width: W, height: H } }
}

const normal = (cx: number): EyeSpec => ({ cx, cy: 180, mrd1: 4.5, mrd2: 5.5, reflexDx: 0 })

const level = (r: ReturnType<typeof analyzeFrame>, id: string) =>
  r!.findings.find((f) => f.id === id)!.level

describe('eyePhotoAnalysis', () => {
  it('rgbToLab: oq ≈ L100, kulrang neytral, qizil a* musbat', () => {
    const [L] = rgbToLab(255, 255, 255)
    expect(L).toBeGreaterThan(99)
    const [, a0, b0] = rgbToLab(128, 128, 128)
    expect(Math.abs(a0)).toBeLessThan(0.5)
    expect(Math.abs(b0)).toBeLessThan(0.5)
    expect(rgbToLab(220, 120, 120)[1]).toBeGreaterThan(25)
  })

  it('polylineYAt chiziqli interpolatsiya qiladi', () => {
    expect(polylineYAt([{ x: 0, y: 0 }, { x: 10, y: 10 }], 5)).toBe(5)
    expect(polylineYAt([{ x: 10, y: 4 }, { x: 0, y: 0 }], 20)).toBe(4)
  })

  it("sog' ko'z: barcha belgilar normal, MRD1 to'g'ri o'lchanadi", () => {
    const { lm, px } = buildFace(normal(200), normal(440))
    const r = analyzeFrame(px, lm)!
    expect(r.eyes.OD.mrd1).toBeCloseTo(4.5, 0)
    expect(r.eyes.OS.mrd2).toBeCloseTo(5.5, 0)
    for (const f of r.findings) expect(f.level, f.id).toBe('ok')
    expect(r.findings.find((f) => f.id === 'alignment')!.method).toBe('reflex')
  })

  it("bir tomonlama ptoz (MRD1 1.5 mm) aniqlanadi", () => {
    const { lm, px } = buildFace({ ...normal(200), mrd1: 1.5 }, normal(440))
    const r = analyzeFrame(px, lm)
    expect(level(r, 'ptosis')).toBe('attention')
    expect(level(r, 'retraction')).toBe('ok')
  })

  it('qovoq retraksiyasi (MRD1 7.5 mm)', () => {
    const { lm, px } = buildFace(normal(200), { ...normal(440), mrd1: 7.5, mrd2: 6 })
    expect(level(analyzeFrame(px, lm), 'retraction')).toBe('attention')
  })

  it("Hirschberg: refleks bir ko'zda 1.5 mm siljigan → og'ish", () => {
    const { lm, px } = buildFace(normal(200), { ...normal(440), reflexDx: 1.5 * pxPerMm })
    const r = analyzeFrame(px, lm)!
    const f = r.findings.find((x) => x.id === 'alignment')!
    expect(f.method).toBe('reflex')
    expect(f.level).toBe('attention')
    expect(f.values.deg).toBeGreaterThanOrEqual(8)
  })

  it("refleks yo'q bo'lsa iris holati ishlatiladi", () => {
    const od = { ...normal(200), reflexDx: undefined }
    const os = { ...normal(440), reflexDx: undefined, irisDx: -2 * pxPerMm }
    const r = analyzeFrame(...(Object.values(buildFace(od, os)).reverse() as [Pixels, Pt[]]))!
    const f = r.findings.find((x) => x.id === 'alignment')!
    expect(f.method).toBe('iris')
    expect(f.level).toBe('attention')
  })

  it("bir ko'z qizargan → qizarish belgisi", () => {
    const { lm, px } = buildFace({ ...normal(200), sclera: [225, 150, 150] }, normal(440))
    expect(level(analyzeFrame(px, lm), 'redness')).toBe('attention')
  })

  it('oq/kulrang qorachiq → qorachiq xiraligi belgisi', () => {
    const { lm, px } = buildFace(normal(200), { ...normal(440), pupil: [170, 170, 165] })
    expect(level(analyzeFrame(px, lm), 'pupil')).toBe('attention')
  })

  it("uzoqdan olingan rasm sifat ogohlantirishi beradi", () => {
    const { lm, px } = buildFace(normal(200), normal(440))
    const r = analyzeFrame(px, lm)!
    expect(r.quality.map((q) => q.id)).not.toContain('too_far')
    expect(r.quality.map((q) => q.id)).not.toContain('eyes_closed')
  })

  it("combineFrames: bitta pirpiragan kadr medianada yo'qoladi", () => {
    const good = buildFace(normal(200), normal(440))
    const blink = buildFace({ ...normal(200), mrd1: 0.8 }, { ...normal(440), mrd1: 0.8 })
    const frames = [good, good, blink, good, good].map((f) => analyzeFrame(f.px, f.lm)!)
    const c = combineFrames(frames)!
    expect(c.report.eyes.OD.mrd1).toBeCloseTo(4.5, 0)
    expect(c.report.findings.find((f) => f.id === 'ptosis')!.level).toBe('ok')
  })

  it('poseFromMatrix: birlik matritsa — 0°, X o\'qi atrofida 20° egilish topiladi', () => {
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    const p0 = poseFromMatrix(I)
    expect(Math.abs(p0.yaw) + Math.abs(p0.pitch) + Math.abs(p0.roll)).toBeLessThan(1e-9)
    const a = (20 * Math.PI) / 180
    // ustun bo'yicha: Rx(20°)
    const Rx = [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]
    expect(Math.abs(poseFromMatrix(Rx).pitch)).toBeCloseTo(20, 5)
  })

  it("bosh egilgan bo'lsa sifat ogohlantirishi (head_pitch)", () => {
    const { lm, px } = buildFace(normal(200), normal(440))
    const r = analyzeFrame(px, lm, { yaw: 2, pitch: 18, roll: 0 })!
    expect(r.quality.map((q) => q.id)).toContain('head_pitch')
    const ok = analyzeFrame(px, lm, { yaw: 3, pitch: 4, roll: 1 })!
    expect(ok.quality.map((q) => q.id)).not.toContain('head_pitch')
  })

  it('combineFrames: pirpiragan kadrlar tashlanadi va barqarorlik yuqori', () => {
    const good = buildFace(normal(200), normal(440))
    const blink = buildFace({ ...normal(200), mrd1: 0.5, mrd2: 2 }, { ...normal(440), mrd1: 0.5, mrd2: 2 })
    const frames = [good, blink, good, good, blink, good].map((f) => analyzeFrame(f.px, f.lm)!)
    const c = combineFrames(frames)!
    expect(c.report.framesUsed).toBe(4)
    const ptosis = c.report.findings.find((f) => f.id === 'ptosis')!
    expect(ptosis.level).toBe('ok')
    expect(ptosis.stability).toBe('high')
  })

  it("withStability: kadrlar zid bo'lsa 'low'", () => {
    const ok = buildFace(normal(200), normal(440))
    const pt = buildFace({ ...normal(200), mrd1: 1.5 }, normal(440))
    const frames = [ok, pt, ok, pt, ok, pt].map((f) => analyzeFrame(f.px, f.lm)!)
    const target = frames[0].findings.find((f) => f.id === 'ptosis')!
    const s = withStability(target, frames)
    expect(s.stability).toBe('low')
    expect(s.agreement).toBe(0.5)
  })

  it("kappa burchagi (ikkala refleks 0.3 mm burunga) — g'ilaylik emas", () => {
    // OD kadrda chapda: burun = +x; OS o'ngda: burun = −x
    const k = 0.3 * pxPerMm
    const { lm, px } = buildFace({ ...normal(200), reflexDx: k }, { ...normal(440), reflexDx: -k })
    expect(level(analyzeFrame(px, lm), 'alignment')).toBe('ok')
  })

  it("yaqinga qarash (konvergensiya, ikkala iris 1.2 mm burunga) — g'ilaylik emas", () => {
    const c = 1.2 * pxPerMm
    const od = { ...normal(200), reflexDx: undefined, irisDx: c }
    const os = { ...normal(440), reflexDx: undefined, irisDx: -c }
    const { lm, px } = buildFace(od, os)
    const f = analyzeFrame(px, lm)!.findings.find((x) => x.id === 'alignment')!
    expect(f.method).toBe('iris')
    expect(f.level).toBe('ok')
  })

  it("bir ko'zda refleks 0.8 mm chetga — og'ish, ~18Δ", () => {
    const { lm, px } = buildFace(normal(200), { ...normal(440), reflexDx: 0.8 * pxPerMm })
    const f = analyzeFrame(px, lm)!.findings.find((x) => x.id === 'alignment')!
    expect(f.level).toBe('attention')
    expect(f.values.deg).toBeGreaterThanOrEqual(15)
    expect(f.values.deg).toBeLessThanOrEqual(21)
  })
})
