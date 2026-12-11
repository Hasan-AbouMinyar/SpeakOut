import { describe, expect, it } from 'vitest'
import { diff, editsOf, lemma, mainEdit, TYPE_AR, words } from './edits'

const one = (a: string, b: string) => { const e = editsOf(a, b); expect(e).toHaveLength(1); return e[0] }

describe('words', () => {
  it('expands contractions and drops punctuation, so "I\'m" is never a mistake', () => {
    expect(words("I'm sure it's fine, isn't it?")).toEqual(['i', 'am', 'sure', 'it', 'is', 'fine', 'is', 'not', 'it'])
    expect(editsOf("I'm happy.", 'I am happy')).toEqual([])
  })
})

describe('diff', () => {
  it('merges neighbouring changes into one edit', () => {
    expect(diff(words('I am waiting you'), words('I have been waiting for you'))).toEqual([
      { from: ['am'], to: ['have', 'been'] }, { from: [], to: ['for'] },
    ])
  })
  it('sees a moved phrase as one word-order edit', () => {
    expect(diff(words('I like very much football'), words('I like football very much'))).toEqual([
      { from: ['very', 'much', 'football'], to: ['football', 'very', 'much'] },
    ])
  })
})

describe('lemma', () => {
  it('knows irregular verbs and regular endings', () => {
    expect(['went', 'gone', 'goes'].map(lemma)).toEqual(['go', 'go', 'go'])
    expect(['studying', 'stopped', 'tries', 'watches'].map(lemma)).toEqual(['study', 'stop', 'try', 'watch'])
  })
})

describe('editsOf: the types an Arabic speaker meets most', () => {
  it.each([
    ['He go to school every day.', 'He goes to school every day.', 'agree'],
    ['There is many people here.', 'There are many people here.', 'agree'],
    ['Yesterday I go to the market.', 'Yesterday I went to the market.', 'tense'],
    ['I am married since 2015.', 'I have been married since 2015.', 'tense'],
    ['When I will finish I will travel.', 'When I finish I will travel.', 'tense'],
    ['I am study English.', 'I am studying English.', 'form'],
    ["I didn't went to work.", "I didn't go to work.", 'form'],
    ['I must to finish this.', 'I must finish this.', 'form'],
    ['Where you live?', 'Where do you live?', 'question'],
    ['He is a engineer.', 'He is an engineer.', 'article'],
    ['I studied in the university.', 'I studied at the university.', 'prep'],
    ['My brother has two childrens.', 'My brother has two children.', 'plural'],
    ['She has long black hairs.', 'She has long black hair.', 'plural'],
    ['My mother cook very well.', 'My mother cooks very well.', 'agree'],
    ['My father he works in a bank.', 'My father works in a bank.', 'pronoun'],
    ['She is more taller than me.', 'She is taller than me.', 'compare'],
    ['I like very much football.', 'I like football very much.', 'order'],
    ['I stay home because is too hot.', 'I stay home because it is too hot.', 'subject'],
    ['I am boring in this class.', 'I am bored in this class.', 'adjective'],
  ])('%s → %s', (a, b, type) => {
    expect(one(a, b).type).toBe(type)
  })

  it('gives Arabic-speaker calques their own reason', () => {
    expect(one('I am agree with you.', 'I agree with you.')).toMatchObject({ kind: 'calque', whyAr: expect.stringContaining('agree') })
    expect(one('I live here since three years.', 'I live here for three years.')).toMatchObject({ type: 'prep', kind: 'calque' })
    expect(one('We discussed about it.', 'We discussed it.').kind).toBe('calque')
    expect(one('I have 25 years old.', 'I am 25 years old.').kind).toBe('calque')
    expect(one('The life is expensive.', 'Life is expensive.').kind).toBe('calque')
    expect(one('I need to make my homework.', 'I need to do my homework.').kind).toBe('collocation')
  })

  it('"the" before a general noun is a calque; before anything else just an article', () => {
    expect(one('The life is hard.', 'Life is hard.').kind).toBe('calque')
    expect(one('I left before the sunset.', 'I left before sunset.')).toMatchObject({ type: 'article', kind: 'grammar' })
  })

  it('splits "my friend he cook" into the extra pronoun and the verb, and the verb comes first', () => {
    const e = editsOf('My friend he cook fish.', 'My friend cooks fish.')
    expect(e.map(x => x.type)).toEqual(['pronoun', 'agree'])
    expect(mainEdit(e)?.type).toBe('agree')
  })

  it('knows negation with do, uncountable nouns, and afraid of', () => {
    expect(one('I am not swim well.', 'I do not swim well.')).toMatchObject({ type: 'form', kind: 'calque' })
    expect(one('Give me some advices.', 'Give me some advice.')).toMatchObject({ type: 'plural', kind: 'calque' })
    expect(one('I am afraid from dogs.', 'I am afraid of dogs.').whyAr).toContain('afraid of')
  })

  it('the verb mistake is the main one, not a small word next to it', () => {
    expect(mainEdit(editsOf('We was there until the sunset.', 'We were there until sunset.'))?.type).toBe('agree')
  })

  it('says why after a helper verb', () => {
    expect(one("I didn't went.", "I didn't go.").whyAr).toContain('did')
    expect(one('I must to go.', 'I must go.').whyAr).toContain('must')
  })

  it('every reason and every type name is Arabic, with no Latin in the type names', () => {
    for (const v of Object.values(TYPE_AR)) expect(v).not.toMatch(/[a-z]/i)
  })
})

describe('mainEdit', () => {
  it('puts a calque or a tense first, style last', () => {
    const e = editsOf('I go to the gym three times in the week yesterday.', 'I went to the gym three times a week yesterday.')
    expect(mainEdit(e)?.type).toBe('tense')
    expect(mainEdit([])).toBeNull()
  })
})
