// buildThread(): the one bundle today's session hands to every station (06 §5.9, STRUCTURE-2).
// Targets come only from pickTargets (the bank), facts only from selectFacts, the level only from overall(mastery).
import { successFor, themeOf, type SessionThread } from '../domain/session/thread'
import { pickTargets } from './db'
import { selectFacts } from './facts'
import { currentBand } from './learner'

export type { SessionThread }

/**
 * Build today's thread. `theme`: this week's theme when there is one; otherwise your first interest.
 * Facts are marked used (they are about to be put in Nour's instructions) — call it when the session starts.
 */
export async function buildThread({ interests = '', theme = null }: { interests?: string; theme?: string | null } = {}): Promise<SessionThread> {
  const band = await currentBand()
  const th = themeOf(theme, interests)
  const [targets, { facts, followUp }] = await Promise.all([pickTargets(band, th), selectFacts()])
  return {
    targets,
    theme: th,
    facts: facts.map(f => ({ text: f.text, category: f.category })),
    followUp: followUp && { text: followUp.text, category: followUp.category },
    band,
    success: successFor(targets),
  }
}
