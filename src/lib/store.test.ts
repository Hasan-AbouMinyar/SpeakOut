import { describe, expect, it } from 'vitest'
import type { KV } from './prefs'
import { applyRun, capHistory, defaultState, doneToday, GOOD_KEY, HISTORY_MAX, LEVEL_SEED_KEY, levelSeed, localDay, markDone, parseState, PLAN_TOPICS_MAX, rememberTopic, QUARANTINE_KEY, readState, seedLevel, STATE_KEY, type RunLog, type State } from './store'

const mem = (init: Record<string, string> = {}): KV & { m: Map<string, string> } => {
  const m = new Map(Object.entries(init))
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }
}
const good: State = { ...defaultState(), level: 'C1', interests: 'football', runsTotal: 7 }

describe('load(): never writes defaults over unreadable progress', () => {
  it('first visit: defaults, nothing quarantined', () => {
    const kv = mem()
    expect(readState(kv)).toEqual({ state: defaultState(), recovery: 'none' })
    expect(kv.m.has(QUARANTINE_KEY)).toBe(false)
  })

  it('a readable copy becomes the last good copy', () => {
    const kv = mem({ [STATE_KEY]: JSON.stringify(good) })
    expect(readState(kv).state).toEqual(good)
    expect(kv.m.get(GOOD_KEY)).toBe(JSON.stringify(good))
  })

  it('corrupt JSON: raw text to quarantine, last good comes back and is written in place', () => {
    const kv = mem({ [STATE_KEY]: '{"level":"B2","bag":[', [GOOD_KEY]: JSON.stringify(good) })
    const r = readState(kv)
    expect(r).toEqual({ state: good, recovery: 'last-good' })
    expect(kv.m.get(QUARANTINE_KEY)).toBe('{"level":"B2","bag":[')
    expect(JSON.parse(kv.m.get(STATE_KEY)!)).toEqual(good)
  })

  it('empty text: last good comes back (nothing worth quarantining)', () => {
    const kv = mem({ [STATE_KEY]: '', [GOOD_KEY]: JSON.stringify(good) })
    expect(readState(kv)).toEqual({ state: good, recovery: 'last-good' })
    expect(kv.m.has(QUARANTINE_KEY)).toBe(false)
  })

  it('partial object from an older version: kept, missing fields filled from defaults', () => {
    const kv = mem({ [STATE_KEY]: JSON.stringify({ level: 'B1', history: [{ id: 'a' }, { id: 'b' }] }) })
    const r = readState(kv)
    expect(r.recovery).toBe('none')
    expect(r.state.level).toBe('B1')
    expect(r.state.bag).toEqual([])
    expect(r.state.runsTotal).toBe(2)
  })

  it('partial object with a broken field: quarantined, last good comes back', () => {
    const raw = JSON.stringify({ level: 'B1', history: 'oops' })
    const kv = mem({ [STATE_KEY]: raw, [GOOD_KEY]: JSON.stringify(good) })
    expect(readState(kv)).toEqual({ state: good, recovery: 'last-good' })
    expect(kv.m.get(QUARANTINE_KEY)).toBe(raw)
  })

  it('unreadable and no last good: defaults, but the raw text is safe in quarantine', () => {
    const kv = mem({ [STATE_KEY]: '[1,2]' })
    expect(readState(kv)).toEqual({ state: defaultState(), recovery: 'reset' })
    expect(kv.m.get(QUARANTINE_KEY)).toBe('[1,2]')
  })

  it('rejects non-objects and wrong types', () => {
    expect(parseState('null')).toBeNull()
    expect(parseState('"x"')).toBeNull()
    expect(parseState(JSON.stringify({ history: [], mirror: 'x' }))).toBeNull()
    expect(parseState(JSON.stringify({ history: [], mirror: null }))?.mirror).toBeNull()
  })

  it('an object without history is not progress: quarantined, never becomes last good', () => {
    for (const raw of ['{}', JSON.stringify({ level: 'B1' })]) {
      const kv = mem({ [STATE_KEY]: raw, [GOOD_KEY]: JSON.stringify(good) })
      expect(readState(kv)).toEqual({ state: good, recovery: 'last-good' })
      expect(kv.m.get(QUARANTINE_KEY)).toBe(raw)
      expect(kv.m.get(GOOD_KEY)).toBe(JSON.stringify(good))
    }
  })

  it('an unknown level falls back to the default instead of breaking level changes', () => {
    expect(parseState(JSON.stringify({ history: [], level: 'A0' }))?.level).toBe('B2')
  })
})

const log = (i: number): RunLog => ({ id: `r${i}`, date: i, mlr: 1, upgrade: 0.4, words: 10, level: 'B2' })

describe('history cap', () => {
  it('keeps the newest 200 runs and moves levelChangedAt with the cut', () => {
    const s = capHistory({ ...defaultState(), history: Array.from({ length: 250 }, (_, i) => log(i)), levelChangedAt: 240 })
    expect(s.history).toHaveLength(HISTORY_MAX)
    expect(s.history[0].id).toBe('r50')
    expect(s.levelChangedAt).toBe(190)
  })

  it('applyRun never grows history past 200 and still counts every run', () => {
    let s: State = { ...defaultState(), history: Array.from({ length: 200 }, (_, i) => log(i)), runsTotal: 200, levelChangedAt: 200 }
    for (let i = 200; i < 205; i++) s = applyRun(s, { id: `r${i}`, mirror: [], log: log(i), spark: '' })
    expect(s.history).toHaveLength(200)
    expect(s.history.at(-1)!.id).toBe('r204')
    expect(s.runsTotal).toBe(205)
    expect(s.levelChangedAt).toBe(195)
  })
})

describe('doneToday (ADR-012)', () => {
  const at = new Date(2026, 11, 8, 23, 30).getTime() // local time
  it('marks a station once, for the local day only', () => {
    expect(localDay(at)).toBe('2026-12-08')
    let s = markDone(defaultState(), 'recall', at)
    s = markDone(s, 'talk', at)
    expect(markDone(s, 'talk', at)).toBe(s)
    expect(doneToday(s, at)).toEqual(['recall', 'talk'])
    expect(doneToday(s, at + 3 * 3_600_000)).toEqual([]) // the next day starts empty
  })
  it('a broken doneToday is reset, never a reason to quarantine progress', () => {
    expect(parseState(JSON.stringify({ history: [], doneToday: null }))?.doneToday).toEqual({ date: '', ids: [] })
    expect(parseState(JSON.stringify({ history: [], doneToday: { date: '2026-12-08', ids: ['talk', 'nope', 'talk'] } }))?.doneToday)
      .toEqual({ date: '2026-12-08', ids: ['talk'] })
  })
})

describe('one level (ADR-006)', () => {
  it('runs no longer move the level', () => {
    let s: State = { ...defaultState(), level: 'B1' }
    for (let i = 0; i < 6; i++) s = applyRun(s, { id: `r${i}`, mirror: [], log: { ...log(i), upgrade: 0.9 }, spark: '' })
    expect(s.level).toBe('B1')
  })
  it('the old level is seeded once as mastery evidence, only when it was really used', () => {
    const kv = mem()
    seedLevel(defaultState(), kv, 5)
    expect(levelSeed(kv)).toBeNull() // never practised: nothing to keep
    seedLevel({ ...defaultState(), level: 'C1', history: [log(1)] }, kv, 5)
    seedLevel({ ...defaultState(), level: 'B1', history: [log(1)] }, kv, 9)
    expect(levelSeed(kv)).toEqual({ band: 'C1', at: 5 })
    expect(kv.m.has(LEVEL_SEED_KEY)).toBe(true)
  })
  it('readState seeds it on load', () => {
    const kv = mem({ [STATE_KEY]: JSON.stringify(good) })
    readState(kv)
    expect(kv.m.has(LEVEL_SEED_KEY)).toBe(false) // good has no history
    const kv2 = mem({ [STATE_KEY]: JSON.stringify({ ...good, history: [log(1)] }) })
    readState(kv2)
    expect(JSON.parse(kv2.m.get(LEVEL_SEED_KEY)!).band).toBe('C1')
  })
})

describe('plan topics', () => {
  it('remembers newest first, no duplicates, capped', () => {
    let s = defaultState()
    for (let i = 0; i < 10; i++) s = rememberTopic(s, `t${i}`)
    expect(s.planTopics).toHaveLength(PLAN_TOPICS_MAX); expect(s.planTopics[0]).toBe('t9')
    s = rememberTopic(s, 'T5')
    expect(s.planTopics[0]).toBe('T5'); expect(s.planTopics.filter(x => x.toLowerCase() === 't5')).toHaveLength(1)
    expect(rememberTopic(s, '  ')).toBe(s)
  })
  it('a bad planTopics never quarantines the state', () => {
    const s = parseState(JSON.stringify({ history: [], planTopics: 'oops' }))
    expect(s?.planTopics).toEqual([])
    expect(parseState(JSON.stringify({ history: [] }))?.planTopics).toEqual([])
  })
})
