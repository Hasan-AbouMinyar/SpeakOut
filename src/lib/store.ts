// Everything the system remembers about you, kept in this browser (localStorage).
// Never written over when unreadable: the bad copy goes to quarantine and the last good copy comes back (ADR-004).

import type { Band } from '../domain/learner/cefr'
import type { ContentLevel } from '../domain/learner/mastery'
import { STATIONS, type Station } from '../domain/session/thread'
import type { Analysis, AnalyseCtx } from './gemini'
import { getJSON, localKV, safeGet, safeSet, setJSON, type KV } from './prefs'

export type Level = 'B1' | 'B2' | 'C1'
export type Phrase = { phrase: string; hint: string; uses: string[]; added: number }
export type Graduated = { phrase: string; hint: string; interval: number; due: number }
/** `level`: the one level (overall(mastery), as a content level) at the time of the run. Old logs carry B1–C1 only. */
export type RunLog = { id: string; date: number; mlr: number; upgrade: number; words: number; level: ContentLevel }
/** Stations finished today without other evidence (ADR-012). `date` is the local day, YYYY-MM-DD. */
export type DoneToday = { date: string; ids: Station[] }

export type Pending = { id: string; level: ContentLevel; ctx: AnalyseCtx }
export type Weapon = { phrase: string; hint: string; kind: 'bag' | 'ambush' }

/**
 * The phrase bank lives in db.phrases now (ADR-005) and the level is overall(mastery) (ADR-006).
 * `level`, `levelChangedAt`, `bag`, `pending` and `graduated` are the OLD copies: frozen (nothing adapts them any
 * more), kept so the old localStorage key stays readable and the bank can import them (db.bankLegacyPhrases).
 * Don't read them in new code: use pickTargets / buildThread / phraseCounts and currentBand.
 */
export type State = {
  /** @deprecated frozen; the level is overall(mastery) — learner.currentBand(). */
  level: Level
  /** @deprecated */
  levelChangedAt: number
  interests: string
  model: string
  transcribeModel: string
  /** @deprecated the bank is db.phrases — use pickTargets(). */
  bag: Phrase[]
  /** @deprecated the bank is db.phrases. */
  pending: Phrase[]
  /** @deprecated owned phrases are db.phrases with status 'owned' — use phraseCounts(). */
  graduated: Graduated[]
  mirror: string[] | null // tomorrow's reading = today's speech, upgraded
  history: RunLog[] // the last HISTORY_MAX runs only
  runsTotal: number // every run ever, so counts survive the history cap
  sparks: string[]
  pendingAnalyses: Pending[] // runs saved while the AI was busy; analysed later
  doneToday: DoneToday
  /** The last few things you chose to talk about in the planning pad (احكي → حضّر), newest first. */
  planTopics: string[]
}

export const STATE_KEY = 'the-run-v1'
export const GOOD_KEY = 'the-run-v1.last-good'
export const QUARANTINE_KEY = 'the-run-v1.quarantine'
export const HISTORY_MAX = 200
const LEVELS: Level[] = ['B1', 'B2', 'C1']

export const defaultState = (): State => ({
  level: 'B2',
  levelChangedAt: 0,
  interests: '',
  model: 'gemini-3.5-flash',
  transcribeModel: 'gemini-3.5-transcribe',
  bag: [],
  pending: [],
  graduated: [],
  mirror: null,
  history: [],
  runsTotal: 0,
  sparks: [],
  pendingAnalyses: [],
  doneToday: { date: '', ids: [] },
  planTopics: [],
})

/** Keep only the newest HISTORY_MAX runs; levelChangedAt is an index into history, so it moves with the cut. */
export function capHistory(s: State): State {
  const drop = s.history.length - HISTORY_MAX
  if (drop <= 0) return s
  return { ...s, history: s.history.slice(drop), levelChangedAt: Math.max(0, s.levelChangedAt - drop) }
}

/** A stored copy we can trust: a JSON object that has a history array, and whose other fields, when present, have
 *  the right type. Other missing fields (an older version) are filled from the defaults. A copy without history
 *  (`{}`, a truncated write) is not progress: unreadable, so it can never replace the last good copy. */
export function parseState(raw: string | null): State | null {
  if (!raw) return null
  let v: unknown
  try { v = JSON.parse(raw) } catch { return null }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  if (!Array.isArray(o.history)) return null
  const d = defaultState()
  for (const [k, def] of Object.entries(d)) {
    if (!(k in o)) continue
    const x = o[k]
    if (k === 'doneToday' || k === 'planTopics') continue // small extras: a bad one is reset below, never a reason to quarantine
    const ok = k === 'mirror' ? x === null || Array.isArray(x) : Array.isArray(def) ? Array.isArray(x) : typeof x === typeof def
    if (!ok) return null
  }
  const s: State = { ...d, ...(o as Partial<State>) }
  s.doneToday = cleanDone(o.doneToday)
  s.planTopics = Array.isArray(o.planTopics) ? o.planTopics.filter((x): x is string => typeof x === 'string').slice(0, PLAN_TOPICS_MAX) : []
  if (typeof o.runsTotal !== 'number') s.runsTotal = s.history.length
  if (!LEVELS.includes(s.level)) s.level = d.level
  // gemini-4-hydrogen allows only 20 requests a day on the free tier: never default to it again.
  if (s.model === 'gemini-4-hydrogen') s.model = d.model
  return capHistory(s)
}

function cleanDone(v: unknown): DoneToday {
  const d = v as Partial<DoneToday> | null
  if (!d || typeof d !== 'object' || typeof d.date !== 'string' || !Array.isArray(d.ids)) return { date: '', ids: [] }
  return { date: d.date, ids: [...new Set(d.ids.filter((x): x is Station => STATIONS.includes(x as Station)))] }
}

// ---------- Today (ADR-012): the local day, and the stations done in it ----------

/** The local calendar day of a time, YYYY-MM-DD (not UTC: a session at 1 am in Tripoli belongs to that day). */
export function localDay(t = Date.now()) {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The stations marked done today (yesterday's list doesn't count). */
export const doneToday = (s: State, now = Date.now()): Station[] => (s.doneToday.date === localDay(now) ? s.doneToday.ids : [])

/** Mark one station done today. Returns the same State when nothing changes. */
export function markDone(s: State, id: Station, now = Date.now()): State {
  const ids = doneToday(s, now)
  if (ids.includes(id)) return s
  return { ...s, doneToday: { date: localDay(now), ids: [...ids, id] } }
}

// ---------- The planning pad: recent topics ----------

export const PLAN_TOPICS_MAX = 6

/** Remember a topic you planned (newest first, no duplicates ignoring case, capped). Same State when nothing changes. */
export function rememberTopic(s: State, topic: string): State {
  const t = topic.trim().replace(/\s+/g, ' ').slice(0, 80)
  if (!t) return s
  const rest = s.planTopics.filter(x => x.toLowerCase() !== t.toLowerCase())
  if (s.planTopics[0] === t) return s
  return { ...s, planTopics: [t, ...rest].slice(0, PLAN_TOPICS_MAX) }
}

// ---------- The old level, as a first piece of mastery evidence (ADR-006) ----------

export const LEVEL_SEED_KEY = 'run.level-seed'
export type LevelSeed = { band: Band; at: number }

/**
 * The first load after the switch to one level keeps the difficulty you had: the old level becomes a light first
 * piece of evidence for the mastery model (only when you had practised with it). Written once, never changed.
 */
export function seedLevel(s: State, kv: KV | null = localKV(), now = Date.now()) {
  if (!s.history.length || safeGet(LEVEL_SEED_KEY, kv) !== null) return
  setJSON(LEVEL_SEED_KEY, { band: s.level, at: now } satisfies LevelSeed, kv)
}

export const levelSeed = (kv: KV | null = localKV()) => getJSON<LevelSeed | null>(LEVEL_SEED_KEY, null, kv)

export type Recovery = 'none' | 'last-good' | 'reset'

/**
 * Read the state. Readable → it also becomes the last good copy. Unreadable (bad JSON, empty, wrong shape) →
 * the raw text moves to quarantine, the last good copy comes back and is written in place. Nothing is ever lost.
 */
export function readState(kv: KV | null = localKV()): { state: State; recovery: Recovery } {
  const raw = safeGet(STATE_KEY, kv)
  if (raw === null) return { state: defaultState(), recovery: 'none' } // first visit
  const s = parseState(raw)
  if (s) { safeSet(GOOD_KEY, raw, kv); seedLevel(s, kv); return { state: s, recovery: 'none' } }
  if (raw.trim()) safeSet(QUARANTINE_KEY, raw, kv)
  const good = parseState(safeGet(GOOD_KEY, kv))
  const state = good ?? defaultState()
  safeSet(STATE_KEY, JSON.stringify(state), kv)
  return { state, recovery: good ? 'last-good' : 'reset' }
}

let recovery: Recovery = 'none'
/** How the last load() went, so the app can say it softly. */
export const lastRecovery = () => recovery

export function load(): State {
  const r = readState(localKV())
  // Sticky: a second load (React StrictMode runs initialisers twice) reads the restored copy and must not hide the news.
  if (r.recovery !== 'none') recovery = r.recovery
  return r.state
}

/** false when the write failed (a full quota already told the app through prefs). */
export function save(s: State) {
  return safeSet(STATE_KEY, JSON.stringify(s))
}

/** A finished run: its mirror, log, spark and (offline) pending analysis. Phrases live in db.phrases (ADR-005). */
export function applyRun(
  prev: State,
  run: { id: string; mirror: string[]; log: RunLog; spark: string; pending?: Pending },
): State {
  const s: State = structuredClone(prev)
  s.mirror = run.mirror.length ? run.mirror : s.mirror
  s.history.push(run.log)
  s.runsTotal++
  Object.assign(s, capHistory(s))
  s.sparks = [...s.sparks, run.spark].slice(-20)
  if (run.pending) s.pendingAnalyses = [...s.pendingAnalyses, run.pending].slice(-3)
  // No level adapter any more (ADR-006): run results reach the level through the mastery model.
  return s
}

/** A run saved while the AI was busy finally got analysed: its mirror (its phrases go to db.phrases — bankAnalysisPhrases). */
export function applyLateAnalysis(prev: State, id: string, a: Analysis): State {
  const s: State = structuredClone(prev)
  if (a.mirror?.length) s.mirror = a.mirror
  s.pendingAnalyses = s.pendingAnalyses.filter(p => p.id !== id)
  return s
}
