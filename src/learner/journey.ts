// Pure helpers behind "My Map" (06 خريطتي, 08 §4): the four strands of the week, the week-by-week trail,
// the ball pile layout and the four skill rows. No DB, no React: everything here is testable in node.
//
// Nation's four strands (Nation 2007): meaning-focused input, meaning-focused output, language-focused learning,
// fluency development — roughly a quarter of the time each. The ring shows balance and growth, never a streak.
import { bandOf, type Band } from '../domain/learner/cefr'
import { fromReadAcc, type Mastery } from '../domain/learner/mastery'

export type Strand = 'input' | 'output' | 'focus' | 'fluency'
export const STRANDS: Strand[] = ['input', 'output', 'focus', 'fluency']

export type Activity = { at: number; strand: Strand; minutes: number }
export type StrandMinutes = Record<Strand, number>

const DAY = 86_400_000

/** Start of the learner's week: Saturday 00:00 local time (09 R2.x week.ts convention). */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  const back = (d.getDay() + 1) % 7 // Sat=6 → 0, Sun=0 → 1, … Fri=5 → 6
  d.setDate(d.getDate() - back)
  return d.getTime()
}

/** Minutes per strand for activities in [from, to). */
export function strandMinutes(acts: Activity[], from: number, to: number): StrandMinutes {
  const out: StrandMinutes = { input: 0, output: 0, focus: 0, fluency: 0 }
  for (const a of acts) if (a.at >= from && a.at < to && a.minutes > 0) out[a.strand] += a.minutes
  return out
}

export type Arc = { strand: Strand; start: number; length: number; fill: number; minutes: number }

/**
 * The ring: four equal quarters (equal time is the target), each filled by minutes ÷ target, capped at 1.
 * start/length/fill are fractions of the full circle (0–1); `gap` is left between quarters.
 */
export function ringArcs(min: StrandMinutes, target = 15, gap = 0.02): Arc[] {
  const q = 0.25
  return STRANDS.map((s, i) => {
    const length = q - gap
    const ratio = target > 0 ? Math.min(1, Math.max(0, min[s]) / target) : 0
    return { strand: s, start: i * q + gap / 2, length, fill: length * ratio, minutes: min[s] }
  })
}

/** Rough minutes from what the app already logs (no new table; 06 §5.2). Estimates, shown as such. */
export const MINUTES_PER = { readLine: 0.25, review: 0.15, run: 1.5 } as const

export function activitiesFrom(logs: {
  calls: { at: number; seconds: number }[]
  reads: { at: number }[]
  reviews: { at: number }[]
  runs: { date: number }[]
}): Activity[] {
  return [
    ...logs.calls.map(c => ({ at: c.at, strand: 'output' as const, minutes: Math.max(0, c.seconds) / 60 })),
    ...logs.reads.map(r => ({ at: r.at, strand: 'input' as const, minutes: MINUTES_PER.readLine })),
    ...logs.reviews.map(r => ({ at: r.at, strand: 'focus' as const, minutes: MINUTES_PER.review })),
    ...logs.runs.map(r => ({ at: r.date, strand: 'fluency' as const, minutes: MINUTES_PER.run })),
  ]
}

export type WeekNode = { start: number; minutes: number; phrases: number; current: boolean; ago: number }

/** The last `weeks` weeks, oldest first, the current one last. `phrases` = phrases you came to own/use that week. */
export function weekTrail(acts: Activity[], phraseTimes: number[], now: number, weeks = 6): WeekNode[] {
  const cur = weekStart(now)
  const out: WeekNode[] = []
  for (let ago = weeks - 1; ago >= 0; ago--) {
    // Step back by days, then re-snap: DST shifts can make a week 167 or 169 hours.
    const start = weekStart(cur - ago * 7 * DAY + DAY / 2)
    const end = ago === 0 ? Infinity : weekStart(start + 7 * DAY + DAY / 2)
    const m = strandMinutes(acts, start, end)
    out.push({
      start,
      minutes: Math.round(m.input + m.output + m.focus + m.fluency),
      phrases: phraseTimes.filter(t => t >= start && t < end).length,
      current: ago === 0,
      ago,
    })
  }
  return out
}

export type BallPos = { x: number; y: number }

/**
 * Centres of `n` balls of radius `r` piled on a floor `width` wide (y grows downwards from the floor at 0, so y ≤ 0).
 * Rows fill from the bottom; each row above sits in the dips of the one below; a partial row is centred.
 * A small deterministic wobble keeps it from looking like a grid.
 */
export function pileLayout(n: number, width: number, r: number): BallPos[] {
  const d = 2 * r
  const perRow0 = Math.max(1, Math.floor(width / d))
  const out: BallPos[] = []
  let row = 0
  while (out.length < n) {
    const cap = Math.max(1, perRow0 - row) // the pile narrows as it grows
    const take = Math.min(cap, n - out.length)
    const rowW = take * d
    const x0 = (width - rowW) / 2 + r
    const y = -(r + row * r * Math.sqrt(3))
    for (let i = 0; i < take; i++) {
      const k = out.length
      const wob = ((k * 37) % 7 - 3) * r * 0.04
      out.push({ x: x0 + i * d + wob, y })
    }
    row++
  }
  return out
}

/** A radius that keeps `n` balls inside a width × height box. */
export function pileRadius(n: number, width: number, height: number, max = 9, min = 2.2): number {
  let r = max
  while (r > min) {
    const p = pileLayout(n, width, r)
    const top = p.length ? Math.min(...p.map(b => b.y)) - r : 0
    if (-top <= height) return r
    r -= 0.2
  }
  return min
}

export type SkillId = 'listen' | 'speak' | 'pronounce' | 'vocab'
export type SkillRow = { id: SkillId; value: number | null; band: Band | null; delta: number | null; low: boolean }

const delta = (now?: number | null, before?: number | null) =>
  now == null || before == null ? null : Math.round((now - before) * 10) / 10

/**
 * The four skills learners recognise (listening, speaking, pronunciation, vocabulary) from the mastery model.
 * Listening has no dedicated evidence yet: read-along accuracy stands in, marked low-confidence.
 * `prev` (an older mastery) gives a growth delta; only growth ≥ 0.1 is shown, a drop is shown as nothing (05: no guilt).
 * `base` is today's mastery built from the SAME kind of evidence as `prev` (defaults to `m`): comparing a full
 * profile against a calls-only past would show growth that is only "more evidence", not learning.
 */
export function skillRows(m: Mastery, readScore: number | null, prev?: Mastery | null, base?: Mastery | null): SkillRow[] {
  const b = base ?? m
  const listenV = readScore === null ? null : fromReadAcc(readScore)
  const pick: [SkillId, number | null, boolean, number | null][] = [
    ['listen', listenV, true, null],
    ['speak', m.fluency?.value ?? null, m.fluency?.confidence === 'low', delta(b.fluency?.value, prev?.fluency?.value)],
    ['pronounce', m.pron?.value ?? null, m.pron?.confidence === 'low', delta(b.pron?.value, prev?.pron?.value)],
    ['vocab', m.lexis?.value ?? null, m.lexis?.confidence === 'low', delta(b.lexis?.value, prev?.lexis?.value)],
  ]
  return pick.map(([id, v, low, grow]) => {
    return { id, value: v, band: v === null ? null : bandOf(v), delta: grow !== null && grow >= 0.1 ? grow : null, low }
  })
}

/** Stable small hash → palette index (same phrase, same colour, every visit). */
export const toneIndex = (key: string | number, n: number) => {
  const s = String(key)
  let h = 7
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h) % n
}
