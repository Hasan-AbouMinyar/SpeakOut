import { describe, expect, it } from 'vitest'
import { coverMarks } from './cover'

describe('coverMarks', () => {
  it('marks the words of each [[phrase]], its first word carrying the hint', () => {
    expect(coverMarks('I [[ran out of]] time today')).toEqual([
      null, { phrase: 'ran out of', first: true }, { phrase: 'ran out of', first: false }, { phrase: 'ran out of', first: false }, null, null,
    ])
  })
  it('a mark inside a word covers the whole word; two phrases in a row each get a hint', () => {
    expect(coverMarks('[[look]]ing [[at]] [[it]]')).toEqual([
      { phrase: 'look', first: true }, { phrase: 'at', first: true }, { phrase: 'it', first: true },
    ])
  })
  it('a plain line covers nothing', () => {
    expect(coverMarks('no marks  here')).toEqual([null, null, null])
  })
})
