// Mirror lines mark key phrases as [[phrase]]; while the learner recalls them, those words are covered.
// One mark per word of the plain line (the words SayLine shows), so the reader can cover exactly those.
import { splitMarked } from '../lib/text'

/** null = shown; otherwise the covered phrase, and whether this word starts it (where its hint goes). */
export type CoverMark = { phrase: string; first: boolean } | null

export function coverMarks(line: string): CoverMark[] {
  const owner: (string | null)[] = []
  let plain = ''
  for (const p of splitMarked(line)) {
    plain += p.text
    for (let i = 0; i < p.text.length; i++) owner.push(p.phrase ? p.text : null)
  }
  const out: CoverMark[] = []
  let prev: string | null = null
  for (const m of plain.matchAll(/\S+/g)) {
    const phrase = owner.slice(m.index, m.index + m[0].length).find(Boolean) ?? null
    out.push(phrase ? { phrase, first: phrase !== prev } : null)
    prev = phrase
  }
  return out
}
