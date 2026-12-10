import { describe, expect, it, vi } from 'vitest'
import { makeTake, retrying, type TakeDeps } from './take'
import type { WordSound } from '../lib/phonemes'

const blob = new Blob(['x'.repeat(10)])
const ws = (word: string, score: number | null): WordSound => ({ word, score, expected: [], heard: [], issues: [] })

function deps(over: Partial<TakeDeps> = {}): TakeDeps {
  return {
    judge: { hear: vi.fn(async () => ({ text: ' um I keep it ', words: [{ w: 'I', s: 0, e: 0.2 }], engine: 'gemini' as const })) },
    sounds: vi.fn(async (_b: Blob, words: string[]) => words.map(w => ws(w, w === '*' ? null : 0.8))),
    record: vi.fn(async () => {}),
    ...over,
  }
}

describe('retrying', () => {
  it('shares a pending call and forgets a failed one', async () => {
    let n = 0
    const run = retrying(async () => { n++; if (n === 1) throw new Error('busy'); return n })
    const a = run(), b = run()
    expect(a).toBe(b)
    await expect(a).rejects.toThrow('busy')
    expect(await run()).toBe(2)
    expect(await run()).toBe(2)
    expect(n).toBe(2)
  })
})

describe('makeTake', () => {
  it('starts the judge at once, with the hints, and trims the transcript', async () => {
    const d = deps()
    const t = makeTake({ mode: 'voice', blob, seconds: 12, text: 'I keep', hints: ['keep it'] }, d)
    expect(d.judge.hear).toHaveBeenCalledWith(blob, { hints: ['keep it'] })
    expect(await t.answer()).toEqual({ text: 'um I keep it', words: [{ w: 'I', s: 0, e: 0.2 }], engine: 'gemini' })
    expect(t.live).toBe('I keep')
    expect(t.seconds).toBe(12)
    expect(d.judge.hear).toHaveBeenCalledTimes(1)
  })

  it('typed answers never call the judge or the sound model', async () => {
    const d = deps()
    const t = makeTake({ mode: 'text', text: '  hello there ' }, d)
    expect(await t.answer()).toEqual({ text: 'hello there', words: [], engine: 'typed' })
    expect(await t.sounds()).toBeNull()
    expect(t.blob).toBeNull()
    expect(t.seconds).toBe(0)
    expect(d.judge.hear).not.toHaveBeenCalled()
  })

  it('a busy judge is retried on the next call, not cached', async () => {
    const hear = vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValue({ text: 'ok', words: [], engine: 'groq' })
    const t = makeTake({ mode: 'voice', blob }, deps({ judge: { hear } }))
    await expect(t.answer()).rejects.toThrow('429')
    expect((await t.answer()).engine).toBe('groq')
  })

  it('sounds: expected words come from the transcript, fillers dropped, written to db.sounds once', async () => {
    const d = deps()
    const t = makeTake({ mode: 'voice', blob }, d)
    const s = await t.sounds()
    expect(d.sounds).toHaveBeenCalledWith(blob, ['*', 'i', 'keep', 'it'])
    expect(s?.map(w => w.word)).toEqual(['i', 'keep', 'it'])
    expect(d.record).toHaveBeenCalledTimes(1)
    await t.sounds()
    expect(d.record).toHaveBeenCalledTimes(1)
  })

  it('sounds resolve null (never reject) when the judge failed or the model is off', async () => {
    const off = makeTake({ mode: 'voice', blob }, deps({ sounds: async () => null }))
    expect(await off.sounds()).toBeNull()
    const busy = makeTake({ mode: 'voice', blob }, deps({ judge: { hear: async () => { throw new Error('down') } } }))
    expect(await busy.sounds()).toBeNull()
  })

  it('sounds after a busy judge are scored once the answer is retried', async () => {
    const hear = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue({ text: 'keep it', words: [], engine: 'groq' })
    const d = deps({ judge: { hear } })
    const t = makeTake({ mode: 'voice', blob }, d)
    expect(await t.sounds()).toBeNull()
    await t.answer()
    expect((await t.sounds())?.map(w => w.word)).toEqual(['keep', 'it'])
    expect(d.record).toHaveBeenCalledTimes(1)
  })
})
