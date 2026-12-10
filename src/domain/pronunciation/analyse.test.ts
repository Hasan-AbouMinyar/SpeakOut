import { describe, expect, it } from 'vitest'
import { analyseLine, freeSpeechWords, soundTiers, type ModelOutput } from './analyse'
import { ANY, tokenLookup, type LogProbs } from './ctc'
import type { WordSound } from '../../lib/phonemes'

// Same tiny fake model as ctc.test.ts: a vocabulary and a "peaky" CTC output we control.
const vocab = ['<pad>', 'p', 'b', 'iː', 'l', 'əl', 'ə', 'k', 'z']
function frames(seq: string[]): LogProbs {
  const V = vocab.length, T = seq.length
  const data = new Float32Array(T * V)
  seq.forEach((tok, t) => {
    for (let v = 0; v < V; v++) data[t * V + v] = Math.log(0.03 / (V - 1))
    data[t * V + vocab.indexOf(tok)] = Math.log(0.97)
  })
  return { data, T, V, blank: 0 }
}
const out = (seq: string[]): ModelOutput => ({
  lp: frames(seq),
  tokens: seq.filter(t => t !== '<pad>'),
  pitch: new Float32Array(0),
  energy: new Float32Array(0),
})
const dict = { pea: 'P IY1', bee: 'B IY1', keep: 'K IY1 P' }

describe('free speech: expected words come from the transcript', () => {
  it('keeps every spoken word in order, fillers as unscored placeholders', () => {
    expect(freeSpeechWords('Um, I keep the PEA… uh, bee!')).toEqual([ANY, 'i', 'keep', 'the', 'pea', ANY, 'bee'])
  })
  it('an empty transcript expects nothing', () => {
    expect(freeSpeechWords('  ')).toEqual([])
  })
})

describe('analyseLine with words the dictionary lacks', () => {
  it('walks over an unknown word and still scores its neighbours by GOP', () => {
    const r = analyseLine(['pea', 'zork', 'bee'], dict, out(['<pad>', 'p', '<pad>', 'iː', '<pad>', 'z', 'k', '<pad>', 'b', '<pad>', 'iː', '<pad>']), vocab)
    expect(r.map(w => w.word)).toEqual(['pea', 'zork', 'bee'])
    expect(r[1].score).toBeNull()
    expect(r[1].issues).toEqual([])
    expect(r[0].phones?.map(p => p.verdict)).toEqual(['good', 'good'])
    expect(r[2].phones?.map(p => p.verdict)).toEqual(['good', 'good'])
    expect(r[0].score).toBeGreaterThan(0.9)
    expect(r[2].score).toBeGreaterThan(0.9)
  })
  it('a b said for p is still caught next to an unknown word', () => {
    const r = analyseLine([ANY, 'pea'], dict, out(['<pad>', 'ə', '<pad>', 'b', '<pad>', 'iː', '<pad>']), vocab)
    expect(r[0].score).toBeNull()
    expect(r[1].issues).toContainEqual({ expected: 'p', heard: 'b' })
    expect(soundTiers(r)).toEqual([null, 'miss'])
  })
  it('the placeholder unit accepts any sound but never the blank', () => {
    const look = tokenLookup(vocab)
    expect(look(ANY)).not.toContain(0)
    expect(look(ANY)).toHaveLength(vocab.length - 1)
  })
})

describe('soundTiers', () => {
  it('maps each scored word through tier() and leaves unscored ones null', () => {
    const w = (score: number | null): WordSound => ({ word: 'x', score, expected: [], heard: [], issues: [] })
    expect(soundTiers([w(0.95), w(0.75), w(0.4), w(null)])).toEqual(['ok', 'close', 'miss', null])
  })
})
