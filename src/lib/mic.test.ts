import { afterEach, describe, expect, it, vi } from 'vitest'

type Track = { readyState: string; muted: boolean; stopped: boolean; on: Record<string, () => void>; addEventListener: (k: string, f: () => void) => void; stop: () => void }
const track = (): Track => {
  const t: Track = { readyState: 'live', muted: false, stopped: false, on: {}, addEventListener: (k, f) => { t.on[k] = f }, stop: () => { t.stopped = true; t.readyState = 'ended' } }
  return t
}
const fakeStream = () => { const t = track(); return { t, getAudioTracks: () => [t], getTracks: () => [t] } as unknown as MediaStream & { t: Track } }

async function load(getUserMedia?: () => Promise<MediaStream>) {
  vi.resetModules()
  vi.stubGlobal('navigator', getUserMedia
    ? { mediaDevices: { getUserMedia, enumerateDevices: async () => [], addEventListener: () => {} }, userAgent: 'test' }
    : { userAgent: 'test' })
  return import('./mic')
}

afterEach(() => { vi.unstubAllGlobals() })

describe('shared mic', () => {
  it('no mediaDevices: rejects (never throws synchronously) and says "none"', async () => {
    const m = await load()
    let p: Promise<MediaStream> | undefined
    expect(() => { p = m.micStream() }).not.toThrow()
    await expect(p).rejects.toBeTruthy()
    expect(m.micState()).toBe('none')
  })

  it('reuses one stream; a denied request sets "denied" and a later success clears it', async () => {
    const a = fakeStream()
    const gum = vi.fn().mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotAllowedError' })).mockResolvedValue(a)
    const m = await load(gum)
    await expect(m.micStream()).rejects.toBeTruthy()
    expect(m.micState()).toBe('denied')
    expect(await m.retryMic()).toBe(a)
    expect(m.micState()).toBe('ok')
    expect(await m.micStream()).toBe(a)
    expect(gum).toHaveBeenCalledTimes(2)
  })

  it('a failed re-acquire keeps the old working mic, for callers too', async () => {
    const a = fakeStream()
    const gum = vi.fn().mockResolvedValueOnce(a).mockRejectedValue(Object.assign(new Error('x'), { name: 'NotReadableError' }))
    const m = await load(gum)
    await m.micStream()
    await expect(m.retryMic()).resolves.toBe(a)
    expect(a.t.stopped).toBe(false)
    expect(m.micState()).toBe('ok')
  })

  it('a track ending re-acquires, swaps live consumers, and spares a held (recording) stream until release', async () => {
    const a = fakeStream(), b = fakeStream()
    const gum = vi.fn().mockResolvedValueOnce(a).mockResolvedValue(b)
    const m = await load(gum)
    await m.micStream()
    const release = m.holdMic(a)
    const swapped = vi.fn()
    m.onMicSwap(swapped)
    a.t.readyState = 'ended'
    a.t.on.ended()
    expect(m.micState()).toBe('lost')
    expect(await m.micStream()).toBe(b)
    expect(m.micState()).toBe('ok')
    expect(swapped).toHaveBeenCalledWith(b)
    expect(a.t.stopped).toBe(false)
    release()
    expect(a.t.stopped).toBe(true)
  })

  it('mute marks lost, unmute restores', async () => {
    const a = fakeStream()
    const m = await load(vi.fn().mockResolvedValue(a))
    await m.micStream()
    a.t.on.mute()
    expect(m.micState()).toBe('lost')
    a.t.on.unmute()
    expect(m.micState()).toBe('ok')
  })
})

describe('heardVoice', () => {
  it('needs a sustained run above the floor, not one spike', async () => {
    const { heardVoice } = await import('./mic')
    expect(heardVoice([])).toBe(false)
    expect(heardVoice([0, 0.9, 0, 0.9, 0, 0.9, 0])).toBe(false)
    expect(heardVoice([0.2, 0.3, 0.2, 0.25, 0.4, 0.3])).toBe(true)
    expect(heardVoice([0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05])).toBe(false)
    expect(heardVoice([0.2, 0.2, 0.2], 0.1, 3)).toBe(true)
  })
})
