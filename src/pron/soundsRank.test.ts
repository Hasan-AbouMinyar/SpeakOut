import { describe, expect, it } from 'vitest'
import { CONTRASTS } from './mouthShapes'
import { choiceLine, contrastKey, pairFor, rankContrasts, slipsFor } from './soundsRank'

describe('sounds ranking (functional load × slips)', () => {
  it('with no history keeps the functional-load order', () => {
    const r = rankContrasts(CONTRASTS, [])
    for (let i = 1; i < r.length; i++) expect(r[i - 1].contrast.load).toBeGreaterThanOrEqual(r[i].contrast.load)
    expect(contrastKey(r[0].contrast)).toBe('p-b')
  })

  it('counts swaps both ways fully, other slips on the sounds by half, and maps ɛ to e', () => {
    const c = CONTRASTS.find(x => x.a === 'ɪ' && x.b === 'e')!
    expect(slipsFor(c, [{ key: 'ɪ>ɛ', count: 2 }, { key: 'e>ɪ', count: 1 }, { key: 'ɪ>i', count: 2 }, { key: 'p>b', count: 9 }])).toBe(4)
  })

  it('lets many slips lift a lower-load contrast, but a few do not', () => {
    const few = rankContrasts(CONTRASTS, [{ key: 'θ>s', count: 1 }])
    expect(contrastKey(few[0].contrast)).toBe('p-b')
    const many = rankContrasts(CONTRASTS, [{ key: 'θ>s', count: 40 }])
    expect(contrastKey(many[0].contrast)).toBe('θ-s')
  })

  it('rotates pairs and builds a stressed choice question', () => {
    const c = CONTRASTS[0]
    expect(pairFor(c, 0)).toEqual(c.pairs[0])
    expect(pairFor(c, c.pairs.length + 1)).toEqual(c.pairs[1])
    const l = choiceLine(['pin', 'bin'])
    expect(l.text).toBe('Is it pin or bin?')
    expect(l.syllables.filter(s => s.stress === 2).map(s => s.text)).toEqual(['pin', 'bin'])
  })
})
