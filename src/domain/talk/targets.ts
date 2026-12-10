// Did the learner use one of today's phrases? (06 §6.4, CONVERSATION-3) Two signals feed one list:
// the agent's silent `target` event (level A only) and a normalised text match on the learner's FINAL lines
// (both levels). Each phrase counts once, whichever signal saw it first.
import { phraseUsed, toWords } from '../../lib/text'

/** Comparable form of a phrase: lower case, no punctuation, no [[marks]], single spaces. */
export const targetKey = (s: string) => toWords(s.replace(/\[\[|\]\]/g, '')).join(' ')

/** The target the agent meant (it may echo it with other casing, punctuation or a word around it), or null. */
export function canonicalTarget(targets: readonly string[], reported: string): string | null {
  const k = targetKey(reported)
  if (!k) return null
  return targets.find(t => targetKey(t) === k) ?? targets.find(t => targetKey(t) && phraseUsed(t, reported)) ?? null
}

export type TargetHit = { said: string } | { reported: string }

/**
 * `used` plus the targets this hit shows (canonical text, no repeats). Returns the SAME array when nothing is new,
 * so it can be a React state updater as is.
 */
export function addUsed(used: readonly string[], targets: readonly string[], hit: TargetHit): readonly string[] {
  const have = new Set(used.map(targetKey))
  const found = 'reported' in hit
    ? [canonicalTarget(targets, hit.reported)].filter((t): t is string => !!t)
    : targets.filter(t => targetKey(t) && phraseUsed(t, hit.said))
  const fresh: string[] = []
  for (const t of found) {
    const k = targetKey(t)
    if (have.has(k)) continue
    have.add(k)
    fresh.push(t)
  }
  return fresh.length ? [...used, ...fresh] : used
}
