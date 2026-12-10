import { describe, expect, it } from 'vitest'
import { delivery } from '../domain/delivery/metrics'
import { asPrompt, meanRun, pastFluency, retellSummary, retellTimes, retellTurns, roundStat, topicsFor, RETELL_TOPICS, minSecondsOf } from './retellCore'

describe('retellTimes (4/3/2 by level)', () => {
  it('is 60/45/30 below B2 and before any evidence, 90/60/45 from B2', () => {
    expect(retellTimes(null)).toEqual([60, 45, 30])
    expect(retellTimes(undefined)).toEqual([60, 45, 30])
    expect(retellTimes('A2')).toEqual([60, 45, 30])
    expect(retellTimes('B1')).toEqual([60, 45, 30])
    expect(retellTimes('B2')).toEqual([90, 60, 45])
    expect(retellTimes('C1')).toEqual([90, 60, 45])
  })
  it('lets the round end early only after a third of it', () => {
    expect(minSecondsOf(60)).toBe(20)
    expect(minSecondsOf(45)).toBe(15)
  })
})

describe('meanRun', () => {
  it('splits on pauses ≥ 0.4 s and on fillers (judged word times)', () => {
    const w = [
      { w: 'I', s: 0, e: 0.2 }, { w: 'went', s: 0.25, e: 0.5 }, { w: 'home', s: 0.55, e: 0.8 },
      { w: 'um', s: 1.5, e: 1.7 }, { w: 'and', s: 1.75, e: 1.9 }, { w: 'slept', s: 1.95, e: 2.2 },
    ]
    expect(meanRun(w, [])).toBe(2.5) // [3, 2]
  })
  it('falls back to the live segments, then to the whole text', () => {
    expect(meanRun([], ['I went home', 'uh and slept well'])).toBe(3) // [3, 3]
    expect(meanRun([], [], 'one two three four')).toBe(4)
  })
})

describe('roundStat / retellSummary', () => {
  const r = (text: string, seconds: number) => roundStat({ text, words: [], segments: [], seconds })
  it('counts words without fillers and gives words per minute', () => {
    const s = r('um I like my city a lot', 6)
    expect(s.words).toBe(6)
    expect(s.wpm).toBe(60)
  })
  it('gives no speed for a silent or too-short round', () => {
    expect(r('', 30).wpm).toBe(0)
    expect(r('hi', 2).wpm).toBe(0)
  })
  it('reports the last spoken round and the gain over round 1', () => {
    const rounds = [r('a '.repeat(60), 60), r('a '.repeat(50), 45), r('a '.repeat(40), 30)]
    const s = retellSummary(rounds)
    expect(s.wpm).toBe(80)
    expect(s.gain).toBe(20)
    expect(s.words).toBe(150)
  })
  it('skips a silent last round, and has no gain without round 1', () => {
    expect(retellSummary([r('a '.repeat(60), 60), r('a '.repeat(50), 45), r('', 30)]).wpm).toBe(67)
    expect(retellSummary([r('', 60), r('a '.repeat(50), 45)]).gain).toBeNull()
    expect(retellSummary([r('', 60)])).toMatchObject({ wpm: 0, gain: null })
  })
})

describe('retellTurns', () => {
  it('lays the rounds back to back in ms, so delivery() reads them like a call', () => {
    const t = retellTurns([{ text: 'one two three four five six seven eight nine ten eleven', seconds: 10 }, { text: '', seconds: 5 }, { text: 'a b c d e f g h i j k l', seconds: 5 }])
    expect(t).toHaveLength(2)
    expect(t[0]).toMatchObject({ who: 'you', start: 0, end: 10_000 })
    expect(t[1]).toMatchObject({ start: 15_000, end: 20_000 })
    expect(delivery(t).wpm).toBe(Math.round(23 / (15 / 60)))
  })
})

describe('pastFluency', () => {
  it('keeps the last n retells with speech, oldest first, ignoring other calls', () => {
    const row = (at: number, wpm: number, mlr: number) => ({ at, review: { kind: 'retell', topic: 't', rounds: [], wpm, mlr } })
    const rows = [row(5, 90, 5), row(1, 70, 3), { at: 2, review: { kind: 'other' } }, row(3, 0, 0), row(4, 80, 4), { at: 6 }]
    expect(pastFluency(rows)).toEqual({ wpm: [70, 80, 90], mlr: [3, 4, 5] })
    expect(pastFluency(rows, 2).wpm).toEqual([80, 90])
  })
})

describe('topicsFor', () => {
  it('gives three different prompts, rotating by day', () => {
    const a = topicsFor(0), b = topicsFor(1)
    expect(new Set(a).size).toBe(3)
    expect(a).not.toEqual(b)
    expect(a.every(t => RETELL_TOPICS.includes(t))).toBe(true)
  })
  it('puts an English interest first and ignores Arabic ones (the prompt is English)', () => {
    expect(topicsFor(0, 'football, cooking')[0]).toBe('Tell me about football: why do you like it?')
    expect(topicsFor(0, 'كرة القدم')[0]).toBe(RETELL_TOPICS[0])
  })
})

describe('asPrompt', () => {
  it('turns a bare theme into something to tell, keeps full prompts and non-English as they are', () => {
    expect(asPrompt('food')).toBe('Tell me about food.')
    expect(asPrompt('  my   city ')).toBe('Tell me about my city.')
    expect(asPrompt('Describe your perfect weekend.')).toBe('Describe your perfect weekend.')
    expect(asPrompt('Is it better to live in a city')).toBe('Is it better to live in a city')
    expect(asPrompt('الأكل')).toBe('الأكل')
    expect(asPrompt('')).toBe('')
  })
})
