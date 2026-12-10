import { describe, expect, it } from 'vitest'
import { buildInstruction, nextPressure, SCENARIOS } from './scenarios'

const learner = { level: 'B2', interests: 'football, tech', targets: ['to be honest', 'it boils down to'], pastMistakes: [{ said: 'I am work here', better: "I've been working here" }], weakWords: ['people'] }

describe('buildInstruction', () => {
  it('weaves in targets, past mistakes and weak words', () => {
    const t = buildInstruction(SCENARIOS[0], 2, learner)
    expect(t).toContain('"to be honest"')
    expect(t).toContain("I've been working here")
    expect(t).toContain('people')
    expect(t).toContain('PRESSURE 2')
  })
  it('omits empty sections', () => {
    const t = buildInstruction(SCENARIOS[0], 1, { ...learner, targets: [], pastMistakes: [], weakWords: [] })
    expect(t).not.toContain('TARGET PHRASES')
  })
})

describe('nextPressure', () => {
  const strong = { words: 30, feedbacks: 0, fillers: 0, seconds: 12 }
  const weak = { words: 4, feedbacks: 2, fillers: 1, seconds: 6 }
  it('goes up after two strong turns, never past 3', () => {
    expect(nextPressure(1, [strong, strong])).toBe(2)
    expect(nextPressure(3, [strong, strong])).toBe(3)
  })
  it('goes down after two weak turns, never below 1', () => {
    expect(nextPressure(2, [weak, weak])).toBe(1)
    expect(nextPressure(1, [weak, weak])).toBe(1)
  })
  it('holds on mixed or too little evidence', () => {
    expect(nextPressure(2, [strong, weak])).toBe(2)
    expect(nextPressure(2, [strong])).toBe(2)
  })
})
