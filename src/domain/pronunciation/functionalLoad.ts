// Which sound to practise first (05 §A.20): functional load × the learner's own error rate.
// Functional load (Munro & Derwing 1995, 2006; Brown 1988; Catford 1987): how many words a contrast keeps apart,
// so how much a slip costs intelligibility. For an Arabic speaker the order is /p/–/b/, /v/–/f/, /ɪ/–/e/,
// consonant clusters (an added vowel: "espeak", "fillim"), and only then /θ ð/ (low load: "think" said "sink" is understood).
// We rank clarity, never "accent". Pure: callers pass the stored sound-issue rows (db.sounds), nothing is read here.

/** A contrast the learner mixes up. Issue keys `expected>heard` in either direction map to the same one. */
export type Contrast = 'p-b' | 'v-f' | 'ɪ-e' | 'cluster' | 'i-ɪ' | 'w-v' | 'tʃ-ʃ' | 'drop' | 'ŋ-n' | 'θ' | 'ð' | 'ʒ-dʒ' | 'other'

/**
 * Relative functional load, 0–1 (higher = costs more words). The order is the rule of 05 §A.20;
 * the gaps between values only matter against error counts, see `priority`.
 */
export const FUNCTIONAL_LOAD: Record<Contrast, number> = {
  'p-b': 1, // pin/bin, pack/back, cap/cab: the highest-load consonant pair Arabic lacks
  'v-f': 0.9, // van/fan, very/ferry, leave/leaf
  'ɪ-e': 0.85, // bit/bet, pin/pen, sit/set
  cluster: 0.8, // an added vowel breaks the word's shape ("street" → "sitreet"): heavy on intelligibility
  'i-ɪ': 0.7, // sheep/ship: high load but often rescued by context
  'w-v': 0.6,
  'tʃ-ʃ': 0.5,
  drop: 0.5, // a consonant left out
  other: 0.45,
  'ŋ-n': 0.4,
  θ: 0.3, // think → sink / tink: low load, comes last
  ð: 0.25, // this → zis / dis: lower still (mostly function words)
  'ʒ-dʒ': 0.2,
}

/** Learner-facing names (Arabic UI, IPA inside). */
export const CONTRAST_AR: Record<Contrast, string> = {
  'p-b': '/p/ و /b/', 'v-f': '/v/ و /f/', 'ɪ-e': '/ɪ/ و /e/', cluster: 'الحروف الساكنة المتلاصقة', 'i-ɪ': '/i/ الطويلة و /ɪ/ القصيرة',
  'w-v': '/w/ و /v/', 'tʃ-ʃ': '/tʃ/ و /ʃ/', drop: 'صوت ناقص', other: 'صوت آخر', 'ŋ-n': '/ŋ/ و /n/', θ: '/θ/ (ث)', ð: '/ð/ (ذ)', 'ʒ-dʒ': '/ʒ/ و /dʒ/',
}

const VOWEL = /^(?:ə|ʌ|ɜ|ɑ|ɔ|ɒ|a|ʊ|u|ɪ|i|ɛ|e|æ|eɪ|oʊ|aɪ|aʊ|ɔɪ)$/
const PAIRS: [Contrast, string, string][] = [
  ['p-b', 'p', 'b'], ['v-f', 'v', 'f'], ['ɪ-e', 'ɪ', 'ɛ'], ['ɪ-e', 'ɪ', 'e'], ['i-ɪ', 'i', 'ɪ'], ['w-v', 'w', 'v'],
  ['tʃ-ʃ', 'tʃ', 'ʃ'], ['ŋ-n', 'ŋ', 'n'], ['ʒ-dʒ', 'ʒ', 'dʒ'],
]

/** The contrast behind one stored issue key (`expected>heard`; '' = missing or added sound). */
export function contrastOf(key: string): Contrast {
  const [expected = '', heard = ''] = key.split('>')
  if (!expected) return VOWEL.test(heard) ? 'cluster' : 'other' // an added vowel splits a cluster (epenthesis)
  if (expected === 'θ' || expected === 'ð') return expected
  for (const [c, a, b] of PAIRS) if ((expected === a && heard === b) || (expected === b && heard === a)) return c
  if (!heard) return VOWEL.test(expected) ? 'other' : 'drop'
  return 'other'
}

/**
 * Priority of a contrast: load × error rate. The count is damped (log), so a low-load sound needs far more
 * slips to jump ahead: at equal counts the 05 §A.20 order always holds.
 */
export const priority = (c: Contrast, count: number) => FUNCTIONAL_LOAD[c] * Math.log2(1 + Math.max(0, count))

/** The stored shape (db.sounds), structural so this file never imports the database. */
export type SoundRow = { key: string; count: number; words: readonly string[]; at?: number }

export type RankedSound = {
  contrast: Contrast
  /** The most frequent issue key of the contrast (e.g. 'p>b'), for drills and `explainIssue`. */
  key: string
  /** All slips of the contrast, both directions (drives the ranking). */
  count: number
  /** Slips of `key` alone: use this when the text names the direction ("you said /b/ for /p/ N times"). */
  keyCount: number
  /** Example words, most recent rows first, deduplicated (≤6). */
  words: string[]
  priority: number
}

/**
 * Merge issue rows by contrast and rank them, highest priority first (ties: higher load, then more recent).
 * `minCount`: slips needed before a contrast is worth a drill (one slip is noise).
 */
export function rankSounds(rows: readonly SoundRow[], minCount = 2): RankedSound[] {
  const groups = new Map<Contrast, { rows: SoundRow[]; count: number; at: number }>()
  for (const raw of rows) {
    // Stored rows can be old or corrupt: never let a bad count or missing words poison the ranking.
    if (!raw || typeof raw.key !== 'string') continue
    const count = Number.isFinite(raw.count) && raw.count > 0 ? raw.count : 0
    const r: SoundRow = { key: raw.key, count, words: Array.isArray(raw.words) ? raw.words.filter(w => typeof w === 'string' && w) : [], at: Number.isFinite(raw.at) ? raw.at : 0 }
    const c = contrastOf(r.key)
    const g = groups.get(c) ?? { rows: [], count: 0, at: 0 }
    g.rows.push(r)
    g.count += r.count
    g.at = Math.max(g.at, r.at ?? 0)
    groups.set(c, g)
  }
  const out: { r: RankedSound; at: number }[] = []
  for (const [contrast, g] of groups) {
    if (g.count < minCount) continue
    const top = g.rows.reduce((a, b) => (b.count > a.count ? b : a))
    const words = [...new Set([...g.rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).flatMap(r => r.words))].slice(0, 6)
    out.push({ r: { contrast, key: top.key, count: g.count, keyCount: top.count, words, priority: priority(contrast, g.count) }, at: g.at })
  }
  out.sort((a, b) => b.r.priority - a.r.priority || FUNCTIONAL_LOAD[b.r.contrast] - FUNCTIONAL_LOAD[a.r.contrast] || b.at - a.at)
  return out.map(o => o.r)
}
