import { describe, expect, it, vi } from 'vitest'
vi.mock('../lib/gemini', () => ({ quickJSON: vi.fn() }))
vi.mock('../art', () => ({ Scene: () => null }))
import { clampSeconds, cleanKit, offlineKit, planHints, TOPICS } from './PlanPad'

describe('PlanPad helpers', () => {
  it('clamps planning time to 30–60 s', () => {
    expect(clampSeconds()).toBe(45); expect(clampSeconds(5)).toBe(30); expect(clampSeconds(200)).toBe(60)
  })
  it('has an offline kit of 3–5 phrases and words for every topic and any free text', () => {
    for (const t of [...TOPICS.map(t => t.en), ...TOPICS.map(t => t.ar), 'my cat']) {
      const k = offlineKit(t)
      expect(k.phrases.length).toBeGreaterThanOrEqual(3); expect(k.phrases.length).toBeLessThanOrEqual(5)
      expect(k.words.length).toBeGreaterThanOrEqual(3); expect(k.words.length).toBeLessThanOrEqual(5)
      expect(k.source).toBe('offline')
    }
    expect(offlineKit('يومي').words).toContain('routine')
  })
  it('cleans AI kits and tops up thin ones', () => {
    const k = cleanKit({ phrases: [' I think … ', 'I think …', 'x'.repeat(200)], words: ['cat', 'cat', 'pet', 3] }, 'my cat')
    expect(k.source).toBe('ai')
    expect(k.phrases[0]).toBe('I think …'); expect(k.phrases.length).toBe(3)
    expect(k.words.slice(0, 2)).toEqual(['cat', 'pet']); expect(k.words.length).toBe(3)
    expect(cleanKit(null, 'my day').source).toBe('offline')
    expect(cleanKit({ phrases: 'nope' }, 'my day').source).toBe('offline')
  })
  it('turns a plan into SpeakTask hints: chosen first, ellipses trimmed, deduped, capped', () => {
    const h = planHints({ chosen: ['To be honest, …'], phrases: ['The thing is, …', 'To be honest, …', 'I work as … / I study …'], words: ['deadline', 'Deadline'] })
    expect(h).toEqual(['To be honest', 'The thing is', 'I work as', 'deadline'])
    expect(planHints(null)).toEqual([])
    expect(planHints({ chosen: [], phrases: Array.from({ length: 20 }, (_, i) => `p${i} …`) }, 5)).toHaveLength(5)
  })
})
