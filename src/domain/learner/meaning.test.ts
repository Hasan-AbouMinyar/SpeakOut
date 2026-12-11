import { describe, expect, it } from 'vitest'
import { SAME_MEANING, sameMeaning } from './meaning'

describe('same meaning, other words', () => {
  it('needs entailment BOTH ways: one direction lets look-alikes through', () => {
    // Real scores from nli-deberta-v3-xsmall (docs/plan/07 §3.1):
    expect(sameMeaning(0.97, 0.94)).toBe(true) // make up your mind | decide
    expect(sameMeaning(0.99, 0.99)).toBe(true) // give it a try | have a go
    expect(sameMeaning(0.92, 0.01)).toBe(false) // looking forward to it | looking at it
    expect(sameMeaning(0.93, 0.69)).toBe(false) // make up your mind | put on make up
    expect(sameMeaning(SAME_MEANING, SAME_MEANING)).toBe(true)
  })

})
