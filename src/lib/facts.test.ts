import { describe, expect, it } from 'vitest'
import { FACTS_MAX, JUST_HANDED, normFact, pickFacts, type Fact } from './facts'

const HOUR = 3_600_000
const fact = (i: number, over: Partial<Fact> = {}): Fact =>
  ({ id: i, text: `fact ${i}`, norm: `fact ${i}`, category: 'like', at: i * HOUR, lastUsed: 0, source: 'call-1', ...over })

describe('selectFacts / pickFacts (06 §6.5)', () => {
  it('returns at most 8, newest first', () => {
    const { facts, followUp } = pickFacts(Array.from({ length: 12 }, (_, i) => fact(i + 1)))
    expect(FACTS_MAX).toBe(8)
    expect(facts.map(f => f.id)).toEqual([12, 11, 10, 9, 8, 7, 6, 5])
    expect(followUp).toBeNull()
  })
  it('adds one follow-up: the newest event never mentioned since it was told', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => fact(i + 10)),
      fact(1, { category: 'event', text: 'job interview on Sunday', norm: 'job interview on sunday' }),
      fact(2, { category: 'event', text: 'moved house', norm: 'moved house', lastUsed: 5 * HOUR }), // already asked about
    ]
    const { facts, followUp } = pickFacts(rows)
    expect(followUp?.id).toBe(1)
    expect(facts).toHaveLength(8)
    expect(facts.some(f => f.id === 1)).toBe(false) // not twice
  })
  it('building the thread twice in a row (remount, StrictMode) keeps the follow-up', () => {
    const ev = fact(1, { category: 'event', text: 'exam on Monday', norm: 'exam on monday' })
    const handed = { ...ev, lastUsed: 10 * HOUR }
    expect(pickFacts([handed], FACTS_MAX, 10 * HOUR + 60_000).followUp?.id).toBe(1)
    expect(pickFacts([handed], FACTS_MAX, 10 * HOUR + JUST_HANDED).followUp).toBeNull()
  })
  it('never repeats the same fact', () => {
    const { facts } = pickFacts([fact(1, { norm: 'same' }), fact(2, { norm: 'same' }), fact(3)])
    expect(facts.map(f => f.id)).toEqual([3, 2])
  })
  it('normFact: one spelling per fact, any script', () => {
    expect(normFact('  My brother, Ali — lives in Benghazi! ')).toBe('my brother ali lives in benghazi')
    expect(normFact('أخوي علي')).toBe('أخوي علي')
  })
})
