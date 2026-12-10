import { describe, expect, it } from 'vitest'
import { compareProsody, ending, melody } from './prosody'
import { wordStress } from './stress'
import { syllablesOf } from './analyse'
import { HOP_SEC } from './features'

// Synthetic pitch tracks at 10 ms: f(t) in Hz for t seconds.
const track = (sec: number, f: (t: number) => number) => Float32Array.from({ length: Math.round(sec / HOP_SEC) }, (_, i) => f(i * HOP_SEC))
const words = (n: number, len = 0.3, gap = 0.05) => Array.from({ length: n }, (_, i) => ({ start: i * (len + gap), end: i * (len + gap) + len }))

describe('intonation', () => {
  it('hears a question rise and a statement fall', () => {
    const w = words(3)
    const rise = melody(track(1.1, t => (t > 0.7 ? 150 + (t - 0.7) * 300 : 150)), w)
    const fall = melody(track(1.1, t => (t > 0.7 ? 180 - (t - 0.7) * 200 : 180)), w)
    expect(ending(rise)).toBe('rise')
    expect(ending(fall)).toBe('fall')
  })
  it('scores the same melody high and a flipped ending low', () => {
    const w = words(4)
    const native = track(1.5, t => 160 + 40 * Math.sin(t * 5) - (t > 1.0 ? (t - 1) * 300 : 0))
    const same = compareProsody(native.map(x => x * 1.6), w, native, w)! // a higher voice, same tune
    const flipped = compareProsody(track(1.5, t => 160 + (t > 1.0 ? (t - 1) * 300 : 0)), w, native, w)!
    expect(same.score).toBeGreaterThan(0.9)
    expect(same.ending.ok).toBe(true)
    expect(flipped.ending.ok).toBe(false)
    expect(flipped.score).toBeLessThan(same.score)
  })
  it('flags a long pause the native speaker did not make', () => {
    const nat = words(3)
    const you = [{ start: 0, end: 0.3 }, { start: 1.2, end: 1.5 }, { start: 1.55, end: 1.85 }]
    const r = compareProsody(track(2, () => 150), you, track(1.1, () => 150), nat)!
    expect(r.pauses).toEqual([{ afterWord: 0, sec: 0.9 }])
    expect(r.pace).toBeGreaterThan(1.5)
  })
})

describe('word stress', () => {
  const syl = (n: number) => Array.from({ length: n }, (_, i) => ({ vowel: 'ɪ', stress: (i === 1 ? 1 : 0) as 0 | 1, start: i * 0.2, end: (i + 1) * 0.2, nucleus: [i * 0.2 + 0.05, i * 0.2 + 0.12] as [number, number] }))
  const energyPeak = (at: number) => track(0.6, t => (Math.abs(t - at) < 0.06 ? -10 : -25))
  const pitchPeak = (at: number) => track(0.6, t => (Math.abs(t - at) < 0.06 ? 220 : 160))
  it('agrees when the dictionary syllable is the loud, high one', () => {
    const r = wordStress(syl(3), pitchPeak(0.28), energyPeak(0.28))!
    expect(r.heard).toBe(1)
    expect(r.ok).toBe(true)
  })
  it('catches stress clearly on the wrong syllable', () => {
    const r = wordStress(syl(3), pitchPeak(0.48), energyPeak(0.48))!
    expect(r.heard).toBe(2)
    expect(r.ok).toBe(false)
  })
  it('says nothing for one-syllable words', () => {
    expect(wordStress(syl(1), pitchPeak(0.1), energyPeak(0.1))).toBeNull()
  })
})

describe('syllables for display', () => {
  it('splits by vowel groups', () => {
    expect(syllablesOf('computer', 3)).toEqual(['com', 'pu', 'ter'])
    expect(syllablesOf('thirteen', 2)).toEqual(['thir', 'teen'])
    expect(syllablesOf('make', 1)).toEqual(['make'])
  })
})
