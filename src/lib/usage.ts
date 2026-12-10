// Today's AI and Live usage, kept on this device (localStorage). See domain/budget for the rules.
import { countRequest, freshUsage, type Usage } from '../domain/budget/budget'
import { getJSON, safeGet, safeSet, setJSON } from './prefs'

const KEY = 'the-run-usage'
const BUDGET_KEY = 'the-run-live-budget'

const read = (): Usage => freshUsage(getJSON<Usage | null>(KEY, null), Date.now())
const write = (u: Usage) => setJSON(KEY, u) // counting is best effort

export const usageToday = read
export const noteRequest = (model: string, ok: boolean) => write(countRequest(read(), model, ok))
export const noteLiveCall = (seconds: number) => { const u = read(); write({ ...u, liveSec: u.liveSec + Math.max(0, Math.round(seconds)), calls: u.calls + 1 }) }

/** Daily live minutes you allow yourself (null = no limit). Default 30: enough for 2–3 real calls. */
export const liveBudget = (): number | null => {
  const v = safeGet(BUDGET_KEY)
  if (v === 'none') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 30
}
export const setLiveBudget = (min: number | null) => safeSet(BUDGET_KEY, min == null ? 'none' : String(min))
