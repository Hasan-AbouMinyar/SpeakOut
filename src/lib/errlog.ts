// A small error ring log: the last 50 crashes and rejected promises, kept in localStorage so they survive a reload.
// Nothing leaves the device. The pure part (toRow, pushRow) is unit-tested; the rest is a thin storage wrapper.
import { getJSON, setJSON } from './prefs'

export type ErrRow = { at: number; where: string; msg: string; stack?: string }

export const ERR_KEY = 'run.errlog'
export const ERR_MAX = 50
/** The friendly line shown on the crash card and in the toast. */
export const ERR_SAVED = 'صار خطأ، تقدّمك محفوظ'

/** Any thrown value becomes one short row (message capped, stack trimmed). */
export function toRow(where: string, err: unknown, at = Date.now()): ErrRow {
  const e = err instanceof Error ? err : null
  const msg = (e ? `${e.name}: ${e.message}` : typeof err === 'string' ? err : safeJson(err)).slice(0, 300)
  const stack = e?.stack?.split('\n').slice(0, 6).join('\n')
  return stack ? { at, where, msg, stack } : { at, where, msg }
}

/** Append and keep only the newest `max` rows. */
export function pushRow(rows: ErrRow[], row: ErrRow, max = ERR_MAX): ErrRow[] {
  const next = [...rows, row]
  return next.length > max ? next.slice(next.length - max) : next
}

function safeJson(v: unknown): string {
  try { return JSON.stringify(v) ?? String(v) } catch { return String(v) }
}

export function readErrors(): ErrRow[] {
  const v = getJSON<unknown>(ERR_KEY, [])
  return Array.isArray(v) ? v : []
}

/** Record an error. Never throws: logging must not cause a second crash. */
export function logError(where: string, err: unknown) {
  setJSON(ERR_KEY, pushRow(readErrors(), toRow(where, err))) // never throws: storage full or blocked drops it
  console.error(`[${where}]`, err)
}

/** A lazy screen's file could not be fetched (offline, or a new deploy removed it). React.lazy remembers the failure,
 *  so only a reload helps. Chrome, Firefox and Safari word it differently. */
export function isChunkError(err: unknown): boolean {
  const m = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  return /dynamically imported module|Importing a module script failed|Loading (CSS )?chunk|module script/i.test(m)
}

/** Cancelled work (an aborted fetch, a stopped clip) is not a failure worth alarming the learner about. */
export function isQuiet(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError'
}

/** Window-level catchers: uncaught errors are logged; rejected promises are logged and reported (for a toast). */
export function catchGlobalErrors(onRejection: () => void): () => void {
  const onError = (e: ErrorEvent) => logError('window', e.error ?? e.message)
  const onReject = (e: PromiseRejectionEvent) => { logError('promise', e.reason); if (!isQuiet(e.reason)) onRejection() }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onReject)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onReject)
  }
}
