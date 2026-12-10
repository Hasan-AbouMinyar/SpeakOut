// One read line → a full pronunciation report, from the phoneme model's output on this device:
// • every expected sound gets a confidence (CTC forced alignment + GOP, see ctc.ts),
// • extra sounds the learner ADDED ("is-treet") come from the plain decode (phonemes.ts),
// • word stress is measured on the aligned syllables (stress.ts),
// • word timings feed the intonation comparison (prosody.ts).
// The same analysis scores free speech (07 MODELS-4): the expected sounds come from the judge's transcript instead of a
// line to read (freeSpeechWords). No second model and no second GOP.
import { expectedDetailed, normalizeHeard, scoreWords, tier, VOWELS, WEAK, type SoundIssue, type StressMark, type Tier, type WordSound } from '../../lib/phonemes'
import { FILLERS, toWords } from '../../lib/text'
import { align, ANY, gop, isVowel, tokenLookup, verdict, type LogProbs } from './ctc'
import { STRESS_MARGIN, wordStress } from './stress'

export type ModelOutput = { lp: LogProbs; tokens: string[]; pitch: Float32Array; energy: Float32Array }

const lookups = new WeakMap<string[], ReturnType<typeof tokenLookup>>()

/**
 * Words the dictionary doesn't have (names, numbers) — and `ANY` placeholders — are walked over by the alignment
 * and get no score (`score: null`); every other word is scored as usual.
 */
export function analyseLine(words: string[], dict: Record<string, string>, out: ModelOutput, vocab: string[]): WordSound[] {
  const exp = words.map(w => (w === ANY ? null : expectedDetailed(w, dict)))
  const plain = scoreWords(words, exp.map(e => e?.units ?? null), out.tokens)
  if (!exp.some(Boolean)) return plain

  let look = lookups.get(vocab)
  if (!look) { look = tokenLookup(vocab); lookups.set(vocab, look) }
  const units: string[] = [], owner: number[] = []
  exp.forEach((e, w) => {
    if (!e) { units.push(ANY); owner.push(w); return }
    e.units.forEach((u, j) => {
      const weak = WEAK.has(words[w].toLowerCase().replace(/[^a-z]/g, '')) && isVowel(u)
      // Weak forms ("to" → tə, "can" → kən) are correct in fluent speech; so is a non-rhotic "-er".
      units.push(weak ? `${u}|ə|ɪ` : e.stress[j] === -2 ? 'r|ɜ|ɚ|ə' : u)
      owner.push(w)
    })
  })
  const aligned = align(out.lp, units, look)
  if (!aligned) return plain
  const scores = gop(out.lp, aligned, look, vocab)
  const firstSound = units.findIndex(u => u !== ANY)
  // The plain decode charges an unknown word's sounds to its neighbours as "added": no added-vowel claims next to one.
  const nearUnknown = (w: number) => (w > 0 && !exp[w - 1]) || (w + 1 < words.length && !exp[w + 1])

  return words.map((word, w) => {
    const idx = owner.flatMap((o, k) => (o === w ? [k] : []))
    const e = exp[w]
    if (!e) return { word, score: null, expected: [], heard: [], issues: [], start: scores[idx[0]].start, end: scores[idx[0]].end }
    const phones = idx.map(k => {
      const s = scores[k], unit = units[k].split('|')[0]
      let v = verdict(unit, s.score)
      // The very first sound is often clipped by the recorder starting late: never blame it.
      if (k === firstSound && v === 'wrong' && s.presence < 0.3) v = 'close'
      // A non-rhotic r is fine (British English): the r of "-er", or any r after a vowel and
      // not before one ("car", "party").
      if (v === 'wrong' && (units[k].startsWith('r|') || (unit === 'r' && k > 0 && isVowel(units[k - 1]) && !(k + 1 < units.length && owner[k + 1] === w && isVowel(units[k + 1]))))) v = 'close'
      return { unit, score: s.score, verdict: v, heard: v === 'wrong' ? s.heard : null, presence: s.presence }
    })
    const issues: SoundIssue[] = phones.filter(p => p.verdict === 'wrong').map(p => ({
      expected: p.unit,
      heard: p.presence < 0.15 ? '' : (normalizeHeard(p.heard ? [p.heard] : [])[0] ?? ''),
    }))
    // An added vowel between consonants ("is-treet", the classic Arabic-speaker habit) only shows up
    // in the plain decode. Added consonants there are mostly decoding noise, so they're ignored.
    const added = nearUnknown(w) ? [] : plain[w].issues.filter(x => !x.expected && VOWELS.has(x.heard))
    issues.push(...added)
    const ok = phones.map(p => (p.verdict === 'wrong' ? 0 : Math.min(1, p.score / 0.6)))
    let score = ok.reduce((a, b) => a + b, 0) / Math.max(ok.length, 1) - (0.6 * added.length) / Math.max(ok.length, 1)
    if (phones.some(p => p.verdict === 'wrong')) score = Math.min(score, 0.7)
    score = Math.max(0, Math.min(1, score))

    const first = scores[idx[0]], last = scores[idx[idx.length - 1]]
    const start = first.start, end = last.end
    // Syllables = vowels with dictionary stress; each runs until the next vowel starts.
    const vowelsAt = idx.map((k, j) => ({ k, s: e.stress[j] })).filter(x => x.s >= 0)
    const syl = vowelsAt.map((x, j) => ({
      vowel: units[x.k].split('|')[0], stress: x.s as 0 | 1 | 2,
      start: scores[x.k].start,
      nucleus: [scores[x.k].start, scores[x.k].end] as [number, number],
      end: j + 1 < vowelsAt.length ? scores[vowelsAt[j + 1].k].start : end,
    }))
    const st = wordStress(syl, out.pitch, out.energy)
    return {
      word, score, expected: e.units, heard: plain[w].heard, issues,
      phones: phones.map(({ presence: _, ...p }) => p),
      stress: st ? { syllables: syllablesOf(word, syl.length), expected: st.expected, heard: st.heard, ok: null, prominence: st.prominence } : undefined,
      start, end,
    }
  })
}

// ---------- Free speech (07 MODELS-4) ----------

/**
 * The judge's verbatim transcript → the words the sound model should expect, in order.
 * Fillers (hesitation sounds: in the audio, never scored) become `ANY`; unknown words become `ANY` later in analyseLine.
 */
export function freeSpeechWords(transcript: string): string[] {
  return toWords(transcript).map(w => (FILLERS.has(w) ? ANY : w))
}

/** One outcome per scored word, through the one threshold source (ADR-008); null = not scored. */
export const soundTiers = (sounds: readonly WordSound[]): (Tier | null)[] => sounds.map(w => (w.score == null ? null : tier(w.score)))

/**
 * Off for now. Calibration on 10 native neural voices (en-GB/en-US) × 20 multi-syllable words:
 * 2 false alarms and 0 of 2 deliberate mis-stresses caught. Telling a learner "wrong stress" when it
 * isn't teaches the wrong thing, so the card shows WHERE the stress goes, without a verdict, until a
 * better syllable-nucleus measurement lands.
 */
export const STRESS_VERDICTS = false

/**
 * Stress, judged against a native reading of the same line. A mistake only when the native speaker's
 * prominent syllable matches the dictionary (so the measurement works on this word) AND yours is
 * clearly elsewhere. Otherwise we don't claim anything.
 */
export function checkStress(mine: StressMark | undefined, native: StressMark | undefined): StressMark | undefined {
  if (!mine) return mine
  if (!STRESS_VERDICTS) return { ...mine, ok: null }
  if (!native || native.prominence.length !== mine.prominence.length || native.heard !== native.expected) return { ...mine, ok: null }
  const margin = mine.prominence[mine.heard] - mine.prominence[native.heard]
  return { ...mine, ok: !(mine.heard !== native.heard && margin >= STRESS_MARGIN) }
}

/** Rough written syllables for display ("com·pu·ter"): split on vowel groups to match the count. */
export function syllablesOf(word: string, n: number): string[] {
  const w = word.toLowerCase()
  if (n < 2) return [w]
  const groups = [...w.matchAll(/[aeiouy]+/g)].map(m => m.index!)
  // Drop a silent final e ("make", "ate") from the vowel groups.
  if (groups.length > n && /e$/.test(w) && groups[groups.length - 1] === w.length - 1) groups.pop()
  while (groups.length > n) groups.splice(groups.length - 1, 1)
  if (groups.length < n) return [w]
  const cuts: number[] = []
  for (let i = 1; i < groups.length; i++) {
    const prevEnd = w.slice(groups[i - 1]).search(/[^aeiouy]/) + groups[i - 1]
    const cons = groups[i] - prevEnd
    cuts.push(cons <= 1 ? prevEnd : prevEnd + 1) // V·CV, VC·CV
  }
  return [0, ...cuts].map((c, i) => w.slice(c, cuts[i] ?? w.length))
}
