import { describe, expect, it } from 'vitest'
import { CALL_CAP_SEC, callPhase, countRequest, dayKey, emptyUsage, freshUsage, liveLeft, mainOutUntil, modelStates, totalRequests } from './budget'

const NOW = new Date(2026, 11, 7, 18, 0).getTime()
const H = 3600_000

describe('usage', () => {
  it('resets on a new local day', () => {
    const u = { ...emptyUsage(NOW), liveSec: 300 }
    expect(freshUsage(u, NOW + H).liveSec).toBe(300)
    expect(freshUsage(u, NOW + 7 * H).liveSec).toBe(0)
    expect(dayKey(NOW)).toBe('2026-12-07')
  })
  it('counts requests per model', () => {
    let u = emptyUsage(NOW)
    u = countRequest(countRequest(countRequest(u, 'a', true), 'a', false), 'b', true)
    expect(u.ai.a).toEqual({ ok: 1, fail: 1 })
    expect(totalRequests(u)).toBe(3)
  })
})

describe('live budgets', () => {
  it('warns a minute before the cap, then ends', () => {
    expect(callPhase(60)).toBe('ok')
    expect(callPhase(CALL_CAP_SEC - 61)).toBe('ok')
    expect(callPhase(CALL_CAP_SEC - 55)).toBe('warn')
    expect(callPhase(CALL_CAP_SEC)).toBe('end')
    expect(callPhase(12 * 60, 12 * 60)).toBe('end')
  })
  it('caps one call under one Live connection (~10 min) until resumption is proven', () => {
    expect(CALL_CAP_SEC).toBeLessThan(600)
    expect(CALL_CAP_SEC % 60).toBe(0) // shown to the learner in whole minutes
  })
  it('minutes left today', () => {
    expect(liveLeft(10 * 60 + 30, 30)).toEqual({ leftMin: 19, over: false })
    expect(liveLeft(31 * 60, 30)).toEqual({ leftMin: 0, over: true })
    expect(liveLeft(999 * 60, null)).toEqual({ leftMin: null, over: false })
  })
})

describe('model health', () => {
  it('labels each model and finds when the big ones are back', () => {
    const bench = { big1: NOW + 15 * H, big2: NOW + 14 * H, lite: NOW + 30_000 }
    const s = modelStates(['big1', 'big2', 'lite', 'free'], bench, {}, NOW)
    expect(s.map(x => x.state)).toEqual(['quota', 'quota', 'busy', 'ok'])
    expect(mainOutUntil(s, ['big1', 'big2'])).toBe(NOW + 14 * H)
    expect(mainOutUntil(s, ['big1', 'free'])).toBeNull()
  })
  it('uses the stored reason when there is one', () => {
    expect(modelStates(['x'], { x: NOW + 5 * 86_400_000 }, { x: 'gone' }, NOW)[0].state).toBe('gone')
  })
})
