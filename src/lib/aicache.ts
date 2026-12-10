// Same question → same answer, without asking the AI again. Kept in IndexedDB, with an expiry.
// Used for answers that don't depend on the moment (rephrasings, sentence analysis), never for judging new speech.
import { db } from './db'

/** Short stable key for long inputs (FNV-1a, 2 × 32 bit). */
export function hashKey(s: string) {
  let a = 0x811c9dc5, b = 0x01000193 ^ s.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x5bd1e995)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

const inflight = new Map<string, Promise<unknown>>()

export async function cached<T>(key: string, days: number, ask: () => Promise<T>): Promise<T> {
  const now = Date.now()
  const hit = await db.cache.get(key).catch(() => undefined)
  if (hit && hit.until > now) return hit.value as T
  if (inflight.has(key)) return inflight.get(key) as Promise<T>
  const p = ask().then(async value => {
    await db.cache.put({ key, value, at: now, until: now + days * 86_400_000 }).catch(() => {})
    return value
  }).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** Drop expired answers (called once at start-up, cheap: one indexed range delete). */
export const pruneCache = () => db.cache.where('until').below(Date.now()).delete().catch(() => 0)
