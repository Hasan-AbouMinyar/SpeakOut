// The session thread (06 §5.9, STRUCTURE-2): one small bundle that every station of today's session reads —
// the 2–3 phrases to try, the theme, what Nour remembers, your one level, and what "success" means today.
// Pure: the choice is made here and unit-tested; lib/thread.ts only reads the database and calls it.
import { BANDS, type Band } from '../learner/cefr'
import { contentWords } from '../learner/stopwords'

/** The four stations of the daily session, plus the two optional ones (05 §B). Also the ids in State.doneToday. */
export type Station = 'recall' | 'input' | 'talk' | 'keep' | 'drill' | 'calibrate'
export const STATIONS: readonly Station[] = ['recall', 'input', 'talk', 'keep', 'drill', 'calibrate']

export type Target = { id?: number; text: string; ar: string; hint?: string; kind?: 'chunk' | 'word'; context?: string; status: 'passive' | 'active' | 'owned'; due: number }
export type ThreadFact = { text: string; category: string }

export type SessionThread = {
  targets: Target[] // ≤3, offered — never demanded
  theme: string | null
  facts: ThreadFact[] // ≤8, newest first
  followUp: ThreadFact | null // one event to ask about
  band: Band | null // overall(mastery): the one level
  success: { uses: number; ar: string } // today's goal, said in ResultFrame's first line
}

export const TARGETS_MAX = 3
const rank = (b: Band | null) => (b ? BANDS.indexOf(b) : -1)

/** 2 targets until B1 (or before we know your level), then 3 (05 §A.2: 2–3 due phrases pushed into speech). */
export const targetCount = (band: Band | null) => (rank(band) >= BANDS.indexOf('B1') ? TARGETS_MAX : 2)

/** Longest chunk that fits the level comfortably (in words). Longer ones still come, after the ones that fit. */
export const maxWords = (band: Band | null) => (rank(band) <= BANDS.indexOf('A2') ? 4 : rank(band) === BANDS.indexOf('B1') ? 6 : 8)

/** Content words of 3+ letters, a plain plural folded ("goals" meets "goal"). */
const tokens = (s: string) => new Set(contentWords(s.toLowerCase().split(/[^a-z']+/)).filter(w => w.length >= 3).map(w => (w.length > 3 ? w.replace(/s$/, '') : w)))

/** Does this phrase (or the sentence it came from) touch the theme? */
export function onTheme(t: Pick<Target, 'text' | 'context'>, theme: string | null) {
  if (!theme) return false
  const th = tokens(theme)
  if (!th.size) return false
  for (const w of tokens(`${t.text} ${t.context ?? ''}`)) if (th.has(w)) return true
  return false
}

/**
 * pickTargets' pure core. Only due phrases. Phrases on their way (passive/active) first: on the theme, fitting the
 * level, chunks before single words, most overdue first. One owned phrase that is due takes the last slot when
 * there are 3 — a small challenge, so what you own stays yours (spaced retrieval).
 */
export function rankTargets<T extends Target>(rows: T[], band: Band | null, theme: string | null, now: number, n = targetCount(band)): T[] {
  const due = rows.filter(r => r.due <= now)
  const limit = maxWords(band)
  const score = (r: T) => [onTheme(r, theme) ? 0 : 1, r.text.split(' ').length <= limit ? 0 : 1, (r.kind ?? 'chunk') === 'chunk' ? 0 : 1, r.due]
  const cmp = (a: T, b: T) => {
    const x = score(a), y = score(b)
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]
    return 0
  }
  const growing = due.filter(r => r.status !== 'owned').sort(cmp)
  const owned = due.filter(r => r.status === 'owned').sort(cmp)
  const slots = owned.length && n >= TARGETS_MAX ? n - 1 : n
  const picks = growing.slice(0, slots)
  return [...picks, ...owned].slice(0, n)
}

/** This week's theme, else your first interest. */
export function themeOf(theme: string | null | undefined, interests: string): string | null {
  const t = theme?.trim()
  if (t) return t
  return interests.split(/[,،\n]/).map(s => s.trim()).find(Boolean) ?? null
}

/** Today's success, in one line: use one of your phrases — or just talk, when there is none yet. */
export const successFor = (targets: Target[]): SessionThread['success'] =>
  targets.length
    ? { uses: 1, ar: 'استعمل عبارة وحدة من عباراتك وانت تحكي' }
    : { uses: 0, ar: 'احكي على راحتك، ونور تسمعك' }
