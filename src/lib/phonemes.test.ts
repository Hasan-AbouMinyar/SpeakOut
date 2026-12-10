import { describe, expect, it } from 'vitest'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { expectedSounds, explainIssue, lineOutcome, normalizeHeard, RUN_GATE, scoreWords, SOUND_PASS, tier, TIER_CLOSE, TIER_OK } from './phonemes'

// Real outputs of the wav2vec2-espeak model on recorded test sentences.
const words = ['people', 'walked', 'to', 'the', 'park']
const exp = words.map(w => expectedSounds(w, dictionary))
const run = (heard: string) => scoreWords(words, exp, heard.split(' '))

describe('expectedSounds (CMUdict → IPA)', () => {
  it('maps ARPAbet with stress to IPA units', () => {
    expect(expectedSounds('people', dictionary)).toEqual(['p', 'i', 'p', 'ə', 'l'])
    expect(expectedSounds('park', dictionary)).toEqual(['p', 'ɑ', 'r', 'k'])
  })
  it('returns null for unknown words', () => expect(expectedSounds('zzxq', dictionary)).toBeNull())
})

describe('normalizeHeard', () => {
  it('drops length marks, splits r-coloured vowels and multi-sound tokens', () => {
    expect(normalizeHeard(['iː', 'əl', 'ɑːɹ'])).toEqual(['i', 'ə', 'l', 'ɑ', 'r'])
  })
  it('keeps diphthongs and affricates whole', () => expect(normalizeHeard(['eɪ', 'tʃ'])).toEqual(['eɪ', 'tʃ']))
})

describe('scoreWords', () => {
  it('a clean native recording passes every word', () => {
    for (const r of run('iː p əl w ɑː k t t ə ð ə p ɑːɹ k')) expect(r.score!).toBeGreaterThanOrEqual(SOUND_PASS)
  })
  it('"beeble" for people fails with a p→b issue', () => {
    const [people] = run('iː b əl l ə n w ɑː k t ə ð ə p ɑːɹ k')
    expect(people.score!).toBeLessThan(SOUND_PASS)
    expect(people.issues).toContainEqual({ expected: 'p', heard: 'b' })
  })
  it('Arabic-speaker pattern: b for p and an extra vowel are caught', () => {
    const r = run('b iː b əl w ɑː k ɪ d t uː ð ə b ɑːɹ k')
    expect(r[4].score!).toBeLessThan(SOUND_PASS) // bark
    expect(r[1].issues.some(x => x.expected === '' && x.heard === 'ɪ')).toBe(true) // walk-i-d
  })
  it('weak forms of small words are accepted (to → tə)', () => expect(run('p iː p əl w ɑː k t t ə ð ə p ɑːɹ k')[2].score!).toBeGreaterThan(0.9))
})

describe('explainIssue', () => {
  it('gives the Arabic-speaker tip for p→b', () => expect(explainIssue({ expected: 'p', heard: 'b' })).toMatch(/p/))
  it('distinguishes an extra vowel from an extra consonant', () => {
    expect(explainIssue({ expected: '', heard: 'ɪ' })).toMatch(/حرف متحرك/)
    expect(explainIssue({ expected: '', heard: 'n' })).not.toMatch(/حرف متحرك/)
  })
})

describe('tier (the one source of result thresholds, ADR-008)', () => {
  it('ok ≥ 0.9, close 0.7–0.9, miss < 0.7', () => {
    expect([1, 0.9, 0.89, 0.7, 0.69, 0.5, 0].map(tier)).toEqual(['ok', 'ok', 'close', 'close', 'miss', 'miss', 'miss'])
  })
  it('the run gate stays at 0.8 (only colour and sound follow tier)', () => {
    expect(RUN_GATE).toBe(0.8)
    expect(TIER_OK).toBeGreaterThan(RUN_GATE)
    expect(TIER_CLOSE).toBeLessThan(RUN_GATE)
  })
})

describe('lineOutcome (run read-aloud: gate 0.8, colour by tier)', () => {
  it('0.89 at the end of the line passes as close; clean passes as ok at once', () => {
    expect(lineOutcome(0.89, true)).toBe('close')
    expect(lineOutcome(0.95, false)).toBe('ok')
  })
  it('keeps reading below the gate, or before the end when not yet clean', () => {
    expect(lineOutcome(0.79, true)).toBeNull()
    expect(lineOutcome(0.85, false)).toBeNull()
    expect(lineOutcome(0.5, true)).toBeNull()
  })
})
