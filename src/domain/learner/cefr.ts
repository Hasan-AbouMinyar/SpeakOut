// CEFR as a continuous scale, so evidence can be averaged: A1 = 0 … C2 = 5 (B1.5 = halfway to B2).
export const BANDS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type Band = (typeof BANDS)[number]

export const bandOf = (x: number): Band => BANDS[Math.max(0, Math.min(5, Math.floor(x + 0.0001)))]
export const valueOf = (b: Band) => BANDS.indexOf(b) + 0.5 // the middle of the band
export const clampScale = (x: number) => Math.max(0, Math.min(5.99, x))

/** Piecewise-linear map from a measurement to the scale: points = [[measure, scale], …] ascending in measure. */
export function interp(x: number, points: [number, number][]) {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i]
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return points[points.length - 1][1]
}

export type Evidence = { value: number; weight: number; source: string }

/** Weighted mean of all evidence (diagnostic, calls, reading…). Null when there's nothing. */
export function fuse(ev: Evidence[]): { value: number; weight: number } | null {
  const w = ev.reduce((s, e) => s + e.weight, 0)
  if (w <= 0) return null
  return { value: clampScale(ev.reduce((s, e) => s + e.value * e.weight, 0) / w), weight: w }
}
