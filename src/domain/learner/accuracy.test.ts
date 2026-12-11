import { describe, expect, it } from 'vitest'
import { accuracyLevel, judge, MAX_SENTENCES, MIN_FOR_LEVEL, sentencesOf, summarise, tidy, toPractice, toRow } from './accuracy'

describe('sentencesOf', () => {
  it('splits, drops fillers at the start, short bits and repeats', () => {
    expect(sentencesOf(['Um, so I went to Misrata. Yes. I went to Misrata!', 'uh well my brother he lives there… ok'])).toEqual([
      'I went to Misrata.', 'My brother he lives there',
    ])
  })
  it('stops at the cap', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `This is sentence number ${i}.`)
    expect(sentencesOf(lines)).toHaveLength(MAX_SENTENCES)
  })
})

describe('judge', () => {
  it('finds the mistakes and the main one', () => {
    const j = judge('Yesterday I go to the market.', 'Yesterday I went to the market.')
    expect(j?.main).toMatchObject({ type: 'tense', from: 'go', to: 'went' })
  })
  it('ignores punctuation, capitals and contractions', () => {
    expect(judge("i'm fine thanks", "I'm fine, thanks.")).toBeNull()
    expect(judge("My kids are at school until two o'clock.", "My kids are at school until two o' clock.")).toBeNull()
  })
  it('does not trust a rewrite', () => {
    expect(judge('I go market.', 'Yesterday my brother and I walked to the big market downtown.')).toBeNull()
  })
  it('fixes the tokenizer spacing in what it shows', () => {
    expect(tidy("We left at six o' clock and it' s late")).toBe("We left at six o'clock and it's late")
  })
})

describe('summarise', () => {
  const pairs = [
    { said: 'He go to work.', better: 'He goes to work.' },
    { said: 'She go home early.', better: 'She goes home early.' },
    { said: 'I like my job.', better: 'I like my job.' },
    { said: 'He is a engineer.', better: 'He is an engineer.' },
  ]
  it('counts clean sentences, kinds, and the one to work on', () => {
    const s = summarise(pairs)
    expect(s).toMatchObject({ checked: 4, clean: 1, focus: 'agree' })
    expect(s.byType[0]).toMatchObject({ type: 'agree', count: 2 })
    expect(s.items.map(i => i.said)).toEqual(['He go to work.', 'She go home early.', 'He is a engineer.'])
  })
  it('no focus from a single slip', () => {
    expect(summarise(pairs.slice(2)).focus).toBeNull()
  })
  it('keeps a small row for the call', () => {
    expect(toRow(summarise(pairs.slice(0, 1)))).toEqual({
      checked: 1, clean: 0,
      mistakes: [{ said: 'He go to work.', better: 'He goes to work.', type: 'agree', kind: 'grammar', why_ar: expect.any(String) }],
    })
  })
})

describe('accuracyLevel', () => {
  it('needs enough sentences', () => {
    expect(accuracyLevel(MIN_FOR_LEVEL - 1, MIN_FOR_LEVEL - 1)).toBeNull()
  })
  it('more error-free sentences, higher on the scale', () => {
    const a = accuracyLevel(20, 6)!, b = accuracyLevel(20, 12)!, c = accuracyLevel(20, 18)!
    expect(a).toBeLessThan(b); expect(b).toBeLessThan(c)
    expect(b).toBeGreaterThanOrEqual(3); expect(b).toBeLessThan(4) // 60% → B1
  })
})

describe('the focus', () => {
  it('is the most common MAIN mistake, not the most common small word', () => {
    const s = summarise([
      { said: 'We was there until the sunset.', better: 'We were there until sunset.' },
      { said: 'My manager say I must go to the meetings.', better: 'My manager says I must go to meetings.' },
      { said: 'I left before the dawn.', better: 'I left before dawn.' },
    ])
    expect(s.byType[0].type).toBe('article')
    expect(s.focus).toBe('agree')
  })
})

describe('toPractice', () => {
  const pairs = [
    { said: 'The life is very hard here.', better: 'Life is very hard here.' },
    { said: 'Yesterday I go to the market.', better: 'Yesterday I went to the market.' },
    { said: 'He go to school every day.', better: 'He goes to school every day.' },
    { said: 'I like my job a lot.', better: 'I like my job a lot.' },
  ]
  it('the verb mistakes first, with what to mark', () => {
    const p = toPractice(summarise(pairs))
    expect(p.map(x => x.edit.type)).toEqual(['tense', 'agree', 'article'])
    expect(p[0]).toMatchObject({ said: 'Yesterday I go to the market.', better: 'Yesterday I went to the market.', edit: { from: 'go', to: 'went' } })
  })
  it('skips what Ava already noted, and keeps to the cap', () => {
    expect(toPractice(summarise(pairs), ['he go to school']).map(x => x.edit.type)).toEqual(['tense', 'article'])
    expect(toPractice(summarise(pairs), [], 1)).toHaveLength(1)
  })
})
