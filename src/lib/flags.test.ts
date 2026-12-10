import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_FLAGS, FLAGS_KEY, kokoroFallbackOn, kokoroUrl, moonshineMaxTokens, moonshineModel, parseFlags, readFlags, wantsLocalStt } from './flags'
import { estimateWords, kokoroFallback } from '../../server/kokoro/client'

const kv = (v?: string) => {
  const m = new Map<string, string>(v === undefined ? [] : [[FLAGS_KEY, v]])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, x: string) => void m.set(k, x), removeItem: (k: string) => void m.delete(k) }
}

describe('flags (5E trials)', () => {
  it('everything is off by default', () => {
    expect(readFlags(kv())).toEqual(DEFAULT_FLAGS)
    expect(readFlags(null)).toEqual({ sttLocalMoonshine: 'off', vadHandsFree: false })
    expect(moonshineModel(readFlags(kv()))).toBeNull()
    expect(kokoroFallbackOn({})).toBe(false)
  })

  it('bad or unknown values never switch a trial on', () => {
    expect(readFlags(kv('{not json'))).toEqual(DEFAULT_FLAGS)
    expect(parseFlags({ sttLocalMoonshine: 'large', vadHandsFree: 'yes' })).toEqual(DEFAULT_FLAGS)
    expect(parseFlags('tiny')).toEqual(DEFAULT_FLAGS)
    expect(kokoroFallbackOn({ TTS_KOKORO_FALLBACK: '0' })).toBe(false)
    expect(kokoroFallbackOn({ TTS_KOKORO_FALLBACK: 'maybe' })).toBe(false)
  })

  it('turning flags on picks the model', () => {
    const f = readFlags(kv(JSON.stringify({ sttLocalMoonshine: 'tiny' })))
    expect(moonshineModel(f)).toBe('onnx-community/moonshine-tiny-ONNX')
    expect(moonshineModel(parseFlags({ sttLocalMoonshine: 'base' }))).toBe('onnx-community/moonshine-base-ONNX')
    expect(kokoroFallbackOn({ TTS_KOKORO_FALLBACK: 'on' })).toBe(true)
    expect(kokoroFallbackOn({ TTS_KOKORO_FALLBACK: '1' })).toBe(true)
  })

  it('local STT only where there is no Web Speech', () => {
    const on = parseFlags({ sttLocalMoonshine: 'tiny' })
    expect(wantsLocalStt(false, on)).toBe(true)
    expect(wantsLocalStt(true, on)).toBe(false)
    expect(wantsLocalStt(false, DEFAULT_FLAGS)).toBe(false)
  })

  it('max_new_tokens = ceil(sec*6.5)+4', () => {
    expect(moonshineMaxTokens(0)).toBe(4)
    expect(moonshineMaxTokens(1)).toBe(11)
    expect(moonshineMaxTokens(2.3)).toBe(19)
    expect(moonshineMaxTokens(-1)).toBe(4)
  })

  it('kokoro URL defaults to the local port', () => {
    expect(kokoroUrl({})).toBe('http://127.0.0.1:5179')
    expect(kokoroUrl({ KOKORO_URL: 'http://127.0.0.1:6000' })).toBe('http://127.0.0.1:6000')
  })
})

describe('kokoro fallback client', () => {
  it('flag off → null and no request', async () => {
    const f = vi.fn()
    expect(await kokoroFallback('Hello there.', 1, {}, f as unknown as typeof fetch)).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('flag on → WAV with estimated word timings', async () => {
    const wav = new Uint8Array(44 + 48000) // 1 s at 24 kHz 16-bit
    new DataView(wav.buffer).setUint32(28, 48000, true)
    const f = vi.fn(async () => new Response(wav, { status: 200, headers: { 'x-duration': '1' } }))
    const r = await kokoroFallback('Hello there', 1, { TTS_KOKORO_FALLBACK: '1' }, f as unknown as typeof fetch)
    expect(f).toHaveBeenCalledWith('http://127.0.0.1:5179/tts', expect.objectContaining({ method: 'POST' }))
    expect(r?.engine).toBe('kokoro-approx')
    expect(r?.mime).toBe('audio/wav')
    expect(r?.words.map(w => w.text)).toEqual(['Hello', 'there'])
    expect(r?.words.at(-1)?.end).toBeCloseTo(1, 2)
  })

  it('flag on but process down → null (caller keeps old behaviour)', async () => {
    const f = vi.fn(async () => { throw new Error('ECONNREFUSED') })
    expect(await kokoroFallback('Hi', 1, { TTS_KOKORO_FALLBACK: '1' }, f as unknown as typeof fetch)).toBeNull()
    const g = vi.fn(async () => new Response('not ready', { status: 503 }))
    expect(await kokoroFallback('Hi', 1, { TTS_KOKORO_FALLBACK: '1' }, g as unknown as typeof fetch)).toBeNull()
  })

  it('estimateWords shares the duration by syllables', () => {
    const w = estimateWords('I understand', 1)
    expect(w[0].end).toBeLessThan(w[1].end - w[1].start)
    expect(estimateWords('', 1)).toEqual([])
    expect(estimateWords('hi', 0)).toEqual([])
  })
})
