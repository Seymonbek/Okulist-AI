import type { Direction, OptotypeLetter } from '../types'

interface OptotypeSvgProps {
  letter: OptotypeLetter | 'E'
  direction?: Direction
  sizePx: number
  inverted?: boolean
}

const ROTATION_DEG: Record<Direction, number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
}

/**
 * Custom-drawn geometric Sloan-style 5x5 grid SVG optotypes (Spec 4.1, 4.2 & 0.5).
 * Every letter uses exact 1-unit stroke width on a 5x5 grid so logMAR optical sizing holds.
 */
const LETTER_PATHS: Record<OptotypeLetter | 'E', string> = {
  E: 'M0 0 H5 V1 H1 V2 H5 V3 H1 V4 H5 V5 H0 Z',
  A: 'M0 5 V1 L1 0 H4 L5 1 V5 H4 V3 H1 V5 Z M1 2 H4 V1 H1 Z',
  O: 'M1 0 H4 L5 1 V4 L4 5 H1 L0 4 V1 Z M1 1 V4 H4 V1 Z',
  U: 'M0 0 H1 V4 H4 V0 H5 V4 L4 5 H1 L0 4 Z',
  K: 'M0 0 H1 V2 L4 0 H5 V0.8 L2.2 2.5 L5 4.2 V5 H4 L1 3 V5 H0 Z',
  L: 'M0 0 H1 V4 H5 V5 H0 Z',
  T: 'M0 0 H5 V1 H3 V5 H2 V1 H0 Z',
  Z: 'M0 0 H5 V1 L1.4 4 H5 V5 H0 V4 L3.6 1 H0 Z',
  R: 'M0 0 H4 L5 1 V2 L4 3 H2.6 L5 5 H3.6 L1.4 3 H1 V5 H0 Z M1 1 V2 H4 V1 Z',
  N: 'M0 0 H1 L4 3.4 V0 H5 V5 H4 L1 1.6 V5 H0 Z',
  D: 'M0 0 H3.8 L5 1.2 V3.8 L3.8 5 H0 Z M1 1 V4 H3.6 L4 3.5 V1.5 L3.6 1 Z',
  Ш: 'M0 0 H1 V4 H2 V0 H3 V4 H4 V0 H5 V5 H0 Z',
  Б: 'M0 0 H5 V1 H1 V2 H4 L5 3 V4 L4 5 H0 Z M1 3 V4 H4 V3 Z',
  М: 'M0 5 V0 H1.1 L2.5 2.4 L3.9 0 H5 V5 H4 V1.7 L2.5 4.2 L1 1.7 V5 Z',
  Н: 'M0 0 H1 V2 H4 V0 H5 V5 H4 V3 H1 V5 H0 Z',
  К: 'M0 0 H1 V2 L4 0 H5 V0.8 L2.2 2.5 L5 4.2 V5 H4 L1 3 V5 H0 Z',
  Ы: 'M0 0 H1 V2 H2.6 L3.4 2.7 V4.3 L2.6 5 H0 Z M1 3 V4 H2.4 V3 Z M4 0 H5 V5 H4 Z',
}

export function OptotypeSvg({
  letter,
  direction = 'right',
  sizePx,
  inverted = false,
}: OptotypeSvgProps) {
  const fill = inverted ? '#FFFFFF' : '#000000'
  const clampedSize = Math.max(4, sizePx)
  const rotation = letter === 'E' ? ROTATION_DEG[direction] : 0

  return (
    <svg
      width={clampedSize}
      height={clampedSize}
      viewBox="0 0 5 5"
      role="img"
      aria-label={letter === 'E' ? `Tumbling E (${direction})` : `Letter ${letter}`}
      style={{
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        shapeRendering: 'geometricPrecision',
      }}
    >
      <path d={LETTER_PATHS[letter]} fill={fill} fillRule="evenodd" />
    </svg>
  )
}


/**
 * Landolt halqasi (qurilmadagi RingSvg bilan bir xil geometriya): 5×5 katak, qalinligi 1,
 * ochiq joy 1 — o'lchami harf bilan bir xil hisoblanadi. Ochiq joy asosiy holatda o'ngda.
 */
const RING_PATH = 'M 4.949 2 A 2.5 2.5 0 1 0 4.949 3 L 3.914 3 A 1.5 1.5 0 1 1 3.914 2 Z'
const RING_ROTATION_DEG: Record<Direction, number> = { right: 0, down: 90, left: 180, up: 270 }

export function RingSvg({
  direction,
  sizePx,
  inverted = false,
}: {
  direction: Direction
  sizePx: number
  inverted?: boolean
}) {
  const clamped = Math.max(5, sizePx)
  return (
    <svg
      width={clamped}
      height={clamped}
      viewBox="0 0 5 5"
      role="img"
      aria-label={`Landolt ring ${direction}`}
      style={{ shapeRendering: 'geometricPrecision' }}
    >
      <path d={RING_PATH} fill={inverted ? '#FFFFFF' : '#000000'} transform={`rotate(${RING_ROTATION_DEG[direction]} 2.5 2.5)`} />
    </svg>
  )
}
