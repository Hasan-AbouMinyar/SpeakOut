// Adapter: «مكالمة خفيفة» (level B, 06 §6.2) — chain-core wired to parts we already have, nothing new to pay for:
//   ear   = the browser recognizer (lib/speech) while the recorder runs; if it heard nothing → the Judge (Gemini → Groq)
//   brain = askJSON (Gemini chain → Groq) with Ava's composed instruction + the last 12 turns
//   voice = lib/voice (edge-tts → speechSynthesis), sentence by sentence
// 5E trial (flag `sttLocalMoonshine`, OFF by default): with no Web Speech (Firefox/Safari), the clip is first
// transcribed on the device by Moonshine; an empty/failed local pass still goes to the Judge as before.
import { askJSON } from '../lib/gemini'
import { micStream } from '../lib/mic'
import { LiveSpeech, Recorder, speechSupported } from '../lib/speech'
import { prefetchSpeech, speak, stopSpeaking, voiceMouth } from '../lib/voice'
import { judge } from './judge'
import { moonshineMaxTokens, moonshineModel, readFlags, wantsLocalStt, type Flags } from '../lib/flags'
import { CHAIN_SCHEMA, makeChainTalk, THINK_TIMEOUT_MS, type ChainReply, type Ear } from './chain-core'
import type { SpeechToSpeech } from '../ports/speech'

const BRAIN_MODEL = 'gemini-3.5-flash'

type Hear = (blob: Blob) => Promise<string>

/** Budget for the local pass (includes the first model download); the model keeps loading in the background. */
export const LOCAL_STT_TIMEOUT_MS = 15_000

/** What the learner said this turn: live words first, then (flag on, no Web Speech) Moonshine, then the Judge. */
export async function hearTurn(
  said: string,
  blob: Blob | null,
  o: { webSpeech: boolean; flags?: Flags; local: Hear; judge: Hear; localTimeoutMs?: number },
): Promise<string> {
  if (said.trim() || !blob?.size) return said
  if (wantsLocalStt(o.webSpeech, o.flags ?? readFlags())) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      // A slow first download or a dead worker must never stall the turn: past the budget the Judge hears it.
      const late = new Promise<string>((_, rej) => { timer = setTimeout(() => rej(new Error('stt timeout')), o.localTimeoutMs ?? LOCAL_STT_TIMEOUT_MS) })
      const t = (await Promise.race([o.local(blob), late])).trim()
      if (t) return t
    } catch { /* model failed to load/run or was too slow: the Judge takes over */ } finally { clearTimeout(timer) }
  }
  return o.judge(blob)
}

/** Any recorded clip → 16 kHz mono floats + its length in seconds. */
async function to16k(blob: Blob) {
  const ctx = new AudioContext()
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer()).finally(() => ctx.close())
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000)
  const src = off.createBufferSource()
  src.buffer = decoded
  src.connect(off.destination)
  src.start()
  return { audio: (await off.startRendering()).getChannelData(0), seconds: decoded.duration }
}

let sttWorker: Worker | null = null
let sttSeq = 0
/** Moonshine in its own instance of the model worker (the phoneme model is never loaded there). */
async function moonshineHear(blob: Blob): Promise<string> {
  const model = moonshineModel()
  if (!model) return ''
  const { audio, seconds } = await to16k(blob)
  sttWorker ??= new Worker(new URL('../lib/phoneme.worker.ts', import.meta.url), { type: 'module' })
  const w = sttWorker
  const id = ++sttSeq
  return new Promise<string>((res, rej) => {
    const done = () => { w.removeEventListener('message', on); w.removeEventListener('error', fail) }
    const on = (e: MessageEvent<{ id: number; ok: boolean; text?: string; error?: string }>) => {
      if (e.data?.id !== id) return
      done()
      if (e.data.ok) res(e.data.text ?? '')
      else rej(new Error(e.data.error ?? 'stt failed'))
    }
    // The worker itself crashed (script/import error): drop it so the next turn starts a fresh one.
    const fail = () => { done(); if (sttWorker === w) { sttWorker = null; w.terminate() } rej(new Error('stt worker error')) }
    w.addEventListener('message', on)
    w.addEventListener('error', fail)
    w.postMessage({ id, type: 'stt', audio, model, maxNewTokens: moonshineMaxTokens(seconds) }, [audio.buffer as ArrayBuffer])
  })
}

/** The mic for this call, or null (no mic / denied → the call is typed). */
async function webEar(): Promise<Ear | null> {
  try { await micStream() } catch { return null }
  let rec: Recorder | null = null
  let web: LiveSpeech | null = null
  const drop = () => { web?.stop(); web = null; const r = rec; rec = null; return r }
  return {
    async start() {
      drop()?.stop().catch(() => {})
      rec = new Recorder()
      await rec.start()
      if (speechSupported()) { web = new LiveSpeech(() => {}); web.start() }
    },
    async stop() {
      const said = web?.text() ?? ''
      const r = drop()
      const blob = r ? await r.stop() : null
      return hearTurn(said, blob, { webSpeech: speechSupported(), local: moonshineHear, judge: async b => (await judge.hear(b)).text })
    },
    cancel() { void drop()?.stop().catch(() => {}) },
  }
}

export const chainTalk: SpeechToSpeech = makeChainTalk({
  ask: (system, input) => askJSON<ChainReply>(BRAIN_MODEL, system, input, CHAIN_SCHEMA, { timeoutMs: THINK_TIMEOUT_MS }),
  say: (text, voice) => speak(text, { voice }),
  hush: stopSpeaking,
  warm: (text, voice) => prefetchSpeech(text, 1, voice),
  ear: webEar,
  mouth: voiceMouth,
})
