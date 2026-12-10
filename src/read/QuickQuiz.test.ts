import { describe, expect, it } from 'vitest'
import { usedWord } from './QuickQuiz'

const a = (text: string) => ({ text, words: [], engine: 'typed' as const })

describe('usedWord (the A2 say-it question)', () => {
  it('ok when the sentence uses the word', () => {
    expect(usedWord('journey', a('It was a long journey home')).tier).toBe('ok')
  })
  it('close (not miss) when it does not', () => {
    expect(usedWord('journey', a('I went home')).tier).toBe('close')
  })
})
