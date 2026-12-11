// «صلّح جملتك»: one of your own mistakes comes back as a review card (pushed output: Swain 1995; uptake:
// Lyster & Ranta 1997). You see the sentence you said, the wrong words marked, and say or type it right.
// Pure rules here; the models are asked by the screen and their answers passed in:
//   the corrector (is your new sentence correct?), the meaning model (does it still say the same?).
import { coverage } from '../lib/text'
import { words } from '../domain/learner/edits'
import type { Verdict } from './rules'

export type FixCard = { said: string; better: string; from: string; to: string }

export type FixReason =
  | 'exact' // the expected correction
  | 'own' // another correct sentence, same meaning, the mistake gone: right, your way
  | 'same' // the same mistake again, in the same place
  | 'close' // most of it
  | 'wrong'

const has = (hay: string[], needle: string[]) => {
  if (!needle.length) return false
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((w, k) => hay[i + k] === w)) return true
  return false
}

const find = (hay: string[], needle: string[]) => {
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((w, k) => hay[i + k] === w)) return i
  return -1
}

/**
 * The mistake as it sat in your sentence, with a neighbour on each side: "i go with" for go → went; for a missing
 * word, the two words it belongs between ("because is" for a missing "it"). Looking for the window, not the bare
 * word, keeps a correct "the" elsewhere in your answer from counting as the same mistake. [] = can't tell.
 */
export function mistakeWindow(card: FixCard): string[] {
  const a = words(card.said), b = words(card.better), f = words(card.from), t = words(card.to)
  if (f.length) {
    const i = find(a, f)
    return i < 0 ? [] : a.slice(Math.max(0, i - 1), Math.min(a.length, i + f.length + 1))
  }
  const j = t.length ? find(b, t) : -1
  if (j <= 0 || j + t.length >= b.length) return []
  const pair = [b[j - 1], b[j + t.length]]
  return find(a, pair) >= 0 ? pair : []
}

/**
 * Was the mistake made again? The wrong words with ONE of their neighbours ("i go" or "go with": you may have
 * changed the rest of the sentence) are in your answer, and the correction is not.
 */
export function sameMistake(card: FixCard, given: string): boolean {
  const g = words(given)
  const win = mistakeWindow(card)
  if (!win.length) return false
  const f = words(card.from)
  const pieces = f.length && win.length > f.length
    ? [win.slice(0, -1), win.slice(1)].filter(p => p.length > f.length || (p.length === f.length && win.length === f.length))
    : [win]
  if (!pieces.some(p => has(g, p))) return false
  const t = words(card.to)
  return !t.length || !has(g, t)
}

/**
 * Your answer to a fix card. `fixed` = the corrector's version of your answer (null: not available);
 * `same` = the meaning model's verdict against the expected sentence (null: not available).
 */
export function judgeFix(card: FixCard, given: string, fixed: string | null, same: boolean | null): { verdict: Verdict; reason: FixReason } {
  const g = words(given), b = words(card.better)
  if (!g.length) return { verdict: 'wrong', reason: 'wrong' }
  const flat = (x: string[]) => x.join(' ').replace(/'/g, '')
  if (flat(g) === flat(b)) return { verdict: 'right', reason: 'exact' }
  if (sameMistake(card, given)) return { verdict: 'wrong', reason: 'same' }
  const cov = coverage(b, g)
  const correct = fixed !== null && flat(words(fixed)) === flat(g)
  // Your own correct sentence: no mistake left (the corrector agrees), and it still says the same thing.
  if (correct && (same === true || (same === null && cov >= 0.75))) return { verdict: 'right', reason: 'own' }
  return cov >= 0.6 ? { verdict: 'near', reason: 'close' } : { verdict: 'wrong', reason: 'wrong' }
}
