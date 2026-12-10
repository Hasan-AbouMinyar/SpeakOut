// The one door to localStorage. Reads never throw (blocked storage, private mode), writes never throw either:
// a full quota is reported once to whoever listens (App shows a toast) instead of crashing a screen.

/** The little part of Storage we use, so the pure logic can be tested with a Map. */
export type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const localKV = (): KV | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }

const fullListeners = new Set<() => void>()
/** Called when a write fails because storage is full. Returns the unsubscribe. */
export function onStorageFull(f: () => void) { fullListeners.add(f); return () => { fullListeners.delete(f) } }

export const isQuotaError = (e: unknown) =>
  !!e && typeof e === 'object' && /quota/i.test(`${(e as { name?: unknown }).name} ${(e as { message?: unknown }).message}`)

export function safeGet(key: string, kv: KV | null = localKV()): string | null {
  try { return kv?.getItem(key) ?? null } catch { return null }
}

/** true when written. A full quota tells the listeners; any other failure (blocked storage) is silent. */
export function safeSet(key: string, value: string, kv: KV | null = localKV()): boolean {
  try {
    if (!kv) return false
    kv.setItem(key, value)
    return true
  } catch (e) {
    if (isQuotaError(e)) fullListeners.forEach(f => f())
    return false
  }
}

export function safeRemove(key: string, kv: KV | null = localKV()) {
  try { kv?.removeItem(key) } catch { /* blocked: nothing to remove */ }
}

/** Typed JSON value; the fallback when missing or unreadable. */
export function getJSON<T>(key: string, fallback: T, kv: KV | null = localKV()): T {
  const raw = safeGet(key, kv)
  if (raw == null) return fallback
  try { return JSON.parse(raw) as T } catch { return fallback }
}

export const setJSON = (key: string, value: unknown, kv: KV | null = localKV()) => safeSet(key, JSON.stringify(value), kv)

// Persistent storage is asked once, after the first model download (storage.persistAfterFirstDownload, 4D), not at start-up.
