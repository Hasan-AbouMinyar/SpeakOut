// Lexical range of YOUR speech: which CEFR levels your own words come from, and how varied they are.
// Error counts alone (mastery.ts) can't see this: a learner who only ever says "good", "big", "very" makes
// no word mistakes and still sounds A2. Lexical sophistication (share of words beyond the basic levels)
// and lexical diversity (MATTR) are the two standard measures of vocabulary in L2 speech research
// (Laufer & Nation 1995; Covington & McFall 2010; Kyle & Crossley 2015).
// Pure: the word → level lookup is passed in (src/lib/cefrWords.ts holds the CEFR-J table).
import { isStopword } from './stopwords'
import { lemmaCandidates } from '../../lib/freq'
import { interp } from './cefr'

/** Level index of a word: 0 = A1 … 5 = C2; null = not on the list (names, typos, slang). */
export type LevelOf = (word: string) => number | null

export type LexProfile = {
  tokens: number
  /** Content tokens (no function words) found on the list. */
  listed: number
  /** Listed content tokens per level, A1…C2. */
  counts: number[]
  /** Share of listed content tokens at B1 or above (lexical sophistication). */
  beyondBasic: number
  /** Moving-average type-token ratio, window 50; null under 50 tokens. */
  mattr: number | null
  /** Your strongest words this time: distinct, B1 or above, highest level first. */
  strong: { word: string; level: number }[]
  /** On the 0–6 CEFR scale (cefr.ts); null when there is too little speech to judge. */
  value: number | null
}

const WINDOW = 50
/** Too little to judge below this (the same floor as the other call evidence). */
export const MIN_TOKENS = 40
const MIN_LISTED = 15
const FILLERS = new Set(['yeah', 'yes', 'yep', 'nope', 'um', 'uh', 'erm', 'hmm', 'mm', 'ah', 'eh', 'like', 'well', 'okay', 'ok', 'gonna', 'wanna'])

export const tokensOf = (text: string) =>
  text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? []

/** Moving-average type-token ratio: the mean TTR of every 50-word window. Length-independent. */
export function mattr(tokens: string[], window = WINDOW): number | null {
  if (tokens.length < window) return null
  const seen = new Map<string, number>()
  let types = 0, sum = 0
  for (let i = 0; i < tokens.length; i++) {
    const add = tokens[i]
    const n = seen.get(add) ?? 0
    if (n === 0) types++
    seen.set(add, n + 1)
    if (i >= window) {
      const drop = tokens[i - window]
      const m = seen.get(drop)! - 1
      seen.set(drop, m)
      if (m === 0) types--
    }
    if (i >= window - 1) sum += types / window
  }
  return sum / (tokens.length - window + 1)
}

/** Share of B1+ content words → scale. Rough anchors from learner corpora; diversity nudges it ±0.3. */
export const fromBeyondBasic = (share: number) => interp(share, [[0.04, 1], [0.12, 2], [0.24, 3], [0.34, 4], [0.46, 5.2]])
const diversityNudge = (m: number | null) => (m === null ? 0 : interp(m, [[0.55, -0.3], [0.68, 0], [0.8, 0.3]]))

export function lexProfile(text: string | string[], levelOf: LevelOf): LexProfile {
  const tokens = (Array.isArray(text) ? text : [text]).flatMap(tokensOf)
  const counts = [0, 0, 0, 0, 0, 0]
  const best = new Map<string, number>()
  for (const t of tokens) {
    if (isStopword(t) || FILLERS.has(t)) continue
    const l = levelOf(t)
    if (l === null) continue
    counts[l]++
    if (l >= 2) best.set(t, l)
  }
  const listed = counts.reduce((a, b) => a + b, 0)
  const beyondBasic = listed ? counts.slice(2).reduce((a, b) => a + b, 0) / listed : 0
  const m = mattr(tokens)
  const value = tokens.length >= MIN_TOKENS && listed >= MIN_LISTED
    ? Math.max(0, Math.min(5.99, fromBeyondBasic(beyondBasic) + diversityNudge(m)))
    : null
  const strong = [...best].map(([word, level]) => ({ word, level })).sort((a, b) => b.level - a.level || a.word.localeCompare(b.word)).slice(0, 5)
  return { tokens: tokens.length, listed, counts, beyondBasic, mattr: m, strong, value }
}

// ---------- stronger words ----------

/**
 * Everyday words learners lean on, with stronger choices that fit MOST of the same sentences.
 * Kept to safe swaps: words with many senses ("get", "make", "like", "look") are left out on purpose,
 * because a swap that fits only one sense teaches a mistake.
 */
export const UPGRADES: Record<string, string[]> = {
  good: ['great', 'excellent', 'impressive', 'outstanding'],
  bad: ['terrible', 'awful', 'disappointing', 'poor'],
  big: ['huge', 'large', 'enormous', 'massive', 'significant'],
  small: ['tiny', 'minor', 'slight'],
  happy: ['glad', 'pleased', 'delighted', 'thrilled'],
  sad: ['upset', 'disappointed', 'unhappy', 'miserable'],
  nice: ['pleasant', 'lovely', 'friendly', 'charming'],
  very: ['really', 'extremely', 'incredibly', 'highly'],
  thing: ['matter', 'issue', 'point', 'aspect'],
  think: ['believe', 'feel', 'suppose', 'reckon'],
  say: ['mention', 'explain', 'claim', 'suggest'],
  help: ['support', 'assist'],
  start: ['begin', 'launch'],
  problem: ['issue', 'challenge', 'difficulty'],
  important: ['essential', 'crucial', 'vital', 'key'],
  hard: ['difficult', 'tough', 'tricky', 'challenging'],
  easy: ['simple', 'straightforward'],
  interesting: ['fascinating', 'exciting', 'engaging'],
  boring: ['dull', 'tedious'],
  show: ['demonstrate', 'reveal'],
  need: ['require'],
  try: ['attempt'],
  change: ['adjust', 'modify', 'transform'],
  maybe: ['perhaps', 'probably', 'possibly'],
  many: ['numerous', 'countless'],
  fast: ['quick', 'rapid', 'swift'],
  tired: ['exhausted', 'drained'],
  angry: ['annoyed', 'frustrated', 'furious'],
  scared: ['afraid', 'nervous', 'terrified'],
  sure: ['certain', 'confident'],
  fix: ['solve', 'resolve', 'repair'],
  buy: ['purchase'],
}

export type Upgrade = { from: string; uses: number; to: { word: string; level: number }[] }

/**
 * Your most-used everyday words, each with up to 3 stronger choices pitched at your level or one above
 * (i + 1: just beyond what you already use). `at` = your vocabulary level index (0 = A1); unknown → B1.
 */
export function upgradesFor(text: string | string[], levelOf: LevelOf, at = 2, n = 2): Upgrade[] {
  const uses = new Map<string, number>()
  for (const t of (Array.isArray(text) ? text : [text]).flatMap(tokensOf)) {
    const head = lemmaCandidates(t).find(c => c in UPGRADES)
    if (head) uses.set(head, (uses.get(head) ?? 0) + 1)
  }
  const out: Upgrade[] = []
  for (const [from, u] of [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const base = levelOf(from) ?? 0
    const all = UPGRADES[from].map(word => ({ word, level: levelOf(word) ?? base + 1 })).filter(x => x.level > base || x.level >= 2)
    const fit = all.filter(x => x.level >= at && x.level <= at + 1)
    const to = (fit.length ? fit : all.sort((a, b) => a.level - b.level)).slice(0, 3)
    if (to.length) out.push({ from, uses: u, to })
    if (out.length >= n) break
  }
  return out
}

/** The lexis evidence for mastery.ts: lines → value on the scale, or null. */
export const rangeOf = (levelOf: LevelOf) => (lines: string[]) => lexProfile(lines, levelOf).value
