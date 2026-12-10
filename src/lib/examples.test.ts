import { describe, expect, it } from 'vitest'
import { asShard, buildShards, findExamples, keepPair, sentenceProfile, tatoebaUrl, type Pair } from './examples'
import { frontCode, tableOf } from './freq'

const table = tableOf({
  v: 1,
  source: 'fixture',
  bands: [
    frontCode('i you want to go home the be think that people say good thing a it is'.split(' ')),
    frontCode('decide make up my mind'.split(' ')),
    '', '', '', frontCode(['hypothesis']),
  ],
})

describe('sentenceProfile', () => {
  it('ignores names and takes the band of the hardest word', () => {
    const p = sentenceProfile('Tom thinks that people say good things.', table)
    expect(p).toEqual({ words: 6, coverage: 1, band: 1 })
    expect(sentenceProfile('I want to make up my mind.', table).band).toBe(2)
    expect(sentenceProfile('It is a hypothesis.', table).band).toBe(6)
  })
})

describe('keepPair', () => {
  it('keeps short covered sentences with real Arabic', () => {
    expect(keepPair('I want to go home.', 'أريد أن أذهب إلى البيت.', table)).toBe(1)
  })
  it('drops low coverage, too short/long and non-Arabic translations', () => {
    expect(keepPair('I want quixotic zephyrs.', 'أريد', table)).toBe(0)
    expect(keepPair('Go home.', 'اذهب', table)).toBe(0)
    expect(keepPair('I want to go home.', 'I want', table)).toBe(0)
    expect(keepPair(Array(16).fill('good').join(' '), 'جيد', table)).toBe(0)
  })
})

describe('buildShards', () => {
  const pairs: Pair[] = [
    [5, 'I want to make up my mind.', 50, 'أريد أن أحسم أمري.'],
    [1, 'I want to go home.', 10, 'أريد أن أذهب إلى البيت.'],
    [1, 'I want to go home.', 11, 'أبي نروح للحوش.'],
    [2, 'I want quixotic zephyrs.', 20, 'أريد'],
    [3, 'You think that people say good things.', 30, 'تظن أن الناس يقولون أشياء جيدة.'],
  ]
  it('sorts by id, keeps one translation per English sentence and the ids for attribution', () => {
    const shards = buildShards(pairs, table)
    expect(shards.map(s => s.band)).toEqual([1, 2, 3, 4, 5, 6])
    expect(shards[0].pairs).toEqual([
      [1, 'I want to go home.', 10, 'أريد أن أذهب إلى البيت.'],
      [3, 'You think that people say good things.', 30, 'تظن أن الناس يقولون أشياء جيدة.'],
    ])
    expect(shards[1].pairs.map(p => p[0])).toEqual([5])
    expect(shards[0].license).toMatch(/CC BY 2\.0 FR/)
  })
  it('caps each band', () => {
    expect(buildShards(pairs, table, 1)[0].pairs).toHaveLength(1)
  })
})

describe('findExamples', () => {
  it('matches any inflection of the word, shortest first', () => {
    const [shard] = buildShards([
      [3, 'You think that people say good things.', 30, 'تظن أن الناس يقولون أشياء جيدة.'],
      [4, 'I think it is good.', 40, 'أظن أنه جيد.'],
    ], table)
    expect(findExamples(shard, 'thought', table).map(e => e.enId)).toEqual([4, 3])
    expect(findExamples(shard, 'thing', table)).toEqual([{ en: 'You think that people say good things.', ar: 'تظن أن الناس يقولون أشياء جيدة.', enId: 3, arId: 30 }])
  })
  it('links each sentence to Tatoeba', () => {
    expect(tatoebaUrl(3)).toBe('https://tatoeba.org/en/sentences/show/3')
  })
})

describe('asShard: a fetched shard is checked before use', () => {
  it('rejects wrong shapes and drops broken pairs', () => {
    expect(asShard(null)).toBeNull()
    expect(asShard('<!doctype html>')).toBeNull()
    expect(asShard({ v: 2, pairs: [] })).toBeNull()
    const s = asShard({ v: 1, band: 1, license: 'x', pairs: [[1, 'I go.', 2, 'أذهب'], [1, null, 2, 'x'], 'junk'] })
    expect(s?.pairs).toEqual([[1, 'I go.', 2, 'أذهب']])
  })
})
