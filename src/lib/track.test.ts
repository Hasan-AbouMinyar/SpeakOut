import { describe, expect, it } from 'vitest'
import { judgeTrack, liveTrack, liveView, mergeTracks, scoreOf, withSounds } from './track'

const T = 'i was walking home after school'.split(' ')

describe('liveTrack (while you speak)', () => {
  it('moves the cursor over words said so far', () => {
    const t = liveTrack(T, 'I was walk')
    expect(t.states.slice(0, 2)).toEqual(['ok', 'ok'])
    expect(t.cursor).toBe(2)
  })
  it('marks every word ok for a clean read', () => {
    expect(scoreOf(liveTrack(T, 'I was walking home after school'))).toBe(1)
  })
  it('never marks red live: a skipped word is only unsure', () => {
    const t = liveTrack(T, 'I was home after school')
    expect(t.states).not.toContain('wrong')
    expect(t.states[2]).toBe('unsure')
  })
})

describe('judgeTrack (verbatim transcript after the line)', () => {
  it('catches a substituted word and records what was heard', () => {
    const t = judgeTrack(T, 'I was walking hum after school')
    expect(t.states[3]).toBe('wrong')
    expect(t.heard[3]).toBe('hum')
  })
  it('catches an omitted word', () => {
    expect(judgeTrack(T, 'I walking home after school').states[1]).toBe('wrong')
  })
  it('ignores fillers and repeats', () => {
    expect(scoreOf(judgeTrack(T, 'I um was was walking home after school'))).toBe(1)
  })
  it('the judge wins over live colours when present', () => {
    const live = liveTrack(T, 'I was walking home after school')
    const judge = judgeTrack(T, 'I was walking hum after school')
    expect(mergeTracks(live, judge).states[3]).toBe('wrong')
    expect(mergeTracks(live, null)).toBe(live)
  })
})

describe('liveView: phrases move the cursor only (ADR-001)', () => {
  it('unbiased: the live colours are the live track', () => {
    expect(liveView(T, 'I was walk', false)).toEqual(liveTrack(T, 'I was walk'))
  })
  it('biased: words behind the cursor are neutral "said", never ok or amber', () => {
    const v = liveView(T, 'I was walking home', true)
    expect(v.cursor).toBe(4)
    expect(v.states).toEqual(['said', 'said', 'said', 'said', 'todo', 'todo'])
    expect(v.heard.every(h => h === null)).toBe(true)
  })
  it('biased: the colours do not read the words, only how far you got', () => {
    // Same cursor, different words (one swapped): the unbiased view differs, the biased one does not.
    const a = 'I was walking home after', b = 'I was running home after'
    expect(liveTrack(T, a).cursor).toBe(liveTrack(T, b).cursor)
    expect(liveTrack(T, a).states).not.toEqual(liveTrack(T, b).states)
    expect(liveView(T, a, true)).toEqual(liveView(T, b, true))
  })
})

describe('withSounds (the on-device sound model has the last word)', () => {
  const live = liveView(T, 'I was walking home after school', true)
  it('a neutral "said" word becomes ok or wrong by its sounds; unscored words keep their state', () => {
    const t = withSounds(live, [0.95, 0.5, null, 0.9, 0.9, 0.9], 0.8)
    expect(t.states).toEqual(['ok', 'wrong', 'said', 'ok', 'ok', 'ok'])
  })
  it('the right word with the wrong sounds is wrong; judge mistakes stay mistakes', () => {
    const j = judgeTrack(T, 'I was walking house after school')
    expect(withSounds(j, [0.5, 1, 1, 1, 1, 1], 0.8).states).toEqual(['wrong', 'ok', 'ok', 'wrong', 'ok', 'ok'])
  })
  it('scoreOf counts "said" (unjudged, nothing against it)', () => {
    expect(scoreOf(live)).toBe(1)
  })
})
