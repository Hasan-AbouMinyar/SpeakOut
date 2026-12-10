import { describe, expect, it } from 'vitest'
import { countFillers, countRestarts, delivery } from './metrics'

describe('countFillers', () => {
  it('counts hesitation sounds and multi-word fillers', () => {
    const f = countFillers('Um, I think, you know, it was uh good, you know')
    expect(f.find(x => x.word === 'you know')?.count).toBe(2)
    expect(f.find(x => x.word === 'um')?.count).toBe(1)
    expect(f.find(x => x.word === 'uh')?.count).toBe(1)
  })
  it('does not count "like" used as a verb', () => {
    expect(countFillers('I like football')).toEqual([])
  })
  it('counts "like" used as a filler', () => {
    expect(countFillers('It was, like, really hard')[0]).toEqual({ word: 'like', count: 1 })
  })
})

describe('countRestarts', () => {
  it('counts immediate repeats', () => expect(countRestarts('I I think we we should go')).toBe(2))
})

describe('delivery', () => {
  it('computes speed only from your turns', () => {
    const d = delivery([
      { who: 'agent', text: 'Tell me about yourself and your last job please', start: 0, end: 4000 },
      { who: 'you', text: 'I worked as a developer for three years at a small company in Tripoli', start: 5000, end: 11000 },
    ])
    expect(d.words).toBe(14)
    expect(d.wpm).toBe(140)
    expect(d.fillerRate).toBe(0)
  })
  it('refuses to guess speed from too little speech', () => {
    expect(delivery([{ who: 'you', text: 'Yes', start: 0, end: 500 }]).wpm).toBeNull()
  })
})
