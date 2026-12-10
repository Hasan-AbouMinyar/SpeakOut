// The weekly rhythm (05 §C): the week starts Saturday 00:00 local time (Friday is the weekend in Libya),
// the first session of the week asks for its theme, the 4th session day is Retell day (or a weekday you pick),
// and after 4 session days the plan offers open conversation only (consolidation, no new items).
// Pure: callers pass the timestamps of past sessions; nothing here reads the database or the clock.
import { BANDS, type Band } from '../learner/cefr'

const DAY = 86_400_000
/** Date.getDay() of Saturday. */
export const WEEK_STARTS_ON = 6
/** Session days that make a full week; the 4th is Retell day, after it the plan consolidates. */
export const WEEK_GOAL = 4
/** Missed days in a row after which the next session is a calm comeback (05 §B: stations 1 → 3 → 4, no backlog). */
export const AWAY_DAYS = 3

export type WeekRange = { start: number; end: number } // [start, end): local Saturday 00:00 → next Saturday 00:00

/** Local midnight of the day containing t. */
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }

/** The week containing t. Built from calendar dates, so a DST change never shifts the boundary. */
export function weekOf(t: number): WeekRange {
  const d = new Date(dayStart(t))
  d.setDate(d.getDate() - ((d.getDay() - WEEK_STARTS_ON + 7) % 7))
  const start = d.getTime()
  d.setDate(d.getDate() + 7)
  return { start, end: d.getTime() }
}

/** Distinct local days (as midnights) with at least one session inside [from, to), oldest first. */
function daysWithin(sessions: readonly number[], from: number, to: number): number[] {
  return [...new Set(sessions.filter(t => t >= from && t < to).map(dayStart))].sort((a, b) => a - b)
}

export type WeekDay = {
  week: WeekRange
  /** Session days this week before today. */
  before: number
  /** Session days this week including today (today counts once a session happened today). */
  days: number
  /** Which session day of the week today is, if you hold a session today (1-based). */
  ordinal: number
  /** No session yet this week: this session asks for the week's theme. */
  firstOfWeek: boolean
  /** Today is Retell day: the weekday you chose, else the 4th session day of the week. */
  retell: boolean
  /** WEEK_GOAL session days already done before today: offer open conversation only. */
  consolidate: boolean
  /** Calendar days with no session between the last one and today (yesterday's session → 0; null: never had one). */
  away: number | null
  /** AWAY_DAYS or more days missed in a row: calm comeback. */
  comeback: boolean
}

/**
 * Where today sits in the week. `sessions`: timestamps of past sessions (any order, any range).
 * `retellWeekday`: a Date.getDay() the learner picked in settings, or null for "the 4th session day".
 */
export function weekDay(sessions: readonly number[], now: number, retellWeekday: number | null = null): WeekDay {
  const week = weekOf(now)
  const today = dayStart(now)
  const before = daysWithin(sessions, week.start, today).length
  const doneToday = sessions.some(t => t >= today && t <= now)
  const ordinal = before + 1
  const last = sessions.reduce((m, t) => (t < today && t > m ? t : m), -Infinity)
  // Calendar days, not 24 h blocks: rounding absorbs a DST hour.
  const away = Number.isFinite(last) ? Math.round((today - dayStart(last)) / DAY) - 1 : null
  return {
    week,
    before,
    days: before + (doneToday ? 1 : 0),
    ordinal,
    firstOfWeek: before === 0 && !doneToday,
    retell: retellWeekday === null ? ordinal === WEEK_GOAL : new Date(now).getDay() === retellWeekday,
    consolidate: before >= WEEK_GOAL,
    away,
    comeback: away !== null && away >= AWAY_DAYS,
  }
}

// ---------- R4.9: the shape of today's session from the week, and fading by level and counters (05 §C) ----------

/** What kind of day today is in the weekly rhythm. One answer, in priority order (comeback beats everything). */
export type DayKind = 'comeback' | 'consolidate' | 'retell' | 'theme' | 'normal'

export function dayKind(d: WeekDay): DayKind {
  if (d.comeback) return 'comeback'
  if (d.consolidate) return 'consolidate'
  if (d.retell) return 'retell'
  if (d.firstOfWeek) return 'theme'
  return 'normal'
}

const rank = (b: Band | null | undefined) => (b ? BANDS.indexOf(b) : -1)
const fromB2 = (b: Band | null | undefined) => rank(b) >= BANDS.indexOf('B2')

/** Worked examples fade after this many successes in one mode (Kalyuga's expertise reversal, 05 §A.19). */
export const WORKED_FADE_AFTER = 3

/** Show Noor's model turn before a Talk mode? Only while that mode has fewer than 3 successes. */
export const showWorkedExample = (successes: Readonly<Record<string, number>>, mode: string) => (successes[mode] ?? 0) < WORKED_FADE_AFTER

/** The Arabic meaning: shown up to B1, from B2 behind the «المعنى» chip. Unknown level → shown. */
export const translation = (band: Band | null | undefined): 'shown' | 'chip' => (fromB2(band) ? 'chip' : 'shown')

/** Task type by level (Ellis; Robinson's Cognition Hypothesis): narrate and describe, then opinion and negotiation from B2. */
export const taskStyle = (band: Band | null | undefined): 'narrate' | 'opinion' => (fromB2(band) ? 'opinion' : 'narrate')

/** FSRS retention from which review may interleave the active phrases (05 §A.3); below it, blocked by source. */
export const INTERLEAVE_RETENTION = 0.85
export const interleaveOn = (retention: number | null | undefined) => retention != null && retention >= INTERLEAVE_RETENTION

/** Retell 4/3/2 rounds in seconds: 60/45/30 under B2, 90/60/45 from B2; 20 s planning first (06 §5.4). */
export const retellRounds = (band: Band | null | undefined): readonly [number, number, number] => (fromB2(band) ? [90, 60, 45] : [60, 45, 30])
export const RETELL_PLAN_SECONDS = 20

/** Retell day compares speed and run length with the previous Retell: up (clear gain), or level — never "down". */
export function retellCompare(now: { wpm: number; mlr: number }, prev: { wpm: number; mlr: number } | null) {
  if (!prev) return null
  const up = (a: number, b: number) => (b > 0 && a > b * 1.03 ? 'up' : 'flat') as 'up' | 'flat'
  return { wpm: up(now.wpm, prev.wpm), mlr: up(now.mlr, prev.mlr) }
}
