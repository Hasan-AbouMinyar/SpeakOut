import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cefrTableOf, levelOf, type CefrFile } from '../../lib/cefrWords'
import { lexProfile, mattr, tokensOf, UPGRADES, upgradesFor } from './lexis'

const table = cefrTableOf(JSON.parse(readFileSync(new URL('../../content/cefr.json', import.meta.url), 'utf8')) as CefrFile)
const lv = (w: string) => levelOf(w, table)

const BASIC = 'I think it is a good idea and it is very nice. The thing is big and good. I think we can help. It was a good day and a nice time. We had a big lunch and it was very good. I think it is easy and good for me and my family. We like it a lot.'
const RICH = 'I believe the proposal is impressive, although the deadline seems tricky. We should negotiate a realistic budget, analyse the risks carefully and prioritise the essential features. Honestly, the previous launch was disappointing, so a straightforward plan would reassure our investors and boost confidence across the department.'

describe('CEFR-J table', () => {
  it('holds every level and folds inflections to the headword', () => {
    expect(table.size).toBeGreaterThan(8000)
    expect(lv('good')).toBe(0)
    expect(lv('negotiating')).toBe(lv('negotiate'))
    expect(lv('salaries')).toBe(lv('salary'))
    expect(lv('zzzz')).toBeNull()
  })
})

describe('lexical profile', () => {
  it('reads tokens the way speech transcripts come', () => {
    expect(tokensOf("I'm GOOD, it’s fine… 42 times")).toEqual(["i'm", 'good', "it's", 'fine', 'times'])
  })

  it('MATTR: repetitive speech scores lower than varied speech; null under 50 tokens', () => {
    const rep = Array.from({ length: 60 }, (_, i) => ['good', 'very', 'nice'][i % 3])
    const varied = Array.from({ length: 60 }, (_, i) => `w${i}`)
    expect(mattr(rep)).toBeCloseTo(3 / 50)
    expect(mattr(varied)).toBe(1)
    expect(mattr(varied.slice(0, 49))).toBeNull()
  })

  it('places basic speech below rich speech, and lists the strongest words used', () => {
    const basic = lexProfile(BASIC, lv)
    const rich = lexProfile(RICH, lv)
    expect(basic.value).not.toBeNull()
    expect(rich.value).not.toBeNull()
    expect(rich.value!).toBeGreaterThan(basic.value! + 1)
    expect(basic.beyondBasic).toBeLessThan(0.1)
    expect(rich.beyondBasic).toBeGreaterThan(0.3)
    expect(rich.strong.length).toBeGreaterThan(2)
    expect(rich.strong[0].level).toBeGreaterThanOrEqual(rich.strong.at(-1)!.level)
    expect(basic.counts.reduce((a, b) => a + b, 0)).toBe(basic.listed)
  })

  it('does not judge a few words', () => {
    expect(lexProfile('good idea thanks', lv).value).toBeNull()
  })

  it('ignores function words and fillers', () => {
    const p = lexProfile('um yeah the and of like well okay uh '.repeat(10), lv)
    expect(p.listed).toBe(0)
    expect(p.value).toBeNull()
  })
})

describe('stronger words', () => {
  it('every suggested word is on the CEFR list (no invented words)', () => {
    for (const [from, to] of Object.entries(UPGRADES)) {
      expect(lv(from), from).not.toBeNull()
      for (const w of to) expect(lv(w), w).not.toBeNull()
    }
  })

  it('picks your most-used everyday words, pitched at your level or one above', () => {
    const up = upgradesFor(BASIC, lv, 2)
    expect(up.map(u => u.from)).toEqual(['good', 'think'])
    expect(up[0].uses).toBe(5)
    for (const u of up) for (const t of u.to) { expect(t.level).toBeGreaterThanOrEqual(2); expect(t.level).toBeLessThanOrEqual(3) }
  })

  it('falls back to the easiest stronger words when none sit at your level', () => {
    const up = upgradesFor('we need it', lv, 5, 1)
    expect(up[0].from).toBe('need')
    expect(up[0].to.map(t => t.word)).toEqual(['require'])
  })

  it('suggests nothing when you used none of the everyday words', () => {
    expect(upgradesFor(RICH, lv)).toEqual([])
  })
})
