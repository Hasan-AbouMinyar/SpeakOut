import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cefrTableOf, levelOf as cefrLevelOf, type CefrFile } from '../../lib/cefrWords'
import { rangeOf as lexRange } from './lexis'
import { bandOf, fuse, interp } from './cefr'
import { contentLevel, fluencyOfCall, mastery, measured, overall, weakest, type Mastery } from './mastery'
import { mistakeMap, mistakesOf } from './mistakes'

const NOW = Date.UTC(2026, 11, 7)
const DAY = 86_400_000
/** One call: `n` turns of `words` words each, spoken at `wpm`. */
function call(at: number, words: number, wpm: number, text = 'we should ship the new version next week because users asked for it', n = 4, feedback: { kind: string; said: string; better: string; why_ar: string }[] = []) {
  const per = text.split(' ')
  const turnText = Array.from({ length: words }, (_, i) => per[i % per.length]).join(' ')
  const ms = (words / wpm) * 60_000
  const turns = Array.from({ length: n }, (_, i) => ({ who: 'you' as const, text: turnText, start: i * 20_000, end: i * 20_000 + ms }))
  return { at, turns, feedback, targetsUsed: [] }
}

describe('CEFR scale', () => {
  it('maps values to bands and interpolates', () => {
    expect(bandOf(0)).toBe('A1'); expect(bandOf(3.2)).toBe('B2'); expect(bandOf(9)).toBe('C2')
    expect(interp(87.5, [[75, 2], [100, 3]])).toBeCloseTo(2.5)
  })
  it('fuses evidence by weight', () => {
    expect(fuse([{ value: 2, weight: 1, source: 'a' }, { value: 4, weight: 3, source: 'b' }])!.value).toBeCloseTo(3.5)
    expect(fuse([])).toBeNull()
  })
})

describe('mastery', () => {
  it('fast, clean speech rates higher fluency than slow, short turns', () => {
    const fast = fluencyOfCall(call(NOW, 20, 140).turns)!
    const slow = fluencyOfCall(call(NOW, 12, 60).turns)!
    expect(fast).toBeGreaterThan(slow + 1.5)
  })
  it('ignores calls with too little speech', () => {
    expect(fluencyOfCall(call(NOW, 5, 120, undefined, 2).turns)).toBeNull()
  })
  it('turns grammar corrections per 100 words into a grammar level', () => {
    const fb = (k: string, n: number) => Array.from({ length: n }, () => ({ kind: k, said: 'x', better: 'y', why_ar: '' }))
    const clean = mastery({ now: NOW, calls: [call(NOW, 25, 120, undefined, 4, fb('grammar', 0))], reads: [], diagnostic: null, phrasesActive: 0 })
    const messy = mastery({ now: NOW, calls: [call(NOW, 25, 120, undefined, 4, fb('grammar', 8))], reads: [], diagnostic: null, phrasesActive: 0 })
    expect(clean.grammar!.value).toBeGreaterThan(messy.grammar!.value + 2)
    expect(messy.pron).toBeNull() // no reading yet → unknown, not guessed
  })
  it('a Retell (no corrections) is fluency evidence only, never a perfect grammar or vocabulary score', () => {
    const m = mastery({ now: NOW, calls: [{ ...call(NOW, 25, 120), kind: 'retell' }], reads: [], diagnostic: null, phrasesActive: 0 })
    expect(m.fluency).not.toBeNull()
    expect(m.grammar).toBeNull()
    expect(m.lexis).toBeNull()
  })
  it('lets fresh evidence pull away from an old diagnostic', () => {
    const diag = { at: NOW - 90 * DAY, skills: { pron: 1.5 } }
    const reads = Array.from({ length: 10 }, (_, i) => ({ at: NOW - i * DAY, acc: 0.96 }))
    const m = mastery({ now: NOW, calls: [], reads, diagnostic: diag, phrasesActive: 0 })
    expect(m.pron!.value).toBeGreaterThan(3.5)
    expect(m.pron!.sources).toEqual(['diagnostic', 'reading'])
  })
  it('names the weakest skill and caps the overall level', () => {
    const m = { pron: { value: 1.2, band: 'A2', confidence: 'mid', sources: [] }, fluency: { value: 4.5, band: 'C1', confidence: 'mid', sources: [] }, lexis: { value: 4.5, band: 'C1', confidence: 'mid', sources: [] }, grammar: null } as unknown as Mastery
    expect(weakest(m)).toBe('pron')
    expect(overall(m)).toBe('B1') // avg 3.4 capped at weakest + 1 = 2.2
  })
})

describe('mistake map', () => {
  const fb = (k: string, said: string) => ({ kind: k, said, better: 'b', why_ar: '' })
  it('groups by kind and sees a mistake fading', () => {
    const old = [0, 1, 2].map(i => call(NOW - (10 + i) * DAY, 25, 120, undefined, 4, [fb('grammar', `he go ${i}`), fb('grammar', `she go ${i}`), fb('grammar', `it go ${i}`)]))
    const recent = [0, 1, 2].map(i => call(NOW - i * DAY, 25, 120, undefined, 4, i === 0 ? [fb('grammar', 'he go'), fb('calque', 'open the light')] : []))
    const map = mistakeMap([...old, ...recent])
    const g = map.find(x => x.kind === 'grammar')!
    expect(g.trend).toBe('better')
    expect(g.total).toBe(10)
    expect(map.find(x => x.kind === 'calque')!.examples[0].said).toBe('open the light')
  })
})

describe('the on-device corrector in the map and the level', () => {
  const fb = (kind: string, said: string) => ({ kind, said, better: said + '!', why_ar: '' })
  const acc = (mistakes: ReturnType<typeof fb>[], checked = 10) => ({ checked, clean: checked - mistakes.length, mistakes })

  it('adds the sentences Ava did not note, never the same sentence twice', () => {
    const c = { ...call(NOW, 25, 120, undefined, 4, [fb('grammar', 'he go to work')]), accuracy: acc([fb('grammar', 'He go to work.'), fb('word', 'I am boring')]) }
    expect(mistakesOf(c).map(m => m.said)).toEqual(['he go to work', 'I am boring'])
  })

  it('never calls you "worse" because newer calls were checked sentence by sentence', () => {
    const old = [0, 1, 2].map(i => call(NOW - (10 + i) * DAY, 25, 120, undefined, 4, [fb('grammar', `he go ${i}`)]))
    const recent = [0, 1, 2].map(i => ({ ...call(NOW - i * DAY, 25, 120), accuracy: acc([fb('grammar', `a ${i}`), fb('grammar', `b ${i}`), fb('grammar', `c ${i}`)]) }))
    expect(mistakeMap([...old, ...recent]).find(x => x.kind === 'grammar')!.trend).toBe('new')
  })

  it('the share of error-free sentences counts toward grammar', () => {
    const base = { now: NOW, reads: [], diagnostic: null, phrasesActive: 0 }
    const sloppy = mastery({ ...base, calls: [{ ...call(NOW, 25, 120), accuracy: { checked: 20, clean: 4 } }] })
    const clean = mastery({ ...base, calls: [{ ...call(NOW, 25, 120), accuracy: { checked: 20, clean: 18 } }] })
    expect(clean.grammar!.value).toBeGreaterThan(sloppy.grammar!.value)
    expect(clean.grammar!.sources).toContain('accuracy')
  })
})

describe('one level (ADR-006)', () => {
  const empty = { now: NOW, calls: [], reads: [], diagnostic: null, phrasesActive: 0 }
  it('the old level keeps the difficulty until real evidence exists, and is not "measured"', () => {
    const m = mastery({ ...empty, seed: { band: 'C1', at: NOW } })
    expect(overall(m)).toBe('C1')
    expect(measured(m)).toBe(false)
    expect(overall(mastery(empty))).toBeNull()
  })
  it('real results outweigh the seed', () => {
    const m = mastery({ ...empty, seed: { band: 'C1', at: NOW - 60 * DAY }, diagnostic: { at: NOW, skills: { pron: 2.5, fluency: 2.5, lexis: 2.5, grammar: 2.5 } } })
    expect(overall(m)).toBe('B1')
    expect(measured(m)).toBe(true)
  })
  it('a seed alone names no weakest skill (it is the same number on all four)', () => {
    expect(weakest(mastery({ ...empty, seed: { band: 'B2', at: NOW } }))).toBeNull()
  })
  it('run results reach the level through mastery: words between pauses → fluency, one point a day', () => {
    const runs = [{ at: NOW, mlr: 3, words: 90 }, { at: NOW - 1000, mlr: 3, words: 90 }, { at: NOW, mlr: 30, words: 10 }]
    const slow = mastery({ ...empty, seed: { band: 'B2', at: NOW - 30 * DAY }, runs })
    expect(slow.fluency!.sources).toEqual(['runs', 'seed'])
    expect(slow.fluency!.value).toBeLessThan(mastery({ ...empty, seed: { band: 'B2', at: NOW - 30 * DAY } }).fluency!.value)
    expect(weakest(slow)).toBe('fluency')
    expect(measured(slow)).toBe(true)
    expect(mastery({ ...empty, runs: [{ at: NOW, mlr: 9, words: 20 }] }).fluency).toBeNull() // too little speech
  })
  it('content level clamps the one level to the shelves', () => {
    expect(contentLevel(null)).toBe('B1')
    expect(contentLevel('A1')).toBe('A2')
    expect(contentLevel('B2')).toBe('B2')
    expect(contentLevel('C2')).toBe('C1')
  })
})

describe('lexis from the range of your own words (CEFR-J)', () => {
  const table = cefrTableOf(JSON.parse(readFileSync(new URL('../../content/cefr.json', import.meta.url), 'utf8')) as CefrFile)
  const rangeOf = lexRange(w => cefrLevelOf(w, table))
  const basic = 'it is good and very nice and the thing is big and good so i think it is good'
  const rich = 'honestly the proposal seems impressive although the deadline is tricky so we should negotiate a realistic budget'
  const base = { now: NOW, reads: [], diagnostic: null, phrasesActive: 0 }

  it('two error-free speakers differ by the words they choose', () => {
    const a = mastery({ ...base, calls: [call(NOW, 25, 120, basic)], rangeOf }).lexis!
    const b = mastery({ ...base, calls: [call(NOW, 25, 120, rich)], rangeOf }).lexis!
    expect(a.sources).toContain('range')
    expect(b.value).toBeGreaterThan(a.value + 1)
  })

  it('without the table, lexis still comes from mistakes only (as before)', () => {
    const m = mastery({ ...base, calls: [call(NOW, 25, 120, basic)] }).lexis!
    expect(m.sources).toEqual(['calls'])
  })
})
