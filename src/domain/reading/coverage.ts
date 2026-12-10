// Known-word coverage of a text (04 §4.4, 05 §A.22; Hu & Nation 2000): what share of its words you already know.
// • Light lemmatization: "walked", "walking", "walks" all meet "walk" (lib/freq lemmaCandidates).
// • Function words (the, of, it's…) and names are left out: they say nothing about your vocabulary.
// • A new learner is not shown ~0%: words in the frequency bands that fit your level count as known
//   until your own history says more (the NGSL bands, lib/freq).
// • The badge shows only with enough data (a long enough text, and a level or a real word history).
// Pure and fast (<5 ms per story): one pass, a per-call memo for repeated words.
import { bandOf, lemmaCandidates, type Band as FreqBand, type FreqTable } from '../../lib/freq'
import type { Band } from '../learner/cefr'
import { isStopword } from '../learner/stopwords'

/** Generated input aims at this share of known words, with at most one new item per line (05 §A.22). */
export const TARGET_COVERAGE = 0.95
export const MAX_NEW_PER_LINE = 1
export const MAX_NEW_PER_TEXT = 8
/** Below this many counted words, a percentage is noise. */
export const MIN_COUNTED = 12
/** Without a level, this many known words make the learner's history trustworthy. */
export const MIN_KNOWN = 50

/** Frequency bands a learner at this level is assumed to know (1 spoken core … 5 NGSL 2001+, 6 academic). */
export function assumedFreqBand(level: Band | null): FreqBand {
  switch (level) {
    case 'A1': return 1
    case 'A2': return 3 // NGSL top 1000
    case 'B1': return 4 // NGSL top 2000
    case 'B2': return 5 // all of NGSL
    case 'C1': case 'C2': return 6 // + academic words
    default: return 2 // unknown level: the 500 most frequent words, so a new learner never sees ~0%
  }
}

export type CoverageOpts = {
  /** Words the learner knows (any form, lower-case): their memory cards, owned phrases' words… */
  known?: ReadonlySet<string>
  /** The frequency table (lib/freq loadFreq). Without it only `known` counts. */
  freq?: FreqTable | null
  /** The one level (overall(mastery)); null before any evidence. */
  level?: Band | null
}

/**
 * The learner's known words as a lookup: each word as written, plus its headword when the frequency list has it
 * ("walked" also makes "walk" known). Only for forms that are not headwords themselves, so "news" never makes "new" known.
 */
export function knownSet(words: Iterable<string>, freq: FreqTable | null = null): Set<string> {
  const out = new Set<string>()
  for (const raw of words) {
    const [w, ...rest] = lemmaCandidates(raw)
    if (!w) continue
    out.add(w)
    if (freq && !freq.has(w)) for (const c of rest) if (freq.has(c)) { out.add(c); break }
  }
  return out
}

export type Coverage = {
  ratio: number // 0–1 share of counted words that are known (1 when nothing is counted)
  counted: number // content-word tokens counted
  unknown: string[] // distinct unknown words, as written (lower-case), in order of first appearance
  enough: boolean // enough data to show a badge
}

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g

type Judge = (w: string, sentenceStart: boolean, original: string) => boolean | null

/** One judge per call: `true` known, `false` unknown, `null` not counted. Memoized per word. */
function judge(opts: CoverageOpts): Judge {
  const known = opts.known ?? new Set<string>()
  const freq = opts.freq ?? null
  const upTo = assumedFreqBand(opts.level ?? null)
  const memo = new Map<string, boolean | null>()
  return (w, sentenceStart, original) => {
    // A capitalised word mid-sentence that no list knows is a name (Sami, Tripoli): not vocabulary.
    const name = !sentenceStart && original[0] !== original[0].toLowerCase()
    const key = name ? `^${w}` : w
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    let r: boolean | null
    if (isStopword(w)) r = null
    else {
      const band = freq ? bandOf(w, freq) : 0
      if (lemmaCandidates(w).some(c => known.has(c))) r = true
      else if (band && band <= upTo) r = true
      else r = name && !band ? null : false
    }
    memo.set(key, r)
    return r
  }
}

/** Tokens of one text with their verdicts, sentence starts tracked for the name rule. */
function* verdicts(text: string, j: Judge): Generator<[string, boolean | null]> {
  let last = 0, start = true
  for (const m of text.matchAll(WORD)) {
    if (/[.!?:"“]\s*$/.test(text.slice(last, m.index)) || m.index === 0) start = true
    last = m.index + m[0].length
    const w = m[0].toLowerCase().replace(/’/g, "'")
    yield [w, j(w, start, m[0])]
    start = false
  }
}

export function coverage(text: string, opts: CoverageOpts = {}): Coverage {
  const j = judge(opts)
  let counted = 0, hits = 0
  const unknown = new Set<string>()
  for (const [w, v] of verdicts(text, j)) {
    if (v === null) continue
    counted++
    if (v) hits++
    else unknown.add(w)
  }
  const history = (opts.known?.size ?? 0) >= MIN_KNOWN
  return {
    ratio: counted ? hits / counted : 1,
    counted,
    unknown: [...unknown],
    enough: counted >= MIN_COUNTED && (opts.level != null || history),
  }
}

export type InputFit = { ok: boolean; ratio: number; newWords: string[]; badLines: number[] }

/**
 * Does generated input (a story, a podcast script) fit the learner? ≥95% known, ≤8 new words in all,
 * ≤1 new word per line (05 §A.22; storymaker in 04 §4.4). `badLines`: indexes of lines with too many new words.
 */
export function inputFit(lines: readonly string[], opts: CoverageOpts = {}): InputFit {
  const j = judge(opts)
  let counted = 0, hits = 0
  const all = new Set<string>(), badLines: number[] = []
  lines.forEach((line, i) => {
    const fresh = new Set<string>()
    for (const [w, v] of verdicts(line, j)) {
      if (v === null) continue
      counted++
      if (v) hits++
      else if (!all.has(w)) fresh.add(w) // a word already introduced earlier is not new again
    }
    if (fresh.size > MAX_NEW_PER_LINE) badLines.push(i)
    fresh.forEach(w => all.add(w))
  })
  const ratio = counted ? hits / counted : 1
  return { ok: ratio >= TARGET_COVERAGE && all.size <= MAX_NEW_PER_TEXT && !badLines.length, ratio, newWords: [...all], badLines }
}
