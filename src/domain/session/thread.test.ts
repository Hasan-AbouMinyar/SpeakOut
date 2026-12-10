import { describe, expect, it } from 'vitest'
import { maxWords, onTheme, rankTargets, successFor, targetCount, themeOf, type Target } from './thread'

const NOW = 1_000_000
const t = (text: string, over: Partial<Target> = {}): Target => ({ text, ar: '', kind: text.includes(' ') ? 'chunk' : 'word', status: 'passive', due: NOW - 10, ...over })

describe('pickTargets (rankTargets): 2–3 due phrases, offered in speech', () => {
  it('2 until B1 or unknown, 3 from B1', () => {
    expect(targetCount(null)).toBe(2)
    expect(targetCount('A2')).toBe(2)
    expect(targetCount('B1')).toBe(3)
    expect(targetCount('C1')).toBe(3)
  })
  it('only due phrases, never more than asked', () => {
    const rows = [t('a b'), t('c d'), t('e f'), t('g h'), t('not yet due', { due: NOW + 1 })]
    const picks = rankTargets(rows, 'B2', null, NOW)
    expect(picks).toHaveLength(3)
    expect(picks.some(p => p.text === 'not yet due')).toBe(false)
  })
  it('on-theme first, then fitting the level, chunks before words, most overdue first', () => {
    const rows = [
      t('brake', { due: NOW - 1000 }),
      t('a very long phrase that goes on and on forever', { due: NOW - 900 }),
      t('it depends on', { due: NOW - 5 }),
      t('score a goal', { due: NOW - 1 }),
    ]
    expect(rankTargets(rows, 'A2', 'football goals', NOW, 4).map(p => p.text))
      .toEqual(['score a goal', 'it depends on', 'brake', 'a very long phrase that goes on and on forever'])
  })
  it('keeps the last of 3 slots for one due owned phrase (a small challenge)', () => {
    const rows = [t('a b'), t('c d'), t('e f'), t('mine now', { status: 'owned' })]
    expect(rankTargets(rows, 'B2', null, NOW).map(p => p.text)).toEqual(['a b', 'c d', 'mine now'])
    expect(rankTargets([t('mine now', { status: 'owned' })], 'A2', null, NOW)).toHaveLength(1)
    expect(rankTargets(rows, 'A2', null, NOW).map(p => p.text)).toEqual(['a b', 'c d'])
  })
  it('theme helpers', () => {
    expect(onTheme(t('pass the ball'), 'football ball')).toBe(true)
    expect(onTheme(t('pass the ball'), 'the of')).toBe(false)
    expect(themeOf('  work ', 'football')).toBe('work')
    expect(themeOf(null, 'tech, startups')).toBe('tech')
    expect(themeOf(undefined, '')).toBeNull()
    expect(maxWords('A1')).toBe(4)
    expect(maxWords('C2')).toBe(8)
  })
  it('success: one use when there are targets, just talking otherwise', () => {
    expect(successFor([t('a b')]).uses).toBe(1)
    expect(successFor([]).uses).toBe(0)
  })
})
