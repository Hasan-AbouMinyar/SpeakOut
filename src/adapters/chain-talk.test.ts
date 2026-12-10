import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_FLAGS, parseFlags } from '../lib/flags'

vi.mock('../lib/gemini', () => ({ askJSON: vi.fn() }))
vi.mock('../lib/mic', () => ({ micStream: vi.fn() }))
vi.mock('../lib/speech', () => ({ LiveSpeech: class {}, Recorder: class {}, speechSupported: () => false }))
vi.mock('../lib/voice', () => ({ prefetchSpeech: vi.fn(), speak: vi.fn(), stopSpeaking: vi.fn(), voiceMouth: vi.fn(() => ({ shape: 'rest', open: 0 })) }))
vi.mock('./judge', () => ({ judge: { hear: vi.fn() } }))

const { hearTurn } = await import('./chain-talk')
const blob = new Blob([new Uint8Array(10)])
const on = parseFlags({ sttLocalMoonshine: 'tiny' })

describe('hearTurn (5E Moonshine gate)', () => {
  it('flag off → the Judge, local never runs (default behaviour)', async () => {
    const local = vi.fn(async () => 'local'), judge = vi.fn(async () => 'judge')
    expect(await hearTurn('', blob, { webSpeech: false, flags: DEFAULT_FLAGS, local, judge })).toBe('judge')
    expect(local).not.toHaveBeenCalled()
  })

  it('flag on, no Web Speech → Moonshine first', async () => {
    const local = vi.fn(async () => ' I go home '), judge = vi.fn(async () => 'judge')
    expect(await hearTurn('', blob, { webSpeech: false, flags: on, local, judge })).toBe('I go home')
    expect(judge).not.toHaveBeenCalled()
  })

  it('flag on but Web Speech exists → unchanged (Judge)', async () => {
    const local = vi.fn(async () => 'local'), judge = vi.fn(async () => 'judge')
    expect(await hearTurn('', blob, { webSpeech: true, flags: on, local, judge })).toBe('judge')
    expect(local).not.toHaveBeenCalled()
  })

  it('Moonshine empty or failing → the Judge', async () => {
    const judge = vi.fn(async () => 'judge')
    expect(await hearTurn('', blob, { webSpeech: false, flags: on, local: async () => '  ', judge })).toBe('judge')
    expect(await hearTurn('', blob, { webSpeech: false, flags: on, local: async () => { throw new Error('x') }, judge })).toBe('judge')
  })

  it('live words win; an empty clip returns what was said', async () => {
    const local = vi.fn(), judge = vi.fn()
    expect(await hearTurn('hello', blob, { webSpeech: true, flags: on, local, judge })).toBe('hello')
    expect(await hearTurn('', null, { webSpeech: false, flags: on, local, judge })).toBe('')
    expect(local).not.toHaveBeenCalled(); expect(judge).not.toHaveBeenCalled()
  })
})

describe('hearTurn local timeout', () => {
  it('a hung local pass falls back to the Judge after the budget', async () => {
    const judge = vi.fn(async () => 'judge')
    const local = () => new Promise<string>(() => {})
    expect(await hearTurn('', blob, { webSpeech: false, flags: on, local, judge, localTimeoutMs: 20 })).toBe('judge')
  })
})
