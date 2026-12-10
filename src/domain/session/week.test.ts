import { describe, expect, it } from 'vitest'
import { dayKind, dayStart, interleaveOn, retellCompare, retellRounds, showWorkedExample, taskStyle, translation, weekDay, weekOf } from './week'

// Local-time dates: the rules are about the learner's own calendar.
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime()
// 2026-12-05 is a Saturday, 2026-12-11 a Friday.
const SAT = at(2026, 12, 5), SUN = at(2026, 12, 6), MON = at(2026, 12, 7), TUE = at(2026, 12, 8), WED = at(2026, 12, 9), FRI = at(2026, 12, 11)

describe('weekOf', () => {
  it('starts on local Saturday 00:00 and lasts 7 days', () => {
    for (const t of [SAT, TUE, FRI]) {
      const w = weekOf(t)
      expect(new Date(w.start).getDay()).toBe(6)
      expect(w.start).toBe(at(2026, 12, 5, 0))
      expect(w.end).toBe(at(2026, 12, 12, 0))
    }
  })
  it('Saturday 00:00 belongs to the new week, Friday 23:59 to the old one', () => {
    expect(weekOf(at(2026, 12, 12, 0)).start).toBe(at(2026, 12, 12, 0))
    expect(weekOf(new Date(2026, 11, 11, 23, 59).getTime()).start).toBe(at(2026, 12, 5, 0))
  })
  it('keeps calendar boundaries across a DST change', () => {
    const w = weekOf(at(2026, 3, 30)) // a week holding the EU spring-forward Sunday
    expect(new Date(w.start).getHours()).toBe(0)
    expect(new Date(w.end).getHours()).toBe(0)
    expect(new Date(w.end).getDay()).toBe(6)
  })
})

describe('weekDay', () => {
  it('first session of the week asks for the theme', () => {
    const d = weekDay([at(2026, 12, 4)], SAT) // last Friday is the previous week
    expect(d.firstOfWeek).toBe(true)
    expect(d.before).toBe(0)
    expect(d.ordinal).toBe(1)
  })
  it('several sessions on one day count once, and today counts once it happened', () => {
    const d = weekDay([SAT, SAT + 3600_000, SUN], MON + 1000)
    expect(d.before).toBe(2)
    expect(d.days).toBe(2)
    expect(weekDay([SAT, SUN, MON], MON + 3600_000).days).toBe(3)
    expect(weekDay([SAT, SUN, MON], MON + 3600_000).firstOfWeek).toBe(false)
  })
  it('the 4th session day is Retell day, whatever weekday it falls on', () => {
    expect(weekDay([SAT, SUN, TUE], WED).retell).toBe(true)
    expect(weekDay([SAT, SUN], WED).retell).toBe(false)
    expect(weekDay([SAT, SUN, MON, TUE], WED).retell).toBe(false)
  })
  it('a chosen weekday overrides the 4th-day rule', () => {
    expect(weekDay([], TUE, 2).retell).toBe(true)
    expect(weekDay([SAT, SUN, MON], TUE, 3).retell).toBe(false)
  })
  it('after 4 session days the plan consolidates', () => {
    expect(weekDay([SAT, SUN, MON, TUE], WED).consolidate).toBe(true)
    expect(weekDay([SAT, SUN, MON], WED).consolidate).toBe(false)
  })
  it('counts missed days for the calm comeback', () => {
    expect(weekDay([], TUE).away).toBeNull()
    expect(weekDay([MON], TUE).away).toBe(0)
    expect(weekDay([at(2026, 12, 4)], TUE).away).toBe(3)
    expect(weekDay([at(2026, 12, 4)], TUE).comeback).toBe(true)
    expect(weekDay([SAT], TUE).comeback).toBe(false)
  })
  it('dayStart is local midnight', () => {
    expect(new Date(dayStart(TUE)).getHours()).toBe(0)
    expect(new Date(dayStart(TUE)).getDate()).toBe(8)
  })
})

describe('dayKind (R4.9)', () => {
  it('first session of the week asks for the theme', () => {
    expect(dayKind(weekDay([at(2026, 12, 4)], SAT))).toBe('theme')
  })
  it('the 4th session day is Retell day', () => {
    expect(dayKind(weekDay([SAT, SUN, TUE], WED))).toBe('retell')
  })
  it('after 4 session days: open conversation only', () => {
    expect(dayKind(weekDay([SAT, SUN, MON, TUE], WED))).toBe('consolidate')
  })
  it('3+ days away is a calm comeback, before any other rule', () => {
    expect(dayKind(weekDay([at(2026, 12, 4)], TUE))).toBe('comeback')
  })
  it('an ordinary day', () => {
    expect(dayKind(weekDay([SAT], SUN))).toBe('normal')
  })
})

describe('fading by level and counters (R4.9)', () => {
  it('worked example fades after 3 successes per mode', () => {
    expect(showWorkedExample({}, 'open')).toBe(true)
    expect(showWorkedExample({ open: 2 }, 'open')).toBe(true)
    expect(showWorkedExample({ open: 3 }, 'open')).toBe(false)
    expect(showWorkedExample({ open: 3 }, 'role')).toBe(true)
  })
  it('translation is shown up to B1, behind «المعنى» from B2', () => {
    expect(translation(null)).toBe('shown')
    expect(translation('B1')).toBe('shown')
    expect(translation('B2')).toBe('chip')
    expect(translation('C1')).toBe('chip')
  })
  it('tasks move from narrating to opinion at B2', () => {
    expect(taskStyle('A2')).toBe('narrate')
    expect(taskStyle('B2')).toBe('opinion')
  })
  it('interleaving starts at 85% retention', () => {
    expect(interleaveOn(null)).toBe(false)
    expect(interleaveOn(0.84)).toBe(false)
    expect(interleaveOn(0.85)).toBe(true)
  })
  it('retell rounds by level', () => {
    expect(retellRounds('B1')).toEqual([60, 45, 30])
    expect(retellRounds('B2')).toEqual([90, 60, 45])
  })
  it('retell compares with the previous one, never down', () => {
    expect(retellCompare({ wpm: 100, mlr: 5 }, null)).toBeNull()
    expect(retellCompare({ wpm: 110, mlr: 5 }, { wpm: 100, mlr: 5 })).toEqual({ wpm: 'up', mlr: 'flat' })
    expect(retellCompare({ wpm: 80, mlr: 3 }, { wpm: 100, mlr: 5 })).toEqual({ wpm: 'flat', mlr: 'flat' })
  })
})
