import { describe, expect, it } from 'vitest'
import {
  DESKTOP_DISTANCE_MM,
  LOGMAR_ROWS,
  START_ROW_INDEX,
  advanceStaircase,
  calcOptotypeHeightPx,
  initialStaircase,
  type StaircaseState,
} from './optotype'
import { downsampleTo16k, encodeWav16k } from './wavCapture'

function run(answer: (row: number, phase: string) => boolean) {
  let st: StaircaseState = initialStaircase(START_ROW_INDEX)
  const shown: number[] = []
  for (let i = 0; i < 100; i++) {
    shown.push(st.rowIdx)
    const step = advanceStaircase(st, answer(st.rowIdx, st.phase))
    st = step.state
    if (step.finished) return { final: step.finalLogMar, shown }
  }
  throw new Error('tugamadi')
}

describe('sayt zinapoyasi (qurilma bilan bir xil)', () => {
  it("to'g'ri javobda har harfdan keyin kichrayadi", () => {
    const r = run(() => true)
    expect(r.shown.slice(0, LOGMAR_ROWS.length - START_ROW_INDEX)).toEqual(
      Array.from({ length: LOGMAR_ROWS.length - START_ROW_INDEX }, (_, i) => START_ROW_INDEX + i),
    )
    expect(r.final).toBe(0.0)
  })

  it("natija to'liq qatordan olinadi", () => {
    const sees = LOGMAR_ROWS.indexOf(0.3)
    expect(run((row) => row <= sees).final).toBe(0.3)
  })

  it("eng katta qatorni ham ko'rmasa — jadvaldan yomon (1.1)", () => {
    expect(run(() => false).final).toBe(1.1)
  })

  it('tasodifiy javoblarda ham doim tugaydi', () => {
    let seed = 11
    for (let k = 0; k < 400; k++) {
      expect(() => run(() => ((seed = (seed * 1103515245 + 12345) % 2147483648) & 1) === 1)).not.toThrow()
    }
  })
})

describe('60–70 sm masofa', () => {
  it("kompyuterda standart masofa 65 sm, 1 m emas", () => {
    expect(DESKTOP_DISTANCE_MM).toBe(650)
    // 65 sm da harf 1 m dagidan kichik bo'lishi kerak (aks holda natija yaxshi chiqib ketadi)
    expect(calcOptotypeHeightPx(0.3, 650, 3.78)).toBeLessThan(calcOptotypeHeightPx(0.3, 1000, 3.78))
  })
})

describe('WAV yozish (qurilmadagi usul)', () => {
  it("48 kHz ni 16 kHz ga tushiradi va to'g'ri WAV sarlavha yozadi", async () => {
    const input = new Float32Array(4800).map((_, i) => Math.sin(i / 10) * 0.5)
    const pcm = downsampleTo16k(input, 48000)
    expect(pcm.length).toBe(1600)
    const blob = encodeWav16k(pcm)
    expect(blob.type).toBe('audio/wav')
    const buf = new DataView(await blob.arrayBuffer())
    const tag = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => buf.getUint8(o + i)))
    expect(tag(0)).toBe('RIFF')
    expect(tag(8)).toBe('WAVE')
    expect(buf.getUint32(24, true)).toBe(16000)
    expect(buf.byteLength).toBe(44 + 1600 * 2)
  })
})
