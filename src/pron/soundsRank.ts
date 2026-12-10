// Pure rules of the Sounds surface (R4.3, 05 §A.20): which contrast to practise first = functional load × your own slips.
// No database, no React: the screen passes the stored sound-issue rows (db.sounds, keys `expected>heard`).
import type { Contrast } from './mouthShapes'
import type { Syllable } from './MelodyChart'

/** The stored shape of one sound-issue row (structural, so this file never imports the database). */
export type SlipRow = { key: string; count: number }

/** The phone model writes ɛ where the lesson data writes e (and a few long forms): one spelling for matching. */
const SAME: Record<string, string> = { ɛ: 'e', 'ɡ': 'g', ɹ: 'r', 'ʧ': 'tʃ' }
export const normIpa = (s: string) => SAME[s] ?? s

/**
 * How often you slipped on this contrast. A swap inside the pair (p said b, b said p) counts fully;
 * any other slip on one of its two sounds counts half (the sound is weak, the pair may still be why).
 */
export function slipsFor(c: Pick<Contrast, 'a' | 'b'>, rows: readonly SlipRow[]): number {
  let n = 0
  for (const r of rows) {
    const [e = '', h = ''] = r.key.split('>').map(normIpa)
    const count = Math.max(0, r.count | 0)
    if ((e === c.a && h === c.b) || (e === c.b && h === c.a)) n += count
    else if (e === c.a || e === c.b) n += count / 2
  }
  return n
}

export type Ranked = { contrast: Contrast; slips: number; score: number }

/**
 * Highest priority first: load (1–5) × log2(2 + slips). The log damps the count, so a low-load
 * contrast needs many slips to pass a high-load one; with no history the order is the functional-load order.
 * Ties keep the data order (stable sort).
 */
export function rankContrasts(contrasts: readonly Contrast[], rows: readonly SlipRow[]): Ranked[] {
  return contrasts
    .map(contrast => {
      const slips = slipsFor(contrast, rows)
      return { contrast, slips, score: contrast.load * Math.log2(2 + slips) }
    })
    .sort((x, y) => y.score - x.score)
}

/** The minimal pair to drill on the k-th visit: rotate through the list so each visit brings new words. */
export const pairFor = (c: Contrast, k: number): [string, string] => c.pairs[((k % c.pairs.length) + c.pairs.length) % c.pairs.length]

/**
 * The pair in a choice question, "Is it pin or bin?": both words carry the main stress (that's how a speaker
 * keeps them apart) and the line falls at the end, as a choice question does.
 */
export function choiceLine([x, y]: readonly [string, string]): { text: string; syllables: Syllable[] } {
  return {
    text: `Is it ${x} or ${y}?`,
    syllables: [{ text: 'is', stress: 0 }, { text: 'it', stress: 0 }, { text: x, stress: 2 }, { text: 'or', stress: 0 }, { text: y, stress: 2 }],
  }
}

/** Stable key for a contrast (what the practice log is stored under). */
export const contrastKey = (c: Pick<Contrast, 'a' | 'b'>) => `${c.a}-${c.b}`
