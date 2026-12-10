import { describe, expect, it } from 'vitest'
import { stampsFrom, strandMinutes } from '../domain/session/strands'
import { typedSeconds, typedTalkRow } from './soloTalk'

describe('typedTalkRow', () => {
  it('skips empty and one-word answers', () => {
    expect(typedTalkRow({ text: '  ' })).toBeNull()
    expect(typedTalkRow({ text: 'yes' })).toBeNull()
  })
  it('keeps the text off `turns` so it never feeds fluency/grammar evidence', () => {
    const r = typedTalkRow({ text: 'I went to the market and bought some bread', at: 5, theme: ' food ', targets: ['bought some', 'by the way'] })!
    expect(r.turns).toEqual([])
    expect(r.feedback).toEqual([])
    expect(r.review).toEqual({ kind: 'typed', text: 'I went to the market and bought some bread' })
    expect(r).toMatchObject({ kind: 'talk', mode: 'solo', engine: 'typed', at: 5, topic: 'food', targetsUsed: ['bought some'] })
  })
  it('estimates the time from length, clamped 15–120 s, unless given', () => {
    expect(typedSeconds('a b')).toBe(15)
    expect(typedSeconds(Array(100).fill('w').join(' '))).toBe(120)
    expect(typedTalkRow({ text: 'hello there', seconds: 42 })!.seconds).toBe(42)
  })
  it('counts as «حكيت» (output) in the week strands', () => {
    const r = typedTalkRow({ text: Array(24).fill('word').join(' '), at: 1_000_000 })!
    const m = strandMinutes(stampsFrom({ calls: [r] }), { start: 0, end: 10_000_000 })
    expect(m.output).toBe(1)
  })
})
