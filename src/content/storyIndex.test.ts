import { describe, expect, it } from 'vitest'
import { STORIES } from './stories'
import { nextStoryId, STORY_INDEX } from './storyIndex'

describe('STORY_INDEX', () => {
  it('mirrors STORIES exactly, in order (update storyIndex.ts when a story is added or renamed)', () => {
    expect(STORY_INDEX).toEqual(STORIES.map(({ id, level, title, titleAr }) => ({ id, level, title, titleAr })))
  })
})

describe('nextStoryId', () => {
  it('keeps the story in progress', () => {
    expect(nextStoryId('A2', new Set(), 'the-moon-coin')).toBe('the-moon-coin')
  })
  it('takes the first unread story at your level', () => {
    expect(nextStoryId('B1', new Set(['the-fake-ticket']))).toBe('aunt-fatimas-sweets')
  })
  it('falls back to any unread story, then null', () => {
    const c1 = STORY_INDEX.filter(s => s.level === 'C1').map(s => s.id)
    expect(nextStoryId('C1', new Set(c1))).toBe('the-wrong-bus')
    expect(nextStoryId('A2', new Set(STORY_INDEX.map(s => s.id)))).toBeNull()
  })
})
