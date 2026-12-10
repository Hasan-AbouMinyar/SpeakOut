import { describe, expect, it } from 'vitest'
import { feedbackFrom, severityOf } from './feedback'

describe('feedback', () => {
  it('reads severity as 1–3', () => {
    expect([severityOf(1), severityOf('3'), severityOf(7), severityOf(undefined), severityOf('x'), severityOf(0)]).toEqual([1, 3, 3, 2, 2, 2])
  })
  it('builds one shape from loose model output', () => {
    expect(feedbackFrom({ kind: 'grammar', said: ' I am work ', better: "I've been working", severity: 2 }, 5)).toEqual({ kind: 'grammar', said: 'I am work', better: "I've been working", why_ar: '', severity: 2, at: 5 })
    expect(feedbackFrom({ kind: 'weird', said: 'a', better: 'b' }, 0)?.kind).toBe('phrasing')
  })
  it('drops empty or no-op corrections', () => {
    expect(feedbackFrom({ said: 'x' }, 0)).toBeNull()
    expect(feedbackFrom({ said: 'Hi', better: 'hi' }, 0)).toBeNull()
    expect(feedbackFrom(null, 0)).toBeNull()
  })
})
