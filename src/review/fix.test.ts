import { describe, expect, it } from 'vitest'
import { judgeFix, mistakeWindow, sameMistake, type FixCard } from './fix'
import { fixWorthy } from './sources'

const go: FixCard = { said: 'Yesterday I go to the market.', better: 'Yesterday I went to the market.', from: 'go', to: 'went' }
const it_: FixCard = { said: 'I stay home because is too hot.', better: 'I stay home because it is too hot.', from: '', to: 'it' }

describe('mistakeWindow', () => {
  it('takes the wrong words with a neighbour each side', () => {
    expect(mistakeWindow(go)).toEqual(['i', 'go', 'to'])
  })
  it('for a missing word, the two words it belongs between', () => {
    expect(mistakeWindow(it_)).toEqual(['because', 'is'])
  })
})

describe('sameMistake', () => {
  it('sees the same mistake in the same place', () => {
    expect(sameMistake(go, 'yesterday I go to the market')).toBe(true)
    expect(sameMistake(it_, 'I stay at home because is very hot')).toBe(true)
  })
  it('the same mistake with the rest of the sentence changed', () => {
    expect(sameMistake(go, 'Yesterday I go with my brother')).toBe(true)
    expect(sameMistake({ said: 'I left before the sunset.', better: 'I left before sunset.', from: 'the', to: '' }, 'We came back before the sunset')).toBe(true)
  })
  it('a correct "go" elsewhere is not the mistake', () => {
    expect(sameMistake(go, 'Yesterday I went to the market, I go there a lot')).toBe(false)
  })
})

describe('judgeFix', () => {
  it('the expected sentence is right, contractions and commas aside', () => {
    expect(judgeFix(go, 'yesterday i went to the market', null, null)).toEqual({ verdict: 'right', reason: 'exact' })
    expect(judgeFix(it_, "I stay home because it's too hot", null, null).verdict).toBe('right')
  })
  it('the same mistake again is wrong, and says so', () => {
    expect(judgeFix(go, 'Yesterday I go to the market', 'Yesterday I went to the market', true)).toEqual({ verdict: 'wrong', reason: 'same' })
  })
  it('your own correct sentence with the same meaning is right', () => {
    const own = 'I went to the market yesterday.'
    expect(judgeFix(go, own, own, true)).toEqual({ verdict: 'right', reason: 'own' })
    // Without the meaning model, enough of the same words will do.
    expect(judgeFix(go, own, own, null).reason).toBe('own')
  })
  it('a correct sentence that says something else is not right', () => {
    const other = 'Yesterday I went to the beach.'
    expect(judgeFix(go, other, other, false).verdict).not.toBe('right')
  })
  it('a new mistake (the corrector changes it) is not right', () => {
    expect(judgeFix(go, 'Yesterday I goed to the market', 'Yesterday I went to the market', null).verdict).toBe('near')
  })
  it('nothing said is wrong', () => {
    expect(judgeFix(go, '  ', null, null).verdict).toBe('wrong')
  })
})

describe('fixWorthy', () => {
  it('a sentence with a real change', () => {
    expect(fixWorthy(go.said, go.better)).toBe(true)
    expect(fixWorthy('I go', 'I went')).toBe(false)
    expect(fixWorthy("I'm fine thanks", 'I am fine, thanks')).toBe(false)
  })
})
