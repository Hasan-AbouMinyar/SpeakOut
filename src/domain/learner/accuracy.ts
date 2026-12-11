// Accuracy of what you said, sentence by sentence, from the on-device corrector (lib/corrector.ts). Pure functions:
// which sentences to check, which corrections to trust, and the call's summary (error-free sentences, the kinds of
// mistakes, the one to work on). Error-free units are a standard accuracy measure in L2 speech research
// (Foster & Skehan 1996; Housen & Kuiken 2009): unlike counting Ava's notes, every sentence you said is checked.
import { editsOf, mainEdit, TYPE_AR, words, type Edit, type EditType } from './edits'

/** At most this many sentences per call: ~0.3 s each on a phone, so a long call still finishes in seconds. */
export const MAX_SENTENCES = 30
/** A correction that changes more than this share of your words is a rewrite, not a fix: not trusted. */
const MAX_CHANGE = 0.5

const FILLER_START = /^(?:(?:um+|uh+|erm|er|ah|hmm+|okay|ok|so|well|yeah|yes|no|and|but)\b[\s,]*)+/i

/** Your lines → the sentences worth checking: 3–40 words, fillers off the front, no repeats, in order. */
export function sentencesOf(lines: readonly string[], max = MAX_SENTENCES): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of lines) {
    for (let s of line.split(/(?<=[.!?])\s+|\s*[…]+\s*/)) {
      s = s.replace(FILLER_START, '').trim()
      const w = words(s)
      if (w.length < 3 || w.length > 40) continue
      const k = w.join(' ')
      if (seen.has(k)) continue
      seen.add(k)
      out.push(s.charAt(0).toUpperCase() + s.slice(1))
      if (out.length >= max) return out
    }
  }
  return out
}

export type Checked = { said: string; better: string; edits: Edit[]; main: Edit }

/**
 * One sentence and the corrector's version → the mistakes in it, or null when there is nothing to show:
 * the same words (only commas, capitals or spacing differ) or a rewrite that changes too much to be a fix.
 */
export function judge(said: string, better: string): Checked | null {
  const a = words(said), b = words(better)
  const flat = (x: string[]) => x.join('').replace(/'/g, '')
  if (!b.length || flat(a) === flat(b)) return null
  const edits = editsOf(said, better)
  if (!edits.length) return null
  const changed = edits.reduce((n, e) => n + Math.max(words(e.from).length, words(e.to).length), 0)
  if (changed / Math.max(a.length, 1) > MAX_CHANGE) return null
  return { said, better: tidy(better), edits, main: mainEdit(edits)! }
}

/** The corrector's tokenizer spaces some apostrophes ("o' clock"): put them back. */
export const tidy = (s: string) => s.replace(/\s+'\s*(?=[a-z])/gi, "'").replace(/\b(\w+)' (s|t|ll|re|ve|d|m|clock)\b/gi, "$1'$2").trim()

export type Accuracy = {
  /** Sentences checked. */
  checked: number
  /** Sentences with no mistake. */
  clean: number
  /** The mistakes, in the order you said them. */
  items: Checked[]
  /** How often each kind of mistake came up (most first). */
  byType: { type: EditType; ar: string; count: number }[]
  /** The kind to work on: the most common main mistake, if it was the main one at least twice. */
  focus: EditType | null
}

export function summarise(pairs: readonly { said: string; better: string }[]): Accuracy {
  const items = pairs.map(p => judge(p.said, p.better)).filter((x): x is Checked => x !== null)
  const counts = new Map<EditType, number>()
  for (const it of items) for (const e of it.edits) counts.set(e.type, (counts.get(e.type) ?? 0) + 1)
  const byType = [...counts].map(([type, count]) => ({ type, ar: TYPE_AR[type], count })).sort((x, y) => y.count - x.count)
  // The focus: the kind that was the MAIN mistake most often (a missing "the" next to a wrong verb is not the lesson).
  const mains = new Map<EditType, number>()
  for (const it of items) mains.set(it.main.type, (mains.get(it.main.type) ?? 0) + 1)
  const top = [...mains].sort((x, y) => y[1] - x[1])[0]
  return {
    checked: pairs.length,
    clean: pairs.length - items.length,
    items,
    byType,
    focus: top && top[1] >= 2 && top[0] !== 'other' ? top[0] : null,
  }
}

// The level from the share of error-free sentences lives in cefr.ts (accuracyLevel): the level code loads on the
// first screen, and must not pull this file's classifier with it.
export { accuracyLevel, MIN_FOR_LEVEL } from './cefr'

/** What the call row keeps: small, enough for the mistake map and the level (no full sentences of clean ones). */
export type AccuracyRow = { checked: number; clean: number; mistakes: { said: string; better: string; type: EditType; kind: string; why_ar: string }[] }

export const toRow = (a: Accuracy): AccuracyRow => ({
  checked: a.checked,
  clean: a.clean,
  mistakes: a.items.map(i => ({ said: i.said, better: i.better, type: i.main.type, kind: i.main.kind, why_ar: i.main.whyAr })),
})

/** Most worth practising first: the verb before small words, style last (same order as mainEdit). */
const PRACTICE_ORDER: EditType[] = ['tense', 'agree', 'question', 'form', 'subject', 'pronoun', 'prep', 'article', 'compare', 'plural', 'adjective', 'word', 'order']
export const MAX_PRACTICE = 5

/**
 * The call's mistakes that become «صلّح جملتك» cards: at most `max`, the most important kinds first, never a vague
 * "other" rewrite, and never a sentence Ava already noted (her notes are saved on their own).
 */
export function toPractice(a: Accuracy, noted: readonly string[] = [], max = MAX_PRACTICE) {
  const key = (s: string) => words(s).join(' ')
  const skip = noted.map(key).filter(Boolean)
  return a.items
    .filter(i => i.main.type !== 'other' && !skip.some(k => key(i.said).includes(k) || k.includes(key(i.said))))
    .sort((x, y) => PRACTICE_ORDER.indexOf(x.main.type) - PRACTICE_ORDER.indexOf(y.main.type))
    .slice(0, max)
    .map(i => ({ kind: i.main.kind, said: i.said, better: i.better, why_ar: i.main.whyAr, edit: { type: i.main.type, from: i.main.from, to: i.main.to } }))
}
