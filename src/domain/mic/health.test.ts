import { describe, expect, it } from 'vitest'
import { HEALTHY, deriveMicState, inputsChanged, isSafari, micErrorState, recorderMime } from './health'

const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const SAFARI_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const CHROME_DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

describe('deriveMicState', () => {
  it('is ok when nothing is wrong', () => expect(deriveMicState(HEALTHY)).toBe('ok'))
  it('a request error wins', () => expect(deriveMicState({ ...HEALTHY, error: 'denied', muted: true })).toBe('denied'))
  it('ended, muted or interrupted = lost', () => {
    expect(deriveMicState({ ...HEALTHY, ended: true })).toBe('lost')
    expect(deriveMicState({ ...HEALTHY, muted: true })).toBe('lost')
    expect(deriveMicState({ ...HEALTHY, interrupted: true })).toBe('lost')
  })
})

describe('micErrorState', () => {
  const err = (name: string) => Object.assign(new Error(name), { name })
  it('maps permission errors to denied', () => {
    expect(micErrorState(err('NotAllowedError'))).toBe('denied')
    expect(micErrorState(err('SecurityError'))).toBe('denied')
  })
  it('maps missing devices to none', () => {
    expect(micErrorState(err('NotFoundError'))).toBe('none')
    expect(micErrorState(err('OverconstrainedError'))).toBe('none')
  })
  it('anything else is lost (retryable)', () => {
    expect(micErrorState(err('NotReadableError'))).toBe('lost')
    expect(micErrorState(null)).toBe('lost')
    expect(micErrorState('boom')).toBe('lost')
  })
})

describe('isSafari', () => {
  it('detects Safari on Mac and iPhone only', () => {
    expect(isSafari(SAFARI_MAC)).toBe(true)
    expect(isSafari(SAFARI_IOS)).toBe(true)
    expect(isSafari(CHROME_IOS)).toBe(false)
    expect(isSafari(CHROME_ANDROID)).toBe(false)
    expect(isSafari(CHROME_DESK)).toBe(false)
  })
})

describe('recorderMime', () => {
  const all = () => true
  it('Safari prefers audio/mp4 even when webm is supported', () => expect(recorderMime(all, SAFARI_IOS)).toBe('audio/mp4'))
  it('Chrome prefers webm/opus', () => expect(recorderMime(all, CHROME_DESK)).toBe('audio/webm;codecs=opus'))
  it('falls back down the list', () => {
    expect(recorderMime(t => t === 'audio/webm;codecs=opus', SAFARI_MAC)).toBe('audio/webm;codecs=opus')
    expect(recorderMime(t => t === 'audio/mp4', CHROME_ANDROID)).toBe('audio/mp4')
  })
  it('returns "" when nothing is supported or the check throws', () => {
    expect(recorderMime(() => false, CHROME_DESK)).toBe('')
    expect(recorderMime(() => { throw new Error('x') }, SAFARI_IOS)).toBe('')
  })
})

describe('inputsChanged', () => {
  it('same mics in another order: no change', () => expect(inputsChanged(['a', 'b'], ['b', 'a'])).toBe(false))
  it('plugged or unplugged: change', () => {
    expect(inputsChanged(['a'], ['a', 'b'])).toBe(true)
    expect(inputsChanged(['a', 'b'], ['a'])).toBe(true)
    expect(inputsChanged(['a'], ['c'])).toBe(true)
  })
})
