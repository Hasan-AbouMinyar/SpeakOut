import { describe, expect, it } from 'vitest'
import { FACE_OF, MOOD_AR, bodyLoop, callMood, greeting, moodFromLine, type Mood } from './mood'

const base = { connecting: false, agent: 0, you: 0, sinceYouSpokeMs: 99_000, beat: null, now: 10_000 }

describe('callMood', () => {
  it('follows the flow of the call', () => {
    expect(callMood({ ...base, connecting: true })).toBe('thinking')
    expect(callMood({ ...base, agent: 0.3 })).toBe('speaking')
    expect(callMood({ ...base, you: 0.3 })).toBe('listening')
    expect(callMood({ ...base, sinceYouSpokeMs: 800 })).toBe('thinking')
    expect(callMood(base)).toBe('idle')
  })
  it('a fresh beat wins, then fades', () => {
    const beat = { kind: 'target' as const, at: 9_000 }
    expect(callMood({ ...base, agent: 0.3, beat })).toBe('proud')
    expect(callMood({ ...base, agent: 0.3, beat, now: 20_000 })).toBe('speaking')
  })
  it('a correction is a neutral nod, never a worried face', () => {
    const m = callMood({ ...base, agent: 0.3, beat: { kind: 'correction', at: 9_500 } })
    expect(m).toBe('nodding')
    expect(m).not.toBe('concerned')
  })
})

describe('greeting', () => {
  it('welcomes, never guilts', () => {
    expect(greeting(8, null).line).toContain('أول جولة')
    expect(greeting(20, 5).line).toContain('وحشتني')
    expect(greeting(20, 5).mood).toBe('sleepy')
    expect(greeting(20, 2).mood).not.toBe('sleepy')
    expect(greeting(14, 0).line).toContain('نهارك زين')
  })
})

describe('faces', () => {
  const moods = Object.keys(MOOD_AR) as Mood[]
  it('every mood has a face and a spoken name', () => {
    expect(moods).toHaveLength(16)
    for (const m of moods) { expect(FACE_OF[m]).toBeDefined(); expect(MOOD_AR[m].length).toBeGreaterThan(0) }
    expect(moods).toEqual(expect.arrayContaining(['sleepy', 'nodding']))
  })
  it('never a sad face: no frown exists, concerned is level', () => {
    for (const m of moods) expect(['smile', 'grin', 'flat', 'o', 'talk', 'laugh', 'smirk', 'small']).toContain(FACE_OF[m].mouth)
    expect(FACE_OF.concerned.mouth).toBe('flat')
  })
  it('no blush: the face is light on the screen only', () => {
    for (const m of moods) expect(Object.keys(FACE_OF[m])).not.toContain('cheeks')
  })
  it('sleepy has half lids, nodding nods', () => {
    expect(FACE_OF.sleepy.eyes).toBe('sleepy')
    expect(FACE_OF.nodding.move).toBe('nod')
  })
})

describe('bodyLoop', () => {
  it('nods while listening or nodding, floats otherwise', () => {
    expect(bodyLoop('nodding', false)).toBe('mimo-nod')
    expect(bodyLoop('listening', false)).toBe('mimo-nod')
    expect(bodyLoop('idle', false)).toBe('mimo-float')
  })
  it('still means no loop for any mood', () => {
    for (const m of Object.keys(MOOD_AR) as Mood[]) expect(bodyLoop(m, true)).toBe('')
  })
})

describe('moodFromLine: her face follows what she says', () => {
  it.each([
    ['Haha, that is so funny!', 'laughing'],
    ['Wow, no way!', 'surprised'],
    ['Great job, you nailed it.', 'proud'],
    ['That sounds lovely.', 'happy'],
    ["Don't worry, try again.", 'encouraging'],
    ['Oh no, I am sorry to hear that.', 'concerned'],
    ['Are you sure about that', 'skeptical'],
    ['Hmm, let me think.', 'thinking'],
    ['Where did you go last weekend?', 'curious'],
    ["Let's go, this is so exciting", 'excited'],
  ] as const)('%s → %s', (line, mood) => expect(moodFromLine(line)).toBe(mood))
  it('plain lines keep the talking face', () => {
    expect(moodFromLine('')).toBeNull()
    expect(moodFromLine('I work at the bank in the city centre.')).toBeNull()
  })
  it('the sentence being said counts most', () => {
    expect(moodFromLine('Great, thanks. So where do you live?')).toBe('curious')
  })
  it('while she talks the call uses it; a fresh beat still wins', () => {
    const base = { connecting: false, agent: 0.3, you: 0, sinceYouSpokeMs: 99_999, beat: null, now: 10_000 }
    expect(callMood({ ...base, agentLine: 'What do you think?' })).toBe('curious')
    expect(callMood({ ...base, agentLine: 'I live in Tripoli.' })).toBe('speaking')
    expect(callMood({ ...base, agentLine: 'What?', beat: { kind: 'target', at: 9_000 } })).toBe('proud')
  })
})
