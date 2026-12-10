import { describe, expect, it, vi } from 'vitest'
import { connectTalk, isLight, pickEngine } from './engine'
import type { LiveSession, SpeechToSpeech } from '../../ports/speech'

describe('pickEngine', () => {
  it('uses Live when nothing stops it', () => {
    expect(pickEngine({ pref: 'auto', liveOver: false, token: { ok: true } })).toEqual({ engine: 'live', reason: null })
    expect(pickEngine({ pref: 'auto', liveOver: false })).toEqual({ engine: 'live', reason: null })
  })
  it('goes light on preference, budget, a refused token or a dead socket', () => {
    expect(pickEngine({ pref: 'light', liveOver: false }).reason).toBe('pref')
    expect(pickEngine({ pref: 'auto', liveOver: true }).reason).toBe('budget')
    for (const status of [429, 502, 503, 500, undefined]) expect(pickEngine({ pref: 'auto', liveOver: false, token: { ok: false, status } })).toEqual({ engine: 'chain', reason: 'token' })
    const c = pickEngine({ pref: 'auto', liveOver: false, socketFailed: true })
    expect(c.reason).toBe('socket')
    expect(isLight(c)).toBe(true)
  })
})

const session = (engine: 'live' | 'chain') => ({ engine }) as unknown as LiveSession
const engine = (id: 'live' | 'chain', connect: SpeechToSpeech['connect']): SpeechToSpeech => ({ id, name: id, connect })
const opts = { instruction: 'x', voice: 'Kore', accent: 'en-US' }

describe('connectTalk', () => {
  it('connects Live when chosen', async () => {
    const chain = vi.fn()
    const r = await connectTalk({ live: engine('live', async () => session('live')), chain: engine('chain', chain) }, opts, { pref: 'auto', liveOver: false })
    expect(r.choice.engine).toBe('live')
    expect(chain).not.toHaveBeenCalled()
  })
  it('falls back to chain-talk silently when Live cannot start (429 → token, else → socket)', async () => {
    const chain = engine('chain', async () => session('chain'))
    const r429 = await connectTalk({ live: engine('live', async () => { throw Object.assign(new Error('quota'), { status: 429 }) }), chain }, opts, { pref: 'auto', liveOver: false })
    expect(r429.choice).toEqual({ engine: 'chain', reason: 'token' })
    expect(r429.session.engine).toBe('chain')
    const ws = await connectTalk({ live: engine('live', async () => { throw new Error('ws blocked') }), chain }, opts, { pref: 'auto', liveOver: false })
    expect(ws.choice).toEqual({ engine: 'chain', reason: 'socket' })
  })
  it('never tries Live over budget', async () => {
    const live = vi.fn()
    const r = await connectTalk({ live: engine('live', live), chain: engine('chain', async () => session('chain')) }, opts, { pref: 'auto', liveOver: true })
    expect(live).not.toHaveBeenCalled()
    expect(r.choice.reason).toBe('budget')
  })
})
