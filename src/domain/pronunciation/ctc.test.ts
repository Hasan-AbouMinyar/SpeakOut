import { describe, expect, it } from 'vitest'
import { align, gop, tokenLookup, type LogProbs } from './ctc'

// A tiny fake model: vocab, and a frame-by-frame "peaky" CTC output we control.
const vocab = ['<pad>', 'p', 'b', 'iː', 'l', 'əl', 'ə']
const look = tokenLookup(vocab)
function frames(seq: (string | [string, number][])[]): LogProbs {
  const V = vocab.length, T = seq.length
  const data = new Float32Array(T * V).fill(Math.log(1e-4))
  seq.forEach((f, t) => {
    const dist: [string, number][] = typeof f === 'string' ? [[f, 0.97]] : f
    const rest = (1 - dist.reduce((s, [, p]) => s + p, 0)) / (V - dist.length)
    for (let v = 0; v < V; v++) data[t * V + v] = Math.log(Math.max(rest, 1e-6))
    for (const [tok, p] of dist) data[t * V + vocab.indexOf(tok)] = Math.log(p)
  })
  return { data, T, V, blank: 0 }
}

describe('CTC forced alignment', () => {
  it('gives each expected sound its own frames, in order', () => {
    const lp = frames(['<pad>', 'p', '<pad>', 'iː', 'iː', '<pad>', 'p', '<pad>', 'ə', 'l', '<pad>'])
    const a = align(lp, ['p', 'i', 'p', 'ə', 'l'], look)!
    expect(a.map(x => x.frames[0])).toEqual([1, 3, 6, 8, 9])
  })
  it('returns null when there are fewer frames than sounds', () => {
    expect(align(frames(['p', 'iː']), ['p', 'i', 'p'], look)).toBeNull()
  })
})

describe('GOP', () => {
  it('a clean "people" scores high on every sound', () => {
    const lp = frames(['<pad>', 'p', '<pad>', 'iː', '<pad>', 'p', '<pad>', 'əl', '<pad>'])
    const units = ['p', 'i', 'p', 'ə', 'l']
    const s = gop(lp, align(lp, units, look)!, look, vocab)
    for (const x of s) expect(x.score).toBeGreaterThan(0.9)
  })
  it('"beeple": the first sound scores low and b is reported as heard', () => {
    const lp = frames(['<pad>', 'b', '<pad>', 'iː', '<pad>', 'p', '<pad>', 'əl', '<pad>'])
    const s = gop(lp, align(lp, ['p', 'i', 'p', 'ə', 'l'], look)!, look, vocab)
    expect(s[0].score).toBeLessThan(0.2)
    expect(s[0].heard).toBe('b')
    expect(s[2].score).toBeGreaterThan(0.9)
  })
  it('an uncertain sound gets a middle score', () => {
    const lp = frames(['<pad>', [['p', 0.5], ['b', 0.45]], '<pad>', 'iː', '<pad>'])
    const s = gop(lp, align(lp, ['p', 'i'], look)!, look, vocab)
    expect(s[0].score).toBeGreaterThan(0.4)
    expect(s[0].score).toBeLessThan(0.6)
  })
})
