// Ava, the robot: a 3D render (body, head, empty black screen) with her face drawn in light on the screen, in one static SVG: no hooks, no state, no JS at runtime. Use it for every small or repeated Mimo
// (prompt picture, exit sheet, FaceRate, roleplay characters, stat cards, the ball stack, dictation).
// The animated Companion draws the same picture through `rig` (callback refs), so there is one drawing of her.
// Colours come from the .mimo tokens in index.css (--mimo-a/b/c), so the palette lives in one place.
import type { CSSProperties, ReactNode } from 'react'
import { FACE_OF, MOOD_AR, type FaceSpec, type Mood } from '../domain/companion/mood'
import { VISEMES, type Viseme } from '../lib/visemes'

/** Ava is always blue; the other colours are for roleplay characters only (08 §2.9). */
export type MimoColor = 'blue' | 'pink' | 'yellow' | 'mint' | 'orange' | 'lilac'

/** Hooks for the Companion: it moves these parts directly, without a React render per frame. */
export type MimoRig = {
  eye?: (side: 0 | 1, el: SVGGElement | null) => void
  pupil?: (side: 0 | 1, el: SVGGElement | null) => void
  mouth?: (el: SVGGElement | null) => void
  /** The lip shapes for speech (hidden until the Companion shows one, scaled by how open the voice is). */
  viseme?: (name: Viseme, el: SVGGElement | null) => void
}

type Props = {
  face?: Mood
  /** px; drawn in a square. */
  size: number
  color?: MimoColor
  /** Screen-reader name. Defaults to Ava and her mood; pass null when the picture is decoration (aria-hidden). */
  label?: string | null
  /** The soft ground shadow under her. The Companion draws its own (it must not hop with her). */
  ground?: boolean
  className?: string
  style?: CSSProperties
  rig?: MimoRig
}

/** How far the pupils travel for gaze ±1, in the 100-unit drawing. Shared with the Companion's live gaze. */
export const GAZE = { x: 3.4, y: 4 } as const

const LIGHT = '#fff'
/** The render's screen in the 100-unit box, fitted from the 3D camera (scripts/robot/render.html prints the corners). */
const FACE_ON_SCREEN = 'matrix(0.6468 0.0238 -0.0297 0.7976 6.264 -2.467)'
const robotSrc = (c: MimoColor) => `${import.meta.env.BASE_URL}robot/${c}.webp`
// The screen face: two eyes and a mouth drawn in light, centred on the screen (x 48).
const EYES = [{ cx: 36, cy: 36 }, { cx: 60, cy: 36 }] as const
const SIDES = [0, 1] as const
/** Transforms on rigged parts scale around their own box. */
const OWN_BOX = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const MOUTH_BOX = { transformBox: 'fill-box', transformOrigin: '50% 0' } as const

const DARK = '#0b1220'
const line = { fill: 'none', stroke: LIGHT, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const MOUTH: Record<FaceSpec['mouth'], ReactNode> = {
  smile: <path d="M44 47.5Q48 51.5 52 47.5" {...line} strokeWidth={2.2} />,
  grin: <path d="M43 46.5H53Q53 53 48 53Q43 53 43 46.5Z" fill={LIGHT} />,
  flat: <path d="M44.5 49H51.5" {...line} strokeWidth={2.2} />,
  o: <ellipse cx={48} cy={49} rx={3} ry={3.5} fill={LIGHT} />,
  talk: <path d="M44 46.5H52Q52 52 48 52Q44 52 44 46.5Z" fill={LIGHT} />,
  // a big open laugh
  laugh: <path d="M42 45.5H54Q54 55.5 48 55.5Q42 55.5 42 45.5Z" fill={LIGHT} />,
  // one corner up
  smirk: <path d="M44 49.2Q48.5 50.6 52.6 46.6" {...line} strokeWidth={2.2} />,
  small: <path d="M46 48.4Q48 50 50 48.4" {...line} strokeWidth={2} />,
}

/** The lip shapes, one per sound class (src/lib/visemes.ts), all hanging from the same top line (y 46.5). */
const VISEME_SHAPE: Record<Viseme, ReactNode> = {
  rest: <path d="M44.5 47.5H51.5" {...line} strokeWidth={2.2} />,
  // ah: open jaw, round
  aa: <path d="M44 46.5H52Q52 53.5 48 53.5Q44 53.5 44 46.5Z" fill={LIGHT} />,
  // ee: wide and shallow, teeth showing
  ee: <g><path d="M42.5 46.5H53.5Q53.5 50.5 48 50.5Q42.5 50.5 42.5 46.5Z" fill={LIGHT} /><path d="M43.5 48H52.5" stroke={DARK} strokeWidth={0.7} /></g>,
  // oo: small and round (lips pushed forward)
  oo: <ellipse cx={48} cy={49.2} rx={2.3} ry={2.7} fill={LIGHT} />,
  // s / f / t: teeth together, a thin wide slot
  ss: <g><rect x={43.2} y={46.5} width={9.6} height={3} rx={1.5} fill={LIGHT} /><path d="M44 48H52" stroke={DARK} strokeWidth={0.6} /></g>,
}

/** The brows, in light above each eye: [left, right] paths per kind (inner ends are at x 42 and 54). */
const BROWS: Record<Exclude<FaceSpec['brows'], 'none'>, readonly [string, string]> = {
  up: ['M30 26.5Q36 23 42 25.5', 'M54 25.5Q60 23 66 26.5'],
  worried: ['M30 28.5Q36 27 42 24.5', 'M54 24.5Q60 27 66 28.5'],
  focused: ['M30 25Q36 25.5 42 28.5', 'M54 28.5Q60 25.5 66 25'],
  quirk: ['M30 28.5Q36 27.5 42 28.5', 'M54 25.5Q60 21.5 66 24.5'],
  soft: ['M31 29Q36 27.6 41 29', 'M55 29Q60 27.6 65 29'],
}

function eyeShape(eyes: FaceSpec['eyes'], side: 0 | 1, cx: number, cy: number): ReactNode {
  const dome = (h: number, w = 7) => <path d={`M${cx - w} ${cy + 3}A${w} ${h} 0 0 1 ${cx + w} ${cy + 3}Z`} fill={LIGHT} />
  switch (eyes) {
    case 'wide': return <ellipse cx={cx} cy={cy} rx={6.4} ry={7.4} fill={LIGHT} />
    case 'sleepy': return dome(3.6)
    // a narrow lens: smiling eyes that still look at you
    case 'squint': return <path d={`M${cx - 7} ${cy + 2}Q${cx} ${cy - 5} ${cx + 7} ${cy + 2}Q${cx} ${cy - 0.5} ${cx - 7} ${cy + 2}Z`} fill={LIGHT} />
    case 'wink': return side === 1
      ? <path d={`M${cx - 6} ${cy + 1}Q${cx} ${cy + 4.5} ${cx + 6} ${cy + 1}`} {...line} strokeWidth={2.6} />
      : dome(7.4)
    // one eye opens wider (the right one, under the raised brow)
    case 'curious': return side === 1 ? <ellipse cx={cx} cy={cy} rx={6.6} ry={7.8} fill={LIGHT} /> : dome(5.6, 6.4)
    case 'sparkle': return (
      <g>
        <ellipse cx={cx} cy={cy} rx={6.6} ry={7.6} fill={LIGHT} />
        <circle cx={cx - 2.2} cy={cy - 2.8} r={1.9} fill={DARK} />
        <circle cx={cx + 2.1} cy={cy + 2.4} r={0.9} fill={DARK} />
      </g>
    )
    default: return dome(7.4)
  }
}

function Eye({ side, spec, rig }: { side: 0 | 1; spec: FaceSpec; rig?: MimoRig }) {
  const { cx, cy } = EYES[side]
  if (spec.eyes === 'joy') {
    // Happy arcs of light: no gaze.
    return <path d={`M${cx - 6} ${cy + 2}Q${cx} ${cy - 6.5} ${cx + 6} ${cy + 2}`} {...line} strokeWidth={2.6} />
  }
  const [gx, gy] = spec.gaze
  return (
    <g ref={rig?.eye ? el => rig.eye?.(side, el) : undefined} style={rig ? OWN_BOX : undefined}>
      {/* the whole eye moves with the gaze (a screen face has no pupils) */}
      <g ref={rig?.pupil ? el => rig.pupil?.(side, el) : undefined} transform={`translate(${gx * GAZE.x} ${gy * GAZE.y})`}>
        {eyeShape(spec.eyes, side, cx, cy)}
      </g>
    </g>
  )
}

export default function MimoBall({ face = 'idle', size, color = 'blue', label, ground = true, className = '', style, rig }: Props) {
  const spec = FACE_OF[face]
  const name = label === undefined ? `إيفا: ${MOOD_AR[face]}` : label
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`mimo ${color === 'blue' ? '' : `mimo--${color}`} ${className}`}
      style={{ width: size, height: size, overflow: 'visible', ...style }}
      {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
    >
      {ground && <ellipse cx={50} cy={95.5} rx={20} ry={2.4} fill="rgb(var(--mimo-shade) / .28)" />}
      {/* the 3D render (public/robot/*.webp: three.js, studio light; scripts/robot/README.md) with an empty screen */}
      <image href={robotSrc(color)} x={0} y={0} width={100} height={100} />
      {/* the face, drawn in light on that screen: the 2D face space (screen = 16…80 × 16…57) mapped onto it */}
      <g transform={FACE_ON_SCREEN}>
        {spec.brows !== 'none' && BROWS[spec.brows].map(d => <path key={d} d={d} {...line} strokeWidth={2} />)}
        {SIDES.map(s => <Eye key={s} side={s} spec={spec} rig={rig} />)}
        <g ref={rig?.mouth} style={rig ? MOUTH_BOX : undefined}>{MOUTH[spec.mouth]}</g>
        {rig?.viseme && VISEMES.map(v => (
          <g key={v} ref={el => rig.viseme?.(v, el)} style={{ ...MOUTH_BOX, display: 'none' }} data-viseme={v}>{VISEME_SHAPE[v]}</g>
        ))}
      </g>
    </svg>
  )
}
