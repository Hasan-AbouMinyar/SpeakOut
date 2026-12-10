// Budgets: the free AI quota is shared by everything, so the app spends it on purpose and shows you where it stands.
// Pure logic only.

/** Local calendar day, e.g. "2026-12-07": usage resets at your midnight, not UTC. */
export const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export type Usage = { day: string; ai: Record<string, { ok: number; fail: number }>; liveSec: number; calls: number }
export const emptyUsage = (now: number): Usage => ({ day: dayKey(now), ai: {}, liveSec: 0, calls: 0 })

/** Yesterday's numbers never leak into today. */
export const freshUsage = (u: Usage | null, now: number): Usage => (u && u.day === dayKey(now) ? u : emptyUsage(now))

export function countRequest(u: Usage, model: string, ok: boolean): Usage {
  const cur = u.ai[model] ?? { ok: 0, fail: 0 }
  return { ...u, ai: { ...u.ai, [model]: ok ? { ...cur, ok: cur.ok + 1 } : { ...cur, fail: cur.fail + 1 } } }
}

export const totalRequests = (u: Usage) => Object.values(u.ai).reduce((n, m) => n + m.ok + m.fail, 0)

/** One live call: a gentle warning a minute before the cap, then a clean end (the review is kept).
 * Owner decision: stays at 540s (under one ~10 min Live connection) until session resumption (ADR-003)
 * is proven on a real call across goAway; then raise it back to 12 * 60. */
export const CALL_CAP_SEC = 540
export function callPhase(elapsedSec: number, capSec = CALL_CAP_SEC): 'ok' | 'warn' | 'end' {
  if (elapsedSec >= capSec) return 'end'
  if (elapsedSec >= capSec - 60) return 'warn'
  return 'ok'
}

/** Daily live minutes: null budget = no limit. */
export function liveLeft(usedSec: number, budgetMin: number | null): { leftMin: number | null; over: boolean } {
  if (budgetMin == null) return { leftMin: null, over: false }
  const left = budgetMin * 60 - usedSec
  return { leftMin: Math.max(0, Math.floor(left / 60)), over: left <= 0 }
}

export type BenchReason = 'quota' | 'busy' | 'gone'
export type ModelState = { model: string; state: 'ok' | BenchReason; back: number | null }

/** Each model: free now, busy for a moment, out of today's quota, or gone (unknown/retired). */
export function modelStates(models: string[], bench: Record<string, number>, why: Record<string, BenchReason>, now: number): ModelState[] {
  return models.map(model => {
    const until = bench[model] ?? 0
    if (until <= now) return { model, state: 'ok', back: null }
    const reason = why[model] ?? (until - now > 3600_000 ? 'quota' : 'busy')
    return { model, state: reason, back: until }
  })
}

/** The big models are all out for the day (the light ones may still answer): when they're back, or null. */
export function mainOutUntil(states: ModelState[], main: string[]): number | null {
  const m = states.filter(s => main.includes(s.model))
  if (!m.length || m.some(s => s.state === 'ok' || s.state === 'busy')) return null
  const backs = m.map(s => s.back).filter((b): b is number => b != null)
  return backs.length ? Math.min(...backs) : null
}
