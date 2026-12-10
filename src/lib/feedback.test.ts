import { describe, expect, it } from 'vitest'
import { announcement, feedbackCopy, HAPTIC, hapticFor, judge, outcomeOf } from './feedback'

describe('judge (one self-repair chance)', () => {
  it('ok is a hit; a hit right after again is uptake', () => {
    expect(judge('ok', null)).toEqual({ verdict: 'hit', uptake: false, final: true })
    const again = judge('close', null)
    expect(again).toMatchObject({ verdict: 'again', again: 'near', final: false })
    expect(judge('ok', again)).toEqual({ verdict: 'hit', uptake: true, final: true })
  })
  it('exercises: a clear miss shows the model at once', () => {
    expect(judge('miss', null)).toMatchObject({ verdict: 'miss', final: true })
  })
  it('prompt first (reviews): a miss earns a hint and one more try, then the model', () => {
    const p = judge('miss', null, { promptFirst: true })
    expect(p).toMatchObject({ verdict: 'again', again: 'prompt', final: false })
    expect(judge('miss', p, { promptFirst: true })).toMatchObject({ verdict: 'miss', final: true })
    expect(judge('close', p)).toMatchObject({ verdict: 'miss', final: true })
  })
  it('outcomeOf maps a tier with no retry', () => {
    expect(outcomeOf('ok').verdict).toBe('hit')
    expect(outcomeOf('close')).toMatchObject({ verdict: 'again', again: 'near' })
    expect(outcomeOf('miss').verdict).toBe('miss')
  })
})

describe('feedbackCopy', () => {
  it('three states, two again copies, uptake title', () => {
    expect(feedbackCopy(judge('ok', null))).toEqual({ title: 'ممتاز!', action: 'التالي' })
    expect(feedbackCopy(judge('ok', judge('close', null))).title).toBe('صلّحتها بروحك!')
    expect(feedbackCopy(judge('close', null))).toEqual({ title: 'قريب، مرة كمان', action: 'عاود' })
    expect(feedbackCopy(judge('miss', null, { promptFirst: true }), 'الفعل').title).toBe('جرّب مرة كمان — شوف الفعل')
    expect(feedbackCopy(judge('miss', null)).action).toBe('فهمت')
  })
})

describe('announcement (final verdicts only, C-6)', () => {
  it('nothing for an again; the answer is read on a miss', () => {
    expect(announcement(judge('close', null))).toBeNull()
    expect(announcement(judge('ok', null))).toBe('ممتاز!')
    expect(announcement(judge('miss', null), 'I went')).toBe('الجواب الصحيح: I went')
  })
})

describe('hapticFor (04 §5.8)', () => {
  const g = { on: true, able: true, listening: false, call: false }
  it('vibrates per verdict when allowed', () => {
    expect(hapticFor('hit', g)).toBe(HAPTIC.hit)
    expect(hapticFor('miss', g)).toEqual(HAPTIC.miss)
  })
  it('is muted while the mic is open, in a call, switched off or without a motor', () => {
    expect(hapticFor('hit', { ...g, listening: true })).toBeNull()
    expect(hapticFor('hit', { ...g, call: true })).toBeNull()
    expect(hapticFor('hit', { ...g, on: false })).toBeNull()
    expect(hapticFor('hit', { ...g, able: false })).toBeNull()
  })
})
