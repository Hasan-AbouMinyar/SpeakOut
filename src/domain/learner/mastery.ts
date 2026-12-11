// What the app knows about your English, skill by skill, from your OWN history (no guessing):
//   pron     ← reading aloud (sound-level scores) + the diagnostic
//   fluency  ← live calls: speed, fillers, restarts, turn length + runs (words between pauses) + the diagnostic
//   lexis    ← word/collocation/literal-translation corrections per 100 words, phrases you now use + diagnostic,
//              and the RANGE of your own words in calls (which CEFR levels they come from: lexis.ts)
//   grammar  ← grammar corrections per 100 words in calls + the diagnostic + the share of your sentences with no
//              mistake (the on-device corrector: accuracy.ts),
//              and the RANGE of structures you produce (CEFR-J Grammar Profile: grammarRange.ts)
// Every source is evidence with a weight; recent evidence counts more. Each skill ends as a CEFR band.
import { delivery, type Turn } from '../delivery/metrics'
import { BANDS, bandOf, fuse, interp, valueOf, type Band, type Evidence, accuracyLevel } from './cefr'

export type Skill = 'pron' | 'fluency' | 'lexis' | 'grammar'
export const SKILLS: Skill[] = ['pron', 'fluency', 'lexis', 'grammar']

export type RunInput = { at: number; mlr: number; words: number }
/** `kind` 'retell': a monologue with no corrections — fluency evidence only (no errors ≠ zero errors). */
export type CallInput = { at: number; kind?: string; turns: Turn[]; feedback: { kind: string }[]; targetsUsed: string[]; voicedMs?: number; accuracy?: { checked: number; clean: number } }
export type DiagnosticInput = { at: number; skills: Partial<Record<Skill, number>> } // scale values 0–6
export type MasteryInput = {
  now: number
  calls: CallInput[]
  reads: { at: number; acc: number }[] // share of words read right (with the sound judge when on)
  diagnostic: DiagnosticInput | null
  phrasesActive: number // phrases you own (used yourself, unprompted)
  runs?: RunInput[] // speaking runs: words between pauses (ADR-006: run results reach the level only through here)
  seed?: { band: Band; at: number } | null // the old fixed level, kept as light first evidence (ADR-006)
  /** Your lines → lexical-range value on the scale, or null (lexis.ts rangeOf with the CEFR-J table). With it, the
   *  words you choose in calls count toward lexis, not only your mistakes. Passed in so this file stays light. */
  rangeOf?: (lines: string[]) => number | null
  /** Your lines → grammar-range value (grammarRange.ts), or null. Produced structures only: absence is not evidence. */
  grammarOf?: (lines: string[]) => number | null
}
export type SkillState = { value: number; band: Band; confidence: 'low' | 'mid' | 'high'; sources: string[] } | null
export type Mastery = Record<Skill, SkillState>

const DAY = 86_400_000
/** Recent evidence weighs more: half the weight after 30 days. */
const recency = (at: number, now: number) => Math.pow(0.5, Math.max(0, now - at) / (30 * DAY))

const LEXIS_KINDS = new Set(['word', 'collocation', 'calque', 'phrasing'])

/** Fluency of one call on the scale: speed + fillers + restarts + how long your turns are. */
export function fluencyOfCall(turns: Turn[], voicedMs?: number): number | null {
  const d = delivery(turns)
  if (d.words < 40) return null // too little speech to judge
  // With the measured voice time (live calls) the rate excludes long pauses, so its scale is higher.
  const wpm = voicedMs && voicedMs > 4000 ? d.words / (voicedMs / 60_000) : d.wpm
  let v = wpm === null ? 2.5 : voicedMs ? interp(wpm, [[80, 1], [110, 2], [135, 3], [160, 4], [190, 5.2]]) : interp(wpm, [[50, 1], [75, 2], [100, 3], [125, 4], [150, 5.2]])
  v -= interp(d.fillerRate, [[3, 0], [8, 0.5], [15, 1.2]])
  v -= interp((d.restarts / Math.max(d.words, 1)) * 100, [[1, 0], [4, 0.5]])
  v += interp(d.avgTurnWords, [[5, -0.8], [12, 0], [25, 0.4]])
  return Math.max(0, v)
}

/** Corrections per 100 of your words → scale (fewer mistakes = higher). */
export const fromErrorRate = (per100: number) => interp(per100, [[0.5, 5.2], [1.5, 4.2], [3, 3.2], [5, 2.2], [8, 1.2]])

/** Mean length of run (words between pauses) → fluency scale. Lower-level speakers pause every 3–4 words,
 *  advanced ones run 8–10+ (Towell et al. 1996; Kormos & Dénes 2004). A monologue, so it counts lightly. */
export const fromMlr = (mlr: number) => interp(mlr, [[3, 1], [4.5, 2], [6, 3], [8, 4], [11, 5.2]])

/** Read-aloud accuracy → pronunciation scale (an estimate: reading isn't free speech). */
export const fromReadAcc = (acc: number) => interp(acc, [[0.5, 1], [0.65, 2], [0.78, 3], [0.88, 4], [0.95, 5.2]])

export function mastery(i: MasteryInput): Mastery {
  const ev: Record<Skill, Evidence[]> = { pron: [], fluency: [], lexis: [], grammar: [] }
  if (i.diagnostic) {
    const w = 3 * recency(i.diagnostic.at, i.now)
    for (const s of SKILLS) { const v = i.diagnostic.skills[s]; if (v !== undefined) ev[s].push({ value: v, weight: w, source: 'diagnostic' }) }
  }
  for (const c of i.calls) {
    if (c.kind === 'typed') continue // held by typing only: no voice, no timing
    const r = recency(c.at, i.now)
    const spoken = c.turns.some(t => t.typed) ? c.turns.filter(t => !t.typed) : c.turns
    const words = delivery(spoken).words
    const f = fluencyOfCall(spoken, c.voicedMs)
    if (f !== null) ev.fluency.push({ value: f, weight: r, source: 'calls' })
    // Range: no word mistakes with only A1 words is still A2 vocabulary. Retells count too (your own words).
    const mine = spoken.filter(t => t.who === 'you').map(t => t.text)
    const range = i.rangeOf?.(mine) ?? null
    if (range !== null) ev.lexis.push({ value: range, weight: r, source: 'range' })
    const gram = i.grammarOf?.(mine) ?? null
    if (gram !== null) ev.grammar.push({ value: gram, weight: r * 0.7, source: 'structures' })
    // Accuracy: every sentence checked by the on-device corrector (error-free share), not only what Ava noted.
    const acc = c.accuracy ? accuracyLevel(c.accuracy.checked, c.accuracy.clean) : null
    if (acc !== null) ev.grammar.push({ value: acc, weight: r, source: 'accuracy' })
    if (words >= 40 && c.kind !== 'retell') {
      const per100 = (k: (x: string) => boolean) => (c.feedback.filter(x => k(x.kind)).length / words) * 100
      ev.grammar.push({ value: fromErrorRate(per100(k => k === 'grammar')), weight: r, source: 'calls' })
      ev.lexis.push({ value: fromErrorRate(per100(k => LEXIS_KINDS.has(k))), weight: r * 0.8, source: 'calls' })
    }
  }
  // Reading: one evidence point per day, from that day's average (many lines ≠ many independent tests).
  const byDay = new Map<number, number[]>()
  for (const r of i.reads) { const d = Math.floor(r.at / DAY); byDay.set(d, [...(byDay.get(d) ?? []), r.acc]) }
  for (const [d, accs] of byDay) ev.pron.push({ value: fromReadAcc(accs.reduce((a, b) => a + b, 0) / accs.length), weight: 0.5 * recency(d * DAY, i.now), source: 'reading' })
  // Runs: one evidence point per day, from that day's runs with enough speech to judge.
  const runDays = new Map<number, number[]>()
  for (const r of i.runs ?? []) if (r.words >= 40 && r.mlr > 0) { const d = Math.floor(r.at / DAY); runDays.set(d, [...(runDays.get(d) ?? []), r.mlr]) }
  for (const [d, xs] of runDays) ev.fluency.push({ value: fromMlr(xs.reduce((a, b) => a + b, 0) / xs.length), weight: 0.4 * recency(d * DAY, i.now), source: 'runs' })
  // The old level (one-time conversion): weight 1, fading like any evidence, so real results take over quickly.
  if (i.seed && BANDS.includes(i.seed.band)) for (const s of SKILLS) ev[s].push({ value: valueOf(i.seed.band), weight: recency(i.seed.at, i.now), source: 'seed' })
  // Using phrases yourself in speech is direct evidence of active vocabulary.
  if (i.phrasesActive > 0) ev.lexis.push({ value: interp(i.phrasesActive, [[1, 2.5], [10, 3.5], [40, 4.5]]), weight: 0.5, source: 'phrases' })

  const out = {} as Mastery
  for (const s of SKILLS) {
    const f = fuse(ev[s])
    out[s] = f && {
      value: f.value, band: bandOf(f.value),
      confidence: f.weight >= 4 ? 'high' : f.weight >= 1.5 ? 'mid' : 'low',
      sources: [...new Set(ev[s].map(e => e.source))],
    }
  }
  return out
}

const seedOnly = (s: SkillState) => !!s && s.sources.length > 0 && s.sources.every(x => x === 'seed')

/** The skill that holds you back most (lowest). Only measured skills: the old level carried over says nothing about
 *  which skill is weak (it is the same number on all four). */
export function weakest(m: Mastery): Skill | null {
  const known = SKILLS.filter(s => m[s] && !seedOnly(m[s]))
  if (!known.length) return null
  return known.sort((a, b) => m[a]!.value - m[b]!.value)[0]
}

/** Something real is known (not only the old level carried over). */
export const measured = (m: Mastery) => SKILLS.some(s => m[s]?.sources.some(x => x !== 'seed'))

/** The story-shelf / content level from the one level: A1 reads A2, C2 reads C1; unknown → B1. */
export type ContentLevel = 'A2' | 'B1' | 'B2' | 'C1'
export function contentLevel(band: Band | null): ContentLevel {
  if (!band) return 'B1'
  return band === 'A1' ? 'A2' : band === 'C2' ? 'C1' : band
}

/** Overall level = the average of known skills, but never more than one band above the weakest. */
export function overall(m: Mastery): Band | null {
  const v = SKILLS.map(s => m[s]?.value).filter((x): x is number => x !== undefined)
  if (!v.length) return null
  return bandOf(Math.min(v.reduce((a, b) => a + b, 0) / v.length, Math.min(...v) + 1))
}
