import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { bandOf, frontCode, frontDecode, lemmaCandidates, tableOf, type FreqFile } from './freq'

// The 100 most frequent English headwords (NGSL order, approximately): every one must be found from its
// common inflections. Fixture only, so the test runs before the real list is shipped.
const TOP = `the be and of to a in have it you he for they not that we on with this i do as at she but from by will or say go
so all if one would about can which there know more get who like when think make time see what up some other out good
people year take no well because very just come could work use than now then also into only look want give first new way
find over any after day where thing most should need much right how back mean may here many child tell`.split(/\s+/)

const INFLECTED: [string, string][] = [
  ['was', 'be'], ['were', 'be'], ['is', 'be'], ["isn't", 'be'], ['been', 'be'], ['has', 'have'], ['had', 'have'], ["didn't", 'do'],
  ['does', 'do'], ['said', 'say'], ['says', 'say'], ['went', 'go'], ['goes', 'go'], ['going', 'go'], ['knew', 'know'], ['knows', 'know'],
  ['got', 'get'], ['getting', 'get'], ['thought', 'think'], ['thinking', 'think'], ['made', 'make'], ['making', 'make'],
  ['makes', 'make'], ['times', 'time'], ['saw', 'see'], ['seen', 'see'], ['seeing', 'see'], ['years', 'year'], ['took', 'take'],
  ['taken', 'take'], ['taking', 'take'], ['came', 'come'], ['coming', 'come'], ['worked', 'work'], ['working', 'work'],
  ['used', 'use'], ['using', 'use'], ['looked', 'look'], ['looks', 'look'], ['wanted', 'want'], ['gave', 'give'],
  ['given', 'give'], ['found', 'find'], ['days', 'day'], ['things', 'thing'], ['needs', 'need'], ['needed', 'need'],
  ['meant', 'mean'], ['better', 'good'], ['best', 'good'], ['children', 'child'], ['told', 'tell'], ['ways', 'way'],
  ["people's", 'people'], ['likes', 'like'], ['liked', 'like'], ['ones', 'one'], ['firstly', 'first'], ['newer', 'new'],
]

const table = tableOf({ v: 1, source: 'fixture', bands: [frontCode(TOP.slice(0, 50)), frontCode(TOP.slice(50)), '', '', '', ''] })

describe('front coding', () => {
  it('round-trips a sorted word list', () => {
    const words = ['about', 'abut', 'above', "don't", 'well-known', 'a', 'abandon', 'zebra']
    expect(frontDecode(frontCode(words))).toEqual([...words].sort())
  })
})

describe('bandOf / lemmaCandidates', () => {
  it('finds all 100 top headwords', () => {
    expect(TOP).toHaveLength(100)
    for (const w of TOP) expect(bandOf(w, table), w).toBeGreaterThan(0)
  })

  it('folds common inflections back to their headword', () => {
    for (const [form, head] of INFLECTED) {
      expect(lemmaCandidates(form), form).toContain(head)
      expect(bandOf(form, table), form).toBe(table.get(head))
    }
  })

  it('handles case, curly apostrophes and punctuation', () => {
    expect(bandOf('People’s', table)).toBe(table.get('people'))
    expect(bandOf('"Thinking,"', table)).toBe(table.get('think'))
  })

  it('returns 0 for unlisted words', () => {
    expect(bandOf('quixotic', table)).toBe(0)
    expect(bandOf('', table)).toBe(0)
  })
})

describe('src/content/freq.json', () => {
  const raw = readFileSync(new URL('../content/freq.json', import.meta.url), 'utf8')
  const file = JSON.parse(raw) as FreqFile

  it('is under 15 KB gzip and has six bands', () => {
    expect(gzipSync(raw).length).toBeLessThan(15 * 1024)
    expect(file.bands).toHaveLength(6)
  })

  const real = tableOf(file)
  it.skipIf(real.size === 0)('covers the top 100 words and their inflections (once the real list is built)', () => {
    for (const w of TOP) expect(bandOf(w, real), w).toBeGreaterThan(0)
    for (const [form] of INFLECTED) expect(bandOf(form, real), form).toBeGreaterThan(0)
  })
})

describe('contractions (Tatoeba is full of them)', () => {
  it("folds I'll / you're / we've / she'd / I'm / needn't to their base", () => {
    const t = tableOf({ v: 1, source: 'fixture', bands: [frontCode(['i', 'you', 'we', 'she', 'need']), '', '', '', '', ''] })
    for (const [form, head] of [["I'll", 'i'], ['you’re', 'you'], ["we've", 'we'], ["she'd", 'she'], ["I'm", 'i'], ["needn't", 'need']]) {
      expect(bandOf(form, t), form).toBe(t.get(head))
    }
  })
})
