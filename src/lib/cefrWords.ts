// Word → CEFR level (A1…C2) from the CEFR-J Vocabulary Profile 1.5 + Octanove C1/C2 (docs/licenses.md `cefrj`).
// The data (src/content/cefr.json, built by scripts/data/build-cefr.ts) holds headwords only, front-coded like
// freq.json; inflections fold back to their headword with freq.ts's lemma rules.
// No static data import on purpose: the table is its own lazy chunk, and scripts/data/* run this file with Node.
import { frontDecode, lemmaCandidates } from './freq'

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = (typeof CEFR_LEVELS)[number]
/** levels[i] = the front-coded headwords at CEFR_LEVELS[i]. */
export type CefrFile = { v: 1; source: string; levels: string[] }
/** headword → level index 0 (A1) … 5 (C2). */
export type CefrTable = Map<string, number>

export function cefrTableOf(file: CefrFile): CefrTable {
  const t: CefrTable = new Map()
  file.levels.forEach((code, i) => { for (const w of frontDecode(code)) if (w && !t.has(w)) t.set(w, i) })
  return t
}

/** Level index of a written form (the form itself, else its most likely listed headword); null = not listed. */
export function levelOf(word: string, table: CefrTable): number | null {
  for (const c of lemmaCandidates(word)) {
    const l = table.get(c)
    if (l !== undefined) return l
  }
  return null
}

export const levelName = (i: number): CefrLevel => CEFR_LEVELS[Math.max(0, Math.min(5, i))]

let loaded: Promise<CefrTable> | null = null
export const loadCefr = (): Promise<CefrTable> =>
  (loaded ??= import('../content/cefr.json').then(m => cefrTableOf((m.default ?? m) as unknown as CefrFile)))
