import { describe, expect, it } from 'vitest'
import { arShown, checkStyle, coverAll, lineChunks, meaningLines, mirrorItem, pencilDefault, shadowStart, sourceItem, storyItem } from './immersion'
import { fitBetter, fitNote } from './storymaker'
import type { Story } from '../content/types'
import type { ImmersionSource } from './db'

const story: Story = {
  id: 's1', title: 'T', titleAr: 'ت', level: 'A2', topic: 'x', minutes: 5, rules: [], questions: [],
  lines: [{ en: 'I like tea.', ar: 'أحب الشاي.' }], gloss: { tea: 'شاي' },
}

describe('one player model (R4.1)', () => {
  it('turns every source into one PlayItem', () => {
    expect(storyItem(story).kind).toBe('story')
    expect(storyItem(story, true).kind).toBe('mine')
    expect(storyItem(story).key).toBe('story:s1')
    const src = { id: 7, kind: 'podcast', title: 'P', level: 'B1', createdAt: 0, openedAt: 0, segments: [{ en: 'Hi there.', ar: 'مرحبا', note: '', chunks: [], speaker: 'A' }] } as ImmersionSource
    const it = sourceItem(src)
    expect(it).toMatchObject({ key: 'src:7', kind: 'podcast', sourceId: 7 })
    expect(it.lines[0].speaker).toBe('A')
  })
  it('the mirror strips its marks and covers the marked phrase', () => {
    const m = mirrorItem(['I [[ran into]] my friend.'])
    expect(m.lines[0].en).toBe('I ran into my friend.')
    expect(m.lines[0].cover?.filter(Boolean).length).toBe(2)
    expect(m.lines[0].cover?.[0]).toBeNull()
  })
  it('writing defaults to dictation from B2, MCQ only at A2', () => {
    expect(pencilDefault('A2')).toBe('type')
    expect(pencilDefault('B1')).toBe('type')
    expect(pencilDefault('B2')).toBe('dict')
    expect(checkStyle('A2')).toBe('mcq')
    expect(checkStyle('B1')).toBe('meaning')
    expect(checkStyle('C1')).toBe('meaning')
  })
  it('shadowing: three steps only on a first exposure (C-5)', () => {
    expect(shadowStart(true)).toBe(0)
    expect(shadowStart(false)).toBe(1)
  })
  it('Arabic only after the try; kept at A2, behind «المعنى» above', () => {
    expect(arShown('A2', false, true)).toBe(false)
    expect(arShown('A2', true, false)).toBe(true)
    expect(arShown('B1', true, false)).toBe(false)
    expect(arShown('B1', true, true)).toBe(true)
  })
  it('covers every word for say-from-meaning', () => {
    const c = coverAll('I like green tea')
    expect(c).toHaveLength(4)
    expect(c[0].first).toBe(true)
    expect(c[1].first).toBe(false)
  })
  it('picks spread lines with Arabic for «قل السطر من معناه»', () => {
    const lines = Array.from({ length: 8 }, (_, i) => ({ en: `This is line number ${i} of the story.`, ar: i === 3 ? '' : 'سطر' }))
    const got = meaningLines(lines, 2)
    expect(got).toHaveLength(2)
    expect(got).not.toContain(3)
    expect(new Set(got).size).toBe(2)
    expect(meaningLines([{ en: 'Too short', ar: 'قصير' }])).toEqual([])
  })
  it('a story line without chunks offers itself when short', () => {
    expect(lineChunks({ en: 'I ran into him.', ar: 'قابلته' })).toEqual([{ text: 'I ran into him', ar: 'قابلته' }])
    expect(lineChunks({ en: 'x', ar: '', chunks: [{ text: 'a b', ar: 'ب' }] })).toEqual([{ text: 'a b', ar: 'ب' }])
  })
})

describe('coverage rewrite (R4.2)', () => {
  const fit = (ok: boolean, ratio: number, n: number, bad: number[] = []) => ({ ok, ratio, newWords: Array.from({ length: n }, (_, i) => `w${i}`), badLines: bad })
  it('prefers a fitting draft, then higher coverage, then fewer new words', () => {
    expect(fitBetter(fit(true, 0.9, 9), fit(false, 0.99, 1))).toBe(true)
    expect(fitBetter(fit(false, 0.93, 9), fit(false, 0.9, 2))).toBe(true)
    expect(fitBetter(fit(false, 0.9, 3), fit(false, 0.9, 5))).toBe(true)
  })
  it('names the words to swap and the crowded lines', () => {
    const note = fitNote(fit(false, 0.88, 10, [1]), ['a', 'Big crowded line'], 'story')
    expect(note).toContain('88%')
    expect(note).toContain('keep at most 8')
    expect(note).toContain('"Big crowded line"')
    expect(note).toContain('w0')
    expect(note).toMatch(/whole story again/)
  })
})
