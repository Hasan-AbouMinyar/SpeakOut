// Word stress: which syllable did you make prominent? A stressed vowel is louder, higher and longer.
// We measure all three around each vowel and compare the winner with the dictionary's primary stress
// (thirTEEN vs THIRty, phoTOgrapher vs PHOtograph, deVELopment…).
// Being wrong here would teach the wrong thing, so we only say "wrong" when the evidence is clear.
import { HOP_SEC, median, semitones } from './features'

export type Syllable = {
  vowel: string; stress: 0 | 1 | 2
  start: number; end: number // the whole syllable (vowel → next vowel), seconds
  nucleus: [number, number] // the vowel's own aligned span, seconds
}
export type StressResult = { expected: number; heard: number; ok: boolean; sure: boolean; prominence: number[] }

function z(xs: number[]) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)
  return xs.map(x => (sd > 1e-6 ? (x - m) / sd : 0))
}

/** How clearly the winner must beat the dictionary syllable before we call it a mistake. */
export const STRESS_MARGIN = 1.5

/** Null for one-syllable words or when there's nothing to measure. */
export function wordStress(syl: Syllable[], pitch: Float32Array, energy: Float32Array): StressResult | null {
  if (syl.length < 2) return null
  const primaries = syl.flatMap((s, i) => (s.stress === 1 ? [i] : []))
  if (!primaries.length) return null
  const ref = median([...pitch].filter(f => f > 0)) || 150
  const win = (a: number, b: number, len: number) => {
    const i = Math.max(0, Math.floor(a / HOP_SEC) - 3), j = Math.min(len, Math.ceil(b / HOP_SEC) + 4)
    return [i, Math.max(i + 1, j)] as const
  }
  const feats = syl.map(s => {
    const [a, b] = win(s.nucleus[0], s.nucleus[1], energy.length)
    const en = [...energy.subarray(a, b)].sort((x, y) => y - x)
    const pi = [...pitch.subarray(a, b)].filter(f => f > 0)
    return {
      energy: en.length ? en.slice(0, 3).reduce((x, y) => x + y, 0) / Math.min(3, en.length) : -100,
      pitch: pi.length ? semitones(Math.max(...pi), ref) : -12,
      dur: s.end - s.start,
    }
  })
  const ze = z(feats.map(f => f.energy)), zp = z(feats.map(f => f.pitch)), zd = z(feats.map(f => f.dur))
  // A reduced vowel (ə) is unstressed by nature: a prior against it.
  const prominence = syl.map((s, i) => ze[i] + zp[i] + 0.6 * zd[i] - (s.vowel === 'ə' ? 1 : 0))
  const heard = prominence.indexOf(Math.max(...prominence))
  const expected = primaries.includes(heard) ? heard : primaries[0]
  // A reduced vowel (ə) winning is almost always our measurement, not the learner: don't blame them.
  const ok = expected === heard || syl[heard].vowel === 'ə' || prominence[heard] - prominence[expected] < STRESS_MARGIN
  return { expected, heard, ok, sure: Math.abs(prominence[heard] - Math.max(...prominence.filter((_, i) => i !== heard))) >= STRESS_MARGIN, prominence }
}
