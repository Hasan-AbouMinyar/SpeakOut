// Real pronunciation analysis, sound by sound.
// 1) A phoneme model (wav2vec2 trained to output IPA, running in a Web Worker on this device) hears WHAT SOUNDS you made
//    — it does not autocorrect to dictionary words like speech-to-text does.
// 2) The CMU Pronouncing Dictionary says what sounds each word SHOULD have.
// 3) A weighted alignment compares the two and gives every word a score plus the exact sound mistakes.

export type SoundIssue = { expected: string; heard: string } // heard '' = sound missing; expected '' = extra sound added
export type PhoneMark = { unit: string; score: number; verdict: 'good' | 'close' | 'wrong'; heard: string | null }
// ok is null until checked against the native voice reading the same line (see sounds.ts):
// the same measurement on both sides cancels out its own bias.
export type StressMark = { syllables: string[]; expected: number; heard: number; ok: boolean | null; prominence: number[] }
export type WordSound = {
  word: string; score: number | null; expected: string[]; heard: string[]; issues: SoundIssue[]
  phones?: PhoneMark[] // per-sound confidence (CTC-GOP), when the deep analysis ran
  stress?: StressMark // which syllable you stressed vs the dictionary (2+ syllable words)
  start?: number; end?: number // seconds in your recording
}

// ---------- Expected sounds (CMUdict ARPAbet → IPA) ----------

const ARPA: Record<string, string[]> = {
  AA: ['ɑ'], AE: ['æ'], AH: ['ʌ'], AH0: ['ə'], AO: ['ɔ'], AW: ['aʊ'], AY: ['aɪ'], B: ['b'], CH: ['tʃ'], D: ['d'], DH: ['ð'],
  EH: ['ɛ'], ER: ['ɜ', 'r'], ER0: ['ə', 'r'], EY: ['eɪ'], F: ['f'], G: ['ɡ'], HH: ['h'], IH: ['ɪ'], IY: ['i'], JH: ['dʒ'], K: ['k'],
  L: ['l'], M: ['m'], N: ['n'], NG: ['ŋ'], OW: ['oʊ'], OY: ['ɔɪ'], P: ['p'], R: ['r'], S: ['s'], SH: ['ʃ'], T: ['t'], TH: ['θ'],
  UH: ['ʊ'], UW: ['u'], V: ['v'], W: ['w'], Y: ['j'], Z: ['z'], ZH: ['ʒ'],
}

let dict: Record<string, string> | null = null
export async function loadDict() {
  if (!dict) dict = (await import('cmu-pronouncing-dictionary')).dictionary // ~4.7 MB, loaded only when analysis runs
  return dict
}

export function expectedSounds(word: string, d: Record<string, string>): string[] | null {
  const w = word.toLowerCase().replace(/[^a-z']/g, '')
  const arpa = d[w] ?? d[w.replace(/'s$/, '')]
  if (!arpa) return null
  return arpa.split(' ').flatMap(p => {
    const base = p.replace(/\d/, '')
    if (base === 'AH' && p.endsWith('0')) return ARPA.AH0
    if (base === 'ER' && p.endsWith('0')) return ARPA.ER0
    return ARPA[base] ?? []
  })
}

/** Sounds + dictionary stress per sound (1 primary, 2 secondary, 0 unstressed; -1 consonant; -2 r of ER). */
export function expectedDetailed(word: string, d: Record<string, string>): { units: string[]; stress: number[] } | null {
  const w = word.toLowerCase().replace(/[^a-z']/g, '')
  const arpa = d[w] ?? d[w.replace(/'s$/, '')]
  if (!arpa) return null
  const units: string[] = [], stress: number[] = []
  for (const p of arpa.split(' ')) {
    const base = p.replace(/\d/, ''), digit = p.match(/\d/)?.[0]
    const ipa = base === 'AH' && digit === '0' ? ARPA.AH0 : base === 'ER' && digit === '0' ? ARPA.ER0 : ARPA[base] ?? []
    // -2 marks the r of an r-coloured vowel (ER): British speakers drop it, and that's fine.
    ipa.forEach((u, k) => { units.push(u); stress.push(k > 0 && base === 'ER' ? -2 : digit !== undefined && k === 0 ? Number(digit) : -1) })
  }
  return { units, stress }
}

// ---------- Heard sounds (model IPA tokens → comparable units) ----------

const UNITS = new Set(['tʃ', 'dʒ', 'aɪ', 'aʊ', 'eɪ', 'oʊ', 'ɔɪ'])

export function normalizeHeard(tokens: string[]): string[] {
  const out: string[] = []
  for (let t of tokens) {
    t = t.replace(/ː/g, '').replace(/ɹ/g, 'r').replace(/ɾ/g, 't').replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ɜr').replace(/g/g, 'ɡ')
    if (t === 'l̩' || t === 'n̩' || t === 'm̩') { out.push('ə', t[0]); continue }
    // Split r-coloured vowels ("ɑr") into vowel + r, keep diphthongs/affricates whole.
    if (t.length > 1 && t.endsWith('r') && !['tʃ', 'dʒ'].includes(t)) { out.push(t.slice(0, -1), 'r'); continue }
    if (t === 'o' || t === 'əʊ') t = 'oʊ'
    // Any other multi-sound token ("əl", "ən") is split into its sounds; real units stay whole.
    if (t.length > 1 && !UNITS.has(t)) { out.push(...[...t].filter(c => !/[̀-ͯ]/.test(c)).map(c => (c === 'ɐ' ? 'ə' : c))); continue }
    if (t === 'e') t = 'eɪ'
    if (t === 'ᵻ' || t === 'ɨ') t = 'ɪ'
    if (t === 'ɐ') t = 'ə'
    if (t === 'ʔ') t = 't'
    if (t) out.push(t)
  }
  return out
}

// ---------- How different two sounds are (0 same … 1 different) ----------

const NEAR: string[][] = [
  ['ə', 'ʌ', 'ɜ'], // weak/central vowels: interchangeable in natural speech
  ['ɑ', 'ɔ', 'ɒ', 'a'],
  ['ʊ', 'u'], ['ɪ', 'i'], ['ɛ', 'æ', 'eɪ'], ['oʊ', 'ɔ'],
  ['t', 'd'], // flapped t (better, water)
]
function cost(a: string, b: string) {
  if (a === b) return 0
  for (const g of NEAR) if (g.includes(a) && g.includes(b)) return ['ə', 't', 'ɑ'].includes(g[0]) ? 0.15 : 0.5 // ɑ/ɔ merge in US English
  return 1
}

// Small words are naturally reduced in fluent speech ("to" → tə): their vowels may be weak without penalty.
export const WEAK = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'for', 'from', 'at', 'as', 'can', 'was', 'were', 'but', 'that', 'than', 'you', 'your', 'some', 'have', 'has', 'do', 'does', 'or', 'are', 'he', 'she', 'we', 'me', 'be', 'by', 'my', 'into'])
export const VOWELS = new Set(['ə', 'ʌ', 'ɜ', 'ɑ', 'ɔ', 'ɒ', 'a', 'ʊ', 'u', 'ɪ', 'i', 'ɛ', 'æ', 'eɪ', 'oʊ', 'aɪ', 'aʊ', 'ɔɪ'])
const costIn = (word: string, a: string, b: string) =>
  WEAK.has(word.toLowerCase().replace(/[^a-z]/g, '')) && VOWELS.has(a) && VOWELS.has(b) ? Math.min(cost(a, b), 0.15) : cost(a, b)

/**
 * Align expected sounds (all words, in order) with heard sounds; attribute cost to each word.
 * Weighted edit distance: substitutions by sound distance, missing sound = 1, extra sound = 0.6
 * (Arabic speakers often add a vowel between consonants: "s-treet" → "is-treet").
 */
/** A word counts as mispronounced below this score (clean speech scores ≥ 0.9 in tests). */
export const SOUND_PASS = 0.8

// ---------- The one source of result thresholds (ADR-008) ----------

/** ok ≥ 0.9 · close 0.7–0.9 · miss < 0.7. First guesses: calibrate after ~200 logged attempts (db.attempts). */
export const TIER_OK = 0.9
export const TIER_CLOSE = 0.7
/** The run's progress gate: unchanged at 0.8 until the run is taken apart (R3.8). Only sound and colour follow tier(). */
export const RUN_GATE = 0.8

export type Tier = 'ok' | 'close' | 'miss'
/** A 0–1 score → the outcome every screen shows, colours and sounds the same way. */
export const tier = (score: number): Tier => (score >= TIER_OK ? 'ok' : score >= TIER_CLOSE ? 'close' : 'miss')

/**
 * A read-aloud line in the run is done when it is clean (ok), or when you reached its end at or above RUN_GATE:
 * then it passes but says "close" (amber + rising sound). null = keep reading.
 */
export function lineOutcome(score: number, reachedEnd: boolean): 'ok' | 'close' | null {
  const t = tier(score)
  if (t === 'ok') return 'ok'
  return reachedEnd && score >= RUN_GATE ? 'close' : null
}

export function scoreWords(words: string[], expected: (string[] | null)[], heardRaw: string[]): WordSound[] {
  const heard = normalizeHeard(heardRaw)
  const E: { s: string; w: number }[] = []
  expected.forEach((ph, w) => ph?.forEach(s => E.push({ s, w })))
  const n = E.length, m = heard.length
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1))
  // The very first sound is often clipped by the recorder starting late: missing it costs little.
  const del = (i: number, j: number) => (i === 1 && j === 0 ? 0.3 : 1)
  const sub = (i: number, j: number) => costIn(words[E[i - 1].w], E[i - 1].s, heard[j - 1])
  for (let i = 1; i <= n; i++) D[i][0] = D[i - 1][0] + del(i, 0)
  for (let j = 1; j <= m; j++) D[0][j] = j * 0.6
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    D[i][j] = Math.min(D[i - 1][j] + del(i, j), D[i][j - 1] + 0.6, D[i - 1][j - 1] + sub(i, j))

  const res: WordSound[] = words.map((word, w) => ({ word, score: expected[w] ? 1 : null, expected: expected[w] ?? [], heard: [], issues: [] }))
  const spent = words.map(() => 0)
  let i = n, j = m
  let lastWord = E.length ? E[n - 1].w : 0
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + sub(i, j)) {
      const c = sub(i, j), w = E[i - 1].w
      res[w].heard.unshift(heard[j - 1])
      spent[w] += c
      if (c >= 0.5) res[w].issues.unshift({ expected: E[i - 1].s, heard: heard[j - 1] })
      lastWord = w; i--; j--
    } else if (i > 0 && D[i][j] === D[i - 1][j] + del(i, j)) {
      const w = E[i - 1].w
      spent[w] += del(i, j)
      if (del(i, j) >= 1) res[w].issues.unshift({ expected: E[i - 1].s, heard: '' })
      lastWord = w; i--
    } else {
      const w = i > 0 ? E[i - 1].w : lastWord // extra sound: charge the word it sits in/next to
      res[w].heard.unshift(heard[j - 1])
      spent[w] += 0.6
      res[w].issues.unshift({ expected: '', heard: heard[j - 1] })
      j--
    }
  }
  res.forEach((r, w) => { if (r.score !== null) r.score = Math.max(0, 1 - spent[w] / Math.max(r.expected.length, 1)) })
  return res
}

/** Short Arabic explanation of one sound mistake (the classic Arabic-speaker traps first). */
export function explainIssue(x: SoundIssue): string {
  const k = `${x.expected}>${x.heard}`
  const known: Record<string, string> = {
    'p>b': 'قلت b بدل p — p بنفخة هوا وبدون صوت من الحنجرة.',
    'v>f': 'قلت f بدل v — v نفس f لكن مع اهتزاز في الحنجرة.',
    'θ>s': 'قلت s بدل th — طلّع طرف لسانك بين أسنانك (ث).', 'θ>t': 'قلت t بدل th — طلّع طرف لسانك بين أسنانك (ث).',
    'ð>z': 'قلت z بدل th — طلّع لسانك بين أسنانك (ذ).', 'ð>d': 'قلت d بدل th — طلّع لسانك بين أسنانك (ذ).',
    'ɪ>i': 'مددت الصوت: هنا "إ" قصيرة (ship مش sheep).', 'i>ɪ': 'قصّرت الصوت: هنا "إي" طويلة (sheep مش ship).',
    'tʃ>ʃ': 'قلت ش بدل تش.', 'ʒ>dʒ': 'قلت ج بدل ژ (مثل vision).', 'ŋ>n': 'نهاية ng من الأنف، مش n.',
    'w>v': 'قلت v بدل w — دوّر شفايفك (وو).', 'r>': 'نسيت صوت r.',
  }
  if (known[k]) return known[k]
  if (!x.expected) return VOWELS.has(x.heard)
    ? `زدت صوت /${x.heard}/ — ما فيش حرف متحرك هنا، اربط الحروف مع بعض.`
    : `زدت صوت /${x.heard}/ ما هوش في الكلمة.`
  if (!x.heard) return `ناقص صوت /${x.expected}/.`
  return `قلت /${x.heard}/ بدل /${x.expected}/.`
}
