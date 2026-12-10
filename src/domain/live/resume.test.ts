import { describe, expect, it } from 'vitest'
import { canResume, cleanHandle, MAX_RESUMES, nextHandle } from './resume'

describe('live session resumption', () => {
  it('keeps the newest resumable handle', () => {
    expect(nextHandle(null, { newHandle: 'a1', resumable: true })).toBe('a1')
    expect(nextHandle('a1', { newHandle: 'b2', resumable: true })).toBe('b2')
  })
  it('ignores non-resumable or empty updates', () => {
    expect(nextHandle('a1', { newHandle: '', resumable: false })).toBe('a1')
    expect(nextHandle('a1', { newHandle: 'x', resumable: false })).toBe('a1')
    expect(nextHandle('a1', { resumable: true })).toBe('a1')
    expect(nextHandle(null, undefined)).toBeNull()
  })
  it('retries once per drop, only with a handle, never after hang-up', () => {
    expect(canResume({ handle: 'a1', retrying: false, hungUp: false })).toBe(true)
    expect(canResume({ handle: 'a1', retrying: true, hungUp: false })).toBe(false)
    expect(canResume({ handle: null, retrying: false, hungUp: false })).toBe(false)
    expect(canResume({ handle: 'a1', retrying: false, hungUp: true })).toBe(false)
  })
  it('caps resumes per call so a server that keeps rejecting cannot loop (and burn tokens)', () => {
    expect(canResume({ handle: 'a1', retrying: false, hungUp: false, resumes: MAX_RESUMES - 1 })).toBe(true)
    expect(canResume({ handle: 'a1', retrying: false, hungUp: false, resumes: MAX_RESUMES })).toBe(false)
  })
  it('accepts only sane handles on the server', () => {
    expect(cleanHandle('Cg8KDXNlc3Npb25zL2FiYw==')).toBe('Cg8KDXNlc3Npb25zL2FiYw==')
    expect(cleanHandle('')).toBeUndefined()
    expect(cleanHandle('a b')).toBeUndefined()
    expect(cleanHandle('a\nb')).toBeUndefined()
    expect(cleanHandle('sessions/abc-123_x:y')).toBe('sessions/abc-123_x:y')
    expect(cleanHandle('x'.repeat(4097))).toBeUndefined()
    expect(cleanHandle(42)).toBeUndefined()
    expect(cleanHandle(undefined)).toBeUndefined()
  })
})
