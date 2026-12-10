// Ava's screen face as plain shapes, in one 100-unit drawing space (her screen is 16…80 × 16…57).
// One source for both pictures of her: MimoBall draws these as SVG, the live 3D robot paints them on its screen.
// Pure data: no React, no DOM.
import type { FaceSpec } from '../domain/companion/mood'
import type { Viseme } from '../lib/visemes'

/** A shape of light on the screen. dark: a cut-out drawn in screen black on top of a light shape. */
export type Prim =
  | { t: 'path'; d: string; stroke?: number; dark?: boolean }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; dark?: boolean }
  | { t: 'rect'; x: number; y: number; w: number; h: number; r: number }

/** The screen in drawing units (the face is centred on x 48). */
export const SCREEN = { x: 16, y: 16, w: 64, h: 41 } as const
export const EYES = [{ cx: 36, cy: 36 }, { cx: 60, cy: 36 }] as const
/** How far the eyes travel for gaze ±1. */
export const GAZE = { x: 3.4, y: 4 } as const
/** Lips and mouths hang from this line, so opening them drops the jaw. */
export const MOUTH_TOP = 46.5

const P = (d: string, stroke?: number, dark?: boolean): Prim => ({ t: 'path', d, stroke, dark })

export const MOUTH: Record<FaceSpec['mouth'], readonly Prim[]> = {
  smile: [P('M44 47.5Q48 51.5 52 47.5', 2.2)],
  grin: [P('M43 46.5H53Q53 53 48 53Q43 53 43 46.5Z')],
  flat: [P('M44.5 49H51.5', 2.2)],
  o: [{ t: 'ellipse', cx: 48, cy: 49, rx: 3, ry: 3.5 }],
  talk: [P('M44 46.5H52Q52 52 48 52Q44 52 44 46.5Z')],
  laugh: [P('M42 45.5H54Q54 55.5 48 55.5Q42 55.5 42 45.5Z')],
  smirk: [P('M44 49.2Q48.5 50.6 52.6 46.6', 2.2)],
  small: [P('M46 48.4Q48 50 50 48.4', 2)],
}

/** The lip shapes, one per sound class (src/lib/visemes.ts). */
export const VISEME: Record<Viseme, readonly Prim[]> = {
  rest: [P('M44.5 47.5H51.5', 2.2)],
  aa: [P('M44 46.5H52Q52 53.5 48 53.5Q44 53.5 44 46.5Z')],
  ee: [P('M42.5 46.5H53.5Q53.5 50.5 48 50.5Q42.5 50.5 42.5 46.5Z'), P('M43.5 48H52.5', 0.7, true)],
  oo: [{ t: 'ellipse', cx: 48, cy: 49.2, rx: 2.3, ry: 2.7 }],
  ss: [{ t: 'rect', x: 43.2, y: 46.5, w: 9.6, h: 3, r: 1.5 }, P('M44 48H52', 0.6, true)],
}

/** Brows above each eye: [left, right]; inner ends at x 42 and 54. */
export const BROWS: Record<Exclude<FaceSpec['brows'], 'none'>, readonly [string, string]> = {
  up: ['M30 26.5Q36 23 42 25.5', 'M54 25.5Q60 23 66 26.5'],
  worried: ['M30 28.5Q36 27 42 24.5', 'M54 24.5Q60 27 66 28.5'],
  focused: ['M30 25Q36 25.5 42 28.5', 'M54 28.5Q60 25.5 66 25'],
  quirk: ['M30 28.5Q36 27.5 42 28.5', 'M54 25.5Q60 21.5 66 24.5'],
  soft: ['M31 29Q36 27.6 41 29', 'M55 29Q60 27.6 65 29'],
}
export const BROW_WIDTH = 2

/** Joy eyes are happy arcs: they do not follow the gaze or blink. */
export const eyeFollows = (eyes: FaceSpec['eyes']) => eyes !== 'joy'

/** One eye's shapes at rest (no gaze, open). */
export function eye(eyes: FaceSpec['eyes'], side: 0 | 1): Prim[] {
  const { cx, cy } = EYES[side]
  const dome = (h: number, w = 7) => P(`M${cx - w} ${cy + 3}A${w} ${h} 0 0 1 ${cx + w} ${cy + 3}Z`)
  switch (eyes) {
    case 'joy': return [P(`M${cx - 6} ${cy + 2}Q${cx} ${cy - 6.5} ${cx + 6} ${cy + 2}`, 2.6)]
    case 'wide': return [{ t: 'ellipse', cx, cy, rx: 6.4, ry: 7.4 }]
    case 'sleepy': return [dome(3.6)]
    // a narrow lens: smiling eyes that still look at you
    case 'squint': return [P(`M${cx - 7} ${cy + 2}Q${cx} ${cy - 5} ${cx + 7} ${cy + 2}Q${cx} ${cy - 0.5} ${cx - 7} ${cy + 2}Z`)]
    case 'wink': return side === 1 ? [P(`M${cx - 6} ${cy + 1}Q${cx} ${cy + 4.5} ${cx + 6} ${cy + 1}`, 2.6)] : [dome(7.4)]
    // one eye opens wider (the right one, under the raised brow)
    case 'curious': return side === 1 ? [{ t: 'ellipse', cx, cy, rx: 6.6, ry: 7.8 }] : [dome(5.6, 6.4)]
    case 'sparkle': return [
      { t: 'ellipse', cx, cy, rx: 6.6, ry: 7.6 },
      { t: 'ellipse', cx: cx - 2.2, cy: cy - 2.8, rx: 1.9, ry: 1.9, dark: true },
      { t: 'ellipse', cx: cx + 2.1, cy: cy + 2.4, rx: 0.9, ry: 0.9, dark: true },
    ]
    default: return [dome(7.4)]
  }
}

/** Everything the face shows at one moment. The Companion computes it every frame; both pictures draw it. */
export type FaceFrame = {
  spec: FaceSpec
  /** Gaze, -1…1 each way. */
  gx: number
  gy: number
  /** Eye height, 1 open … 0.08 shut (a blink). */
  eyeY: number
  /** A lip shape while she speaks (null: the mood's own mouth), and how far it is open (its height). */
  lips: Viseme | null
  lipY: number
}

export const restFrame = (spec: FaceSpec): FaceFrame => ({ spec, gx: spec.gaze[0], gy: spec.gaze[1], eyeY: 1, lips: null, lipY: 1 })
