// Client for the on-device grammar corrector (corrector.worker.ts). Never blocks the call screen: warmCorrector()
// loads the model in the background during the call, and checkLines() reads your sentences after it within a time
// budget (a partial check is still a check). Skipped on low-memory devices and data-saver, like the other models.
import { sentencesOf, summarise, type Accuracy } from '../domain/learner/accuracy'

type Reply = { id: number; ok: boolean; text?: string }
let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: Reply) => void>()
let state: 'off' | 'loading' | 'ready' | 'error' = 'off'
let loaded: Promise<boolean> | null = null

function call(msg: { type: 'load' | 'fix'; text?: string }): Promise<Reply> {
  if (!worker) {
    worker = new Worker(new URL('./corrector.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id) }
    worker.onerror = () => { state = 'error'; for (const r of waiting.values()) r({ id: 0, ok: false }); waiting.clear() }
  }
  const id = ++seq
  return new Promise(res => { waiting.set(id, res); worker!.postMessage({ id, ...msg }) })
}

export const correctorAble = () => {
  if (typeof navigator === 'undefined' || typeof Worker === 'undefined') return false
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return !(n.deviceMemory && n.deviceMemory < 4) && !n.connection?.saveData
}

/** Start loading the model (once). Call it when a call starts: it is ready by the time the call ends. */
export function warmCorrector(): Promise<boolean> {
  if (loaded) return loaded
  if (!correctorAble()) return Promise.resolve(false)
  state = 'loading'
  loaded = call({ type: 'load' }).then(r => { state = r.ok ? 'ready' : 'error'; if (!r.ok) loaded = null; return r.ok }, () => { state = 'error'; loaded = null; return false })
  return loaded
}

export const correctorState = () => state

/**
 * Your lines → the accuracy of the call, or null when the model can't run here.
 * Waits for the model up to `loadMs`, then checks sentences until `budgetMs` is spent (the rest are left out).
 */
export async function checkLines(lines: readonly string[], { loadMs = 20_000, budgetMs = 25_000, onProgress }: { loadMs?: number; budgetMs?: number; onProgress?: (done: number, of: number) => void } = {}): Promise<Accuracy | null> {
  const sentences = sentencesOf(lines)
  if (!sentences.length) return null
  const ok = await Promise.race([warmCorrector(), new Promise<false>(r => setTimeout(() => r(false), loadMs))])
  if (!ok) return null
  const end = Date.now() + budgetMs
  const pairs: { said: string; better: string }[] = []
  for (const said of sentences) {
    if (Date.now() > end) break
    const r = await call({ type: 'fix', text: said })
    if (!r.ok || r.text === undefined) break
    pairs.push({ said, better: r.text })
    onProgress?.(pairs.length, sentences.length)
  }
  return pairs.length ? summarise(pairs) : null
}

/** One sentence corrected, or null when the model isn't ready here or takes too long (decide without it). */
export async function correctOne(text: string, { loadMs = 4000, timeoutMs = 5000 }: { loadMs?: number; timeoutMs?: number } = {}): Promise<string | null> {
  if (!text.trim()) return null
  const ok = await Promise.race([warmCorrector(), new Promise<false>(r => setTimeout(() => r(false), loadMs))])
  if (!ok) return null
  const r = await Promise.race([call({ type: 'fix', text }), new Promise<null>(r => setTimeout(() => r(null), timeoutMs))])
  return r && r.ok && r.text !== undefined ? r.text : null
}
