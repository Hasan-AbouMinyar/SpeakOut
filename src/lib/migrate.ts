// The one Dexie v7 upgrade (ADR-004, C-13), as pure row transforms so every step is unit-tested and idempotent:
// running any of them twice gives the same row as running it once.
import { contentWords } from '../domain/learner/stopwords'
import { OWNED_AFTER, type Stage } from './memory'

const DAY = 86_400_000

export type PhraseKind = 'chunk' | 'word'
/** Where a phrase came from: a call, a story, imported media, the old run bag, a rescue/help during a call, a review. */
export type PhraseSource = 'live' | 'story' | 'immersion' | 'run' | 'help' | 'review'

/** One clean phrase text: single spaces, no end punctuation. Lowercase is NOT forced (names, "I"). */
export const normPhrase = (t: string) => t.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '')

/** A chunk ("it depends on") or a single word ("brake"); 05 §A.21: the bank is for chunks first. */
export const kindOf = (text: string): PhraseKind => (normPhrase(text).split(' ').length >= 2 ? 'chunk' : 'word')

/** Accepted into the bank: a chunk of 2+ words, or one content word (never a function word); ≤80 characters. */
export function bankable(text: string) {
  const t = normPhrase(text)
  if (!t || t.length > 80) return false
  return kindOf(t) === 'chunk' || (t.length >= 3 && contentWords([t.toLowerCase()]).length === 1)
}

// ---------- words ----------

type WordRow = { typeErrors: number; legacyTypeErrors?: number; slips?: number }

/**
 * Old typing errors can't be told apart from typos (what was typed was never stored), and the line was visible
 * while typing anyway: they move aside to `legacyTypeErrors` (kept, not lost) and stop counting as forgetting.
 * A v7 row always has `slips`, so a row is migrated once, whichever path brings it in (upgrade or old backup).
 */
export function migrateWord<T extends WordRow>(w: T): T {
  if (w.slips !== undefined || w.legacyTypeErrors !== undefined) return w
  return { ...w, legacyTypeErrors: w.typeErrors, typeErrors: 0, slips: w.slips ?? 0 }
}

// ---------- phrases ----------

type PhraseRow = { text: string; status: Stage | 'active'; uses: number; kind?: PhraseKind }

/** v6 → v7: a kind on every phrase; the old "active" meant "used twice" — that is "owned" now. */
export function migratePhrase<T extends PhraseRow>(p: T): T & { kind: PhraseKind } {
  const status: Stage = p.status === 'active' && p.uses >= OWNED_AFTER ? 'owned' : p.status
  return { ...p, status, kind: p.kind ?? kindOf(p.text) }
}

/** The phrases of the old localStorage bag (state.bag / pending / graduated), as found in a stored State. */
export type LegacyBag = {
  bag?: { phrase: string; hint: string; uses: string[]; added: number }[]
  pending?: { phrase: string; hint: string; uses: string[]; added: number }[]
  graduated?: { phrase: string; hint: string; interval: number; due: number }[]
}

export type BankRow = {
  text: string; ar: string; hint: string; context: string; source: PhraseSource; kind: PhraseKind
  status: Stage; uses: number; due: number; createdAt: number
}

const RANK: Record<Stage, number> = { passive: 0, active: 1, owned: 2 }

/** The old bag as bank rows (ADR-005). Uses in runs count as unprompted uses; graduated phrases are owned.
 *  The old `hint` was a short English meaning (not Arabic): it stays a hint. */
export function legacyRows(s: LegacyBag, now = Date.now()): BankRow[] {
  const out = new Map<string, BankRow>()
  const put = (r: BankRow) => {
    if (!bankable(r.text)) return
    const key = r.text.toLowerCase()
    const cur = out.get(key)
    if (!cur) out.set(key, r)
    else if (RANK[r.status] > RANK[cur.status]) out.set(key, { ...r, text: cur.text, hint: r.hint || cur.hint })
    else if (!cur.hint && r.hint) out.set(key, { ...cur, hint: r.hint })
  }
  for (const p of [...(s.bag ?? []), ...(s.pending ?? [])]) {
    const uses = Math.min(OWNED_AFTER, new Set(p.uses).size)
    put({
      text: normPhrase(p.phrase), ar: '', hint: p.hint ?? '', context: '', source: 'run', kind: kindOf(p.phrase),
      status: uses >= OWNED_AFTER ? 'owned' : uses ? 'active' : 'passive', uses, due: now, createdAt: p.added || now,
    })
  }
  for (const g of s.graduated ?? []) {
    put({
      text: normPhrase(g.phrase), ar: '', hint: g.hint ?? '', context: '', source: 'run', kind: kindOf(g.phrase),
      status: 'owned', uses: OWNED_AFTER, due: g.due || now, createdAt: (g.due || now) - (g.interval || 0) * DAY,
    })
  }
  return [...out.values()]
}

/**
 * Merge one legacy row into the bank. The bank is the truth: an existing phrase only moves UP a stage (and keeps
 * its FSRS card); a new one is added. null = nothing to write. Idempotent: merging the result again gives null.
 */
export function mergeLegacy<T extends { status: Stage; uses: number; hint?: string }>(existing: T | undefined, legacy: BankRow): T | BankRow | null {
  if (!existing) return legacy
  if (RANK[legacy.status] <= RANK[existing.status] && legacy.uses <= existing.uses && (existing.hint || !legacy.hint)) return null
  return {
    ...existing,
    status: RANK[legacy.status] > RANK[existing.status] ? legacy.status : existing.status,
    uses: Math.max(existing.uses, legacy.uses),
    hint: existing.hint || legacy.hint,
  }
}
