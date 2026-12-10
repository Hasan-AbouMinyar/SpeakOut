// Retell ×3 (4/3/2, Nation 1989; De Jong & Perfetti 2011): the same story or opinion three times, each round shorter,
// no correction between rounds (05 §5.4, 06 §4 cluster 2). Pure rules here; the screen is Retell.tsx.
//   times: 60/45/30 s below B2, 90/60/45 s from B2; 20 s of quiet planning before round 1 only;
//   per round: words, words/minute and mean length of run (words between pauses);
//   the result is saved as a db.calls row of kind 'retell' (turns = the three rounds) so it feeds fluency.
import { BANDS, type Band } from '../domain/learner/cefr'
import type { Turn } from '../domain/delivery/metrics'
import type { Word } from '../ports/judge'
import { FILLERS, toWords } from '../lib/text'

export const PLAN_SECONDS = 20
export const ROUNDS = 3

/** Round lengths in seconds for the learner's band (null = not measured yet → the lower set). */
export function retellTimes(band: Band | null | undefined): readonly [number, number, number] {
  return band && BANDS.indexOf(band) >= BANDS.indexOf('B2') ? [90, 60, 45] : [60, 45, 30]
}

/** "خلصت" opens after a third of the round: a fair try, but the round can end early. */
export const minSecondsOf = (seconds: number) => Math.round(seconds / 3)

/** A pause this long (seconds) between two judged words ends a run. */
const PAUSE = 0.4

/**
 * Mean length of run: words between pauses or fillers. With word times from the judge; without them, from the live
 * ears' pause-split segments; with neither, the whole text is one run (an upper bound, marked by `timed: false`).
 */
export function meanRun(words: readonly Word[], segments: readonly string[], text = ''): number {
  const runs: number[] = []
  const filler = (w: string) => FILLERS.has(toWords(w)[0] ?? '')
  if (words.length) {
    let run = 0
    let prevEnd = words[0].s
    for (const w of words) {
      const f = filler(w.w)
      if (w.s - prevEnd >= PAUSE || f) { if (run) runs.push(run); run = 0 }
      if (!f) run++
      prevEnd = w.e
    }
    if (run) runs.push(run)
  } else {
    for (const seg of segments.length ? segments : [text]) {
      let run = 0
      for (const w of toWords(seg)) { if (FILLERS.has(w)) { if (run) runs.push(run); run = 0 } else run++ }
      if (run) runs.push(run)
    }
  }
  if (!runs.length) return 0
  return Math.round((runs.reduce((a, b) => a + b, 0) / runs.length) * 10) / 10
}

export type RoundInput = { text: string; words: readonly Word[]; segments: readonly string[]; seconds: number }
export type RoundStat = { seconds: number; words: number; wpm: number; mlr: number }

const round1 = (x: number) => Math.round(x * 10) / 10

/** One round's numbers. Fillers are not words; under 3 s of speech gives no speed. */
export function roundStat(r: RoundInput): RoundStat {
  const n = toWords(r.text).filter(w => !FILLERS.has(w)).length
  const secs = Math.max(0, r.seconds)
  return { seconds: round1(secs), words: n, wpm: secs >= 3 && n ? Math.round(n / (secs / 60)) : 0, mlr: n ? meanRun(r.words, r.segments, r.text) : 0 }
}

/**
 * The fluency pair of the whole retell: the LAST round with speech (the one 4/3/2 trains for), else the best earlier one.
 * `gain` = words/minute of that round over round 1 (null when round 1 had no speech).
 */
export function retellSummary(rounds: readonly RoundStat[]): { wpm: number; mlr: number; words: number; gain: number | null } {
  const spoken = rounds.filter(r => r.wpm > 0)
  const last = spoken.at(-1)
  const words = rounds.reduce((s, r) => s + r.words, 0)
  if (!last) return { wpm: 0, mlr: 0, words, gain: null }
  const first = rounds[0]?.wpm ? rounds[0] : null
  return { wpm: last.wpm, mlr: last.mlr, words, gain: first && last !== first ? last.wpm - first.wpm : null }
}

/** The rounds as call turns (ms, back to back) so `delivery()` and `mastery()` read them like any call. */
export function retellTurns(rounds: readonly { text: string; seconds: number }[]): Turn[] {
  let t = 0
  const out: Turn[] = []
  for (const r of rounds) {
    const ms = Math.round(Math.max(0, r.seconds) * 1000)
    if (r.text.trim()) out.push({ who: 'you', text: r.text.trim(), start: t, end: t + ms })
    t += ms
  }
  return out
}

/** What a retell row keeps in `db.calls.review` (MyMap's fluency sparkline reads wpm/mlr from here). */
export type RetellReview = { kind: 'retell'; topic: string; rounds: RoundStat[]; wpm: number; mlr: number }

export const isRetellReview = (v: unknown): v is RetellReview =>
  !!v && typeof v === 'object' && (v as RetellReview).kind === 'retell' && Number.isFinite((v as RetellReview).wpm)

/** Earlier retells (any order in) → their fluency pairs, oldest first, the last `n` with speech. */
export function pastFluency(rows: readonly { at: number; review?: unknown }[], n = 4): { wpm: number[]; mlr: number[] } {
  const ok = rows.filter(r => isRetellReview(r.review) && (r.review as RetellReview).wpm > 0).sort((a, b) => a.at - b.at).slice(-n)
  return { wpm: ok.map(r => (r.review as RetellReview).wpm), mlr: ok.map(r => (r.review as RetellReview).mlr) }
}

/** Open prompts: a story or an opinion the learner can tell three times. English, short, about their own life. */
export const RETELL_TOPICS: readonly string[] = [
  'Tell me about a day you will never forget.',
  'Describe the place where you grew up.',
  'What is the best meal you ever had? Tell the story.',
  'Talk about someone who changed the way you think.',
  'Describe your perfect weekend.',
  'Tell me about a trip you took, or want to take.',
  'What is a skill you are proud of? How did you learn it?',
  'Talk about a problem you solved at work or at school.',
  'Is it better to live in a big city or a small town? Why?',
  'Tell me about a film or a series you love.',
  'What would you change about your city?',
  'Describe a normal day in your life right now.',
]

/**
 * A caller's topic as something to tell: a bare theme ("food", "my city") becomes "Tell me about food.";
 * a full prompt (ends in . ? !, or longer than 4 words) stays as it is.
 */
export function asPrompt(topic: string): string {
  const t = topic.trim().replace(/\s+/g, ' ')
  if (!t || /[.?!]$/.test(t) || t.split(' ').length > 4 || !/^[\x20-\x7E]+$/.test(t)) return t
  return `Tell me about ${t}.`
}

/** Three prompts for today: the learner's own interest first (when written in English), then a daily rotation. */
export function topicsFor(dayIndex: number, interests = ''): string[] {
  const first = interests.split(/[,،\n]/).map(s => s.trim()).filter(s => /^[A-Za-z][\x20-\x7E]{1,40}$/.test(s))[0] // English interests only: the prompt is English
  const out: string[] = first ? [`Tell me about ${first}: why do you like it?`] : []
  const start = ((dayIndex % RETELL_TOPICS.length) + RETELL_TOPICS.length) % RETELL_TOPICS.length
  for (let i = 0; out.length < 3; i++) out.push(RETELL_TOPICS[(start + i * 5) % RETELL_TOPICS.length])
  return out
}
