import { describe, expect, it } from 'vitest'
import { bankable, kindOf, legacyRows, mergeLegacy, migratePhrase, migrateWord, normPhrase } from './migrate'
import { parseState } from './store'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 8, 12)

// A State exactly as the app wrote it before v7 (localStorage 'the-run-v1'), trimmed to the parts that matter.
const EXPORTED_STATE = JSON.stringify({
  level: 'B2', levelChangedAt: 3, interests: 'football, startups', model: 'gemini-3.5-flash', transcribeModel: 'gemini-3.5-transcribe',
  bag: [
    { phrase: 'it boils down to', hint: 'the main point is', uses: ['r1'], added: NOW - 9 * DAY },
    { phrase: 'to be honest.', hint: 'frankly', uses: [], added: NOW - 8 * DAY },
    { phrase: 'on the other hand', hint: 'but also', uses: ['r2', 'r2'], added: NOW - 7 * DAY },
  ],
  pending: [{ phrase: 'the', hint: '', uses: [], added: NOW - DAY }, { phrase: 'I ended up', hint: 'finally', uses: [], added: NOW - DAY }],
  graduated: [{ phrase: 'It Boils Down To', hint: '', interval: 10, due: NOW + 3 * DAY }, { phrase: 'as far as I know', hint: 'from what I heard', interval: 4, due: NOW - DAY }],
  mirror: null, history: [{ id: 'r1', date: NOW - 9 * DAY, mlr: 6, upgrade: 0.5, words: 80, level: 'B2' }], runsTotal: 1, sparks: [], pendingAnalyses: [],
})

// v6 database rows as a pre-v7 backup holds them.
const V6_WORD = { word: 'decide', seen: 5, typeErrors: 3, sayErrors: 1, heardAs: ['the side'], strength: 1, due: NOW }
const V6_PHRASES = [
  { id: 1, text: 'it depends on', ar: 'يعتمد على', context: '', source: 'live', status: 'active', uses: 2, due: NOW, createdAt: NOW },
  { id: 2, text: 'brake', ar: 'فرامل', context: '', source: 'story', status: 'passive', uses: 0, due: NOW, createdAt: NOW },
] as const

describe('v7 upgrade: words', () => {
  it('moves the old mixed typing errors aside and stops counting them as forgetting', () => {
    const w = migrateWord({ ...V6_WORD })
    expect(w).toMatchObject({ typeErrors: 0, legacyTypeErrors: 3, slips: 0, sayErrors: 1 })
  })
  it('is idempotent, and never touches a row already in the v7 shape', () => {
    const once = migrateWord({ ...V6_WORD })
    expect(migrateWord(once)).toEqual(once)
    const fresh = { ...V6_WORD, typeErrors: 2, slips: 1 }
    expect(migrateWord(fresh)).toBe(fresh) // new real misses are never moved
  })
})

describe('v7 upgrade: phrases', () => {
  it('adds the kind; the old "active" (used twice) becomes "owned"', () => {
    const [a, b] = V6_PHRASES.map(p => migratePhrase({ ...p }))
    expect(a).toMatchObject({ status: 'owned', kind: 'chunk' })
    expect(b).toMatchObject({ status: 'passive', kind: 'word' })
    expect(V6_PHRASES.map(p => migratePhrase(migratePhrase({ ...p })))).toEqual([a, b])
  })
  it('kind and bankable: chunks, or one content word', () => {
    expect(kindOf('it depends on')).toBe('chunk')
    expect(kindOf(' brake. ')).toBe('word')
    expect(bankable('brake')).toBe(true)
    expect(bankable('the')).toBe(false)
    expect(bankable('a'.repeat(81))).toBe(false)
    expect(normPhrase('  to be   honest!! ')).toBe('to be honest')
  })
})

describe('the old bag → the bank (ADR-005), on a real exported State', () => {
  const s = parseState(EXPORTED_STATE)!
  const rows = legacyRows(s, NOW)
  const by = (t: string) => rows.find(r => r.text.toLowerCase() === t.toLowerCase())

  it('keeps every phrase once, drops function words, and the highest stage wins', () => {
    expect(rows.map(r => r.text).sort()).toEqual(['I ended up', 'as far as I know', 'it boils down to', 'on the other hand', 'to be honest'].sort())
    expect(by('it boils down to')).toMatchObject({ text: 'it boils down to', status: 'owned', uses: 2, hint: 'the main point is' })
  })
  it('maps uses to stages: none → passive, one run → active, two runs → owned; graduated → owned with its due', () => {
    expect(by('to be honest')).toMatchObject({ status: 'passive', uses: 0, ar: '', hint: 'frankly', source: 'run', kind: 'chunk' })
    expect(by('on the other hand')).toMatchObject({ status: 'active', uses: 1 }) // the same run twice is one use
    expect(by('as far as I know')).toMatchObject({ status: 'owned', uses: 2, due: NOW - DAY })
  })
  it('merging is idempotent and never lowers what the bank already knows', () => {
    const fresh = by('to be honest')!
    expect(mergeLegacy(undefined, fresh)).toEqual(fresh)
    const inBank = { ...fresh, status: 'owned' as const, uses: 2, card: { reps: 3 } }
    expect(mergeLegacy(inBank, fresh)).toBeNull()
    const passive = { ...fresh, hint: '', status: 'passive' as const, uses: 0 }
    const up = mergeLegacy(passive, { ...fresh, status: 'active', uses: 1 })!
    expect(up).toMatchObject({ status: 'active', uses: 1, hint: 'frankly' })
    expect(mergeLegacy(up as typeof passive, { ...fresh, status: 'active', uses: 1 })).toBeNull()
  })
  it('the old State still parses (the old key stays readable)', () => {
    expect(s.bag).toHaveLength(3)
    expect(s.doneToday).toEqual({ date: '', ids: [] })
  })
})
