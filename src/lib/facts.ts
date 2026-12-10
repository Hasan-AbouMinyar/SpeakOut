// What Nour remembers about you (06 §6.5): small facts from your calls and the first-run interests.
// One writer (the end-of-call review + FirstRun), one reader (the session thread → Nour's instructions, storymaker).
// You can see, delete or switch it off; facts go to Gemini only inside the call instructions, and into your backup.
import { db, type Fact, type FactCategory } from './db'
import { getJSON, setJSON } from './prefs'

export type { Fact, FactCategory }
export const FACT_CATEGORIES: readonly FactCategory[] = ['person', 'place', 'job', 'goal', 'like', 'event']
/** Facts handed to one call (newest first) — plus at most one follow-up. */
export const FACTS_MAX = 8
const TEXT_MAX = 120
/** A follow-up handed out less than this ago is offered again: building the thread twice must not lose it. */
export const JUST_HANDED = 5 * 60_000

/** One spelling for "the same fact": lowercase, letters and digits only (any script), single spaces. */
export const normFact = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()

export type FactPick = { facts: Fact[]; followUp: Fact | null }

/**
 * Pure: the newest FACTS_MAX facts (one per norm), and one follow-up = the newest event never mentioned since it
 * was told (lastUsed before it) — Nour asks how it went. The follow-up is not repeated inside `facts`.
 */
export function pickFacts(rows: Fact[], max = FACTS_MAX, now = Date.now()): FactPick {
  const seen = new Set<string>()
  const newest = [...rows].sort((a, b) => b.at - a.at).filter(f => {
    if (seen.has(f.norm)) return false
    seen.add(f.norm)
    return true
  })
  // Handed out a moment ago (a remount, React StrictMode, a retry after a failed connect) = still not asked about.
  const fresh = (f: Fact) => f.lastUsed < f.at || now - f.lastUsed < JUST_HANDED
  const followUp = newest.find(f => f.category === 'event' && fresh(f)) ?? null
  return { facts: newest.filter(f => f !== followUp).slice(0, max), followUp }
}

// ---------- the learner's switch ----------

const REMEMBER_KEY = 'run.remember'
/** «خلّي نور تتذكر» — on by default. Off: nothing is extracted and nothing is injected. */
export const rememberOn = () => getJSON<boolean>(REMEMBER_KEY, true) !== false
export const setRememberOn = (on: boolean) => setJSON(REMEMBER_KEY, on)

// ---------- storage ----------

/** Save facts (from the call review or FirstRun). The same fact again only refreshes it. Returns how many are new. */
export async function addFacts(items: { text: string; category: string }[], source: string, now = Date.now()) {
  if (!rememberOn()) return 0
  const clean = new Map<string, Fact>()
  for (const i of items) {
    const text = (i.text ?? '').trim().replace(/\s+/g, ' ').slice(0, TEXT_MAX)
    const norm = normFact(text)
    if (!norm || !(FACT_CATEGORIES as readonly string[]).includes(i.category)) continue
    clean.set(norm, { text, norm, category: i.category as FactCategory, at: now, lastUsed: 0, source })
  }
  if (!clean.size) return 0
  return db.transaction('rw', db.facts, async () => {
    const old = new Map((await db.facts.where('norm').anyOf([...clean.keys()]).toArray()).map(f => [f.norm, f]))
    await db.facts.bulkPut([...clean.values()].map(f => {
      const o = old.get(f.norm)
      return o ? { ...o, text: f.text, category: f.category, at: now, source } : f
    }))
    return [...clean.keys()].filter(k => !old.has(k)).length
  })
}

/** The facts for the next call; marks them used now. Empty when the switch is off. */
export async function selectFacts(now = Date.now()): Promise<FactPick> {
  if (!rememberOn()) return { facts: [], followUp: null }
  return db.transaction('rw', db.facts, async () => {
    const pick = pickFacts(await db.facts.orderBy('at').reverse().limit(200).toArray(), FACTS_MAX, now)
    const used = [...pick.facts, ...(pick.followUp ? [pick.followUp] : [])]
    // A follow-up already handed out keeps its first time, so the grace window can't be stretched by rebuilding.
    await db.facts.bulkPut(used.map(f => ({ ...f, lastUsed: f === pick.followUp && f.lastUsed >= f.at ? f.lastUsed : now })))
    return pick
  })
}

/** The same choice without marking anything used (storymaker: a story isn't a conversation). */
export async function peekFacts(): Promise<Fact[]> {
  if (!rememberOn()) return []
  return pickFacts(await db.facts.orderBy('at').reverse().limit(200).toArray()).facts
}

/** Everything Nour remembers, newest first (the «نور تتذكر…» sheet). */
export const listFacts = () => db.facts.orderBy('at').reverse().toArray()
export const deleteFact = (id: number) => db.facts.delete(id)
export const clearFacts = () => db.facts.clear()
