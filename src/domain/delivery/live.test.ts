import { describe, expect, it } from 'vitest'
import { isStuck, liveStats } from './live'

const you = (text: string) => ({ who: 'you' as const, text, start: 0, end: 0 })

describe('live delivery', () => {
  it('measures speed from voiced time, and fillers', () => {
    const s = liveStats([you('So um I think we should launch the product next month because the team is ready')], 6000)
    expect(s.wpm).toBe(160)
    expect(s.fillers).toBe(1)
    expect(s.topFiller).toBe('um')
  })
  it('waits for enough speech before giving a speed', () => {
    expect(liveStats([you('Yes, I agree')], 1000).wpm).toBeNull()
  })
})

describe('stuck detector', () => {
  const base = { lastAgentVoice: 0, lastYouVoice: 10_000, youVoicedMs: 2500 }
  it('helps when you stop after starting an answer', () => {
    expect(isStuck({ ...base, now: 11_400, partial: 'I think the main problem is' })).toBe(true)
    expect(isStuck({ ...base, now: 11_400 })).toBe(true) // even without the words
  })
  it('stays quiet when you barely started, finished the sentence, or the agent took over', () => {
    expect(isStuck({ ...base, youVoicedMs: 300, now: 11_400 })).toBe(false)
    expect(isStuck({ ...base, now: 11_400, partial: 'That is the plan.' })).toBe(false)
    expect(isStuck({ ...base, lastAgentVoice: 11_000, now: 11_400 })).toBe(false)
  })
  it('gives you a moment first', () => {
    expect(isStuck({ ...base, now: 10_900 })).toBe(false)
  })
})
