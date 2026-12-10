import { describe, expect, it, vi } from 'vitest'
import { cleanHints, echoesHints, makeJudge, whisperPrompt, type JudgeChain } from './judge'

const audio = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' })
const said = { text: 'I made up my mind', words: [{ w: 'I', s: 0, e: 0.2 }] }

function chain(backupReady: JudgeChain['backupReady'] = async () => true) {
  const primary = { name: 'gemini' as const, hear: vi.fn(async (_a: Blob, _h: string[]) => said) }
  const backup = { name: 'groq' as const, hear: vi.fn(async (_a: Blob, _h: string[]) => ({ ...said, text: 'backup' })) }
  return { primary, backup, backupReady }
}

describe('Judge port: one chain, Gemini then Groq', () => {
  it('answers with Gemini when it works, and says so', async () => {
    const c = chain()
    const heard = await makeJudge(c).hear(audio)
    expect(heard).toEqual({ ...said, engine: 'gemini' })
    expect(c.backup.hear).not.toHaveBeenCalled()
  })

  it('falls back to Groq on a 429 from Gemini', async () => {
    const c = chain()
    c.primary.hear.mockRejectedValueOnce(Object.assign(new Error('rate limit'), { status: 429 }))
    const heard = await makeJudge(c).hear(audio, { hints: ['make up my mind'] })
    expect(heard.engine).toBe('groq')
    expect(heard.text).toBe('backup')
    expect(c.backup.hear).toHaveBeenCalledWith(audio, ['make up my mind'])
  })

  it('throws the Gemini error when there is no Groq key', async () => {
    const c = chain(async () => false)
    const err = new Error('busy')
    c.primary.hear.mockRejectedValueOnce(err)
    await expect(makeJudge(c).hear(audio)).rejects.toBe(err)
    expect(c.backup.hear).not.toHaveBeenCalled()
  })

  it('hints only reach the transcript request: the same audio goes in with or without them', async () => {
    const c = chain()
    const j = makeJudge(c)
    await j.hear(audio)
    await j.hear(audio, { hints: ['on the fence'] })
    const [[a1, h1], [a2, h2]] = c.primary.hear.mock.calls
    expect(a1).toBe(audio)
    expect(a2).toBe(audio) // phoneme scores are computed from this blob, so they cannot change
    expect(h1).toEqual([])
    expect(h2).toEqual(['on the fence'])
  })
})

describe('cleanHints / whisperPrompt', () => {
  it('trims, de-duplicates and drops long or non-English hints', () => {
    expect(cleanHints(['  Make up my mind ', 'make up my mind', 'كلام', 'a b c d e f g', "it's   fine!"]))
      .toEqual(['Make up my mind', "it's fine"])
  })

  it('caps the count and the prompt length', () => {
    const many = Array.from({ length: 40 }, (_, i) => `phrase number ${'x'.repeat(i % 5 + 3)} ${String.fromCharCode(97 + (i % 26))}`)
    const out = cleanHints(many)
    expect(out.length).toBeLessThanOrEqual(12)
    expect(whisperPrompt(out).length).toBeLessThanOrEqual(402)
  })

  it('no hints → no prompt', () => {
    expect(whisperPrompt([])).toBe('')
    expect(whisperPrompt(['to be honest', 'on the fence'])).toBe('to be honest, on the fence.')
  })
})

describe('cleanHints edge cases', () => {
  it('drops hints with no letters and keeps fitting shorter ones after a too-long one', () => {
    const long = Array.from({ length: 6 }, () => 'x'.repeat(60)).join(' ') // 6 words, ~365 chars
    expect(cleanHints(['- -', "'", long, 'y'.repeat(60), 'on the fence'])).toEqual([long, 'on the fence'])
  })
})

describe('echoesHints: Whisper repeating its prompt on silence must not earn credit', () => {
  it('flags a transcript made only of the hint chunks', () => {
    expect(echoesHints('Make up my mind, on the fence.', ['make up my mind', 'on the fence'])).toBe(true)
    expect(echoesHints('on the fence on the fence', ['on the fence'])).toBe(true)
  })
  it('keeps real speech that uses the chunks', () => {
    expect(echoesHints("Honestly I'm on the fence about it.", ['on the fence'])).toBe(false)
    expect(echoesHints('', ['on the fence'])).toBe(false)
    expect(echoesHints('anything', [])).toBe(false)
  })
})
