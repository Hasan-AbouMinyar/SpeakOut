import { describe, expect, it } from 'vitest'
import { fieldEdit, PAD } from './hiddenField'

describe('fieldEdit (phone keyboard through the hidden field)', () => {
  it('reads new letters after the mark', () => {
    expect(fieldEdit('', PAD + 'a')).toMatchObject({ del: 0, add: ['a'] })
    expect(fieldEdit('', PAD + 'he')).toMatchObject({ del: 0, add: ['h', 'e'] })
  })
  it('Backspace on the bare mark takes one letter back', () => {
    expect(fieldEdit('', '')).toMatchObject({ del: 1, add: [] })
  })
  it('while a word is composing, only the new part counts', () => {
    expect(fieldEdit('he', PAD + 'hel')).toMatchObject({ del: 0, add: ['l'], body: 'hel' })
    expect(fieldEdit('hel', PAD + 'he')).toMatchObject({ del: 1, add: [] })
  })
  it('a keyboard correction takes back the changed letters and adds the new ones', () => {
    expect(fieldEdit('teh', PAD + 'the ')).toMatchObject({ del: 2, add: ['h', 'e', ' '] })
  })
  it('nothing changed → nothing to do', () => {
    expect(fieldEdit('', PAD)).toMatchObject({ del: 0, add: [] })
  })
})
