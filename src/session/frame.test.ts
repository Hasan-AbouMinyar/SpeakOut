import { describe, expect, it } from 'vitest'
import { barPercent, markGap, meaningHidden, segmentFills } from './frame'

describe('segmentFills (LessonBar)', () => {
  it('reads corrupt numbers as empty, never as a full bar', () => {
    expect(segmentFills(4, NaN, NaN)).toEqual([1, 0, 0, 0])
    expect(segmentFills(NaN, 0, 0.5, false)).toEqual([0.5])
    expect(segmentFills(4, 1, Infinity)).toEqual([1, 0, 0, 0])
    expect(segmentFills(Infinity, 0).length).toBeLessThanOrEqual(50)
  })

  it('the first segment is full on arrival (endowed progress)', () => {
    expect(segmentFills(4, 0)).toEqual([1, 0, 0, 0])
  })
  it('done stops are full, the current one shows its own progress', () => {
    expect(segmentFills(4, 2, 0.5)).toEqual([1, 1, 0.5, 0])
  })
  it('without endowment the first segment fills from inside', () => {
    expect(segmentFills(4, 0, 0.25, false)).toEqual([0.25, 0, 0, 0])
  })
  it('clamps junk input', () => {
    expect(segmentFills(0, -3, 7)).toEqual([1])
    expect(segmentFills(3, 9)).toEqual([1, 1, 1])
  })
  it('barPercent is the mean fill', () => {
    expect(barPercent([1, 1, 0.5, 0])).toBe(63)
    expect(barPercent([])).toBe(0)
  })
})

describe('meaningHidden (EnSlot)', () => {
  it('shown up to B1, behind «المعنى» from B2', () => {
    expect(meaningHidden(null)).toBe(false)
    expect(meaningHidden('A1')).toBe(false)
    expect(meaningHidden('B1')).toBe(false)
    expect(meaningHidden('B2')).toBe(true)
    expect(meaningHidden('C2')).toBe(true)
  })
})

describe('markGap (GapCard)', () => {
  it('marks the one piece on word edges, case-insensitive', () => {
    expect(markGap('I go there yesterday', 'go')).toEqual(['I ', 'go', ' there yesterday'])
    expect(markGap('Going to go', 'GO')).toEqual(['Going to ', 'go', ''])
  })
  it('falls back to a part of a word when there is no whole-word match', () => {
    expect(markGap('unhappy', 'happy')).toEqual(['un', 'happy', ''])
  })
  it('escapes regex characters', () => {
    expect(markGap('what? why', 'what?')).toEqual(['', 'what?', ' why'])
  })
  it('null when empty or absent', () => {
    expect(markGap('hello', ' ')).toBeNull()
    expect(markGap('hello', 'bye')).toBeNull()
  })
})
