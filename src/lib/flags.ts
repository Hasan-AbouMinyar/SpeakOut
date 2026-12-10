// Feature flags for the conditional model trials (5E, docs/plan/trials.md). Every flag is OFF by default:
// with nothing set, the app behaves exactly as before. Browser flags live in localStorage under one key
// (`run.flags`, JSON); server flags come from the environment (the server cannot read the learner's storage).
import { getJSON, localKV, type KV } from './prefs'

export type SttLocal = 'off' | 'tiny' | 'base'

export type Flags = {
  /** Local Moonshine STT for browsers with no Web Speech (Level B draft only; the Judge still decides). */
  sttLocalMoonshine: SttLocal
  /** Hands-free VAD — reserved; needs a new dependency, so nothing reads it yet. */
  vadHandsFree: boolean
}

export const FLAGS_KEY = 'run.flags'
export const DEFAULT_FLAGS: Readonly<Flags> = Object.freeze({ sttLocalMoonshine: 'off', vadHandsFree: false })

const STT: readonly SttLocal[] = ['off', 'tiny', 'base']

/** Unknown keys and bad values fall back to the default (off): a typo can never switch a trial on. */
export function parseFlags(raw: unknown): Flags {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    sttLocalMoonshine: STT.includes(o.sttLocalMoonshine as SttLocal) ? (o.sttLocalMoonshine as SttLocal) : DEFAULT_FLAGS.sttLocalMoonshine,
    vadHandsFree: o.vadHandsFree === true,
  }
}

export const readFlags = (kv: KV | null = localKV()): Flags => parseFlags(getJSON<unknown>(FLAGS_KEY, null, kv))

/** The Moonshine model to use, or null when the trial is off. */
export function moonshineModel(f: Flags = readFlags()): string | null {
  if (f.sttLocalMoonshine === 'off') return null
  return `onnx-community/moonshine-${f.sttLocalMoonshine}-ONNX`
}

/** Local STT only where the browser has no live recognizer (Firefox/Safari) and the flag is on. */
export const wantsLocalStt = (webSpeech: boolean, f: Flags = readFlags()) => !webSpeech && moonshineModel(f) !== null

/** Moonshine stops early unless told how long to go on (trials.md: fixes the cut last word). */
export const moonshineMaxTokens = (seconds: number) => Math.ceil(Math.max(0, seconds) * 6.5) + 4

// ---- server side ----

/** `TTS_KOKORO_FALLBACK=1|true|on` → Kokoro is tried when Edge TTS fails. Anything else (or unset) → off. */
export const kokoroFallbackOn = (env: Record<string, string | undefined> = {}) =>
  /^(1|true|on|yes)$/i.test((env.TTS_KOKORO_FALLBACK ?? '').trim())

export const KOKORO_DEFAULT_URL = 'http://127.0.0.1:5179'
export const kokoroUrl = (env: Record<string, string | undefined> = {}) => (env.KOKORO_URL ?? '').trim() || KOKORO_DEFAULT_URL
