// Goodness of Pronunciation (GOP) from a CTC phoneme model, without a separate aligner.
// 1) Forced alignment: CTC Viterbi of the EXPECTED sounds over the model's per-frame log-probabilities
//    (20 ms frames), so every expected sound gets its own frames.
// 2) At each sound's strongest frame: how much of the non-blank probability went to the expected sound
//    (vs. any other sound) → 0–1 confidence; and what the model heard instead.
// 3) Presence: if the model emitted almost nothing but blank around that sound, it was probably dropped.

/** Model tokens that count as each English sound (the model is multilingual and merges some pairs: "əl", "ɑːɹ"). */
export const CANDIDATES: Record<string, string[]> = {
  p: ['p'], b: ['b'], t: ['t', 'ɾ', 'ʔ'], d: ['d', 'ɾ'], k: ['k'], ɡ: ['ɡ'], f: ['f'], v: ['v'], θ: ['θ'], ð: ['ð'],
  s: ['s'], z: ['z'], ʃ: ['ʃ'], ʒ: ['ʒ'], h: ['h'], tʃ: ['tʃ'], dʒ: ['dʒ'], m: ['m'], n: ['n', 'n̩'], ŋ: ['ŋ'],
  l: ['l', 'əl', 'l̩', 'ɫ'], r: ['ɹ', 'r', 'ɚ', 'ɑːɹ', 'ɔːɹ', 'ɛɹ', 'ɪɹ', 'ʊɹ', 'oːɹ'], w: ['w'], j: ['j'],
  i: ['iː', 'i'], ɪ: ['ɪ', 'ᵻ', 'ɪɹ'], ɛ: ['ɛ', 'ɛɹ', 'e'], æ: ['æ', 'a'], ɑ: ['ɑː', 'ɑ', 'ɑːɹ', 'ɒ', 'ɔː', 'ʌ'],
  ɔ: ['ɔː', 'ɔ', 'ɑː', 'ɔːɹ', 'oːɹ', 'ɒ'], ʊ: ['ʊ', 'ʊɹ'], u: ['uː', 'u'], ʌ: ['ʌ', 'ə', 'ɐ'],
  ə: ['ə', 'ɐ', 'ᵻ', 'əl', 'ɚ', 'ɪ', 'ʌ'], ɜ: ['ɜː', 'ɜ', 'ɚ'], eɪ: ['eɪ', 'e', 'eː'], oʊ: ['oʊ', 'o', 'oː', 'əʊ'],
  aɪ: ['aɪ'], aʊ: ['aʊ'], ɔɪ: ['ɔɪ'],
}

export type LogProbs = { data: Float32Array; T: number; V: number; blank: number }
export type Aligned = { unit: string; frames: [number, number]; peak: number }
export type PhoneScore = {
  unit: string
  score: number // 0–1: share of the sound's evidence that was the expected sound
  presence: number // 0–1: was any sound there at all?
  heard: string | null // the model's best other sound when it disagrees
  start: number; end: number // seconds
}

export const FRAME_SEC = 0.02

/** CTC forced alignment (Viterbi). Returns the frame span of every expected unit, or null if impossible. */
export function align(lp: LogProbs, units: string[], tokenIds: (u: string) => number[]): Aligned[] | null {
  const { data, T, V, blank } = lp
  const N = units.length
  if (!N || T < N) return null
  const ids = units.map(tokenIds)
  // Emission of a unit at frame t = best of its candidate tokens.
  const emit = (n: number, t: number) => { let m = -Infinity; for (const id of ids[n]) { const v = data[t * V + id]; if (v > m) m = v }; return m }
  const S = 2 * N + 1 // blank, u0, blank, u1, …, blank
  const NEG = -1e30
  let prev = new Float64Array(S).fill(NEG)
  const back = new Int32Array(T * S)
  const e = (s: number, t: number) => (s % 2 === 0 ? data[t * V + blank] : emit((s - 1) >> 1, t))
  prev[0] = e(0, 0); prev[1] = e(1, 0)
  for (let t = 1; t < T; t++) {
    const cur = new Float64Array(S).fill(NEG)
    for (let s = 0; s < S; s++) {
      let best = prev[s], from = s
      if (s >= 1 && prev[s - 1] > best) { best = prev[s - 1]; from = s - 1 }
      // Skip over a blank between two different units.
      if (s >= 2 && s % 2 === 1 && units[(s - 1) >> 1] !== units[(s - 3) >> 1] && prev[s - 2] > best) { best = prev[s - 2]; from = s - 2 }
      if (best <= NEG) continue
      cur[s] = best + e(s, t)
      back[t * S + s] = from
    }
    prev = cur
  }
  let s = prev[S - 1] >= prev[S - 2] ? S - 1 : S - 2
  if (prev[s] <= NEG) return null
  const span: [number, number][] = units.map(() => [-1, -1])
  for (let t = T - 1; t >= 0; t--) {
    if (s % 2 === 1) { const n = (s - 1) >> 1; if (span[n][1] < 0) span[n][1] = t; span[n][0] = t }
    if (t > 0) s = back[t * S + s]
  }
  return units.map((unit, n) => {
    let peak = span[n][0], pv = -Infinity
    for (let t = span[n][0]; t <= span[n][1]; t++) { const v = emit(n, t); if (v > pv) { pv = v; peak = t } }
    return { unit, frames: span[n], peak }
  })
}

/** Score every aligned unit. `vocab[id]` = token string. */
export function gop(lp: LogProbs, aligned: Aligned[], tokenIds: (u: string) => number[], vocab: string[]): PhoneScore[] {
  const { data, V, blank } = lp
  const mass = (t: number, cand: Set<number>) => {
    let tot = 0, exp = 0
    for (let v = 0; v < V; v++) {
      if (v === blank) continue
      const p = Math.exp(data[t * V + v])
      tot += p
      if (cand.has(v)) exp += p
    }
    return { tot, exp }
  }
  return aligned.map(a => {
    const cand = new Set(tokenIds(a.unit))
    // Evidence FOR the sound: its strongest frame, allowing one frame either side (CTC spikes drift,
    // and merged tokens like "əl" cover two sounds with one spike).
    const lo = Math.max(0, a.frames[0] - 1), hi = Math.min(lp.T - 1, a.frames[1] + 1)
    let bestExp = 0, totThere = 0
    for (let t = lo; t <= hi; t++) { const m = mass(t, cand); if (m.exp > bestExp) { bestExp = m.exp; totThere = m.tot } }
    // Evidence of ANY sound inside its own span (what was actually said there).
    let ownTot = 0, ownFrame = a.frames[0]
    for (let t = a.frames[0]; t <= a.frames[1]; t++) { const m = mass(t, cand); if (m.tot > ownTot) { ownTot = m.tot; ownFrame = t } }
    const denom = Math.max(totThere, ownTot)
    const score = denom > 1e-6 ? Math.min(1, bestExp / denom) : 0
    let heard: string | null = null
    if (score < 0.5) {
      let m = -Infinity, arg = -1
      for (let v = 0; v < V; v++) { if (v === blank || cand.has(v)) continue; const x = data[ownFrame * V + v]; if (x > m) { m = x; arg = v } }
      heard = arg >= 0 ? vocab[arg] : null
    }
    return { unit: a.unit, score, presence: Math.min(1, Math.max(ownTot, totThere)), heard, start: a.frames[0] * FRAME_SEC, end: (a.frames[1] + 1) * FRAME_SEC }
  })
}

/**
 * A word the dictionary doesn't know (a name, a number, "um" in free speech): one placeholder unit that accepts any
 * sound, so the forced alignment walks over the word instead of failing the whole line. It is never scored.
 */
export const ANY = '*'
const SPECIAL = /^(<.*>|\||\s*)$/ // <pad> (blank), <s>, </s>, <unk>, word separator

/** Build the token lookup once per vocabulary. A unit "u|ə" accepts either sound (weak forms: "to" → tə). */
export function tokenLookup(vocab: string[]) {
  const id = new Map(vocab.map((t, i) => [t, i]))
  const cache = new Map<string, number[]>()
  return (u: string) => {
    let ids = cache.get(u)
    if (!ids && u === ANY) {
      ids = vocab.flatMap((t, i) => (t === undefined || SPECIAL.test(t) ? [] : [i]))
      cache.set(u, ids)
    }
    if (!ids) {
      const toks = u.split('|').flatMap(x => CANDIDATES[x] ?? [x])
      ids = [...new Set(toks.map(t => id.get(t)).filter((x): x is number => x !== undefined))]
      cache.set(u, ids)
    }
    return ids
  }
}

const VOWEL_UNITS = new Set(['i', 'ɪ', 'ɛ', 'æ', 'ɑ', 'ɔ', 'ʊ', 'u', 'ʌ', 'ə', 'ɜ', 'eɪ', 'oʊ', 'aɪ', 'aʊ', 'ɔɪ'])
export const isVowel = (u: string) => VOWEL_UNITS.has(u.split('|')[0])

/**
 * good / close / wrong. Calibrated on real recordings (native vs Arabic-accented):
 * consonant errors score < 0.35 (p→b 0.01–0.33, v→f 0–0.07), clean consonants ≥ 0.78;
 * vowels are fuzzier (clean 0.6–0.9, so only < 0.2 is a clear miss).
 */
export function verdict(unit: string, score: number): 'good' | 'close' | 'wrong' {
  const wrong = isVowel(unit) ? 0.2 : 0.38
  return score < wrong ? 'wrong' : score < 0.6 ? 'close' : 'good'
}
