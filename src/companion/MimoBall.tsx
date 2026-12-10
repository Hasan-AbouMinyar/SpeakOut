// Ava, the robot: a 3D render (body, head, empty black screen) with her face drawn in light on the screen, in one static SVG: no hooks, no state, no JS at runtime. Use it for every small or repeated Mimo
// (prompt picture, exit sheet, FaceRate, roleplay characters, stat cards, the ball stack, dictation).
// The face's shapes live in faceArt.ts (the live 3D Ava paints the same ones); the Companion animates this copy through `rig`.
// Colours come from the .mimo tokens in index.css (--mimo-a/b/c), so the palette lives in one place.
import type { CSSProperties } from 'react'
import { FACE_OF, MOOD_AR, type FaceSpec, type Mood } from '../domain/companion/mood'
import { VISEMES, type Viseme } from '../lib/visemes'
import { BROWS, BROW_WIDTH, GAZE, MOUTH, VISEME, eye, eyeFollows, type Prim } from './faceArt'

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

export { GAZE }

const LIGHT = '#fff'
const DARK = '#000'
/** The render's screen in the 100-unit box, fitted from the 3D camera (scripts/robot/render.html prints the corners). */
const FACE_ON_SCREEN = 'matrix(0.6468 0.0238 -0.0297 0.7976 6.264 -2.467)'
export const robotSrc = (c: MimoColor) => `${import.meta.env.BASE_URL}robot/${c}.webp`
const SIDES = [0, 1] as const
/** Transforms on rigged parts scale around their own box. */
const OWN_BOX = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const MOUTH_BOX = { transformBox: 'fill-box', transformOrigin: '50% 0' } as const

function Shape({ p }: { p: Prim }) {
  const fill = 'dark' in p && p.dark ? DARK : LIGHT
  if (p.t === 'ellipse') return <ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} />
  if (p.t === 'rect') return <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.r} fill={LIGHT} />
  return p.stroke
    ? <path d={p.d} fill="none" stroke={fill} strokeWidth={p.stroke} strokeLinecap="round" strokeLinejoin="round" />
    : <path d={p.d} fill={fill} />
}
const Shapes = ({ ps }: { ps: readonly Prim[] }) => <>{ps.map((p, i) => <Shape key={i} p={p} />)}</>

function Eye({ side, spec, rig }: { side: 0 | 1; spec: FaceSpec; rig?: MimoRig }) {
  const shapes = <Shapes ps={eye(spec.eyes, side)} />
  if (!eyeFollows(spec.eyes)) return shapes
  const [gx, gy] = spec.gaze
  return (
    <g ref={rig?.eye ? el => rig.eye?.(side, el) : undefined} style={rig ? OWN_BOX : undefined}>
      {/* the whole eye moves with the gaze (a screen face has no pupils) */}
      <g ref={rig?.pupil ? el => rig.pupil?.(side, el) : undefined} transform={`translate(${gx * GAZE.x} ${gy * GAZE.y})`}>{shapes}</g>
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
        {spec.brows !== 'none' && BROWS[spec.brows].map(d => <path key={d} d={d} fill="none" stroke={LIGHT} strokeWidth={BROW_WIDTH} strokeLinecap="round" />)}
        {SIDES.map(s => <Eye key={s} side={s} spec={spec} rig={rig} />)}
        <g ref={rig?.mouth} style={rig ? MOUTH_BOX : undefined}><Shapes ps={MOUTH[spec.mouth]} /></g>
        {rig?.viseme && VISEMES.map(v => (
          <g key={v} ref={el => rig.viseme?.(v, el)} style={{ ...MOUTH_BOX, display: 'none' }} data-viseme={v}><Shapes ps={VISEME[v]} /></g>
        ))}
      </g>
    </svg>
  )
}
