import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { capReply, edgeVoiceFor, makeChainTalk, renderHistory, splitSentences, type ChainDeps, type ChainReply, type Ear } from './chain-core'
import type { LiveSession } from '../ports/speech'

describe('chain-core helpers', () => {
  it('caps a reply to 2 sentences and 35 words', () => {
    expect(capReply('One. Two! Three?')).toBe('One. Two!')
    const long = capReply(Array(50).fill('word').join(' ') + '.')
    expect(long.split(' ').length).toBe(35)
    expect(long.endsWith('…')).toBe(true)
  })
  it('splits sentences for speaking one by one', () => {
    expect(splitSentences('Hi there! How was it? Tell me')).toEqual(['Hi there!', 'How was it?', 'Tell me'])
    expect(splitSentences('It took 3.5 hours. Wow')).toEqual(['It took 3.5 hours.', 'Wow'])
  })
  it('sends only the last 12 lines, cues marked', () => {
    const lines = Array.from({ length: 15 }, (_, i) => ({ who: 'you' as const, text: `l${i}` }))
    const h = renderHistory([...lines, { who: 'cue', text: '(new topic)' }])
    expect(h).not.toMatch(/l3\b/)
    expect(h).toMatch(/Learner: l14/)
    expect(h).toMatch(/CUE: \(new topic\)/)
  })
  it('maps Live voices to free voices of the same gender', () => {
    expect(edgeVoiceFor('Kore', 'en-US')).toBe('en-US-AvaNeural')
    expect(edgeVoiceFor('Algieba', 'en-GB')).toBe('en-GB-RyanNeural')
    expect(edgeVoiceFor('Achird', 'en-IN')).toBe('en-US-AndrewNeural')
  })
})

// ---- The session, with fake parts ----

function fakes(replies: (ChainReply | Error)[], ear: Ear | null) {
  let sayDone: () => void = () => {}
  const deps: ChainDeps = {
    ask: vi.fn(async () => { const r = replies.shift() ?? { reply: 'Okay.' }; if (r instanceof Error) throw r; return r }),
    say: vi.fn(() => new Promise<void>(res => { sayDone = res })),
    hush: vi.fn(() => sayDone()),
    warm: vi.fn(),
    ear: async () => ear,
  }
  return { deps, finishSaying: () => sayDone() }
}
const fakeEar = (said = 'I am work here since 2020'): Ear => ({ start: vi.fn(async () => {}), stop: vi.fn(async () => said), cancel: vi.fn() })
const opts = { instruction: 'BE NOUR', voice: 'Kore', accent: 'en-US', opening: '(greet)' }
const flush = () => vi.runAllTimersAsync()

function record(s: LiveSession) {
  const log: string[] = []
  s.on('open', () => log.push('open'))
  s.on('transcript', c => log.push(`${c.who}:${c.text.trim()}`))
  s.on('turn', () => log.push('turn'))
  s.on('interrupted', () => log.push('interrupted'))
  s.on('feedback', f => log.push(`fb:${f.better}:${f.severity}`))
  s.on('input', m => log.push(`input:${m}`))
  s.on('error', (m, fatal) => log.push(`error:${fatal}`))
  s.on('close', () => log.push('close'))
  return log
}

describe('chain-talk session', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('opens, greets, hears a turn, answers with silent feedback (same events as Live)', async () => {
    const ear = fakeEar()
    const { deps, finishSaying } = fakes([
      { reply: 'Hi Sara! What shall we talk about?' },
      { reply: "Oh, you've been working there since 2020?", feedback: [{ kind: 'grammar', said: 'I am work here since 2020', better: "I've been working here since 2020", severity: 2 }] },
    ], ear)
    const s = await makeChainTalk(deps).connect(opts)
    expect(s.engine).toBe('chain')
    const log = record(s)
    await flush(); finishSaying(); await flush(); finishSaying(); await flush()
    expect(log).toEqual(['open', 'agent:Hi Sara!', 'agent:What shall we talk about?', 'turn'])
    expect((deps.ask as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatch(/^BE NOUR[\s\S]*TURN BY TURN/)

    s.startTurn(); await flush()
    await s.endTurn(); await flush(); finishSaying(); await flush()
    expect(log.slice(4)).toEqual(['you:I am work here since 2020', "fb:I've been working here since 2020:2", "agent:Oh, you've been working there since 2020?", 'turn'])
    expect(ear.start).toHaveBeenCalledOnce()
  })

  it('tapping the mic while Nour talks cuts her off (barge-in)', async () => {
    const { deps } = fakes([{ reply: 'A long story. Another sentence.' }], fakeEar())
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush()
    s.startTurn(); await flush()
    expect(deps.hush).toHaveBeenCalled()
    expect(log).toEqual(['open', 'agent:A long story.', 'interrupted'])
    expect(log).not.toContain('turn')
  })

  it('no mic → typing; typed turns are shown and answered', async () => {
    const { deps, finishSaying } = fakes([{ reply: 'Hello.' }, { reply: 'Nice.' }], null)
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush(); finishSaying(); await flush()
    expect(s.input()).toBe('typing')
    s.startTurn() // ignored
    s.typeTurn('I like football'); await flush(); finishSaying(); await flush()
    expect(log).toEqual(['open', 'input:typing', 'agent:Hello.', 'turn', 'you:I like football', 'agent:Nice.', 'turn'])
  })

  it('chips are hidden cues: no transcript line, but the model reads them', async () => {
    const { deps, finishSaying } = fakes([{ reply: 'Hi.' }, { reply: 'Football? Who do you support?' }], fakeEar())
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush(); finishSaying(); await flush()
    s.sendText('(topic: football)'); await flush()
    expect(log.some(l => l.includes('topic'))).toBe(false)
    expect((deps.ask as ReturnType<typeof vi.fn>).mock.calls[1][1]).toMatch(/CUE: \(topic: football\)/)
    finishSaying(); await flush(); finishSaying(); await flush()
  })

  it('a failed turn is a soft error; nothing heard is a soft error; hang-up closes once', async () => {
    const { deps } = fakes([new Error('429')], fakeEar(''))
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush()
    expect(log).toEqual(['open', 'error:false'])
    s.startTurn(); await flush(); await s.endTurn()
    expect(log).toEqual(['open', 'error:false', 'error:false'])
    s.hangup(); s.hangup()
    expect(log.filter(l => l === 'close')).toHaveLength(1)
  })

  it('a mic that fails mid-call switches to typing', async () => {
    const ear = fakeEar()
    ear.start = vi.fn(async () => { throw new Error('denied') })
    const { deps, finishSaying } = fakes([{ reply: 'Hi.' }], ear)
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush(); finishSaying(); await flush()
    s.startTurn(); await flush()
    expect(s.input()).toBe('typing')
    expect(log).toContain('input:typing')
  })

  it('three failed turns in a row end the call (fatal) instead of looping', async () => {
    const { deps } = fakes([new Error('x'), new Error('x'), new Error('x')], null)
    const s = await makeChainTalk(deps).connect(opts)
    const log = record(s)
    await flush()
    s.typeTurn('hello'); await flush()
    s.typeTurn('hello?'); await flush()
    expect(log.filter(l => l.startsWith('error'))).toEqual(['error:false', 'error:false', 'error:true'])
    expect(log.at(-1)).toBe('close')
  })
})
