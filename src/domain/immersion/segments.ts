// Immersion: turn real English (a YouTube video, an audio file, a text, a podcast) into
// sentences you can play one by one, shadow, and save. Pure logic only: no React, no network.

/** One sentence of the source, with where it sits in the media (seconds) when there is media. */
export type Segment = {
  en: string
  ar: string
  note: string // short Arabic analysis: the grammar/phrase worth noticing
  chunks: { text: string; ar: string }[] // phrases worth stealing
  start?: number
  end?: number
  speaker?: 'A' | 'B'
}

/** "1:02", "01:02:03", "75", "75s", 75 → seconds. Anything else → null. */
export function parseClock(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null
  if (typeof v !== 'string') return null
  const s = v.trim().replace(/s$/i, '')
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s)
  const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/)
  if (!m) return null
  return (+(m[1] ?? 0)) * 3600 + (+m[2]) * 60 + parseFloat(m[3])
}

/** 75.4 → "1:15" */
export const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(r).padStart(2, '0')}`
}

/** The 11-character video id from any YouTube link (watch, youtu.be, shorts, embed, live), or null. */
export function youtubeId(url: string): string | null {
  const u = url.trim()
  const m = u.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/)
  return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(u) ? u : null
}

const ABBR = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|U\.S|U\.K|a\.m|p\.m|No|Inc|Ltd|Co)\.$/i

/** Split text into sentences. Keeps abbreviations (Mr., e.g.) and decimals (3.5) inside a sentence. */
export function splitSentences(text: string): string[] {
  const flat = text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()
  if (!flat) return []
  const out: string[] = []
  let cur = ''
  const parts = flat.split(/(?<=[.!?…]["')\]]?)\s+/)
  for (const p of parts) {
    cur = cur ? `${cur} ${p}` : p
    if (ABBR.test(cur)) continue
    out.push(cur)
    cur = ''
  }
  if (cur) out.push(cur)
  // Very long "sentences" (lists, no punctuation) are cut at commas near the middle so they stay sayable.
  return out.flatMap(s => cutLong(s, 32)).map(s => s.trim()).filter(s => /[a-z]/i.test(s))
}

function cutLong(s: string, max: number): string[] {
  const words = s.split(' ')
  if (words.length <= max) return [s]
  const mid = Math.floor(words.length / 2)
  let best = -1
  for (let d = 0; d < mid; d++) {
    for (const i of [mid + d, mid - d]) if (i > 3 && i < words.length - 3 && /[,;:]$/.test(words[i])) { best = i; break }
    if (best >= 0) break
  }
  const at = best >= 0 ? best + 1 : mid
  return [...cutLong(words.slice(0, at).join(' '), max), ...cutLong(words.slice(at).join(' '), max)]
}

/** Timed words (from a transcript) → timed sentences: a sentence ends at . ? ! or a long pause, or when too long. */
export function wordsToSentences(words: { w: string; s: number; e: number }[], opts = { gap: 0.9, max: 28 }): { en: string; start: number; end: number }[] {
  const out: { en: string; start: number; end: number }[] = []
  let cur: typeof words = []
  const flush = () => {
    if (!cur.length) return
    const en = cur.map(w => w.w.trim()).join(' ').replace(/\s+([,.!?;:])/g, '$1').trim()
    if (/[a-z]/i.test(en)) out.push({ en, start: cur[0].s, end: cur[cur.length - 1].e })
    cur = []
  }
  words.forEach((w, i) => {
    const next = words[i + 1]
    cur.push(w)
    const ends = /[.!?]["')]?$/.test(w.w.trim()) && !ABBR.test(w.w.trim())
    const pause = next ? next.s - w.e >= opts.gap : true
    if ((ends && cur.length >= 3) || (pause && cur.length >= 4) || cur.length >= opts.max) flush()
  })
  flush()
  return out
}

/** Make model-made timed segments safe to play: sorted, no overlaps, no zero-length, ends filled from the next start. */
export function tidyTimes<T extends { start?: number; end?: number }>(segs: T[], duration?: number): T[] {
  const timed = segs.filter(s => s.start != null && Number.isFinite(s.start)).sort((a, b) => a.start! - b.start!)
  return timed.map((s, i) => {
    const next = timed[i + 1]?.start
    let end = s.end != null && s.end > s.start! ? s.end : next ?? s.start! + 4
    if (next != null && end > next) end = next
    if (duration != null) end = Math.min(end, duration)
    return { ...s, end: Math.max(end, s.start! + 0.6) }
  })
}

/** Which segment is playing at time t (the last one that started), or -1. */
export function segmentAt(segs: { start?: number; end?: number }[], t: number): number {
  let at = -1
  for (let i = 0; i < segs.length; i++) if ((segs[i].start ?? Infinity) <= t + 0.05) at = i
  return at
}

/** Same sentence, however it was punctuated or cased: the key for "already saved". */
export const sentenceKey = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Mono PCM → 16-bit WAV file bytes (a saved sentence keeps its real audio, small and playable anywhere). */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2)
  const v = new DataView(out.buffer)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true)
  }
  return out
}

/** Cut [start, end] seconds out of a mono signal and resample it (linear) to `to` Hz, with a little air around it. */
export function sliceResample(data: Float32Array, from: number, start: number, end: number, to = 16000, pad = { before: 0.15, after: 0.3 }): Float32Array {
  const a = Math.max(0, Math.floor((start - pad.before) * from))
  const b = Math.min(data.length, Math.ceil((end + pad.after) * from))
  if (b <= a) return new Float32Array(0)
  const n = Math.floor(((b - a) * to) / from)
  const out = new Float32Array(n)
  const step = from / to
  for (let i = 0; i < n; i++) {
    const x = a + i * step, j = Math.floor(x), f = x - j
    out[i] = (data[j] ?? 0) * (1 - f) + (data[Math.min(j + 1, b - 1)] ?? 0) * f
  }
  return out
}

/** Podcast lines from the model → clean alternating A/B turns. */
export function tidyTurns(turns: { speaker?: string; en?: string; ar?: string }[]): { speaker: 'A' | 'B'; en: string; ar: string }[] {
  return turns
    .map(t => ({ speaker: (/(^|\s)B$/i.test(String(t.speaker ?? '').trim()) ? 'B' : 'A') as 'A' | 'B', en: (t.en ?? '').replace(/\s+/g, ' ').trim(), ar: (t.ar ?? '').trim() }))
    .filter(t => /[a-z]/i.test(t.en))
}
