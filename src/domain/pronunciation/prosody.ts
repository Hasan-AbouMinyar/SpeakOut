// Intonation & rhythm: your pitch melody vs a native reference of the same sentence (shadowing).
// Both melodies are cut word by word (time-warped), normalised to each speaker's own voice (semitones
// around their median), then compared. Also: does the sentence END the same way (rise vs fall)?
import { HOP_SEC, median, semitones } from './features'

export type WordSpan = { start: number; end: number } // seconds
export type Melody = number[] // semitones per point, NaN = unvoiced
export type ProsodyResult = {
  score: number // 0–1 overall melody match
  correlation: number // −1…1
  ending: { you: 'rise' | 'fall' | 'flat'; native: 'rise' | 'fall' | 'flat'; ok: boolean }
  you: Melody; native: Melody // POINTS per word, for drawing
  pauses: { afterWord: number; sec: number }[] // your pauses > 0.35 s that the native didn't make
  pace: number // your duration / native duration (1 = same speed)
}

const POINTS = 12

/** Pitch per word, resampled to POINTS points, in semitones around the speaker's median. */
export function melody(pitch: Float32Array, words: WordSpan[]): Melody {
  const voiced = [...pitch].filter(f => f > 0)
  const ref = median(voiced) || 150
  const out: number[] = []
  for (const w of words) {
    const a = Math.floor(w.start / HOP_SEC), b = Math.max(a + 1, Math.ceil(w.end / HOP_SEC))
    for (let k = 0; k < POINTS; k++) {
      const c = Math.floor(a + ((b - a) * (k + 0.5)) / POINTS)
      // Small window so one unvoiced frame doesn't punch a hole.
      const win = [...pitch.subarray(Math.max(0, c - 2), Math.min(pitch.length, c + 3))].filter(f => f > 0)
      out.push(win.length ? semitones(median(win), ref) : NaN)
    }
  }
  return out
}

function corr(a: number[], b: number[]) {
  const pairs = a.map((x, i) => [x, b[i]] as const).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (pairs.length < 6) return 0
  const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length
  let n = 0, dx = 0, dy = 0
  for (const [x, y] of pairs) { n += (x - mx) * (y - my); dx += (x - mx) ** 2; dy += (y - my) ** 2 }
  return dx > 0 && dy > 0 ? n / Math.sqrt(dx * dy) : 0
}

/** Direction of the last word's melody: the question-vs-statement signal. */
export function ending(m: Melody): 'rise' | 'fall' | 'flat' {
  const tail = m.slice(-POINTS).filter(Number.isFinite)
  if (tail.length < 4) return 'flat'
  const third = Math.max(1, Math.floor(tail.length / 3))
  const start = median(tail.slice(0, third)), end = median(tail.slice(-third))
  return end - start > 1.5 ? 'rise' : start - end > 1.5 ? 'fall' : 'flat'
}

export function compareProsody(youPitch: Float32Array, youWords: WordSpan[], natPitch: Float32Array, natWords: WordSpan[]): ProsodyResult | null {
  if (!youWords.length || youWords.length !== natWords.length) return null
  const you = melody(youPitch, youWords), native = melody(natPitch, natWords)
  const c = corr(you, native)
  const e = { you: ending(you), native: ending(native), ok: false }
  e.ok = e.you === e.native || (e.native === 'flat') || (e.you === 'flat' && e.native !== 'rise')
  const pauses: ProsodyResult['pauses'] = []
  for (let i = 0; i < youWords.length - 1; i++) {
    const gap = youWords[i + 1].start - youWords[i].end, natGap = natWords[i + 1].start - natWords[i].end
    if (gap > 0.35 && gap > natGap + 0.25) pauses.push({ afterWord: i, sec: Math.round(gap * 10) / 10 })
  }
  const dur = (w: WordSpan[]) => w[w.length - 1].end - w[0].start
  const score = Math.max(0, Math.min(1, 0.7 * ((c + 1) / 2) + 0.3 * (e.ok ? 1 : 0)))
  return { score, correlation: c, ending: e, you, native, pauses, pace: dur(natWords) > 0 ? dur(youWords) / dur(natWords) : 1 }
}
