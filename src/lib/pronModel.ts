// Client for the on-device phoneme model (was lib/sounds.ts, 04 §5.16): opt-in, lazy, never blocks a run.
import { useEffect, useState } from 'react'
import { analyseLine, checkStress, type ModelOutput } from '../domain/pronunciation/analyse'
import { compareProsody, type ProsodyResult } from '../domain/pronunciation/prosody'
import { loadDict, type WordSound } from './phonemes'
import { nativeClip } from './voice'
import { safeGet, safeSet } from './prefs'
import { persistAfterFirstDownload } from './storage'

const KEY = 'the-run-sounds'
export const soundsOn = () => safeGet(KEY) === 'on'
export function setSoundsOn(on: boolean) {
  safeSet(KEY, on ? 'on' : 'off')
  if (on) warmSounds()
  emit()
}

type Status = { state: 'off' | 'loading' | 'ready' | 'error'; progress: number }
let status: Status = { state: 'off', progress: 0 }
const subs = new Set<(s: Status) => void>()
const emit = () => subs.forEach(f => f({ ...status }))
const set = (s: Partial<Status>) => { status = { ...status, ...s }; emit() }

export const soundsStatus = () => ({ ...status })

export function useSoundsStatus() {
  const [s, setS] = useState(status)
  useEffect(() => { subs.add(setS); return () => { subs.delete(setS) } }, [])
  return s
}

type Reply = {
  ok: boolean; error?: string; vocab?: string[]
  tokens?: string[]; lp?: Float32Array; T?: number; V?: number; blank?: number; pitch?: Float32Array; energy?: Float32Array
}
let worker: Worker | null = null
let vocab: string[] | null = null
let seq = 0
const waiting = new Map<number, (m: Reply) => void>()

function call(type: 'load' | 'run', audio?: Float32Array) {
  if (!worker) {
    worker = new Worker(new URL('./phoneme.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => {
      if (e.data.type === 'progress') { set({ progress: e.data.value }); return }
      waiting.get(e.data.id)?.(e.data)
      waiting.delete(e.data.id)
    }
  }
  const id = ++seq
  return new Promise<Reply>(res => {
    waiting.set(id, res)
    worker!.postMessage({ id, type, audio }, audio ? [audio.buffer] : [])
  })
}

/** Start downloading / loading the model in the background (only when the learner turned it on). */
export function warmSounds() {
  if (status.state === 'ready' || status.state === 'loading') return
  set({ state: 'loading' })
  call('load').then(r => {
    if (r.ok && r.vocab) vocab = r.vocab
    set({ state: r.ok ? 'ready' : 'error' })
    // The first big download is the moment to ask the browser to keep our data (not at app start, 4D).
    if (r.ok) void persistAfterFirstDownload().catch(() => {})
  })
}

/** Any recorded clip → 16 kHz mono floats (what the model was trained on). */
async function to16k(blob: Blob) {
  const buf = await blob.arrayBuffer()
  const ctx = new AudioContext()
  const decoded = await ctx.decodeAudioData(buf).finally(() => ctx.close())
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000)
  const src = off.createBufferSource()
  src.buffer = decoded
  src.connect(off.destination)
  src.start()
  return (await off.startRendering()).getChannelData(0)
}

export type LineSounds = { words: WordSound[]; pitch: Float32Array }

async function run(blob: Blob, words: string[]): Promise<LineSounds | null> {
  const [audio, dict] = await Promise.all([to16k(blob), loadDict()])
  if (audio.length < 16000 * 0.3 || !vocab) return null
  const r = await call('run', new Float32Array(audio))
  if (!r.ok || !r.tokens?.length || !r.lp) return null
  const out: ModelOutput = { tokens: r.tokens, lp: { data: r.lp, T: r.T!, V: r.V!, blank: r.blank! }, pitch: r.pitch!, energy: r.energy! }
  return { words: analyseLine(words, dict, out, vocab), pitch: out.pitch }
}

/** Sound-by-sound (and stress) report for every word of the line, or null if the model isn't on/ready. */
export async function analyseSounds(blob: Blob, words: string[]): Promise<LineSounds | null> {
  if (!soundsOn() || status.state !== 'ready') return null
  try { return await run(blob, words) } catch { return null }
}

/**
 * The native voice reads the same line; the same analysis runs on it. Then:
 * • melody: yours vs theirs (null for lines under 3 words),
 * • stress: your words with the verdict filled in (see checkStress).
 */
export async function compareWithNative(text: string, words: string[], mine: LineSounds): Promise<{ melody: ProsodyResult | null; words: WordSound[] } | null> {
  const spans = (w: WordSound[]) => (w.every(x => x.start !== undefined && x.end !== undefined) ? w.map(x => ({ start: x.start!, end: x.end! })) : null)
  const you = spans(mine.words)
  if (!you) return null
  try {
    const clip = await nativeClip(text)
    const nat = clip && (await run(clip, words))
    const native = nat && spans(nat.words)
    if (!nat || !native) return null
    return {
      melody: words.length >= 3 ? compareProsody(mine.pitch, you, nat.pitch, native) : null,
      words: mine.words.map((w, i) => ({ ...w, stress: checkStress(w.stress, nat.words[i]?.stress) })),
    }
  } catch { return null }
}
