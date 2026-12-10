// Pure rules of the task frame (LessonBar, EnSlot, GapCard). No React, no DOM: unit-tested.
import { BANDS, type Band } from '../domain/learner/cefr'

/**
 * How full each segment of the LessonBar is (0–1). One segment per stop. Stops before `at` are done; the current one
 * shows its own progress `sub`. `endowed`: the first segment is full from the moment you enter (goal gradient:
 * a started bar pulls you on, Kivetz et al. 2006).
 */
export function segmentFills(stops: number, at: number, sub = 0, endowed = true): number[] {
  const fin = (x: number, d: number) => (Number.isFinite(x) ? x : d) // corrupt input (NaN → "NaN%" = a full bar) reads as empty
  const n = Math.max(1, Math.min(50, Math.floor(fin(stops, 1))))
  const cur = Math.max(0, Math.min(n, Math.floor(fin(at, 0))))
  const s = Math.max(0, Math.min(1, fin(sub, 0)))
  return Array.from({ length: n }, (_, i) => (i < cur || (endowed && i === 0) ? 1 : i === cur ? s : 0))
}

/** The bar as one number for assistive tech (0–100). */
export const barPercent = (fills: number[]) => Math.round((fills.reduce((a, b) => a + b, 0) / Math.max(1, fills.length)) * 100)

/**
 * The Arabic meaning under the English line: shown up to B1, from B2 it waits behind a «المعنى» chip
 * (05 §3, ADR-006). Unknown level (no evidence yet) → shown.
 */
export const meaningHidden = (band: Band | null | undefined) => !!band && BANDS.indexOf(band) >= BANDS.indexOf('B2')

/** The one difference a GapCard marks: what you said → the natural way. */
export type Gap = { from: string; to: string }

/**
 * Split `text` around the first case-insensitive occurrence of `piece` (on word edges when it can).
 * null when the piece is empty or not in the text: the card then shows the line without a mark.
 */
export function markGap(text: string, piece: string): [before: string, mark: string, after: string] | null {
  const p = piece.trim()
  if (!p) return null
  const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`(^|[^A-Za-z'])(${esc})(?=$|[^A-Za-z'])`, 'i').exec(text) ?? new RegExp(`()(${esc})`, 'i').exec(text)
  if (!m) return null
  const start = m.index + m[1].length
  return [text.slice(0, start), text.slice(start, start + m[2].length), text.slice(start + m[2].length)]
}
