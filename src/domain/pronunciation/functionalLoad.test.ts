import { describe, expect, it } from 'vitest'
import { contrastOf, FUNCTIONAL_LOAD, priority, rankSounds, type SoundRow } from './functionalLoad'

const row = (key: string, count: number, words: string[] = [], at = 0): SoundRow => ({ key, count, words, at })

describe('contrastOf', () => {
  it('maps both directions of a pair to one contrast', () => {
    expect(contrastOf('p>b')).toBe('p-b')
    expect(contrastOf('b>p')).toBe('p-b')
    expect(contrastOf('v>f')).toBe('v-f')
    expect(contrastOf('ɪ>ɛ')).toBe('ɪ-e')
    expect(contrastOf('ɛ>ɪ')).toBe('ɪ-e')
    expect(contrastOf('i>ɪ')).toBe('i-ɪ')
  })
  it('reads an added vowel as a broken cluster, and th slips as θ / ð', () => {
    expect(contrastOf('>ɪ')).toBe('cluster')
    expect(contrastOf('>ə')).toBe('cluster')
    expect(contrastOf('θ>s')).toBe('θ')
    expect(contrastOf('θ>t')).toBe('θ')
    expect(contrastOf('ð>d')).toBe('ð')
    expect(contrastOf('t>')).toBe('drop')
    expect(contrastOf('k>g')).toBe('other')
  })
})

describe('rankSounds (05 §A.20)', () => {
  it('orders /p/–/b/, /v/–/f/, /ɪ/–/e/, clusters before /θ ð/ at equal slips', () => {
    const rows = [row('θ>s', 4), row('ð>z', 4), row('>ɪ', 4), row('ɪ>ɛ', 4), row('v>f', 4), row('p>b', 4)]
    expect(rankSounds(rows).map(r => r.contrast)).toEqual(['p-b', 'v-f', 'ɪ-e', 'cluster', 'θ', 'ð'])
  })
  it('lets the learner’s error rate count, but a low-load sound needs far more slips', () => {
    expect(rankSounds([row('θ>s', 6), row('p>b', 3)])[0].contrast).toBe('p-b')
    expect(rankSounds([row('θ>s', 60), row('p>b', 2)])[0].contrast).toBe('θ')
  })
  it('merges both directions, keeps the most frequent key and recent words first', () => {
    const [r] = rankSounds([row('b>p', 1, ['cab'], 1), row('p>b', 3, ['people', 'pen'], 5)])
    expect(r).toMatchObject({ contrast: 'p-b', key: 'p>b', count: 4, words: ['people', 'pen', 'cab'] })
    expect(r.priority).toBeCloseTo(priority('p-b', 4))
  })
  it('drops one-off slips (noise) and handles no data', () => {
    expect(rankSounds([row('p>b', 1)])).toEqual([])
    expect(rankSounds([])).toEqual([])
  })
  it('keeps every load in 0–1 with the science order', () => {
    const order = (['p-b', 'v-f', 'ɪ-e', 'cluster', 'θ', 'ð'] as const).map(c => FUNCTIONAL_LOAD[c])
    expect([...order].sort((a, b) => b - a)).toEqual(order)
    for (const v of Object.values(FUNCTIONAL_LOAD)) expect(v).toBeGreaterThan(0)
  })
})

describe('rankSounds: corrupt rows (QA)', () => {
  it('skips bad counts and missing words without NaN or undefined words', () => {
    const rows = [
      { key: 'p>b', count: 3, words: ['pin'] },
      { key: 'b>p', count: Number.NaN, words: undefined as unknown as string[] },
      { key: 'v>f', count: -4, words: ['van'] },
      null as unknown as { key: string; count: number; words: string[] },
    ]
    const r = rankSounds(rows)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ contrast: 'p-b', count: 3, keyCount: 3, words: ['pin'] })
    expect(Number.isFinite(r[0].priority)).toBe(true)
  })
  it('keyCount is the top direction only, count is both', () => {
    const [r] = rankSounds([{ key: 'p>b', count: 3, words: ['pin'], at: 1 }, { key: 'b>p', count: 2, words: ['bin'], at: 2 }])
    expect(r).toMatchObject({ key: 'p>b', count: 5, keyCount: 3, words: ['bin', 'pin'] })
  })
})
