// R5.1: serverStatus() is cached for 30 s, then asked again; a failed check is not cached.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetServerStatus, serverStatus, STATUS_TTL_MS } from './gemini'

afterEach(() => { vi.unstubAllGlobals(); resetServerStatus() })

describe('serverStatus TTL', () => {
  it('reuses one answer inside 30 s and refetches after', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ hasKey: true, hasGroq: false })))
    vi.stubGlobal('fetch', f)
    expect(STATUS_TTL_MS).toBe(30_000)
    await serverStatus(1_000)
    await serverStatus(1_000 + 29_999)
    expect(f).toHaveBeenCalledTimes(1)
    expect(await serverStatus(1_000 + 30_000)).toEqual({ hasKey: true, hasGroq: false })
    expect(f).toHaveBeenCalledTimes(2)
  })
  it('does not cache a failure', async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(new Response('{"hasKey":true,"hasGroq":true}'))
    vi.stubGlobal('fetch', f)
    expect(await serverStatus(0)).toEqual({ hasKey: false, hasGroq: false })
    expect(await serverStatus(1)).toEqual({ hasKey: true, hasGroq: true })
  })
})

describe('serverStatus non-OK', () => {
  it('does not cache a 5xx answer', async () => {
    resetServerStatus()
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ hasKey: true, hasGroq: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ hasKey: true, hasGroq: true }) })
    vi.stubGlobal('fetch', f)
    expect(await serverStatus(1000)).toEqual({ hasKey: false, hasGroq: false })
    expect(await serverStatus(2000)).toEqual({ hasKey: true, hasGroq: true })
    expect(f).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })
})
