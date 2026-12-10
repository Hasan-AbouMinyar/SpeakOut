// The app server's side of the Kokoro fallback (5E). server/tts.ts calls `kokoroFallback` ONLY after Edge has
// failed twice; with TTS_KOKORO_FALLBACK unset it returns null at once and nothing changes.
// Kokoro gives no word timings, so they are estimated (duration shared by syllable count) → engine 'kokoro-approx'.
import { kokoroFallbackOn, kokoroUrl } from '../../src/lib/flags'

export type KokoroWord = { text: string; start: number; end: number }
export type KokoroResult = { audio: string; mime: string; words: KokoroWord[]; engine: 'kokoro-approx'; voice: string }

const VOICE = 'af_heart'
const TIMEOUT_MS = 20_000

const syllables = (w: string) => Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, '').replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length)

/** Word timings spread over the clip by syllable weight (good enough to light words up roughly in step). */
export function estimateWords(text: string, duration: number): KokoroWord[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length || !(duration > 0)) return []
  const weights = words.map(syllables)
  const total = weights.reduce((a, b) => a + b, 0)
  let t = 0
  return words.map((w, i) => {
    const d = (weights[i] / total) * duration
    const out = { text: w, start: +t.toFixed(3), end: +(t + d).toFixed(3) }
    t += d
    return out
  })
}

/** WAV header → seconds (used when the process did not send x-duration). */
function wavSeconds(buf: Uint8Array): number {
  if (buf.length < 44) return 0
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const byteRate = v.getUint32(28, true)
  return byteRate ? (buf.length - 44) / byteRate : 0
}

/** null when the flag is off, the process is not running, or it failed — the caller then keeps its old behaviour. */
export async function kokoroFallback(
  text: string,
  rate = 1,
  env: Record<string, string | undefined> = typeof process === 'undefined' ? {} : process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<KokoroResult | null> {
  if (!kokoroFallbackOn(env)) return null
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return null
  try {
    const r = await fetchImpl(`${kokoroUrl(env)}/tts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: clean, voice: VOICE, speed: rate }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!r.ok) return null
    const buf = new Uint8Array(await r.arrayBuffer())
    if (!buf.length) return null
    const duration = Number(r.headers.get('x-duration')) || wavSeconds(buf)
    return { audio: Buffer.from(buf).toString('base64'), mime: 'audio/wav', words: estimateWords(clean, duration), engine: 'kokoro-approx', voice: VOICE }
  } catch {
    return null
  }
}
