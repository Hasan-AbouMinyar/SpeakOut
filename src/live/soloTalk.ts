// Typed solo talk (station 3 «احكي» typed instead of spoken, no Noor on the line) → one db.calls row, so the week's
// «حكيت» strand in My Map counts it like any other output. The text is kept on the row's `review`, NOT in `turns`:
// typed words have no timing and no corrections, so they must not feed fluency, grammar or lexis evidence
// (mastery and the mistake map read `turns`/`feedback`); the strand only needs `at` + `seconds`.
import { db, type CallLog } from '../lib/db'

export type TypedTalk = {
  text: string
  /** When the turn was sent (the row's identity). Default now. */
  at?: number
  /** Time spent composing; default an estimate from the length (15–120 s). */
  seconds?: number
  /** The prompt's theme, kept as the row's topic. */
  theme?: string | null
  targets?: readonly string[]
}

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean)

/** Roughly how long a typed answer took: ~2.5 s a word, clamped (a fair stand-in when the screen didn't time it). */
export const typedSeconds = (text: string) => Math.max(15, Math.min(120, Math.round(words(text).length * 2.5)))

/** The row, pure (tested). Null for an empty or one-word answer: that's not a turn. */
export function typedTalkRow(t: TypedTalk, now = Date.now()): CallLog | null {
  const text = t.text.trim()
  if (words(text).length < 2) return null
  const lower = text.toLowerCase()
  const targets = [...(t.targets ?? [])]
  return {
    kind: 'talk', mode: 'solo', engine: 'typed', scenario: 'solo',
    topic: t.theme?.trim() || undefined,
    at: t.at ?? now,
    seconds: t.seconds && t.seconds > 0 ? Math.round(t.seconds) : typedSeconds(text),
    pressure: 0,
    turns: [],
    feedback: [],
    targets,
    targetsUsed: targets.filter(x => x.trim() && lower.includes(x.trim().toLowerCase())),
    review: { kind: 'typed', text },
  }
}

/** Log one typed solo turn. Resolves true when a row was written (false: empty, or that `at` is already saved). */
export async function logTypedTalk(t: TypedTalk): Promise<boolean> {
  const row = typedTalkRow(t)
  if (!row) return false
  try {
    if (await db.calls.where('at').equals(row.at).count()) return false
    await db.calls.add(row)
    return true
  } catch (e) {
    console.warn('[talk] typed turn not saved', e)
    return false
  }
}
