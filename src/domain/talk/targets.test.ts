import { describe, expect, it } from 'vitest'
import { addUsed, canonicalTarget, targetKey } from './targets'

const targets = ['To be honest', 'run out of [[time]]', 'look forward to']

describe('targets', () => {
  it('normalises', () => {
    expect(targetKey('  Run out of [[time]]! ')).toBe('run out of time')
  })
  it('maps what the agent reported onto the real target', () => {
    expect(canonicalTarget(targets, 'to be honest.')).toBe('To be honest')
    expect(canonicalTarget(targets, 'she said "I look forward to it"')).toBe('look forward to')
    expect(canonicalTarget(targets, 'something else')).toBeNull()
    expect(canonicalTarget(targets, '')).toBeNull()
  })
  it('finds targets in a final line', () => {
    expect(addUsed([], targets, { said: "Well, to be honest we ran out of time, we always run out of time" })).toEqual(['To be honest', 'run out of [[time]]'])
  })
  it('counts each phrase once, whichever signal saw it first', () => {
    const a = addUsed([], targets, { reported: 'To be honest' })
    const b = addUsed(a, targets, { said: 'to be honest, yes' })
    expect(b).toBe(a)
    expect(addUsed(b, targets, { said: 'nothing here' })).toBe(b)
  })
})
