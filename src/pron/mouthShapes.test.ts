import { describe, expect, it } from 'vitest'
import { CONTRASTS, FOCUS_SOUNDS, MOUTH_SHAPES, articulationFor, contrastsFor, frontView, mouthShape, soundOfWord } from './mouthShapes'

const REQUIRED = ['p', 'b', 'v', 'f', 'θ', 'ð', 'ɪ', 'e', 'æ', 'ʌ', 'ɒ', 'ə', 'r', 'w', 'tʃ', 'ʃ', 'ŋ']

describe('mouthShapes', () => {
  it('covers every sound the lane asks for, plus at least one cluster', () => {
    for (const k of REQUIRED) expect(MOUTH_SHAPES[k], k).toBeDefined()
    expect(FOCUS_SOUNDS.some(k => (MOUTH_SHAPES[k].seq?.length ?? 0) > 1)).toBe(true)
  })

  it('every entry can be drawn and has Arabic text plus an English example', () => {
    for (const [k, s] of Object.entries(MOUTH_SHAPES)) {
      expect(s.ipa).toBe(k)
      const m = mouthShape(k)
      expect(m, k).not.toBeNull()
      expect(m!.steps.length).toBe(s.seq?.length ?? 1)
      expect(s.tip).toMatch(/[؀-ۿ]/)
      expect(s.slip).toMatch(/[؀-ۿ]/)
      expect(s.word).toMatch(/^[a-z ]+$/)
      expect(s.tip.length).toBeLessThan(120) // short
    }
  })

  it('front view agrees with the side view', () => {
    expect(frontView(articulationFor('p')!).h).toBe(0) // lips closed
    expect(frontView(articulationFor('f')!).teeth).toBe('bite')
    expect(frontView(articulationFor('θ')!).tongueOut).toBe(true)
    expect(frontView(articulationFor('w')!).round).toBe(true)
    expect(frontView(articulationFor('æ')!).h).toBeGreaterThan(frontView(articulationFor('ɪ')!).h)
    for (const k of FOCUS_SOUNDS) for (const f of mouthShape(k)!.fronts) {
      expect(f.w).toBeGreaterThan(0); expect(f.w).toBeLessThanOrEqual(1)
      expect(f.h).toBeGreaterThanOrEqual(0); expect(f.h).toBeLessThanOrEqual(1)
    }
  })

  it('unknown sounds return null instead of a wrong drawing', () => {
    expect(mouthShape('xyz')).toBeNull()
    expect(articulationFor('q')).toBeUndefined()
  })

  it('contrasts are real minimal pairs of different words, highest load first', () => {
    for (const c of CONTRASTS) {
      expect(articulationFor(c.a), c.a).toBeDefined()
      expect(articulationFor(c.b), c.b).toBeDefined()
      expect(c.pairs.length).toBeGreaterThanOrEqual(3)
      for (const [x, y] of c.pairs) expect(x).not.toBe(y)
    }
    const loads = contrastsFor('e').map(c => c.load)
    expect(loads).toEqual([...loads].sort((a, b) => b - a))
    expect(contrastsFor('p')[0].b).toBe('b')
  })

  it('finds which sound a pair word stands for', () => {
    expect(soundOfWord('Pin')?.ipa).toBe('p')
    expect(soundOfWord('bin')?.ipa).toBe('b')
    expect(soundOfWord('vest')?.ipa).toBe('v')
    expect(soundOfWord('hello')).toBeNull()
  })
})

describe('melody helpers', async () => {
  const { toSemitones, resample, stressContour, endingOf } = await import('./MelodyChart')
  it('semitones are relative to the speaker median, unvoiced stays NaN', () => {
    const s = toSemitones([100, 200, 0, 200, 400])
    expect(s[1]).toBeCloseTo(0); expect(s[4]).toBeCloseTo(12); expect(s[0]).toBeCloseTo(-12)
    expect(Number.isNaN(s[2])).toBe(true)
    expect(toSemitones([0, 0]).every(Number.isNaN)).toBe(true)
  })
  it('resamples to n points ignoring gaps', () => {
    expect(resample([1, NaN, 3, 3], 2)).toEqual([1, 3])
    expect(resample([], 3).length).toBe(3)
  })
  it('stress pattern puts the peak on the stressed syllable and ends the right way', () => {
    const syl = [{ text: 'ba', stress: 0 as const }, { text: 'NA', stress: 2 as const }, { text: 'na', stress: 0 as const }]
    const c = stressContour(syl, 'fall')
    expect(c.length).toBe(18)
    const peak = c.indexOf(Math.max(...c))
    expect(peak).toBeGreaterThanOrEqual(6); expect(peak).toBeLessThan(12)
    expect(endingOf(c)).toBe('fall')
    expect(endingOf(stressContour(syl, 'rise'))).toBe('rise')
  })
})

describe('SoundDrill grading', async () => {
  const { gradeSaid } = await import('./SoundDrill')
  it('target word = clear, the other word = again, something else = close, nothing = null', () => {
    expect(gradeSaid('I said pin', 'pin', 'bin')).toBe('clear')
    expect(gradeSaid('bin', 'pin', 'bin')).toBe('again')
    expect(gradeSaid('pen', 'pin', 'bin')).toBe('close')
    expect(gradeSaid('  ', 'pin', 'bin')).toBeNull()
    expect(gradeSaid('Vest.', 'west', 'vest')).toBe('again')
  })
})
