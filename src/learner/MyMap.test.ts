import { describe, expect, it } from 'vitest'
import { fluencyPair, growth, practiceDays, sessionBalls, weekTrail } from './MyMap'
import { behindStrand, normalizeMinutes, ringArcs } from '../ui/StrandRing'
import { weekOf } from '../domain/session/week'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const talk = (n: number) => [{ who: 'you' as const, text: Array(n).fill('word').join(' '), start: 0, end: 1 }]

describe('fluencyPair', () => {
  it('one sentence-length point per Retell day (mean), oldest first', () => {
    const f = fluencyPair([{ date: at(2026, 12, 2), mlr: 4 }, { date: at(2026, 12, 2, 18), mlr: 6 }, { date: at(2026, 12, 1), mlr: 3 }], [])
    expect(f.mlr.map(p => p.v)).toEqual([3, 5])
    expect(f.wpm).toEqual([])
  })
  it('words a minute per day from voiced time; calls without voice time are skipped', () => {
    const f = fluencyPair([], [
      { at: at(2026, 12, 3), turns: talk(60), voicedMs: 30_000 },
      { at: at(2026, 12, 3, 15), turns: talk(60), voicedMs: 30_000 },
      { at: at(2026, 12, 4), turns: talk(60) },
    ])
    expect(f.wpm).toHaveLength(1)
    expect(f.wpm[0].v).toBe(120)
  })
  it('keeps only the last n days', () => {
    const runs = Array.from({ length: 12 }, (_, i) => ({ date: at(2026, 11, i + 1), mlr: i + 1 }))
    expect(fluencyPair(runs, [], 8).mlr.map(p => p.v)).toEqual([5, 6, 7, 8, 9, 10, 11, 12])
  })
})

describe('growth', () => {
  it('shows only real growth, never a drop', () => {
    expect(growth([{ at: 1, v: 4 }, { at: 2, v: 5.2 }], 0.3)).toBe(1.2)
    expect(growth([{ at: 1, v: 5 }, { at: 2, v: 4 }], 0.3)).toBeNull()
    expect(growth([{ at: 1, v: 5 }], 0.3)).toBeNull()
  })
})

describe('weekTrail / practiceDays', () => {
  const now = at(2026, 12, 8) // a Tuesday; the week started Saturday 5 Dec
  it('six Saturday weeks, oldest first, current last', () => {
    const t = weekTrail([{ strand: 'output', at: at(2026, 12, 6), seconds: 600 }], [at(2026, 12, 7)], now, 6)
    expect(t).toHaveLength(6)
    expect(t.at(-1)).toMatchObject({ current: true, minutes: 10, phrases: 1, start: at(2026, 12, 5, 0) })
    expect(t[0].ago).toBe(5)
    expect(t.slice(0, -1).every(w => w.minutes === 0)).toBe(true)
  })
  it('marks practice days Saturday first', () => {
    const d = practiceDays([{ strand: 'input', at: at(2026, 12, 5) }, { strand: 'language', at: at(2026, 12, 8) }], weekOf(now))
    expect(d).toEqual([true, false, false, true, false, false, false])
  })
})

describe('StrandRing helpers', () => {
  it('accepts the old `focus` name', () => {
    expect(normalizeMinutes({ input: 1, output: 2, focus: 3, fluency: 4 })).toEqual({ input: 1, output: 2, language: 3, fluency: 4 })
  })
  it('four equal quarters, capped fill', () => {
    const a = ringArcs({ input: 30, output: 0, language: 7.5, fluency: 15 }, 15, 0.05)
    expect(a.map(x => x.length)).toEqual([0.2, 0.2, 0.2, 0.2])
    expect(a.map(x => +(x.fill / x.length).toFixed(2))).toEqual([1, 0, 0.5, 1])
  })
  it('nudges only a strand clearly behind, never on an empty week', () => {
    expect(behindStrand({ input: 0, output: 0, language: 0, fluency: 0 })).toBeNull()
    expect(behindStrand({ input: 10, output: 10, language: 10, fluency: 0 })).toBe('fluency')
    expect(behindStrand({ input: 10, output: 10, language: 10, fluency: 9 })).toBeNull()
  })
})

describe('sessionBalls', () => {
  it('one ball per same-strand block, coloured by strand, happy only from 5 minutes, never sad', () => {
    const t0 = at(2026, 12, 6, 10)
    const b = sessionBalls([
      { strand: 'output', at: t0, seconds: 600 },
      { strand: 'language', at: t0 + 60_000 },
      { strand: 'language', at: t0 + 120_000 }, // same block as the one before
      { strand: 'input', at: at(2026, 12, 7), seconds: 60 },
      { strand: 'input', at: at(2026, 10, 1) }, // before `since`: left out
    ], at(2026, 11, 1))
    expect(b.map(x => [x.strand, x.tone, x.face])).toEqual([
      ['output', 'pink', 'happy'], ['language', 'mint', 'neutral'], ['input', 'lilac', 'neutral'],
    ])
    expect(b.every(x => x.face === 'happy' || x.face === 'neutral')).toBe(true)
  })
})
