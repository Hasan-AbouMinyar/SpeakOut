import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __setPlayer, route, setCallActive, setListening, sfx, sfxState, HOLD_MS, type Cue } from './sfx'

const on = { sound: true, call: false, listening: false }

describe('route (what a sound is allowed to do)', () => {
  it('sound off or a live call: nothing at all', () => {
    expect(route('ok', { ...on, sound: false })).toBe('drop')
    for (const c of ['ok', 'hit', 'earn', 'micOn', 'open', 'step', 'key'] as Cue[]) expect(route(c, { ...on, call: true })).toBe('drop')
  })
  it('mic open: outcomes wait, typing and the mic chimes still play', () => {
    const g = { ...on, listening: true }
    for (const c of ['ok', 'close', 'miss', 'hit', 'earn', 'done'] as Cue[]) expect(route(c, g)).toBe('hold')
    for (const c of ['key', 'space', 'keyWrong', 'word', 'micOn', 'micOff', 'tick', 'go'] as Cue[]) expect(route(c, g)).toBe('play')
  })
  it('otherwise everything plays', () => expect(route('earn', on)).toBe('play'))
})

describe('sfx guard state', () => {
  let played: Cue[] = []
  let restore = () => {}
  beforeEach(() => { played = []; restore = __setPlayer(c => played.push(c)); setCallActive(false); setListening(false) })
  afterEach(() => { restore(); vi.useRealTimers() })

  it('every mic stop path resets listening', () => {
    sfx('micOn')
    expect(sfxState().listening).toBe(true)
    sfx('micOff')
    expect(sfxState().listening).toBe(false)
    setListening(true)
    setListening(false)
    expect(sfxState().listening).toBe(false)
    sfx('ok')
    expect(played).toEqual(['micOn', 'micOff', 'ok'])
  })

  it('an outcome during the mic replaces the closing chime', () => {
    sfx('micOn'); sfx('ok')
    expect(played).toEqual(['micOn'])
    sfx('micOff')
    expect(played).toEqual(['micOn', 'ok'])
  })

  it('a stale held outcome is dropped; the closing chime plays', () => {
    vi.useFakeTimers()
    sfx('micOn'); sfx('miss')
    vi.advanceTimersByTime(HOLD_MS + 50)
    sfx('micOff')
    expect(played).toEqual(['micOn', 'micOff'])
  })

  it('a live call is silent from start to end, even the mic chimes', () => {
    setCallActive(true)
    sfx('micOn'); sfx('hit'); sfx('earn'); sfx('open'); sfx('micOff')
    expect(played).toEqual([])
    expect(sfxState().listening).toBe(false)
    setCallActive(false)
    sfx('hit')
    expect(played).toEqual(['hit'])
  })
})

describe('sfx guard edges', () => {
  let played: Cue[] = []
  let restore = () => {}
  beforeEach(() => { played = []; restore = __setPlayer(c => played.push(c)); setCallActive(false); setListening(false) })
  afterEach(() => restore())

  it('a new mic session forgets an outcome held by the last one', () => {
    sfx('micOn'); sfx('ok'); setListening(false); sfx('micOn'); sfx('micOff')
    expect(played).toEqual(['micOn', 'micOn', 'micOff'])
  })
  it('a call starting drops anything held, and the call end does not replay it', () => {
    sfx('micOn'); sfx('hit'); setCallActive(true); sfx('micOff'); setCallActive(false)
    expect(played).toEqual(['micOn'])
    expect(sfxState().held).toBe(null)
  })
  it('only one outcome per mic close: the latest held one', () => {
    sfx('micOn'); sfx('miss'); sfx('ok'); sfx('micOff')
    expect(played).toEqual(['micOn', 'ok'])
  })
})
