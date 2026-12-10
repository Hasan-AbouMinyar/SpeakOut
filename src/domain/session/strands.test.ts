import { describe, expect, it } from 'vitest'
import { BLOCK_GAP_MS, lowestStrand, stampsFrom, strandMinutes, strandShares, TYPICAL_SECONDS, type StrandStamp } from './strands'
import { weekOf } from './week'

const T0 = new Date(2026, 11, 7, 18).getTime() // a Monday evening
const week = weekOf(T0)
const MIN = 60_000

describe('strandMinutes', () => {
  it('is zero for an empty week', () => {
    expect(strandMinutes([], week)).toEqual({ input: 0, output: 0, language: 0, fluency: 0 })
  })
  it('uses a call’s real length', () => {
    expect(strandMinutes([{ strand: 'output', at: T0, seconds: 300 }], week).output).toBe(5)
  })
  it('joins close events into one block: first event → end of the last', () => {
    // 10 lines, one every 30 s: 4.5 min of spread + the last line's typical 20 s
    const lines: StrandStamp[] = Array.from({ length: 10 }, (_, i) => ({ strand: 'input', at: T0 + i * 30_000 }))
    expect(strandMinutes(lines, week).input).toBeCloseTo(4.5 + TYPICAL_SECONDS.input / 60, 1)
  })
  it('a long pause starts a new block (the gap is not counted)', () => {
    const r = strandMinutes([{ strand: 'language', at: T0 }, { strand: 'language', at: T0 + BLOCK_GAP_MS + MIN }], week)
    expect(r.language).toBeCloseTo((2 * TYPICAL_SECONDS.language) / 60, 1)
  })
  it('counts only what falls inside the week', () => {
    const r = strandMinutes([{ strand: 'output', at: week.start - 7 * 86_400_000, seconds: 600 }, { strand: 'output', at: week.end - MIN, seconds: 600 }], week)
    expect(r.output).toBe(1)
  })
  it('keeps strands apart even when they overlap in time', () => {
    const r = strandMinutes([{ strand: 'output', at: T0, seconds: 120 }, { strand: 'language', at: T0, seconds: 60 }], week)
    expect(r).toMatchObject({ output: 2, language: 1 })
  })
  it('is fast on a heavy week', () => {
    const many: StrandStamp[] = Array.from({ length: 5000 }, (_, i) => ({ strand: (['input', 'language'] as const)[i % 2], at: T0 + i * 7000 }))
    const t = performance.now()
    strandMinutes(many, week)
    expect(performance.now() - t).toBeLessThan(50)
  })
})

describe('shares and the lowest strand', () => {
  it('shares sum to 1, or are all 0', () => {
    const s = strandShares({ input: 10, output: 5, language: 5, fluency: 0 })
    expect(s.input).toBe(0.5)
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    expect(strandShares({ input: 0, output: 0, language: 0, fluency: 0 }).input).toBe(0)
  })
  it('picks the strand with the least time; ties keep the canonical order', () => {
    expect(lowestStrand({ input: 3, output: 1, language: 2, fluency: 4 })).toBe('output')
    expect(lowestStrand({ input: 0, output: 0, language: 0, fluency: 0 })).toBe('input')
    expect(lowestStrand({ input: 9, output: 1, language: 2, fluency: 0 }, ['input', 'language'])).toBe('language')
  })
})

describe('stampsFrom', () => {
  it('maps stored rows to strands; retell is fluency, other calls are output', () => {
    const s = stampsFrom({
      attempts: [{ at: 1 }], reviews: [{ at: 2 }], runs: [{ at: 3 }],
      calls: [{ at: 4, seconds: 60, kind: 'roleplay' }, { at: 5, seconds: 90, kind: 'retell' }],
      shadowing: [{ at: 6 }], listening: [{ at: 7, seconds: 40 }],
    })
    const by = (at: number) => s.find(x => x.at === at)!.strand
    expect([1, 2, 3, 4, 5, 6, 7].map(by)).toEqual(['input', 'language', 'output', 'output', 'fluency', 'fluency', 'input'])
    expect(s.find(x => x.at === 5)!.seconds).toBe(90)
  })
})
