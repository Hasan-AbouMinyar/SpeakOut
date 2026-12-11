// Contracts of the «احكي مع إيفا» screen (lane 3B): what the app shell and the session runner (3A) pass to LiveTalk,
// and what a finished call hands back. Types only.
import type { State } from '../lib/store'
import type { EngineId, TalkMode, TalkTopic } from '../domain/talk/talk.types'
import type { Pressure, ScenarioId } from '../domain/roleplay/scenarios'

/** What a finished call reports to its caller (the session runner counts station 3 with it). */
export type TalkOutcome = {
  /** The call's db.calls `at` (its identity). */
  at: number
  mode: TalkMode
  engine: EngineId
  seconds: number
  /** The learner said at least one real sentence (≥3 words). */
  spoke: boolean
  targetsUsed: string[]
}

export type LiveTalkProps = {
  state: State
  onExit: () => void
  /**
   * Start straight into a call, no menu: the session runner's station 3, or «عن هذا» from a text (`{kind:'source'}`).
   * Left out: the menu (open start first, topics, then «اختار مشهد»).
   */
  start?: TalkTopic
  /** The review's main button «التالي: …». Left out: «التالي: الرئيسية» → onExit. */
  next?: { label: string; onClick: (o: TalkOutcome) => void }
  /** Called once when the call is saved (before the review is read). */
  onDone?: (o: TalkOutcome) => void
}

/** One db.calls row written by this screen (06 §6.6). Old `kind:'roleplay'` rows stay readable: same base fields. */
import type { AccuracyRow } from '../domain/learner/accuracy'

export type TalkCallRow = {
  kind: 'talk'
  mode: TalkMode
  engine: EngineId
  /** Scene id, or the mode for open / «عن هذا» calls (kept so old readers that group by scenario still work). */
  scenario: ScenarioId | TalkMode
  topic?: string
  at: number
  seconds: number
  pressure: Pressure | 0
  turns: { who: 'you' | 'agent'; text: string; start: number; end: number }[]
  feedback: { kind: string; said: string; better: string; why_ar: string; severity?: number }[]
  targets: string[]
  targetsUsed: string[]
  voicedMs?: number
  review?: unknown
  /** Every sentence you said, checked on this device after the call (domain/learner/accuracy.ts). */
  accuracy?: AccuracyRow
}
