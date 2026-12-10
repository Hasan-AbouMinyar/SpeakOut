import { describe, expect, it } from 'vitest'
import { frontCode, tableOf } from '../../lib/freq'
import { assumedFreqBand, coverage, inputFit, knownSet, MIN_COUNTED } from './coverage'

// A tiny fixture list (band 1 = spoken core … band 3), so the test never depends on the shipped NGSL file.
const freq = tableOf({
  v: 1, source: 'fixture',
  bands: [frontCode(['walk', 'go', 'day', 'good', 'see', 'man', 'work', 'come', 'home', 'look', 'time', 'bus'].sort()), frontCode(['street', 'phone', 'wait', 'minute', 'driver'].sort()), frontCode(['airport', 'arrive', 'strange'].sort()), '', '', ''],
})

describe('coverage (04 §4.4)', () => {
  it('lemmatizes lightly: walked / walking meet walk', () => {
    const c = coverage('He walked. She is walking. They walk.', { known: knownSet(['walk']) })
    expect(c.unknown).toEqual([])
    expect(c.ratio).toBe(1)
  })
  it('leaves function words and mid-sentence names out of the count', () => {
    const c = coverage('Then Sami and the man went to the bus.', { freq, level: 'A1' })
    expect(c.counted).toBe(3) // man, went (go), bus
    expect(c.ratio).toBe(1)
  })
  it('never shows a new learner ~0%: frequent words count as known by level', () => {
    const text = 'The man looked at the street and waited. The driver came home. Good day. Good time. See the bus. Walk to work.'
    const none = coverage(text, { freq, level: null })
    expect(none.ratio).toBeGreaterThan(0.6)
    const b1 = coverage(text, { freq, level: 'B1' })
    expect(b1.ratio).toBe(1)
    expect(b1.enough).toBe(b1.counted >= MIN_COUNTED)
  })
  it('shows a badge only with enough data', () => {
    expect(coverage('Good day.', { freq, level: 'B1' }).enough).toBe(false)
    const long = 'good day '.repeat(10)
    expect(coverage(long, { freq }).enough).toBe(false) // no level, no history
    expect(coverage(long, { freq, level: 'A2' }).enough).toBe(true)
  })
  it('runs under 5 ms for a story-length text', () => {
    const text = 'Last Monday, Sami walked to the bus stop early and waited for twenty minutes near the strange airport. '.repeat(40)
    coverage(text, { freq, level: 'A2' })
    const t = performance.now()
    coverage(text, { freq, level: 'A2', known: knownSet(['stop', 'early']) })
    expect(performance.now() - t).toBeLessThan(5)
  })
  it('assumes more known bands as the level rises', () => {
    expect(assumedFreqBand(null)).toBeLessThan(assumedFreqBand('A2'))
    expect(assumedFreqBand('A2')).toBeLessThan(assumedFreqBand('C1'))
  })
})

describe('inputFit (generated input)', () => {
  it('accepts lines with at most one new word each', () => {
    const fit = inputFit(['The man looked at the zebra.', 'The zebra came home.'], { freq, level: 'A1' })
    expect(fit.newWords).toEqual(['zebra'])
    expect(fit.badLines).toEqual([])
  })
  it('flags a line with two new words', () => {
    const fit = inputFit(['The man saw a zebra and a giraffe.'], { freq, level: 'A1' })
    expect(fit.badLines).toEqual([0])
    expect(fit.ok).toBe(false)
  })
})
