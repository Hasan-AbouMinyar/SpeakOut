// The run's bridge to the one phrase bank (ADR-005): its weapons come from pickTargets and its phrases go to db.phrases,
// never to the frozen State.bag/pending/graduated. Lives as long as the run does (R3.8 takes the run apart).
import type { Band } from '../domain/learner/cefr'
import { addPhrases, db, markPhrasesUsed, pickTargets, type MinedPhrase } from './db'
import type { Weapon } from './store'

/** Two weapons, one per wave: a phrase still being learned first; wave 2 carries an owned one when it is due (an ambush). */
export function loadoutOf(due: readonly Pick<MinedPhrase, 'text' | 'ar' | 'hint' | 'status'>[]): [Weapon | null, Weapon | null] {
  const weapon = (p: (typeof due)[number] | undefined, kind: Weapon['kind']): Weapon | null =>
    p ? { phrase: p.text, hint: p.hint || p.ar, kind } : null
  const learning = due.filter(p => p.status !== 'owned')
  const owned = due.find(p => p.status === 'owned')
  return [weapon(learning[0], 'bag'), owned ? weapon(owned, 'ambush') : weapon(learning[1], 'bag')]
}

export const loadWeapons = async (band: Band | null) => loadoutOf(await pickTargets(band, null, 4))

/** New phrases from the analysis go to the bank (duplicates ignored). */
export const bankAnalysisPhrases = (newPhrases: readonly { phrase: string; hint: string }[]) =>
  addPhrases(newPhrases.map(n => ({ text: n.phrase, ar: '', hint: n.hint, source: 'run' as const })))

/** Weapons you used in your own words: graded "used"; returns the ones that became yours with this run. */
export async function markWeaponsUsed(used: readonly string[]): Promise<string[]> {
  if (!used.length) return []
  const owned = async () => new Set((await db.phrases.where('text').anyOfIgnoreCase([...used]).toArray()).filter(p => p.status === 'owned').map(p => p.text.toLowerCase()))
  const before = await owned()
  await markPhrasesUsed([...used])
  const after = await owned()
  return used.filter(u => after.has(u.toLowerCase()) && !before.has(u.toLowerCase()))
}
