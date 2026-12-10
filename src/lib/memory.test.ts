import { describe, expect, it } from 'vitest'
import { grade, gradeOf, nextStage, OWNED_AFTER, recallOf, strengthOf, USE_GAP } from './memory'

const DAY = 86_400_000
const now = new Date('2026-12-07T10:00:00Z')

describe('FSRS word memory', () => {
  it('a mistake brings the word back sooner than a clean pass', () => {
    const wrong = grade(undefined, true, false, now)
    const right = grade(undefined, false, false, now)
    expect(wrong.due.getTime()).toBeLessThan(right.due.getTime())
    expect(right.due.getTime() - now.getTime()).toBeGreaterThanOrEqual(DAY)
  })
  it('clean passes space reviews further out each time', () => {
    const a = grade(undefined, false, false, now)
    const b = grade(a, false, false, a.due)
    const c = grade(b, false, false, b.due)
    expect(c.due.getTime() - b.due.getTime()).toBeGreaterThan(b.due.getTime() - a.due.getTime())
    expect(strengthOf(c)).toBeGreaterThan(strengthOf(a))
  })
  it('survives a round-trip through storage (dates as strings)', () => {
    const stored = JSON.parse(JSON.stringify(grade(undefined, false, false, now)))
    expect(() => grade(stored, false, false, new Date(now.getTime() + 3 * DAY))).not.toThrow()
  })
  it('recall decays with time', () => {
    const c = grade(undefined, false, false, now)
    expect(recallOf(c, new Date(now.getTime() + DAY))).toBeGreaterThan(recallOf(c, new Date(now.getTime() + 30 * DAY)))
    expect(recallOf(undefined)).toBe(1)
  })
})

describe('grades and the phrase stage rule', () => {
  it('gradeOf: wrong → again, troubled with a lapse → hard, otherwise good', () => {
    expect(gradeOf(undefined, true, false)).toBe('again')
    expect(gradeOf(undefined, false, true)).toBe('good') // no lapse yet
    const lapsed = grade(grade(undefined, false, false, now), true, false, new Date(now.getTime() + 2 * DAY))
    expect(gradeOf(lapsed, false, true)).toBe('hard')
  })
  it('owned after two unprompted uses; a clean recall only lifts passive to active', () => {
    expect(OWNED_AFTER).toBe(2)
    const t0 = 1_000_000_000_000
    const one = nextStage({ status: 'passive', uses: 0 }, 'used', t0)
    expect(one).toEqual({ status: 'active', uses: 1, usedAt: t0 })
    expect(nextStage(one, 'used', t0 + DAY)).toEqual({ status: 'owned', uses: 2, usedAt: t0 + DAY })
    expect(nextStage({ status: 'passive', uses: 0 }, 'recall')).toEqual({ status: 'active', uses: 0 })
    expect(nextStage({ status: 'owned', uses: 2 }, 'recall').status).toBe('owned')
    expect(nextStage({ status: 'owned', uses: 2 }, 'used', t0)).toEqual({ status: 'owned', uses: 3, usedAt: t0 })
  })
  it('two uses in the same session count once: ownership needs spaced evidence', () => {
    const t0 = 1_000_000_000_000
    const one = nextStage({ status: 'passive', uses: 0 }, 'used', t0)
    expect(nextStage(one, 'used', t0 + 10 * 60_000)).toEqual(one) // same call, or the next one right after
    expect(nextStage(one, 'used', t0 + USE_GAP).status).toBe('owned')
    // a migrated phrase with uses but no usedAt counts its next use normally
    expect(nextStage({ status: 'active', uses: 1 }, 'used', t0).status).toBe('owned')
  })
})

describe('recallGrade (ADR-007: automatic, no self-rating)', () => {
  it('cold → good, helped → hard, not produced → again', async () => {
    const { recallGrade } = await import('./memory')
    expect(recallGrade(true, false)).toBe('good')
    expect(recallGrade(true, true)).toBe('hard')
    expect(recallGrade(false, false)).toBe('again')
    expect(recallGrade(false, true)).toBe('again')
  })
})
