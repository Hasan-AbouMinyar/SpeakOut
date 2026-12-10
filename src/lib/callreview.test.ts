import { describe, expect, it } from 'vitest'
import { gapOf, MAX_REPHRASINGS, mlrOf, pickCorrections, repaired, scenarioLine, spokeIn, talkShare, tidyReview, wellSaidLocal, type CallReview } from './callreview'

const rp = (i: number) => ({ said: `I am agree ${i}`, native: `I agree ${i}`, register: 'casual' as const, whyAr: 'x' })
const base: CallReview = { summaryAr: 's', coherence: { score: 9, noteAr: 'n' }, rephrasings: [], phrases: [], nextFocusAr: 'f' }

describe('tidyReview', () => {
  it('caps corrections at about three per review', () => {
    const r = tidyReview({ ...base, rephrasings: [1, 2, 3, 4, 5, 6].map(rp) })
    expect(r.rephrasings).toHaveLength(MAX_REPHRASINGS)
    expect(r.rephrasings[0].said).toBe('I am agree 1')
  })
  it('clamps the score and drops empty or long items', () => {
    const r = tidyReview({ ...base, rephrasings: [{ ...rp(1), native: ' ' }], phrases: [
      { text: 'on the other hand', ar: 'من جهة أخرى', context: 'c' },
      { text: 'one two three four five six seven eight nine', ar: '', context: '' },
      { text: '', ar: '', context: '' },
    ] })
    expect(r.coherence?.score).toBe(5)
    expect(r.rephrasings).toHaveLength(0)
    expect(r.phrases.map(p => p.text)).toEqual(['on the other hand'])
    expect(tidyReview({ ...base, coherence: { score: 0, noteAr: '' } }).coherence?.score).toBe(3)
  })
  it('judges coherence for scenes only', () => {
    expect(tidyReview(base, 'open').coherence).toBeUndefined()
    expect(tidyReview(base, 'scene').coherence).toBeDefined()
  })
  it('keeps two canSayNow pieces, valid facts and short help', () => {
    const r = tidyReview({ ...base, canSayNow: ['a bit', 'a bit', 'to be honest', 'three'], facts: [
      { text: 'Has a sister', category: 'person' }, { text: 'x', category: 'secret' }, { text: ' ', category: 'job' },
    ], helped: [{ ar: 'زحمة', en: 'traffic jam' }, { ar: 'x', en: '' }] }, 'open')
    expect(r.canSayNow).toEqual(['a bit', 'to be honest'])
    expect(r.facts).toEqual([{ text: 'Has a sister', category: 'person' }])
    expect(r.helped).toEqual([{ ar: 'زحمة', en: 'traffic jam' }])
  })
})

describe('pickCorrections', () => {
  it('takes notes by severity first, then rephrasings, no repeats, at most three', () => {
    const fb = [
      { said: 'I go yesterday', better: 'I went yesterday', why_ar: 'a', severity: 2 },
      { said: 'He have a car', better: 'He has a car', why_ar: 'b', severity: 3 },
      { said: 'same same', better: 'Same same', severity: 1 },
    ]
    const out = pickCorrections(fb, [{ said: 'he have a car!', native: 'He has a car', register: 'casual', whyAr: '' }, rp(1), rp(2)])
    expect(out.map(c => c.said)).toEqual(['He have a car', 'I go yesterday', 'I am agree 1'])
    expect(out[2].from).toBe('review')
  })
})

describe('gapOf', () => {
  it('marks the one changed piece', () => {
    expect(gapOf('I am work here since 2020', "I've been working here since 2020")).toEqual({ from: 'I am work', to: "I've been working" })
    expect(gapOf('He have a car', 'He has a car')).toEqual({ from: 'have', to: 'has' })
  })
  it('an insertion or no change marks the whole line', () => {
    expect(gapOf('I agree', 'I agree')).toEqual({ from: 'I agree', to: 'I agree' })
  })
})

describe('repaired', () => {
  it('counts a try that says the better form', () => {
    const better = 'He has a car'
    expect(repaired('he has a car', better, gapOf('He have a car', better))).toBe(true)
    expect(repaired('he have a car', better, gapOf('He have a car', better))).toBe(false)
    expect(repaired('', better)).toBe(false)
  })
})

describe('fluency parts', () => {
  const turns = [
    { who: 'agent', text: 'How was your day today?' },
    { who: 'you', text: 'It was good, I went to the market with my brother.' },
    { who: 'you', text: 'Then we ate.' },
  ]
  it('mlr, talk share, spoke', () => {
    expect(mlrOf(turns)).toBe(4.7)
    expect(talkShare(turns)).toBeGreaterThan(0.5)
    expect(spokeIn(turns)).toBe(true)
    expect(spokeIn([{ who: 'you', text: 'yes ok' }])).toBe(false)
  })
  it('well said: no noted lines, used target first', () => {
    const w = wellSaidLocal([
      { who: 'you', text: 'I go to the market every day with friends. To be honest I love it a lot.' },
    ], [{ said: 'I go to the market every day' }], ['to be honest'])
    expect(w).toEqual(['To be honest I love it a lot.'])
  })
  it('scenario line by mode', () => {
    expect(scenarioLine({ mode: 'open' })).toMatch(/Open conversation/)
    expect(scenarioLine({ mode: 'scene', scene: 'a barista' })).toMatch(/barista/)
  })
})
