import { describe, expect, it } from 'vitest'
import { clock, encodeWav, parseClock, segmentAt, sentenceKey, sliceResample, splitSentences, tidyTimes, tidyTurns, wordsToSentences, youtubeId } from './segments'

describe('parseClock / clock', () => {
  it('reads every timestamp shape the model may send', () => {
    expect(parseClock('1:02')).toBe(62)
    expect(parseClock('01:02:03')).toBe(3723)
    expect(parseClock('75s')).toBe(75)
    expect(parseClock(12.5)).toBe(12.5)
    expect(parseClock('soon')).toBeNull()
    expect(parseClock(-1)).toBeNull()
  })
  it('formats seconds', () => {
    expect(clock(75.4)).toBe('1:15')
    expect(clock(3723)).toBe('1:02:03')
  })
})

describe('youtubeId', () => {
  it('finds the id in every link shape', () => {
    for (const u of ['https://www.youtube.com/watch?v=9hE5-98ZeCg', 'https://youtu.be/9hE5-98ZeCg?t=10', 'https://youtube.com/shorts/9hE5-98ZeCg',
      'https://www.youtube.com/watch?feature=share&v=9hE5-98ZeCg', 'https://www.youtube-nocookie.com/embed/9hE5-98ZeCg', '9hE5-98ZeCg'])
      expect(youtubeId(u)).toBe('9hE5-98ZeCg')
  })
  it('rejects other links', () => {
    expect(youtubeId('https://vimeo.com/123')).toBeNull()
    expect(youtubeId('https://www.youtube.com/watch?v=short')).toBeNull()
  })
})

describe('splitSentences', () => {
  it('splits on end punctuation but keeps abbreviations and decimals', () => {
    expect(splitSentences('Mr. Smith paid 3.5 dollars. Then he left! Why?')).toEqual(['Mr. Smith paid 3.5 dollars.', 'Then he left!', 'Why?'])
  })
  it('cuts very long sentences at a comma', () => {
    const long = `${'word '.repeat(20).trim()}, ${'more '.repeat(20).trim()}.`
    const out = splitSentences(long)
    expect(out.length).toBe(2)
    expect(out.every(s => s.split(' ').length <= 32)).toBe(true)
  })
})

describe('wordsToSentences', () => {
  it('groups timed words by punctuation and pauses', () => {
    const w = (x: string, s: number) => ({ w: x, s, e: s + 0.3 })
    const out = wordsToSentences([w('So', 0), w('this', 0.4), w('is', 0.8), w('it.', 1.2), w('Now', 1.8), w('we', 2.2), w('wait', 2.6), w('here', 3), w('then', 5)])
    expect(out.map(o => o.en)).toEqual(['So this is it.', 'Now we wait here', 'then'])
    expect(out[0]).toMatchObject({ start: 0, end: 1.5 })
  })
})

describe('tidyTimes / segmentAt', () => {
  it('sorts, removes overlaps and fills missing ends', () => {
    const t = tidyTimes([{ start: 5, end: 4 }, { start: 0, end: 7 }, { start: 9 }], 11)
    expect(t).toEqual([{ start: 0, end: 5 }, { start: 5, end: 9 }, { start: 9, end: 11 }])
    expect(segmentAt(t, 6)).toBe(1)
    expect(segmentAt(t, -1)).toBe(-1)
  })
})

describe('audio clip', () => {
  it('writes a valid 16-bit mono WAV', () => {
    const b = encodeWav(new Float32Array([0, 1, -1]), 16000)
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('RIFF')
    expect(b.length).toBe(44 + 6)
    const v = new DataView(b.buffer)
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getInt16(46, true)).toBe(32767)
    expect(v.getInt16(48, true)).toBe(-32768)
  })
  it('slices and resamples with padding', () => {
    const data = new Float32Array(48000).fill(0.5) // 1 s at 48 kHz
    const out = sliceResample(data, 48000, 0.25, 0.5, 16000, { before: 0, after: 0 })
    expect(out.length).toBe(4000)
    expect(out[10]).toBeCloseTo(0.5)
  })
})

describe('misc', () => {
  it('sentenceKey ignores case and punctuation', () => {
    expect(sentenceKey('It’s fine, OK?')).toBe(sentenceKey("it's fine ok"))
  })
  it('tidyTurns keeps two speakers and drops empty lines', () => {
    expect(tidyTurns([{ speaker: 'host b', en: ' Hi  there ' }, { speaker: 'A', en: '...' }, { en: 'Yes.' }]))
      .toEqual([{ speaker: 'B', en: 'Hi there', ar: '' }, { speaker: 'A', en: 'Yes.', ar: '' }])
  })
})
