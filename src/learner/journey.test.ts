import { describe, expect, it } from 'vitest'
import { activitiesFrom, pileLayout, pileRadius, ringArcs, skillRows, strandMinutes, toneIndex, weekStart, weekTrail } from './journey'
import type { Mastery } from '../domain/learner/mastery'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()

describe('weekStart', () => {
  it('snaps to Saturday 00:00 local', () => {
    const sat = new Date(2026, 11, 5).getTime() // Sat 5 Dec 2026
    expect(new Date(sat).getDay()).toBe(6)
    expect(weekStart(at(2026, 12, 5, 9))).toBe(sat)
    expect(weekStart(at(2026, 12, 8))).toBe(sat) // Tue
    expect(weekStart(at(2026, 12, 11, 23))).toBe(sat) // Fri night
    expect(weekStart(at(2026, 12, 12, 0))).toBe(new Date(2026, 11, 12).getTime()) // next Sat
  })
})

describe('strandMinutes / ringArcs', () => {
  const acts = activitiesFrom({
    calls: [{ at: at(2026, 12, 6), seconds: 600 }],
    reads: [{ at: at(2026, 12, 6) }, { at: at(2026, 12, 7) }],
    reviews: Array.from({ length: 10 }, () => ({ at: at(2026, 12, 7) })),
    runs: [{ date: at(2026, 11, 20) }], // last month: outside the week
  })
  const wk = strandMinutes(acts, weekStart(at(2026, 12, 8)), Infinity)
  it('adds minutes per strand inside the window', () => {
    expect(wk.output).toBe(10)
    expect(wk.input).toBeCloseTo(0.5)
    expect(wk.focus).toBeCloseTo(1.5)
    expect(wk.fluency).toBe(0)
  })
  it('four equal quarters, filled by minutes over target, capped', () => {
    const arcs = ringArcs(wk, 5)
    expect(arcs.map(a => a.strand)).toEqual(['input', 'output', 'focus', 'fluency'])
    const out = arcs[1]
    expect(out.fill).toBeCloseTo(out.length) // 10 of 5 → full, not more
    expect(arcs[3].fill).toBe(0)
    for (const a of arcs) { expect(a.start).toBeGreaterThanOrEqual(0); expect(a.start + a.length).toBeLessThanOrEqual(1) }
  })
  it('target 0 never divides by zero', () => {
    expect(ringArcs(wk, 0).every(a => a.fill === 0)).toBe(true)
  })
})

describe('weekTrail', () => {
  it('oldest first, current last, counts per week', () => {
    const now = at(2026, 12, 8)
    const acts = activitiesFrom({ calls: [{ at: at(2026, 12, 1), seconds: 300 }, { at: now, seconds: 120 }], reads: [], reviews: [], runs: [] })
    const t = weekTrail(acts, [at(2026, 12, 1), at(2026, 12, 2), now], now, 4)
    expect(t).toHaveLength(4)
    expect(t[3].current).toBe(true)
    expect(t[3].minutes).toBe(2)
    expect(t[3].phrases).toBe(1)
    expect(t[2].minutes).toBe(5)
    expect(t[2].phrases).toBe(2)
    expect(t[0].minutes).toBe(0)
    for (let i = 1; i < t.length; i++) expect(t[i].start).toBeGreaterThan(t[i - 1].start)
    expect(t.every(w => new Date(w.start).getDay() === 6)).toBe(true)
  })
})

describe('pileLayout', () => {
  it('places every ball inside the floor width without overlap', () => {
    const r = 5, W = 100
    const p = pileLayout(40, W, r)
    expect(p).toHaveLength(40)
    for (const b of p) { expect(b.x - r).toBeGreaterThanOrEqual(-r * 0.2); expect(b.x + r).toBeLessThanOrEqual(W + r * 0.2); expect(b.y).toBeLessThan(0) }
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      expect(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y)).toBeGreaterThan(2 * r * 0.85)
    }
  })
  it('zero balls is empty; radius shrinks to fit', () => {
    expect(pileLayout(0, 100, 5)).toEqual([])
    expect(pileRadius(200, 100, 40)).toBeLessThan(pileRadius(5, 100, 40))
  })
})

describe('skillRows', () => {
  const m: Mastery = {
    pron: { value: 2.4, band: 'B1', confidence: 'mid', sources: ['reading'] },
    fluency: { value: 3.1, band: 'B2', confidence: 'low', sources: ['calls'] },
    lexis: null,
    grammar: null,
  }
  const prev: Mastery = { ...m, pron: { ...m.pron!, value: 2.0 }, fluency: { ...m.fluency!, value: 3.4 } }
  it('maps mastery to the four learner-facing skills, growth only', () => {
    const rows = skillRows(m, null, prev)
    expect(rows.map(r => r.id)).toEqual(['listen', 'speak', 'pronounce', 'vocab'])
    expect(rows[0].value).toBeNull()
    expect(rows[1].band).toBe('B2')
    expect(rows[1].delta).toBeNull() // a drop is not shown
    expect(rows[2].delta).toBe(0.4)
    expect(rows[3].value).toBeNull()
  })
  it('growth compares like with like: base (same evidence as prev) decides the delta, not the full profile', () => {
    const base: Mastery = { ...m, pron: { ...m.pron!, value: 2.0 } } // calls-only today = calls-only then
    const rows = skillRows(m, null, prev, base)
    expect(rows[2].value).toBe(2.4) // the shown level is still the full profile
    expect(rows[2].delta).toBeNull() // no fake growth from extra evidence
  })
  it('listening stands in from read accuracy, marked low', () => {
    const r = skillRows(m, 0.9)[0]
    expect(r.value).not.toBeNull()
    expect(r.low).toBe(true)
  })
})

it('toneIndex is stable and in range', () => {
  expect(toneIndex('it depends', 6)).toBe(toneIndex('it depends', 6))
  for (const k of ['a', 'bb', 12, 'zzz']) { const i = toneIndex(k, 6); expect(i).toBeGreaterThanOrEqual(0); expect(i).toBeLessThan(6) }
})
