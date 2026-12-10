import { describe, expect, it } from 'vitest'
import { loadoutOf } from './runbank'

const p = (text: string, status: 'passive' | 'active' | 'owned', hint = '', ar = '') => ({ text, status, hint, ar })

describe('loadoutOf (run weapons from the one bank)', () => {
  it('learning phrases first; an owned due phrase rides wave 2 as an ambush', () => {
    expect(loadoutOf([p('it boils down to', 'owned', 'the core is'), p('on the fence', 'passive', 'undecided'), p('to be fair', 'active')])).toEqual([
      { phrase: 'on the fence', hint: 'undecided', kind: 'bag' },
      { phrase: 'it boils down to', hint: 'the core is', kind: 'ambush' },
    ])
  })
  it('no owned phrase due → two learning phrases; Arabic stands in for a missing hint', () => {
    expect(loadoutOf([p('a', 'passive', '', 'أ'), p('b', 'active', 'bee')])).toEqual([
      { phrase: 'a', hint: 'أ', kind: 'bag' }, { phrase: 'b', hint: 'bee', kind: 'bag' },
    ])
  })
  it('an empty bank → no weapons', () => expect(loadoutOf([])).toEqual([null, null]))
})
