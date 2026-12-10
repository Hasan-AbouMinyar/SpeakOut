import { describe, expect, it } from 'vitest'
import { canSayChips, median, resultStats, trendOf } from './result'

describe('median / trendOf', () => {
  it('median of odd, even, empty', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNull()
  })
  it('a clear gain over the last 4 sessions is up; anything else is level, never down', () => {
    expect(trendOf(110, [100, 100, 100, 100])).toBe('up')
    expect(trendOf(102, [100, 100, 100, 100])).toBe('flat')
    expect(trendOf(60, [100, 100, 100, 100])).toBe('flat')
  })
  it('only the last 4 sessions count', () => {
    expect(trendOf(50, [10, 10, 10, 100, 100, 100, 100])).toBe('flat')
  })
  it('no history → no comparison', () => expect(trendOf(100, [])).toBeNull())
})

describe('resultStats', () => {
  it('only what was measured, in a fixed order, at most three', () => {
    const r = resultStats({ days: 2, fluency: { wpm: 92.4, mlr: 4.26, recentWpm: [80, 80, 80, 80] }, clarity: 0.8 })
    expect(r.map(s => s.kind)).toEqual(['days', 'wpm', 'mlr'])
    expect(r[1]).toMatchObject({ value: 92, trend: 'up' })
    expect(r[2]).toMatchObject({ value: 4.3, trend: null })
  })
  it('nothing measured → empty row', () => expect(resultStats({})).toEqual([]))
  it('days are capped at the weekly rhythm (4)', () => expect(resultStats({ days: 6 })[0]).toMatchObject({ value: 4, of: 4 }))
  it('clarity alone, as a percent', () => expect(resultStats({ clarity: 0.734 })).toEqual([{ kind: 'clarity', label: 'الوضوح', value: 73, unit: '%' }]))
})

describe('canSayChips', () => {
  it('two at most, trimmed, no blanks, no repeats', () => {
    expect(canSayChips([' could you ', '', 'could you', 'I reckon', 'a third'])).toEqual(['could you', 'I reckon'])
    expect(canSayChips()).toEqual([])
  })
})
