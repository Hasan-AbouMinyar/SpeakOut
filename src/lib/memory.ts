// Word memory with FSRS (the modern spaced-repetition algorithm behind Anki):
// each word gets a card that predicts when you'd forget it; it comes back right before that.
// Pure: no storage here. db.ts grades, saves and writes one `reviews` row per grade (ADR-004/007).
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card } from 'ts-fsrs'

export type { Card }
export type Grade = 'again' | 'hard' | 'good' | 'easy'
const scheduler = fsrs(generatorParameters({ enable_fuzz: true, enable_short_term: false, request_retention: 0.9 }))
const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const

/** Stored cards come back from IndexedDB with plain values: make Dates again. */
export function revive(c: Card | undefined): Card {
  if (!c) return createEmptyCard(new Date())
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined }
}

/** The grade of one meeting with a word: wrong → again, right but it used to trouble you → hard, clean → good. */
export function gradeOf(card: Card | undefined, wrong: boolean, troubled: boolean): Grade {
  if (wrong) return 'again'
  return troubled && (card?.lapses ?? 0) > 0 ? 'hard' : 'good'
}

/**
 * The grade of one recall on demand (ADR-007, the review screen): never a self-rating button.
 * Not produced (wrong, or the hint had to give the answer away) → again · produced with help (a hint, or a second try) → hard ·
 * produced cold → good. "easy" is never given by a recall: speed is logged, not graded.
 */
export const recallGrade = (produced: boolean, helped: boolean): Grade => (!produced ? 'again' : helped ? 'hard' : 'good')

/** One rating on a card: the next card. */
export function rate(card: Card | undefined, r: Grade, now = new Date()) {
  return scheduler.next(revive(card), now, RATING[r]).card
}

/** Grade one meeting with a word (see gradeOf). */
export const grade = (card: Card | undefined, wrong: boolean, troubled: boolean, now = new Date()) =>
  rate(card, gradeOf(card, wrong, troubled), now)

/** How likely you still remember it right now (0–1), from the FSRS forgetting curve. */
export function recallOf(card: Card | undefined, now = new Date()) {
  if (!card) return 1
  const c = revive(card)
  if (!c.last_review || c.stability <= 0) return 1
  const days = (now.getTime() - c.last_review.getTime()) / 86_400_000
  return Math.pow(1 + (19 / 81) * (days / c.stability), -0.5)
}

/** 0 new … 5 solid, from how long the memory lasts (stability in days). */
export const strengthOf = (c: Card) => Math.min(5, Math.floor(Math.log2(1 + c.stability)))

// ---------- The phrase bank's one stage rule (ADR-005) ----------

/** passive = you understand it · active = you can recall it on demand · owned = you used it yourself, unprompted, twice. */
export type Stage = 'passive' | 'active' | 'owned'
/** Unprompted uses (in different sessions) that make a phrase yours. The one place this rule lives. */
export const OWNED_AFTER = 2
/** Two uses closer than this are one session (the same call, or a call right after it): they count once. */
export const USE_GAP = 60 * 60_000

type StageRow = { status: Stage; uses: number; usedAt?: number }

/** A use now would be in the same session as the last counted one. */
export const sameSession = (p: StageRow, now = Date.now()) => p.usedAt !== undefined && p.uses > 0 && now - p.usedAt < USE_GAP

/**
 * Where a phrase goes after one piece of evidence:
 *  - 'used'   you said it yourself without being asked (call, retell): a use; the OWNED_AFTER-th makes it owned.
 *             A second use inside USE_GAP of the last counted one is the same session: it doesn't count again
 *             (ownership needs spaced evidence, 05 §A — not one call where you said it twice).
 *  - 'recall' a clean recall (no hint) on demand: passive → active.
 * A miss never demotes the stage: FSRS already brings the phrase back sooner.
 */
export function nextStage(p: StageRow, ev: 'used' | 'recall', now = Date.now()): { status: Stage; uses: number; usedAt?: number } {
  if (ev === 'used') {
    if (sameSession(p, now)) return { status: p.status === 'passive' ? 'active' : p.status, uses: p.uses, usedAt: p.usedAt }
    const uses = p.uses + 1
    return { uses, usedAt: now, status: uses >= OWNED_AFTER || p.status === 'owned' ? 'owned' : 'active' }
  }
  return { uses: p.uses, status: p.status === 'passive' ? 'active' : p.status, ...(p.usedAt !== undefined ? { usedAt: p.usedAt } : {}) }
}
