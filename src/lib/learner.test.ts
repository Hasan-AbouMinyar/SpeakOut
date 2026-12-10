import { describe, expect, it } from 'vitest'
import { weekDay } from '../domain/session/week'
import { dayCounts, drillPair, inputChoices, nextStep, sessionPlan, type PlanCtx, type Profile } from './learner'

const base: Profile = {
  band: null, level: 'B1', wordsMet: 0, wordsSolid: 0, due: [], weakWords: [], weakRules: [], soundIssues: [], typeAcc: null, readScore: null, wpm: null,
  storiesDone: 0, nextStoryId: 'wrong-bus', mastery: { pron: null, fluency: null, lexis: null, grammar: null }, weakest: null, diagnosedAt: null, calls: 0, phrasesDue: 0,
}
// 2026-12-05 is a Saturday.
const at = (d: number, h = 10) => new Date(2026, 11, d, h).getTime()
const ctx = (sessions: number[], now: number, over: Partial<PlanCtx> = {}): PlanCtx =>
  ({ week: weekDay(sessions, now), due: 4, input: { kind: 'story', id: 'wrong-bus' }, hasKey: true, now, ...over })
const ids = (p: ReturnType<typeof sessionPlan>) => p.steps.map(s => s.id)

describe('sessionPlan (R3.1, R4.9)', () => {
  it('a normal day runs the four stations in order, ending with talk → keep', () => {
    const p = sessionPlan(base, ctx([at(5)], at(6)))
    expect(ids(p)).toEqual(['recall', 'input', 'talk', 'keep'])
    expect(p.talk).toBe('open')
    expect(p.kind).toBe('normal')
  })
  it('the first session of the week asks for the theme', () => {
    expect(sessionPlan(base, ctx([], at(5))).askTheme).toBe(true)
    expect(sessionPlan(base, ctx([at(5)], at(6))).askTheme).toBe(false)
  })
  it('a week that began with a calm comeback asks for the theme at its next session, never during the comeback', () => {
    const away = [at(1)]
    expect(sessionPlan(base, ctx(away, at(5), { themeAsked: false })).askTheme).toBe(false)
    expect(sessionPlan(base, ctx([...away, at(5)], at(6), { themeAsked: false })).askTheme).toBe(true)
    expect(sessionPlan(base, ctx([...away, at(5)], at(6), { themeAsked: true })).askTheme).toBe(false)
    expect(sessionPlan(base, ctx([], at(5), { short: true, themeAsked: false })).askTheme).toBe(false)
  })
  it('skips Recall when nothing is due', () => {
    expect(ids(sessionPlan(base, ctx([at(5)], at(6), { due: 0 })))).toEqual(['input', 'talk', 'keep'])
  })
  it('adds the mini sound drill to station 2 when a sound needs work', () => {
    const p = sessionPlan({ ...base, soundIssues: [{ key: 'p>b', count: 4, words: ['people'] }] }, ctx([at(5)], at(6)))
    expect(ids(p)).toEqual(['recall', 'input', 'drill', 'talk', 'keep'])
    expect(p.drill).toEqual(['pin', 'bin'])
  })
  it('the minimum is two minutes: one Recall item + one free turn', () => {
    const p = sessionPlan(base, ctx([at(5)], at(6), { short: true }))
    expect(ids(p)).toEqual(['recall', 'talk', 'keep'])
    expect(p.talk).toBe('free')
    expect(p.steps.filter(s => s.id !== 'keep').reduce((m, s) => m + s.minutes, 0)).toBeLessThanOrEqual(2)
  })
  it('after 3+ days away: stations 1 → 3 → 4 only (calm comeback)', () => {
    const p = sessionPlan({ ...base, soundIssues: [{ key: 'p>b', count: 4, words: ['people'] }] }, ctx([at(1)], at(8)))
    expect(p.kind).toBe('comeback')
    expect(ids(p)).toEqual(['recall', 'talk', 'keep'])
  })
  it('the 4th session day is Retell day', () => {
    const p = sessionPlan(base, ctx([at(5), at(6), at(7)], at(8)))
    expect(p.kind).toBe('retell')
    expect(p.talk).toBe('retell')
  })
  it('after 4 session days: open conversation only', () => {
    const p = sessionPlan(base, ctx([at(5), at(6), at(7), at(8)], at(9)))
    expect(ids(p)).toEqual(['talk', 'keep'])
    expect(p.talk).toBe('open')
  })
  it('without a key the talk station is one free spoken turn', () => {
    expect(sessionPlan(base, ctx([at(5)], at(6), { hasKey: false })).talk).toBe('free')
  })
  it('offers the level test when nothing is measured', () => {
    expect(sessionPlan(base, ctx([at(5)], at(6))).calibrate).toBe(true)
    expect(sessionPlan({ ...base, diagnosedAt: at(1) }, ctx([at(5)], at(6))).calibrate).toBe(false)
  })
})

describe('stations done', () => {
  const plan = sessionPlan(base, ctx([at(5)], at(6)))
  it('the next station is the first not done', () => {
    expect(nextStep(plan, [])?.id).toBe('recall')
    expect(nextStep(plan, ['recall'])?.id).toBe('input')
    expect(nextStep(plan, ['recall', 'input', 'talk', 'keep'])).toBeNull()
  })
  it('leaving after station 3 counts the day', () => {
    expect(dayCounts(['recall', 'input'])).toBe(false)
    expect(dayCounts(['recall', 'input', 'talk'])).toBe(true)
  })
})

describe('input source without AI', () => {
  it('mirror → personal → next story', () => {
    expect(inputChoices(['I went home.'], 'p1', 's1').map(i => i.kind)).toEqual(['mirror', 'personal', 'story'])
    expect(inputChoices([' '], 'p1', 's1')[0]).toEqual({ kind: 'personal', id: 'p1' })
    expect(inputChoices(null, null, 's1')).toEqual([{ kind: 'story', id: 's1' }])
    expect(inputChoices(null, null, null)).toEqual([])
  })
  it('maps a sound issue to its minimal pair', () => {
    expect(drillPair('v>f')).toEqual(['fan', 'van'])
    expect(drillPair('zz>q')).toBeNull()
    expect(drillPair(undefined)).toBeNull()
  })
})
