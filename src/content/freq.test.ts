// Checks on the SHIPPED data (R1.10 / R1.12): the real NGSL table in freq.json and the Tatoeba shards
// in public/data. The rule-level tests with a fixture table live in src/lib/freq.test.ts.
import { existsSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { BANDS, bandOf, tableOf, type FreqFile } from '../lib/freq'
import { MIN_COVERAGE, TATOEBA_ATTRIBUTION, asShard, findExamples, headword, sentenceProfile, type Shard } from '../lib/examples'

const raw = readFileSync(new URL('./freq.json', import.meta.url), 'utf8')
const file = JSON.parse(raw) as FreqFile
const table = tableOf(file)

// The 100 most frequent NGSL headwords (NGSL 1.2 stats, rank order).
const TOP100 = `the be and of to a in have it you he for they not that we on with this i do as at she but from by will or say go
so all if one would about can which there know more get who like when think make time see what up some other out good
people year take no well because very just come could work use than now then also into only look want give first new way
find over any after day where thing most should need much right how back mean may here many child tell`.split(/\s+/)

// Written form → the headword it must fold back to in the real list. ('found' is left out: it is its own NGSL headword, "to found".)
const FORMS: [string, string][] = [
  ['was', 'be'], ['were', 'be'], ['is', 'be'], ['are', 'be'], ["isn't", 'be'], ['been', 'be'], ['being', 'be'],
  ['has', 'have'], ['had', 'have'], ['having', 'have'], ['does', 'do'], ['did', 'do'], ["didn't", 'do'], ["don't", 'do'],
  ['said', 'say'], ['says', 'say'], ['went', 'go'], ['goes', 'go'], ['going', 'go'], ['gone', 'go'],
  ['knew', 'know'], ['knows', 'know'], ['known', 'know'], ['got', 'get'], ['gets', 'get'], ['getting', 'get'],
  ['thought', 'think'], ['thinking', 'think'], ['made', 'make'], ['making', 'make'], ['makes', 'make'],
  ['times', 'time'], ['saw', 'see'], ['seen', 'see'], ['seeing', 'see'], ['years', 'year'],
  ['took', 'take'], ['taken', 'take'], ['taking', 'take'], ['came', 'come'], ['coming', 'come'], ['comes', 'come'],
  ['worked', 'work'], ['working', 'work'], ['used', 'use'], ['using', 'use'], ['looked', 'look'], ['looks', 'look'],
  ['wanted', 'want'], ['wants', 'want'], ['gave', 'give'], ['given', 'give'], ['giving', 'give'], ['finds', 'find'], ['finding', 'find'],
  ['days', 'day'], ['things', 'thing'], ['needs', 'need'], ['needed', 'need'], ['meant', 'mean'], ['means', 'mean'],
  ['children', 'child'], ['told', 'tell'], ['telling', 'tell'], ['ways', 'way'], ['likes', 'like'], ['liked', 'like'],
  ['thinks', 'think'], ['years', 'year'], ['tells', 'tell'], ['Says', 'say'], ['WENT', 'go'], ['he’s', 'he'],
]

describe('src/content/freq.json (NGSL 1.2 + Spoken + NAWL)', () => {
  it('is the real list, under 15 KB gzip, six bands', () => {
    expect(gzipSync(raw).length).toBeLessThan(15 * 1024)
    expect(file.bands).toHaveLength(BANDS)
    expect(file.source).toMatch(/NGSL/)
    expect(table.size).toBeGreaterThan(3000)
    for (const code of file.bands) expect(code.length).toBeGreaterThan(0)
  })

  it('lists every one of the top 100 headwords, in an early band', () => {
    for (const w of TOP100) {
      expect(headword(w, table), w).toBe(w)
      expect(bandOf(w, table), w).toBeGreaterThan(0)
      expect(bandOf(w, table), w).toBeLessThanOrEqual(3)
    }
  })

  it('folds inflections of the top words back to their headword', () => {
    for (const [form, head] of FORMS) expect(headword(form, table), form).toBe(head)
  })

  it('gives 0 for non-words and names', () => {
    for (const w of ['qwzx', 'zzzz', '']) expect(bandOf(w, table), w).toBe(0)
  })
})

const shardUrl = (b: number) => new URL(`../../public/data/tatoeba-b${b}.json`, import.meta.url)
const shards: Shard[] = Array.from({ length: BANDS }, (_, i) => i + 1)
  .filter(b => existsSync(shardUrl(b)))
  .map(b => asShard(JSON.parse(readFileSync(shardUrl(b), 'utf8')))!)

describe('public/data/tatoeba-b*.json (Tatoeba, text only)', () => {
  it('ships all six band shards, each under 2 MB, with the attribution', () => {
    expect(shards).toHaveLength(BANDS)
    for (const [i, s] of shards.entries()) {
      expect(s.band).toBe(i + 1)
      expect(s.license).toBe(TATOEBA_ATTRIBUTION)
      expect(s.pairs.length).toBeGreaterThan(0)
      expect(readFileSync(shardUrl(s.band)).length).toBeLessThan(2 * 1024 * 1024)
    }
  })

  it('every pair: Tatoeba ids, Arabic text, ≥95% NGSL coverage, its band, no audio', () => {
    const seen = new Set<number>()
    for (const s of shards) for (const [enId, en, arId, ar] of s.pairs) {
      expect(Number.isInteger(enId) && enId > 0 && Number.isInteger(arId) && arId > 0).toBe(true)
      expect(seen.has(enId), `duplicate ${enId}`).toBe(false)
      seen.add(enId)
      expect(ar).toMatch(/[؀-ۿ]/)
      expect(en + ar).not.toMatch(/\.(mp3|ogg|wav)\b/i)
      const p = sentenceProfile(en, table)
      expect(p.coverage, en).toBeGreaterThanOrEqual(MIN_COVERAGE)
      expect(p.band, en).toBe(s.band)
    }
  })

  it('finds real examples for common words (any inflection)', () => {
    const b1 = shards[0]
    for (const w of ['go', 'want', 'know', 'time']) {
      const ex = findExamples(b1, w, table, 2)
      expect(ex.length, w).toBeGreaterThan(0)
      for (const e of ex) expect(e.en.length).toBeGreaterThan(0)
    }
  })
})
