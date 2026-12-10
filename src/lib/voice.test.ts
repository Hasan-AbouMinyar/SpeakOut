import { afterEach, describe, expect, it, vi } from 'vitest'
import { nativeClip, prefetchSpeech, PRO_CACHE_MAX, RATE } from './voice'

describe('voice', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('names its speeds, normal = the natural browser rate', () => {
    expect(RATE.normal).toBe(0.92)
    expect(RATE.slow).toBeLessThan(RATE.normal)
  })

  it('decodes a clip once into a Blob and caps the cache, revoking dropped URLs', async () => {
    let n = 0
    const revoked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ audio: btoa('abc'), mime: 'audio/mpeg', words: [], engine: 'x' }) })))
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => `blob:${n++}`, revokeObjectURL: (u: string) => revoked.push(u) })
    for (let i = 0; i < PRO_CACHE_MAX + 3; i++) prefetchSpeech(`line ${i}`)
    const blob = await nativeClip('line x')
    await new Promise(r => setTimeout(r, 0))
    expect(blob?.type).toBe('audio/mpeg')
    expect(blob?.size).toBe(3)
    expect(revoked.length).toBe(4)
  })
})
