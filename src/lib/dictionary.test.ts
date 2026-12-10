import { describe, expect, it, vi } from 'vitest'
import { dictKey, makeDictionary, parseDictionary, type DictEntry, type DictStore } from './dictionary'

const SAMPLE = [{
  word: 'focus',
  phonetic: '/ˈfoʊkəs/',
  phonetics: [
    { text: '/ˈfəʊkəs/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/focus-uk.mp3' },
    { text: '/ˈfoʊkəs/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/focus-us.mp3' },
  ],
  meanings: [
    { partOfSpeech: 'noun', definitions: [{ definition: 'The point where attention is directed.', example: 'Keep your focus on the road.' }] },
    { partOfSpeech: 'verb', definitions: [{ definition: 'To concentrate attention.' }] },
  ],
}]

function memStore(): DictStore & { rows: Map<string, { value: DictEntry | null; until: number }> } {
  const rows = new Map<string, { value: DictEntry | null; until: number }>()
  return { rows, get: async k => rows.get(k), put: async (k, value, until) => { rows.set(k, { value, until }) } }
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('parseDictionary', () => {
  it('prefers the US recording and its IPA, keeps one definition per part of speech', () => {
    expect(parseDictionary(SAMPLE, 'focus')).toEqual({
      word: 'focus',
      ipa: 'ˈfoʊkəs',
      audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/focus-us.mp3',
      senses: [
        { pos: 'noun', def: 'The point where attention is directed.', example: 'Keep your focus on the road.' },
        { pos: 'verb', def: 'To concentrate attention.' },
      ],
    })
  })

  it('returns null for "No Definitions Found" or empty data', () => {
    expect(parseDictionary({ title: 'No Definitions Found' }, 'zzz')).toBeNull()
    expect(parseDictionary([], 'zzz')).toBeNull()
  })
})

describe('dictKey: only a plain English word ever leaves the device', () => {
  it('normalises and rejects everything else', () => {
    expect(dictKey('Focus,')).toBe('focus')
    expect(dictKey('don’t')).toBe("don't")
    expect(dictKey('كلمة')).toBeNull()
    expect(dictKey('two words')).toBeNull()
    expect(dictKey('a@b.com')).toBeNull()
  })
})

describe('lookup', () => {
  it('the second look-up of the same word needs no network', async () => {
    const store = memStore()
    const fetch = vi.fn(async () => ok(SAMPLE))
    const lookup = makeDictionary({ fetch: fetch as unknown as typeof globalThis.fetch, store })
    const a = await lookup('Focus')
    const b = await lookup('focus')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe('https://api.dictionaryapi.dev/api/v2/entries/en/focus')
    expect(b).toEqual(a)
    expect(store.rows.get('dict:focus')?.until).toBe(Number.MAX_SAFE_INTEGER)

    // A fresh page (empty memory) still answers from db.cache, offline.
    const offline = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    const again = makeDictionary({ fetch: offline as unknown as typeof globalThis.fetch, store })
    expect(await again('focus')).toEqual(a)
    expect(offline).not.toHaveBeenCalled()
  })

  it('remembers unknown words for a while, never caches a failure', async () => {
    const store = memStore()
    const now = () => 1_000
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
    const lookup = makeDictionary({ fetch: fetch as unknown as typeof globalThis.fetch, store, now })
    expect(await lookup('blorp')).toBeNull()
    expect(store.rows.get('dict:blorp')).toEqual({ value: null, until: 1_000 + 30 * 86_400_000 })
    expect(await lookup('flub')).toBeNull() // 503 → null for now
    expect(store.rows.has('dict:flub')).toBe(false)
  })

  it('does not call the network for non-words', async () => {
    const fetch = vi.fn()
    const lookup = makeDictionary({ fetch: fetch as unknown as typeof globalThis.fetch, store: memStore() })
    expect(await lookup('123')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('lookup on a hung network', () => {
  it('gives up (null, not cached) instead of waiting forever', async () => {
    vi.useFakeTimers()
    try {
      const store = memStore()
      const hang = vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_, rej) => {
        init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
      }))
      const lookup = makeDictionary({ fetch: hang as unknown as typeof globalThis.fetch, store })
      const p = lookup('focus')
      await vi.advanceTimersByTimeAsync(7000)
      expect(await p).toBeNull()
      expect(store.rows.has('dict:focus')).toBe(false)
    } finally { vi.useRealTimers() }
  })
})
