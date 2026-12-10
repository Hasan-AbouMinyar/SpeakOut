// Noor's robot (screen face, matte body, one ear fin) drawn as one static SVG: no hooks, no state, no JS at runtime. Use it for every small or repeated Mimo
// (prompt picture, exit sheet, FaceRate, roleplay characters, stat cards, the ball stack, dictation).
// The animated Companion draws the same picture through `rig` (callback refs), so there is one drawing of her.
// Colours come from the .mimo tokens in index.css (--mimo-a/b/c), so the palette lives in one place.
import type { CSSProperties, ReactNode } from 'react'
import { FACE_OF, MOOD_AR, type FaceSpec, type Mood } from '../domain/companion/mood'

/** Noor is always blue; the other colours are for roleplay characters only (08 §2.9). */
export type MimoColor = 'blue' | 'pink' | 'yellow' | 'mint' | 'orange' | 'lilac'

/** Hooks for the Companion: it moves these parts directly, without a React render per frame. */
export type MimoRig = {
  eye?: (side: 0 | 1, el: SVGGElement | null) => void
  pupil?: (side: 0 | 1, el: SVGGElement | null) => void
  mouth?: (el: SVGGElement | null) => void
}

type Props = {
  face?: Mood
  /** px; drawn in a square. */
  size: number
  color?: MimoColor
  /** Screen-reader name. Defaults to Noor and her mood; pass null when the picture is decoration (aria-hidden). */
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
const SCREEN = '#05070d'
// The screen face: two eyes and a mouth drawn in light, centred on the screen (x 48).
const EYES = [{ cx: 36, cy: 36 }, { cx: 60, cy: 36 }] as const
const SIDES = [0, 1] as const
/** Transforms on rigged parts scale around their own box. */
const OWN_BOX = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const MOUTH_BOX = { transformBox: 'fill-box', transformOrigin: '50% 0' } as const

const MOUTH: Record<FaceSpec['mouth'], ReactNode> = {
  smile: <path d="M44 47.5Q48 51.5 52 47.5" fill="none" stroke={LIGHT} strokeWidth={2.2} strokeLinecap="round" />,
  grin: <path d="M43 46.5H53Q53 53 48 53Q43 53 43 46.5Z" fill={LIGHT} />,
  flat: <path d="M44.5 49H51.5" fill="none" stroke={LIGHT} strokeWidth={2.2} strokeLinecap="round" />,
  o: <ellipse cx={48} cy={49} rx={3} ry={3.5} fill={LIGHT} />,
  talk: <path d="M44 46.5H52Q52 52 48 52Q44 52 44 46.5Z" fill={LIGHT} />,
}

function Eye({ side, spec, rig }: { side: 0 | 1; spec: FaceSpec; rig?: MimoRig }) {
  const { cx, cy } = EYES[side]
  if (spec.eyes === 'joy') {
    // Happy arcs of light: no gaze.
    return <path d={`M${cx - 6} ${cy + 2}Q${cx} ${cy - 6.5} ${cx + 6} ${cy + 2}`} fill="none" stroke={LIGHT} strokeWidth={2.6} strokeLinecap="round" />
  }
  const [gx, gy] = spec.gaze
  // open: the signature half-domes (flat bottom); wide: full round eyes; sleepy: low domes.
  const shape = spec.eyes === 'wide'
    ? <ellipse cx={cx} cy={cy} rx={6.4} ry={7.4} fill={LIGHT} />
    : spec.eyes === 'sleepy'
      ? <path d={`M${cx - 7} ${cy + 3}A7 3.6 0 0 1 ${cx + 7} ${cy + 3}Z`} fill={LIGHT} />
      : <path d={`M${cx - 7} ${cy + 3}A7 7.4 0 0 1 ${cx + 7} ${cy + 3}Z`} fill={LIGHT} />
  return (
    <g ref={rig?.eye ? el => rig.eye?.(side, el) : undefined} style={rig ? OWN_BOX : undefined}>
      {/* the whole eye moves with the gaze (a screen face has no pupils) */}
      <g ref={rig?.pupil ? el => rig.pupil?.(side, el) : undefined} transform={`translate(${gx * GAZE.x} ${gy * GAZE.y})`}>{shape}</g>
    </g>
  )
}

export default function MimoBall({ face = 'idle', size, color = 'blue', label, ground = true, className = '', style, rig }: Props) {
  const spec = FACE_OF[face]
  const name = label === undefined ? `نور: ${MOOD_AR[face]}` : label
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`mimo ${color === 'blue' ? '' : `mimo--${color}`} ${className}`}
      style={{ width: size, height: size, overflow: 'visible', ...style }}
      {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
    >
      {ground && <ellipse cx={50} cy={97} rx={24} ry={2.6} fill="rgb(var(--mimo-shade) / .25)" />}
      {/* legs, arms and the little body (matte, flat fills: no gradient ids, so any number of copies is safe) */}
      <rect x={37.5} y={81} width={10} height={15} rx={5} fill="var(--mimo-c)" />
      <rect x={52.5} y={81} width={10} height={15} rx={5} fill="var(--mimo-c)" />
      <ellipse cx={30.5} cy={74} rx={5} ry={10} fill="var(--mimo-c)" transform="rotate(16 30.5 74)" />
      <ellipse cx={69.5} cy={74} rx={5} ry={10} fill="var(--mimo-b)" transform="rotate(-16 69.5 74)" />
      <path d="M33 67Q33 60 41 60H59Q67 60 67 67V83Q67 90 59 90H41Q33 90 33 83Z" fill="var(--mimo-c)" />
      <path d="M35 67Q35 62 41 62H58Q64 62 64 67V82Q64 87 58 87H41Q35 87 35 82Z" fill="var(--mimo-b)" />
      <path d="M51 61Q47 75 50 89" fill="none" stroke="var(--mimo-c)" strokeWidth={1.2} opacity={0.7} />
      {/* the ear disc and its fin (one side, like a headset) */}
      <path d="M87 37L96.5 11Q99 9 98.6 13.5L94 41Z" fill="var(--mimo-b)" />
      <circle cx={89.5} cy={38} r={7.5} fill="var(--mimo-c)" />
      <circle cx={89.5} cy={38} r={5.4} fill="var(--mimo-b)" />
      {/* the head: shell, a soft top light, the bezel and the black screen with a faint reflection */}
      <rect x={8} y={8} width={82} height={58} rx={24} fill="var(--mimo-c)" />
      <rect x={9.5} y={9} width={78} height={54.5} rx={22.5} fill="var(--mimo-b)" />
      <ellipse cx={34} cy={14.5} rx={17} ry={3.6} fill="var(--mimo-a)" opacity={0.75} />
      <rect x={14} y={14} width={68} height={45} rx={17} fill="var(--mimo-c)" />
      <rect x={16} y={16} width={64} height={41} rx={15} fill={SCREEN} />
      <path d="M22 24Q30 18.5 46 18.5" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" opacity={0.12} />
      {SIDES.map(s => <Eye key={s} side={s} spec={spec} rig={rig} />)}
      {spec.cheeks && SIDES.map(s => <ellipse key={s} cx={s ? 70 : 26} cy={46.5} rx={4.2} ry={2.2} fill="rgb(255 128 160 / .45)" />)}
      <g ref={rig?.mouth} style={rig ? MOUTH_BOX : undefined}>{MOUTH[spec.mouth]}</g>
    </svg>
  )
}
