// What the app keeps on this device, in plain numbers: total use vs. quota, whether the browser promised to keep it,
// and how big the downloaded voice/sound models are. Clearing only ever touches the model files we downloaded
// (one cache, one repo): never progress, phrases or backups. Every call is safe where an API is missing.
import { safeGet, safeSet } from './prefs'

/** The on-device phoneme model (see server/models.ts ALLOWED_REPOS). */
export const MODEL_REPO = 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX'
/** transformers.js keeps downloaded model files in this Cache Storage bucket. */
export const MODEL_CACHE = 'transformers-cache'

export type Usage = { used: number; quota: number; idb: number | null; caches: number | null }
export type ModelSize = { files: number; bytes: number }

const nav = () => (typeof navigator === 'undefined' ? null : navigator)
const hasCaches = () => typeof caches !== 'undefined'

/** Bytes → short Arabic-friendly label with Latin digits: "240 ميغا", "1.2 جيغا". */
export function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 ك.ب'
  const KB = 1024, MB = KB * 1024, GB = MB * 1024
  if (n >= GB) return `${(n / GB).toFixed(n >= 10 * GB ? 0 : 1)} جيغا`
  if (n >= MB) return `${Math.round(n / MB)} ميغا`
  return `${Math.max(1, Math.round(n / KB))} ك.ب`
}

/** 0..1 share of the quota in use (0 when unknown). */
export const usedShare = (u: Pick<Usage, 'used' | 'quota'>) => (u.quota > 0 ? Math.min(1, u.used / u.quota) : 0)

export async function estimate(): Promise<Usage | null> {
  const s = nav()?.storage
  if (!s?.estimate) return null
  try {
    const e = await s.estimate() as StorageEstimate & { usageDetails?: { indexedDB?: number; caches?: number } }
    return { used: e.usage ?? 0, quota: e.quota ?? 0, idb: e.usageDetails?.indexedDB ?? null, caches: e.usageDetails?.caches ?? null }
  } catch { return null }
}

/** true = the browser will not evict our data under pressure. null = unknown (API missing). */
export async function isPersisted(): Promise<boolean | null> {
  const s = nav()?.storage
  if (!s?.persisted) return null
  try { return await s.persisted() } catch { return null }
}

export async function requestPersist(): Promise<boolean> {
  const s = nav()?.storage
  if (!s?.persist) return false
  try { return await s.persist() } catch { return false }
}

const PERSIST_ASKED = 'the-run-persist-asked'
/** Ask for persistent storage once, right after the first big model download (not at app start). */
export async function persistAfterFirstDownload(): Promise<boolean | null> {
  if (safeGet(PERSIST_ASKED)) return null
  safeSet(PERSIST_ASKED, '1')
  return requestPersist()
}

/** Does this cached request belong to our model repo? Pure, tested. */
export const isModelUrl = (url: string, repo = MODEL_REPO) => url.includes(`/${repo}/`) || url.includes(`${repo}/resolve/`)

/** Size of the downloaded model files (header sizes; never reads 240 MB into memory unless a header is missing on a small file). */
export async function modelSize(repo = MODEL_REPO): Promise<ModelSize | null> {
  if (!hasCaches()) return null
  try {
    if (!(await caches.has(MODEL_CACHE))) return { files: 0, bytes: 0 }
    const c = await caches.open(MODEL_CACHE)
    let files = 0, bytes = 0
    for (const req of await c.keys()) {
      if (!isModelUrl(req.url, repo)) continue
      const r = await c.match(req)
      if (!r) continue
      files++
      const len = Number(r.headers.get('content-length'))
      bytes += Number.isFinite(len) && len > 0 ? len : (await r.blob()).size
    }
    return { files, bytes }
  } catch { return null }
}

/** Delete only this repo's files from the model cache. Returns how many files went. */
export async function clearModel(repo = MODEL_REPO): Promise<number> {
  if (!hasCaches()) return 0
  try {
    if (!(await caches.has(MODEL_CACHE))) return 0
    const c = await caches.open(MODEL_CACHE)
    let n = 0
    for (const req of await c.keys()) if (isModelUrl(req.url, repo) && await c.delete(req)) n++
    return n
  } catch { return 0 }
}

// ---- Reading speed (the voice picker sets it; lib/voice.ts reads it, see Settings handoff) ----
const RATE_KEY = 'the-run-voice-rate'
export const SPEEDS = [0.8, 0.9, 1, 1.1] as const
export type Speed = (typeof SPEEDS)[number]
export function getSpeed(): Speed {
  const v = Number(safeGet(RATE_KEY))
  return (SPEEDS as readonly number[]).includes(v) ? v as Speed : 1
}
export const setSpeed = (v: Speed) => safeSet(RATE_KEY, String(v))
/** speak() takes browser-style rates where 0.92 ≈ normal. */
export const speedToRate = (v: Speed) => Math.round(0.92 * v * 100) / 100
