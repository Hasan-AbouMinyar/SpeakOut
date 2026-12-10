// Path helpers shared by the sticker set (Illo.tsx, art/kinds.ts). 120×120 box; pure strings, no runtime deps.
export type Shape = { d: string; f: string; s: string; w: number }
export const R = (x: number, y: number, w: number, h: number, r: number) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`
export const E = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx},${cy}a${rx},${ry} 0 1 0 ${2 * rx},0a${rx},${ry} 0 1 0 ${-2 * rx},0z`
export const C = (cx: number, cy: number, r: number) => E(cx, cy, r, r)
export const F = (d: string, f: string): Shape => ({ d, f, s: 'none', w: 0 })
export const S = (d: string, s: string, w: number): Shape => ({ d, f: 'none', s, w })
/** White gloss highlight. */
export const HI = 'rgba(255,255,255,0.45)'
/** Soft ground shadow under every sticker. */
export const GROUND = F(E(60, 112, 34, 4), 'rgba(20,30,90,0.10)')
