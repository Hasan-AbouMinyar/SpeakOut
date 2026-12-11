// Client for the on-device meaning model (meaning.worker.ts). Never blocks: warmMeaning() loads it in the
// background, and sameMeaningAs() answers only when the model is ready and quick (else null = "don't know").
// Skipped on low-memory devices and data-saver, like the phoneme model.
import { sameMeaning } from '../domain/learner/meaning'

type Reply = { id: number; ok: boolean; ab?: number; ba?: number }
let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: Reply) => void>()
let state: 'off' | 'loading' | 'ready' | 'error' = 'off'

function call(msg: { type: 'load' | 'pair'; a?: string; b?: string }): Promise<Reply> {
  if (!worker) {
    worker = new Worker(new URL('./meaning.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id) }
  }
  const id = ++seq
  return new Promise(res => { waiting.set(id, res); worker!.postMessage({ id, ...msg }) })
}

const able = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return typeof Worker !== 'undefined' && !(n.deviceMemory && n.deviceMemory < 4) && !n.connection?.saveData
}

/** Start loading the model in the background (once). Safe to call on every review screen. */
export function warmMeaning() {
  if (state !== 'off' || !able()) return
  state = 'loading'
  call({ type: 'load' }).then(r => { state = r.ok ? 'ready' : 'error' }, () => { state = 'error' })
}

export const meaningReady = () => state === 'ready'

/** true = same meaning, false = not, null = the model isn't ready or took too long (decide without it). */
export async function sameMeaningAs(a: string, b: string, timeoutMs = 2500): Promise<boolean | null> {
  if (state !== 'ready' || !a.trim() || !b.trim()) return null
  const late = new Promise<null>(r => setTimeout(() => r(null), timeoutMs))
  const r = await Promise.race([call({ type: 'pair', a, b }), late])
  return r && r.ok && r.ab !== undefined && r.ba !== undefined ? sameMeaning(r.ab, r.ba) : null
}
