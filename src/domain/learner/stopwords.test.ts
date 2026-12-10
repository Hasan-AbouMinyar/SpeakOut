import { describe, expect, it } from 'vitest'
import { isSlip, withinOneEdit } from './slip'
import { contentWords, isStopword } from './stopwords'

describe('function words', () => {
  it('are recognised in any case, with curly apostrophes', () => {
    for (const w of ['the', 'The', 'of', 'and', 'is', 'I’m', "don't", 'would']) expect(isStopword(w)).toBe(true)
    for (const w of ['bus', 'decide', 'brake', 'although-ish']) expect(isStopword(w)).toBe(false)
  })
  it('contentWords keeps the order, drops function words and repeats', () => {
    expect(contentWords(['the', 'bus', 'was', 'late', 'and', 'the', 'bus', 'left'])).toEqual(['bus', 'late', 'left'])
  })
})

describe('slips: one edit away is a typo, not forgetting', () => {
  it('accepts one substitution, insertion, deletion or neighbour swap', () => {
    expect(withinOneEdit('decide', 'decide')).toBe(true)
    expect(withinOneEdit('decide', 'decida')).toBe(true) // substitute
    expect(withinOneEdit('decide', 'decidee')).toBe(true) // insert
    expect(withinOneEdit('decide', 'decie')).toBe(true) // delete
    expect(withinOneEdit('decide', 'decdie')).toBe(true) // swap
    expect(withinOneEdit('receive', 'recieve')).toBe(true) // the classic swap
  })
  it('rejects two edits or more', () => {
    expect(withinOneEdit('decide', 'decade')).toBe(true)
    expect(withinOneEdit('decide', 'dicede')).toBe(false)
    expect(withinOneEdit('through', 'thru')).toBe(false)
    expect(withinOneEdit('bus', 'b')).toBe(false)
  })
  it('isSlip: needs something typed that differs, one edit away', () => {
    expect(isSlip('decide', 'decied')).toBe(true)
    expect(isSlip('decide', 'Decide')).toBe(false) // not a mistake at all
    expect(isSlip('decide', undefined)).toBe(false)
    expect(isSlip('decide', '')).toBe(false)
    expect(isSlip('decide', 'choose')).toBe(false)
  })
})
