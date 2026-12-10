// What FirstRun saves (R3.10), and the small readers the app shell and Home need before (or without) the screen itself.
// Kept apart from FirstRun.tsx so the first paint does not carry the welcome screen (bundle budget, ADR-014).
import type { MicState } from '../lib/mic'
import { getJSON } from '../lib/prefs'

export type FirstRunGoal = 'talk' | 'work' | 'study' | 'travel'
export type Comfort = 'shy' | 'some' | 'okay'
export type Anchor = 'coffee' | 'work' | 'night'
export type FirstRunProfile = {
  goal: FirstRunGoal
  comfort: Comfort
  anchor: Anchor
  interests: string[]
  /** Mic state at the end of the check; 'skipped' = the learner went on without it. */
  mic: MicState | 'skipped'
  /** The first phrase, and whether it was heard (false = said it to themselves, self-reported). */
  phrase: string
  heard: boolean
  at: number
}

export const FIRST_RUN_KEY = 'run.first-run'
export const readFirstRun = () => getJSON<FirstRunProfile | null>(FIRST_RUN_KEY, null)
/** Show FirstRun only to a brand-new learner: no saved profile (the `seen` flag) and no data at all. */
export const shouldShowFirstRun = (hasData: boolean) => !hasData && !readFirstRun()
/** The anchor line for Home's greeting (05 §16). */
export const ANCHOR_LINE: Record<Anchor, string> = { coffee: 'بعد القهوة', work: 'بعد الخدمة', night: 'قبل النوم' }
export const anchorGreeting = (p: FirstRunProfile | null = readFirstRun()) => (p ? `وقتك: ${ANCHOR_LINE[p.anchor]}` : '')

