// Mimo drawn as one static SVG: no hooks, no state, no JS at runtime. Use it for every small or repeated Mimo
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

const INK = '#121637'
// The body: wide rounded top, softer bottom (the kit's blob), in a 100×100 box.
const BODY = 'M7 64A43 48 0 0 1 93 64A37.84 32 0 0 1 55.16 96H44.84A37.84 32 0 0 1 7 64Z'
const EYES = [{ cx: 37.5, cy: 52.5 }, { cx: 62.5, cy: 52.5 }] as const
const SIDES = [0, 1] as const
/** Transforms on rigged parts scale around their own box. */
const OWN_BOX = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const MOUTH_BOX = { transformBox: 'fill-box', transformOrigin: '50% 0' } as const

const MOUTH: Record<FaceSpec['mouth'], ReactNode> = {
  smile: <path d="M45 63Q50 68.5 55 63" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />,
  grin: <path d="M43.5 62H56.5Q56.5 71 50 71Q43.5 71 43.5 62Z" fill={INK} />,
  flat: <path d="M46 65.5H54" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />,
  o: <ellipse cx={50} cy={65.5} rx={4.25} ry={4.75} fill={INK} />,
  talk: <path d="M45 62H55Q55 69 50 69Q45 69 45 62Z" fill={INK} />,
}

function Eye({ side, spec, rig }: { side: 0 | 1; spec: FaceSpec; rig?: MimoRig }) {
  const { cx, cy } = EYES[side]
  if (spec.eyes === 'joy') {
    // Happy crescents: no pupils.
    return <path d={`M${cx - 6.5} ${cy + 1}Q${cx} ${cy - 7.5} ${cx + 6.5} ${cy + 1}`} fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
  }
  const wide = spec.eyes === 'wide'
  const rx = wide ? 9.3 : 8.5, ry = wide ? 10.7 : 9.5
  const [gx, gy] = spec.gaze
  return (
    <g ref={rig?.eye ? el => rig.eye?.(side, el) : undefined} style={rig ? OWN_BOX : undefined}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" />
      <g ref={rig?.pupil ? el => rig.pupil?.(side, el) : undefined} transform={`translate(${gx * GAZE.x} ${gy * GAZE.y})`}>
        <circle cx={cx} cy={cy} r={4.75} fill={INK} />
        <circle cx={cx - 2.2} cy={cy - 2.3} r={1.5} fill="#fff" />
      </g>
      {spec.eyes === 'sleepy' && (
        // Half-closed lids in her own colour, with a soft lash line.
        <>
          <path d={`M${cx - rx - 0.5} ${cy + 0.5}A${rx + 0.5} ${ry + 0.5} 0 0 1 ${cx + rx + 0.5} ${cy + 0.5}Z`} fill="var(--mimo-b)" />
          <path d={`M${cx - rx} ${cy + 0.5}H${cx + rx}`} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
        </>
      )}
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
      {ground && <ellipse cx={50} cy={97} rx={30} ry={3} fill="rgb(40 55 170 / .22)" />}
      {/* antenna and its orange ball */}
      <rect x={49} y={7} width={3.2} height={14} rx={1.6} fill="var(--mimo-b)" transform="rotate(10 50.6 21)" />
      <circle cx={57.75} cy={7.75} r={5.75} fill="#ff8a3d" />
      <circle cx={56.4} cy={6.4} r={3.7} fill="#ffb37e" />
      <circle cx={55.4} cy={5.3} r={1.3} fill="#fff" />
      {/* glossy body without gradients (no ids, so any number of copies is safe): deep base, mid body, light, shine */}
      <path d={BODY} fill="var(--mimo-c)" />
      <path d={BODY} fill="var(--mimo-b)" transform="translate(48 54) scale(.93) translate(-50 -56)" />
      <ellipse cx={40} cy={42} rx={26} ry={19} fill="var(--mimo-a)" opacity={0.75} />
      <ellipse cx={30} cy={33} rx={8} ry={5} fill="#fff" opacity={0.6} transform="rotate(-25 30 33)" />
      {SIDES.map(s => <Eye key={s} side={s} spec={spec} rig={rig} />)}
      {spec.cheeks && SIDES.map(s => <ellipse key={s} cx={s ? 74.5 : 25.5} cy={65.75} rx={5.5} ry={2.75} fill="rgb(255 128 160 / .5)" />)}
      <g ref={rig?.mouth} style={rig ? MOUTH_BOX : undefined}>{MOUTH[spec.mouth]}</g>
    </svg>
  )
}
