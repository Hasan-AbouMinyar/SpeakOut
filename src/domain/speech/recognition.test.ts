import { describe, expect, it } from 'vitest'
import {
  backoffDelay, classifySpeechError, isIOS, listenNotice, liveOff, localReady, MAX_RETRIES, QUICK_END_MS, REC_START, recStep,
  type ListenStatus, type RecAction, type RecEvent, type RecState,
} from './recognition'

const run = (events: RecEvent[], s: RecState = REC_START) => {
  const actions: RecAction[] = []
  for (const e of events) { const r = recStep(s, e); s = r.state; actions.push(r.action) }
  return { state: s, actions }
}
const failEnd: RecEvent = { type: 'end', ranMs: 50, heard: false, selfAbort: false }

describe('classifySpeechError: every Web Speech code has a meaning', () => {
  it.each([
    ['no-speech', 'benign'], ['aborted', 'benign'], ['network', 'retry'], ['audio-capture', 'retry'],
    ['not-allowed', 'denied'], ['service-not-allowed', 'service'], ['language-not-supported', 'language'],
    ['bad-grammar', 'phrases'], ['phrases-not-supported', 'phrases'], ['something-new', 'retry'],
  ])('%s → %s', (code, kind) => expect(classifySpeechError(code)).toBe(kind))
})

describe('backoff', () => {
  it('doubles from 250 ms and caps at 4 s', () => {
    expect([1, 2, 3, 4, 5, 6].map(backoffDelay)).toEqual([250, 500, 1000, 2000, 4000, 4000])
  })
  it('a network error loop backs off, then gives up after MAX_RETRIES with the "colours off" state', () => {
    const events: RecEvent[] = []
    for (let i = 0; i <= MAX_RETRIES; i++) events.push({ type: 'error', code: 'network' }, { type: 'end', ranMs: 3000, heard: false, selfAbort: false })
    const { state, actions } = run(events)
    const restarts = actions.filter(a => a.kind === 'restart').map(a => (a as { delay: number }).delay)
    expect(restarts).toEqual([250, 500, 1000, 2000, 4000])
    expect(actions.at(-1)).toEqual({ kind: 'stop' })
    expect(state.status).toBe('stalled')
    expect(listenNotice(state.status, false)).toBe('الألوان الحية متوقفة، والتسجيل مستمر.')
  })
  it('sessions that end instantly without hearing anything count as failures (no tight restart loop)', () => {
    const { actions } = run([failEnd, failEnd])
    expect(actions).toEqual([{ kind: 'restart', delay: 250 }, { kind: 'restart', delay: 500 }])
  })
  it('a result resets the count', () => {
    const { state } = run([failEnd, failEnd, { type: 'result' }])
    expect(state.retries).toBe(0)
    expect(run([{ type: 'result' }, failEnd], state).actions.at(-1)).toEqual({ kind: 'restart', delay: 250 })
  })
  it('a normal end (silence timeout, long session) restarts at once without counting', () => {
    const { state, actions } = run([{ type: 'error', code: 'no-speech' }, { type: 'end', ranMs: QUICK_END_MS + 7000, heard: false, selfAbort: false }])
    expect(actions.at(-1)).toEqual({ kind: 'restart', delay: 0 })
    expect(state.retries).toBe(0)
  })
  it('our own abort (reset, the reading model talking) restarts at once, even if it was quick', () => {
    expect(run([{ type: 'end', ranMs: 10, heard: false, selfAbort: true }]).actions[0]).toEqual({ kind: 'restart', delay: 0 })
  })
})

describe('stops for good', () => {
  it.each<[string, ListenStatus]>([['not-allowed', 'denied'], ['service-not-allowed', 'service'], ['language-not-supported', 'language']])(
    '%s → %s, and later events are ignored', (code, status) => {
      const { state, actions } = run([{ type: 'error', code }, failEnd, { type: 'result' }])
      expect(state.status).toBe(status)
      expect(actions).toEqual([{ kind: 'stop' }, { kind: 'none' }, { kind: 'none' }])
    })
  it('phrases refused → listen on without them', () => {
    const { state, actions } = run([{ type: 'error', code: 'phrases-not-supported' }, { type: 'end', ranMs: 5000, heard: true, selfAbort: false }])
    expect(state.dropPhrases).toBe(true)
    expect(actions.at(-1)).toEqual({ kind: 'restart', delay: 0 })
  })
})

describe('what the learner is told', () => {
  it('only the states where the screen still works without colours are liveOff', () => {
    expect((['off', 'on', 'denied', 'unsupported', 'stalled', 'service', 'language'] as ListenStatus[]).filter(liveOff))
      .toEqual(['unsupported', 'stalled', 'service', 'language'])
  })
  it('no message while all is well, or when the mic card speaks; never a "use Chrome" banner', () => {
    expect(listenNotice('on', false)).toBeNull()
    expect(listenNotice('off', false)).toBeNull()
    expect(listenNotice('denied', false)).toBeNull()
    for (const s of ['unsupported', 'stalled', 'service', 'language'] as ListenStatus[]) expect(listenNotice(s, false)).not.toMatch(/Chrome/)
  })
  it('iOS gets its own Dictation hint for service-not-allowed', () => {
    expect(listenNotice('service', true)).toMatch(/الإملاء/)
    expect(listenNotice('service', false)).not.toMatch(/الإملاء/)
  })
  it('isIOS: iPhone, and iPad pretending to be a Mac', () => {
    expect(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
  })
})

describe('on-device recognition', () => {
  it('is used only when the language pack is already installed', () => {
    expect(['available', 'downloadable', 'downloading', 'unavailable', undefined, 'timeout'].map(localReady))
      .toEqual([true, false, false, false, false, false])
  })
})
