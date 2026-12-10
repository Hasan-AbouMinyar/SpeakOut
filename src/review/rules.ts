// The review session's rules, pure (no storage, no React): what comes up, in what order, how an answer is
// checked, which hint comes next, and when a missed item comes back. Recall.tsx only draws them.
// Sources: 05-learning-science §2–§4 (spacing, C-4 blocking, conditional interleaving), ADR-007 (recall review).
import { isSlip } from '../domain/learner/slip'
import { INTERLEAVE_RETENTION, interleaveOn } from '../domain/session/week'
import { judge, type Outcome } from '../lib/feedback'
import { recallGrade, type Grade } from '../lib/memory'
import type { Tier } from '../lib/phonemes'
import { coverage, phraseUsed, toWords } from '../lib/text'
import type { InputMode, PromptKind, ReviewItem, ReviewKind } from './sources.types'

/** At most this many items a day, whatever is due (06 §5.6: min(due, 12)). */
export const REVIEW_CAP = 12

// ---------- What comes up ----------

/**
 * Share a cap fairly between sources (water-filling): every source gets an equal slice, and what a small source
 * can't use goes to the others. Order of `counts` = priority for the odd leftover unit.
 */
export function allocate(counts: readonly number[], cap = REVIEW_CAP): number[] {
  const out = counts.map(() => 0)
  let left = Math.max(0, Math.min(cap, counts.reduce((a, b) => a + Math.max(0, b), 0)))
  while (left > 0) {
    const open = counts.map((c, i) => (out[i] < c ? i : -1)).filter(i => i >= 0)
    const share = Math.max(1, Math.floor(left / open.length))
    for (const i of open) {
      if (!left) break
      const take = Math.min(share, counts[i] - out[i], left)
      out[i] += take
      left -= take
    }
  }
  return out
}

/** Stable grouping by `group`, groups in order of first appearance. */
function blocked(items: readonly ReviewItem[]): ReviewItem[] {
  const by = new Map<string, ReviewItem[]>()
  for (const it of items) by.set(it.group, [...(by.get(it.group) ?? []), it])
  return [...by.values()].flat()
}

/** Round-robin across groups: no two neighbours from the same group while another group still has items. */
function interleaved(items: readonly ReviewItem[]): ReviewItem[] {
  const lanes = [...blocked(items).reduce((m, it) => m.set(it.group, [...(m.get(it.group) ?? []), it]), new Map<string, ReviewItem[]>()).values()]
  const out: ReviewItem[] = []
  for (let r = 0; out.length < items.length; r++) for (const l of lanes) if (l[r]) out.push(l[r])
  return out
}

/**
 * One source's order: items you've met before first (they are the ones being forgotten), then new ones.
 * New items are always blocked by theme (05 §3: blocking wins for new vocabulary). Old items are interleaved
 * only when `interleave` (the caller allows it for active phrases at ≥85% retention); otherwise blocked too.
 */
export function arrange(items: readonly ReviewItem[], interleave = false): ReviewItem[] {
  const old = items.filter(i => !i.isNew), fresh = items.filter(i => i.isNew)
  return [...(interleave ? interleaved(old) : blocked(old)), ...blocked(fresh)]
}

/**
 * The session queue: sources one after another (never mixed, C-4), each cut to its fair share of the cap.
 * `lists` are in session order; `interleave` = the kinds allowed to interleave inside themselves.
 */
export function buildQueue(lists: readonly (readonly ReviewItem[])[], cap = REVIEW_CAP, interleave: ReadonlySet<ReviewKind> = new Set()): ReviewItem[] {
  const quota = allocate(lists.map(l => l.length), cap)
  return lists.flatMap((l, i) => arrange(l.slice(0, quota[i]), !!l[0] && interleave.has(l[0].kind)))
}

/** Logged grades needed before retention is trusted. */
export const RETENTION_MIN_LOGS = 20
/** Interleaving starts only at this retention (05 §3). */
/** One threshold for the app (week.ts owns it). */
export const INTERLEAVE_AT = INTERLEAVE_RETENTION

/** Share of reviews that were not "again" (null with too little evidence). */
export function retention(grades: readonly Grade[]): number | null {
  if (grades.length < RETENTION_MIN_LOGS) return null
  return grades.filter(g => g !== 'again').length / grades.length
}

export const canInterleave = (grades: readonly Grade[]) => interleaveOn(retention(grades))

// ---------- The front of the card ----------

export type Cloze = { before: string; after: string }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The context sentence with the answer cut out (first match, whole words, any case). null when it isn't in there. */
export function cloze(context: string, answer: string): Cloze | null {
  const a = answer.trim()
  if (!context || !a) return null
  const m = new RegExp(`(^|[^A-Za-z'])(${a.split(/\s+/).map(escape).join('\\s+')})(?=$|[^A-Za-z'])`, 'i').exec(context)
  if (!m) return null
  const start = m.index + m[1].length
  return { before: context.slice(0, start), after: context.slice(start + m[2].length) }
}

/** The English hint with the answer's own words hidden (a dictionary definition may contain them). */
export function hideAnswer(text: string, answer: string): string {
  const words = new Set(toWords(answer).filter(w => w.length > 2))
  return text.split(/(\s+)/).map(t => (words.has(toWords(t)[0] ?? '') ? '…' : t)).join('')
}

// ---------- Hints: one button, three steps (ADR-007, 08 §4) ----------

export type HintStep = 'sound' | 'letter' | 'answer'
export const HINT_STEPS: readonly HintStep[] = ['sound', 'letter', 'answer']

/** The opening of the first word, as said aloud: its first consonants and vowels ("boils" → "boi", "depend" → "de"). */
export function firstSound(answer: string): string {
  const w = toWords(answer)[0] ?? ''
  const m = /^[^aeiouy]*[aeiouy]+/.exec(w)
  if (!m) return w
  // Keep one closing consonant when the next letter is not a vowel ("im|portant", "boil|s"), not when it starts the next syllable ("de|pend").
  const next = w[m[0].length], after = w[m[0].length + 1]
  return next && (!after || !/[aeiouy]/.test(after)) ? m[0] + next : m[0]
}

/** The hint button's label for the step it would give next (its cost shows as dots inside the button). */
export const HINT_LABEL: Record<HintStep, string> = { sound: 'أول صوت', letter: 'أول حرف', answer: 'وريني الجواب' }

/** The next step of the ladder after `used` hints (null when the answer is already out). */
export const nextHint = (used: number): HintStep | null => HINT_STEPS[used] ?? null

/** The answer with only each word's first letter shown: "boils down to" → "b____ d___ t_". */
export const letterHint = (answer: string) =>
  answer.trim().split(/\s+/).map(w => w.replace(/[A-Za-z]/g, (c, i) => (i === w.search(/[A-Za-z]/) ? c : '_'))).join(' ')

// ---------- Checking an answer ----------

/** right · slip (typed, one letter off per word: not forgetting, ADR-007) · near (worth one more try) · wrong. */
export type Verdict = 'right' | 'slip' | 'near' | 'wrong'

/**
 * typed  = the keyboard, against the exact English;
 * spoken = a transcript of your voice (extra words around the answer are fine);
 * heard  = you repeated an audio sentence: most of its words, in order.
 */
export function checkAnswer(answer: string, given: string, how: 'typed' | 'spoken' | 'heard'): Verdict {
  const a = toWords(answer), g = toWords(given)
  if (!a.length || !g.length) return 'wrong'
  const cov = coverage(a, g)
  if (how === 'heard') return cov >= 0.8 ? 'right' : cov >= 0.5 ? 'near' : 'wrong'
  if (how === 'spoken') return phraseUsed(answer, given) ? 'right' : cov >= 0.5 ? 'near' : 'wrong'
  if (a.length === g.length && a.every((w, i) => w === g[i])) return 'right'
  if (a.length === g.length && a.every((w, i) => w === g[i] || isSlip(w, g[i]))) return 'slip'
  const close = a.length === 1 ? g.length === 1 && sharedStart(a[0], g[0]) >= 3 : cov >= 0.5
  return close ? 'near' : 'wrong'
}

const sharedStart = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i }

// ---------- One item: attempts → the footer's outcome → one FSRS grade ----------

/** A checked answer as a tier: a typed slip is not forgetting (ADR-007), so it counts as right. */
export const tierOfVerdict = (v: Verdict): Tier => (v === 'right' || v === 'slip' ? 'ok' : v === 'near' ? 'close' : 'miss')

/**
 * The footer's outcome of one attempt. Reviews prompt first (feedback.judge): a first miss earns the next hint and one
 * more try instead of the answer; the second try is final.
 */
export const attemptOutcome = (v: Verdict, prev: Outcome | null): Outcome => judge(tierOfVerdict(v), prev, { promptFirst: true })

/**
 * The item's one grade, from its final outcome (ADR-007, automatic, never a button):
 * produced = a hit before the hint gave the answer away · helped = any hint, or a second try → good / hard / again.
 */
export const itemGrade = (final: Outcome, hints: number): Grade =>
  recallGrade(final.verdict === 'hit' && hints < HINT_STEPS.length, hints > 0 || final.uptake)

/**
 * The input this item starts with: the voice when Web Speech and a mic work; the keyboard without Web Speech
 * (Firefox: the mic still answers through the judge, one tap away); FaceRate only for a mined sentence with NO mic.
 */
export function startMode(prompt: PromptKind, speech: boolean, micOk: boolean): InputMode {
  if (!micOk && prompt === 'audio') return 'rate'
  return speech && micOk ? 'say' : 'type'
}

/** The three faces of FaceRate (self-rating, mined sentences without a mic only) → a grade. */
export type SelfRate = 'lost' | 'unsure' | 'got'
export const SELF_GRADE: Record<SelfRate, Grade> = { lost: 'again', unsure: 'hard', got: 'good' }

// ---------- The session: one bar, missed items come back once at the end ----------

export type Session = {
  queue: readonly ReviewItem[]
  /** Index of the item on screen (= queue.length when finished). */
  at: number
  /** Ids already graded this session: a retry at the end is practice, never a second FSRS grade. */
  graded: readonly string[]
}

export const startSession = (queue: readonly ReviewItem[]): Session => ({ queue, at: 0, graded: [] })
export const current = (s: Session): ReviewItem | null => s.queue[s.at] ?? null
export const isFirstMeeting = (s: Session, id: string) => !s.graded.includes(id)
/** 0…1 for the one progress bar. */
export const progress = (s: Session) => (s.queue.length ? Math.min(1, s.at / s.queue.length) : 1)

/** The item on screen is over. A miss on its first meeting comes back once, at the end of this session (ADR-007). */
export function finishItem(s: Session, missed: boolean): Session {
  const it = current(s)
  if (!it) return s
  const first = isFirstMeeting(s, it.id)
  return {
    queue: missed && first ? [...s.queue, it] : s.queue,
    at: s.at + 1,
    graded: first ? [...s.graded, it.id] : s.graded,
  }
}
