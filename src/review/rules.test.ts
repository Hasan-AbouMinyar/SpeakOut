import { describe, expect, it } from 'vitest'
import type { Grade } from '../lib/memory'
import { startMode,
  allocate, arrange, attemptOutcome, buildQueue, canInterleave, checkAnswer, cloze, current, finishItem, firstSound, hideAnswer,
  HINT_LABEL, isFirstMeeting, itemGrade, letterHint, nextHint, progress, retention, REVIEW_CAP, SELF_GRADE, startSession, tierOfVerdict,
} from './rules'
import type { ReviewItem, ReviewKind } from './sources.types'

const item = (kind: ReviewKind, key: string, o: Partial<ReviewItem> = {}): ReviewItem => ({
  id: `${kind}:${key}`, kind, key, answer: key, prompt: 'meaning', ar: 'معنى', hint: '', context: '', from: '', isNew: false, group: 'g', ...o,
})

describe('allocate: a fair share of the cap', () => {
  it('never exceeds the cap or what is due', () => {
    expect(allocate([20, 20, 20])).toEqual([4, 4, 4])
    expect(allocate([2, 30, 1])).toEqual([2, 9, 1])
    expect(allocate([3, 0, 2])).toEqual([3, 0, 2])
    expect(allocate([0, 0, 0])).toEqual([0, 0, 0])
  })
  it('the cap is min(due, 12)', () => {
    expect(allocate([50, 50, 50]).reduce((a, b) => a + b)).toBe(REVIEW_CAP)
    expect(allocate([13], 12)).toEqual([12])
    expect(allocate([7, 7], 12)).toEqual([6, 6])
  })
  it('the odd unit goes to the earlier source', () => {
    expect(allocate([10, 10], 5)).toEqual([3, 2])
  })
})

describe('order (C-4, 05 §3)', () => {
  it('sources follow each other and never mix', () => {
    const q = buildQueue([
      [item('words', 'a'), item('words', 'b')],
      [item('phrases', 'c')],
      [item('mined', 'd'), item('mined', 'e')],
    ])
    expect(q.map(i => i.kind)).toEqual(['words', 'words', 'phrases', 'mined', 'mined'])
  })
  it('old items before new, new ones blocked by group', () => {
    const list = [item('phrases', 'n1', { isNew: true, group: 'x' }), item('phrases', 'o1', { group: 'y' }), item('phrases', 'n2', { isNew: true, group: 'z' }), item('phrases', 'n3', { isNew: true, group: 'x' })]
    expect(arrange(list).map(i => i.key)).toEqual(['o1', 'n1', 'n3', 'n2'])
  })
  it('interleaves only old items, only when allowed', () => {
    const list = [item('phrases', 'a1', { group: 'a' }), item('phrases', 'a2', { group: 'a' }), item('phrases', 'b1', { group: 'b' }), item('phrases', 'new', { isNew: true, group: 'a' })]
    expect(arrange(list, false).map(i => i.key)).toEqual(['a1', 'a2', 'b1', 'new'])
    expect(arrange(list, true).map(i => i.key)).toEqual(['a1', 'b1', 'a2', 'new'])
    expect(buildQueue([list], 12, new Set(['phrases'])).map(i => i.key)).toEqual(['a1', 'b1', 'a2', 'new'])
    expect(buildQueue([list], 12, new Set(['words'])).map(i => i.key)).toEqual(['a1', 'a2', 'b1', 'new'])
  })
  it('interleaving needs evidence and 85% retention', () => {
    const g = (good: number, again: number): Grade[] => [...Array(good).fill('good'), ...Array(again).fill('again')]
    expect(retention(g(5, 0))).toBeNull()
    expect(canInterleave(g(5, 0))).toBe(false)
    expect(canInterleave(g(17, 3))).toBe(true) // 85%
    expect(canInterleave(g(16, 4))).toBe(false)
  })
})

describe('the front of the card', () => {
  it('cuts the answer out of its sentence, whole words only', () => {
    expect(cloze('It boils down to money.', 'boils down to')).toEqual({ before: 'It ', after: ' money.' })
    expect(cloze('Cats catch mice.', 'cat')).toBeNull()
    expect(cloze('A cat. The Cat sat.', 'cat')).toEqual({ before: 'A ', after: '. The Cat sat.' })
    expect(cloze('', 'x')).toBeNull()
  })
  it('hides the answer inside an English hint', () => {
    expect(hideAnswer('to depend on something', 'depend')).toBe('to … on something')
  })
})

describe('the hint ladder', () => {
  it('first sound of the first word', () => {
    expect(firstSound('boils down to')).toBe('boil')
    expect(firstSound('depend')).toBe('de')
    expect(firstSound('important')).toBe('im')
    expect(firstSound('strength')).toBe('stren')
    expect(firstSound('go')).toBe('go')
  })
  it('first letter of each word', () => {
    expect(letterHint('boils down to')).toBe('b____ d___ t_')
    expect(letterHint("don't")).toBe("d__'_")
  })
})

describe('checking an answer', () => {
  it('typed: exact, slip, near, wrong', () => {
    expect(checkAnswer('boils down to', 'Boils down to.', 'typed')).toBe('right')
    expect(checkAnswer('borrow', 'borow', 'typed')).toBe('slip')
    expect(checkAnswer('boils down to', 'boils down', 'typed')).toBe('near')
    expect(checkAnswer('borrow', 'borrowed', 'typed')).toBe('near')
    expect(checkAnswer('borrow', 'lend', 'typed')).toBe('wrong')
    expect(checkAnswer('borrow', '', 'typed')).toBe('wrong')
  })
  it('spoken: the phrase anywhere in what you said', () => {
    expect(checkAnswer('boils down to', 'I think it boils down to money', 'spoken')).toBe('right')
    expect(checkAnswer('boils down to', 'it comes down to', 'spoken')).toBe('near')
    expect(checkAnswer('boils down to', 'no idea', 'spoken')).toBe('wrong')
  })
  it('heard: most of the sentence', () => {
    expect(checkAnswer('I was going to call you later', 'I was going to call you', 'heard')).toBe('right')
    expect(checkAnswer('I was going to call you later', 'I was going to', 'heard')).toBe('near')
    expect(checkAnswer('I was going to call you later', 'hello', 'heard')).toBe('wrong')
  })
  it('self-rating maps to the three grades', () => {
    expect(SELF_GRADE).toEqual({ lost: 'again', unsure: 'hard', got: 'good' })
  })
})

describe('the session', () => {
  const q = [item('words', 'a'), item('words', 'b')]
  it('a miss comes back once at the end, and is graded only the first time', () => {
    let s = startSession(q)
    expect(progress(s)).toBe(0)
    s = finishItem(s, true)
    expect(s.queue.map(i => i.key)).toEqual(['a', 'b', 'a'])
    expect(current(s)?.key).toBe('b')
    s = finishItem(s, false)
    expect(current(s)?.key).toBe('a')
    expect(isFirstMeeting(s, 'words:a')).toBe(false)
    s = finishItem(s, true) // missed again: no third time
    expect(s.queue).toHaveLength(3)
    expect(current(s)).toBeNull()
    expect(progress(s)).toBe(1)
  })
  it('an empty session is done', () => {
    expect(progress(startSession([]))).toBe(1)
    expect(finishItem(startSession([]), true).at).toBe(0)
  })
})

describe('one item: attempts and its one grade (ADR-007)', () => {
  it('the hint button walks sound → letter → answer, then stops', () => {
    expect([0, 1, 2, 3].map(nextHint)).toEqual(['sound', 'letter', 'answer', null])
    expect(Object.keys(HINT_LABEL)).toEqual(['sound', 'letter', 'answer'])
  })
  it('a typed slip counts as right', () => {
    expect(tierOfVerdict('slip')).toBe('ok')
    expect(tierOfVerdict('near')).toBe('close')
    expect(tierOfVerdict('wrong')).toBe('miss')
  })
  it('a first miss prompts one more try; the second try is final', () => {
    const first = attemptOutcome('wrong', null)
    expect(first).toMatchObject({ verdict: 'again', again: 'prompt', final: false })
    expect(attemptOutcome('near', null)).toMatchObject({ verdict: 'again', again: 'near' })
    expect(attemptOutcome('right', first)).toMatchObject({ verdict: 'hit', uptake: true, final: true })
    expect(attemptOutcome('wrong', first)).toMatchObject({ verdict: 'miss', final: true })
  })
  it('good cold, hard with help, again when not produced', () => {
    const hit = attemptOutcome('right', null)
    expect(itemGrade(hit, 0)).toBe('good')
    expect(itemGrade(hit, 1)).toBe('hard')
    expect(itemGrade(attemptOutcome('right', attemptOutcome('near', null)), 0)).toBe('hard')
    expect(itemGrade(hit, 3)).toBe('again') // the hint gave the answer away
    expect(itemGrade(attemptOutcome('wrong', attemptOutcome('wrong', null)), 0)).toBe('again')
  })
})

describe('startMode: which input an item starts with', () => {
  it('voice when Web Speech and a mic work', () => {
    expect(startMode('meaning', true, true)).toBe('say')
    expect(startMode('audio', true, true)).toBe('say')
  })
  it('typing without Web Speech, even for mined sentences when the mic works (Firefox)', () => {
    expect(startMode('meaning', false, true)).toBe('type')
    expect(startMode('audio', false, true)).toBe('type')
  })
  it('FaceRate only for a mined sentence with no mic', () => {
    expect(startMode('audio', true, false)).toBe('rate')
    expect(startMode('meaning', true, false)).toBe('type')
  })
})
