// Professional voices, served by the local dev server (keys never reach the browser).
// Engine chain: ElevenLabs (only if ELEVENLABS_API_KEY is set) → Microsoft Edge neural voices (free, no key).
// Every answer carries per-word timings, so the page can light up each word exactly as it is spoken.
// Results are cached on disk: a line is synthesised once, then plays instantly forever.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'

export type TtsWord = { text: string; start: number; end: number } // seconds
export type TtsResult = { audio: string; mime: string; words: TtsWord[]; engine: string; voice: string } // audio = base64

export const EDGE_VOICES = ['en-US-AvaNeural', 'en-US-AndrewNeural', 'en-US-EmmaNeural', 'en-US-BrianNeural', 'en-GB-SoniaNeural', 'en-GB-RyanNeural']

// ---- Daily meter: synthesised (uncached) lines, Edge failures, and how often the browser voice had to take over. ----
export type TtsStats = { day: string; synth: number; cached: number; edgeFail: number; fallback: number; elevenFail: number; lastError: string | null }
const today = () => new Date().toISOString().slice(0, 10)
const fresh = (): TtsStats => ({ day: today(), synth: 0, cached: 0, edgeFail: 0, fallback: 0, elevenFail: 0, lastError: null })
let stats = fresh()
const bump = () => { if (stats.day !== today()) stats = fresh(); return stats }
/** Today's counters (reset at UTC midnight). `ok` = Edge answered every uncached line today. */
export const ttsStats = () => { const s = bump(); return { ...s, ok: s.fallback === 0 } }
/** Test hook. */
export const resetTtsStats = () => { stats = fresh() }

async function edge(text: string, voice: string, rate: string): Promise<TtsResult> {
  const tts = new MsEdgeTTS()
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true })
    const { audioStream, metadataStream } = tts.toStream(text, { rate })
    const chunks: Buffer[] = []
    const words: TtsWord[] = []
    audioStream.on('data', (d: Buffer) => chunks.push(d))
    metadataStream?.on('data', (d: Buffer) => {
      try {
        for (const m of JSON.parse(d.toString()).Metadata ?? []) {
          if (m.Type !== 'WordBoundary') continue
          const start = m.Data.Offset / 1e7, dur = m.Data.Duration / 1e7 // 100-ns ticks → seconds
          words.push({ text: m.Data.text.Text, start, end: start + dur })
        }
      } catch { /* partial frame */ }
    })
    await new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('edge tts timeout')), 15000)
      audioStream.on('end', () => { clearTimeout(t); res() })
      audioStream.on('error', e => { clearTimeout(t); rej(e) })
    })
    const audio = Buffer.concat(chunks)
    if (!audio.length) throw new Error('edge tts returned no audio')
    return { audio: audio.toString('base64'), mime: 'audio/mpeg', words: words.sort((a, b) => a.start - b.start), engine: 'edge', voice }
  } finally {
    tts.close()
  }
}

async function eleven(text: string, key: string, voiceId: string, rate: number): Promise<TtsResult> {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5', voice_settings: { speed: Math.min(1.2, Math.max(0.7, rate)) } }),
  })
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}`)
  const j: any = await r.json()
  // Character timings → word timings.
  const a = j.alignment ?? j.normalized_alignment
  const words: TtsWord[] = []
  if (a?.characters) {
    let cur: TtsWord | null = null
    a.characters.forEach((c: string, i: number) => {
      if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; return }
      if (!cur) cur = { text: '', start: a.character_start_times_seconds[i], end: 0 }
      cur.text += c
      cur.end = a.character_end_times_seconds[i]
    })
    if (cur) words.push(cur)
  }
  return { audio: j.audio_base64, mime: 'audio/mpeg', words, engine: 'elevenlabs', voice: voiceId }
}

export function makeTts(cacheDir: string, env: Record<string, string>) {
  const elevenKey = env.ELEVENLABS_API_KEY || ''
  const elevenVoice = env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb'
  let elevenDown = 0 // after a failure (quota), skip ElevenLabs for 10 minutes
  const mem = new Map<string, TtsResult>()

  return async function synth(text: string, voice: string, rate: number): Promise<TtsResult> {
    const clean = text.replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600)
    const useEleven = elevenKey && Date.now() > elevenDown
    const id = createHash('sha1').update(`${useEleven ? 'el:' + elevenVoice : voice}|${rate}|${clean}`).digest('hex')
    if (mem.has(id)) { bump().cached++; return mem.get(id)! }
    const file = join(cacheDir, `${id}.json`)
    try {
      const hit = JSON.parse(await readFile(file, 'utf8')) as TtsResult
      mem.set(id, hit)
      bump().cached++
      return hit
    } catch { /* not cached yet */ }

    let res: TtsResult | null = null
    if (useEleven) {
      try { res = await eleven(clean, elevenKey, elevenVoice, rate) } catch (e) { elevenDown = Date.now() + 600_000; bump().elevenFail++; stats.lastError = String((e as Error)?.message ?? e) }
    }
    if (!res) {
      const r = Math.round((rate - 1) * 100)
      const pct = `${r >= 0 ? '+' : ''}${r}%`
      try { res = await edge(clean, voice, pct) } catch (e) {
        bump().edgeFail++; stats.lastError = String((e as Error)?.message ?? e)
        try { res = await edge(clean, voice, pct) } // one retry
        catch (e2) { bump().fallback++; stats.lastError = String((e2 as Error)?.message ?? e2); throw e2 } // the page falls back to the browser voice
      }
    }
    bump().synth++
    mem.set(id, res)
    await mkdir(cacheDir, { recursive: true })
    await writeFile(file, JSON.stringify(res)).catch(() => {})
    return res
  }
}
