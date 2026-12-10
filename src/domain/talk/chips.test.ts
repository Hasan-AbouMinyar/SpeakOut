import { describe, expect, it } from 'vitest'
import { HELP_CHIPS, helpChip, NEW_TOPIC_CHIP, slowsPace, splitInterests, topicChips, TOPIC_CHIPS_MAX } from './chips'

const facts = [{ text: 'Sister is getting married in June', category: 'event' }, { text: 'Works as a nurse', category: 'job' }]

describe('topicChips', () => {
  it('builds fact, interest and phrase chips locally, in that order', () => {
    const c = topicChips({ facts, interests: 'football، cooking', targets: ['to be honest'] })
    expect(c.map(x => x.kind)).toEqual(['fact', 'interest', 'phrase'])
    expect(c[0].topic).toBe('Sister is getting married in June')
    expect(c[1].topic).toBe('football')
    expect(c[2]).toMatchObject({ ar: 'احكي عن:', topic: 'to be honest' })
    expect(c.length).toBeLessThanOrEqual(TOPIC_CHIPS_MAX)
  })
  it('skips the follow-up (the opening asks it already) and repeats', () => {
    const c = topicChips({ facts, followUp: facts[0], interests: 'works as a nurse, music' })
    expect(c.map(x => x.topic)).toEqual(['Works as a nurse', 'music'])
  })
  it('is empty with nothing known, and keeps learner text inside its quotes', () => {
    expect(topicChips({})).toEqual([])
    const [c] = topicChips({ interests: 'films "and"\nmore' })
    expect(c.prompt).not.toMatch(/"and"/)
    expect(c.prompt.match(/"/g)).toHaveLength(2)
  })
  it('shortens long labels', () => {
    const [c] = topicChips({ interests: 'x'.repeat(80) })
    expect(c.topic.length).toBeLessThanOrEqual(40)
    expect(c.topic.endsWith('…')).toBe(true)
  })
})

describe('help and new-topic chips', () => {
  it('has the three help chips in order', () => {
    expect(HELP_CHIPS.map(c => c.ar)).toEqual(['عاودها', 'شوية بشوية', 'اشرحلي بالعربي'])
    expect(helpChip('arabic').prompt).toMatch(/Arabic/)
    expect(slowsPace('slow')).toBe(true)
    expect(slowsPace('again')).toBe(false)
  })
  it('new topic brings options back', () => {
    expect(NEW_TOPIC_CHIP.kind).toBe('new')
    expect(splitInterests('a, b;c\n ')).toEqual(['a', 'b', 'c'])
  })
})
