// Gemini Interactions API (v1beta), called through the local proxy in vite.config.ts.
import { blobToBase64 } from './speech'
import { FILLERS, toWords } from './text'
import { mainOutUntil, modelStates, type BenchReason } from '../domain/budget/budget'
import { noteRequest } from './usage'
import { getJSON, setJSON } from './prefs'
// Static cycle by design: the adapter calls geminiHear/groqHear at call time only, never while modules load.
import { judgeWithModel } from '../adapters/judge'
import type { Word } from '../ports/judge'

async function interact(body: Record<string, unknown>, timeoutMs = 30_000) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs) // a hung request must never freeze a run
  try {
    const r = await fetch('/api/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ store: false, ...body }),
      signal: ctl.signal,
    })
    const j = await r.json().catch(() => ({}))
    noteRequest(String(body.model ?? '?'), r.ok)
    if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Gemini ${r.status}`), { status: r.status })
    return j
  } catch (e: any) {
    if (e?.name === 'AbortError') throw Object.assign(new Error('timeout'), { status: 504 })
    throw e
  } finally {
    clearTimeout(t)
  }
}

function outputText(j: any): string {
  const steps: any[] = j?.steps ?? []
  const outs = steps.filter(s => s.type === 'model_output')
  for (let i = outs.length - 1; i >= 0; i--) {
    const t = (outs[i].content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('')
    if (t) return t
  }
  return j?.output_text ?? ''
}

// ---------- Resilient engine ----------
// Free Gemini models often answer "high demand". A run must never die from that, so:
// 1) walk a chain of free Gemini models, 2) fall back to Groq when a key is set, 3) wait and repeat once.

// Free models that answered on this key (Dec 2026). Order: best first, then the light ones.
const GEMINI_CHAIN = ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-flash-latest',
  'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it']
export const isBusy = (e: unknown) =>
  /high demand|overloaded|unavailable|rate|quota|exhausted|429|503|500|timeout|network|failed to fetch/i.test(String((e as Error)?.message ?? e))
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// ---------- Model bench: remember who is out, so a busy model never costs another request ----------
// Daily quota gone → benched until the time Google gives ("retry in 17h25m").
// Busy (503) → benched 90 s. Per-minute limit (429) → benched 65 s. Unknown model → benched for a week.
const BENCH_KEY = 'the-run-bench'
const WHY_KEY = 'the-run-bench-why'
const bench = getJSON<Record<string, number>>(BENCH_KEY, {})
const why = getJSON<Record<string, BenchReason>>(WHY_KEY, {})
const benched = (m: string) => (bench[m] ?? 0) > Date.now()

function benchFor(model: string, e: any) {
  const msg = String(e?.message ?? '')
  let ms = 0
  let reason: BenchReason = 'busy'
  const h = msg.match(/retry in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i)
  const wait = h ? ((+(h[1] || 0)) * 3600 + (+(h[2] || 0)) * 60 + (+(h[3] || 0))) * 1000 : 0
  if (/not found|no longer available|not supported/i.test(msg) || e?.status === 404 || e?.status === 400) { ms = 7 * 86_400_000; reason = 'gone' }
  else if (/per day|daily/i.test(msg)) { ms = Math.max(wait, 3600_000); reason = 'quota' }
  else if (e?.status === 429 || /rate limit|quota/i.test(msg)) ms = Math.max(wait, 65_000)
  else if (e?.status === 503 || /high demand|overloaded|unavailable/i.test(msg)) ms = 90_000
  else if (e?.status === 504 || /timeout/i.test(msg)) ms = 60_000
  if (!ms) return
  bench[model] = Date.now() + ms
  why[model] = reason
  setJSON(BENCH_KEY, bench)
  setJSON(WHY_KEY, why)
}

/** Every text model and its state right now (free / busy / out of today's quota / gone). */
export const modelHealth = () => modelStates(GEMINI_CHAIN, bench, why, Date.now())
/** The big (non-lite) models are all out of today's quota: when the first one is back, else null. */
export const mainModelsBack = () => mainOutUntil(modelHealth(), GEMINI_CHAIN.filter(m => /^gemini-[\d.]+-flash$|flash-latest$/.test(m) && !/lite/.test(m)))

/** Seconds until the first benched model comes back (for "try again in…" messages). */
export function nextModelIn(models: string[] = GEMINI_CHAIN) {
  const t = Math.min(...models.map(m => bench[m] ?? 0))
  return Math.max(0, Math.ceil((t - Date.now()) / 1000))
}

/** How long one /api/status answer is trusted (R5.1): a key added or a Groq outage shows up within 30 s, not next reload. */
export const STATUS_TTL_MS = 30_000
type Status = { hasKey: boolean; hasGroq: boolean }
let statusCache: { at: number; p: Promise<Status> } | null = null
export const serverStatus = (now: number = Date.now()): Promise<Status> => {
  if (statusCache && now - statusCache.at < STATUS_TTL_MS) return statusCache.p
  const entry = {
    at: now,
    p: fetch('/api/status').then(r => (r.ok ? r.json() as Promise<Status> : Promise.reject(new Error(`status ${r.status}`)))).catch(() => {
      // a failed check (offline for a moment, or a 5xx) must not hide the Groq backup until the TTL runs out
      if (statusCache === entry) statusCache = null
      return { hasKey: false, hasGroq: false }
    }),
  }
  statusCache = entry
  return entry.p
}
/** Tests only: forget the cached status. */
export const resetServerStatus = () => { statusCache = null }

function parseJSON<T>(text: string): T {
  try { return JSON.parse(text) as T } catch { /* models sometimes wrap JSON in prose or fences */ }
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('Model returned no JSON')
  return JSON.parse(m[0]) as T
}

/** A multimodal input item for the Interactions API: text, or media by inline data or by URI (e.g. a public YouTube link). */
export type Part = { type: 'text'; text: string } | { type: 'audio' | 'video' | 'document' | 'image'; data?: string; uri?: string; mime_type?: string; [k: string]: unknown }

async function geminiJSON<T>(model: string, system: string, input: string | Part[], schema: object, timeoutMs?: number): Promise<T> {
  const j = await interact({
    model,
    system_instruction: system,
    input,
    response_format: { type: 'text', mime_type: 'application/json', schema },
  }, timeoutMs)
  const text = outputText(j)
  if (!text) throw new Error('Gemini returned no text')
  return parseJSON<T>(text)
}

// Groq (OpenAI-compatible). Model picked once from what the account actually offers.
const GROQ_PREFERRED = ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'qwen/qwen3-32b', 'llama-3.1-8b-instant']
let groqModel: Promise<string> | null = null
const pickGroqModel = () =>
  (groqModel ??= fetch('/api/groq/models').then(r => r.json()).then(j => {
    const ids: string[] = (j?.data ?? []).map((m: any) => m.id)
    return GROQ_PREFERRED.find(p => ids.includes(p)) ?? ids.find(i => !/whisper|guard|tts|orpheus/i.test(i)) ?? GROQ_PREFERRED[0]
  }).catch(() => GROQ_PREFERRED[0]))

async function groqJSON<T>(system: string, input: string, schema: object): Promise<T> {
  const r = await fetch('/api/groq/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: await pickGroqModel(),
      temperature: 0.7,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: `${system}\nReply with ONLY one JSON object that matches this JSON Schema:\n${JSON.stringify(schema)}` },
        { role: 'user', content: input },
      ],
    }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || `Groq ${r.status}`)
  return parseJSON<T>(j?.choices?.[0]?.message?.content ?? '')
}

export async function askJSON<T>(model: string, system: string, input: string | Part[], schema: object, opts: { timeoutMs?: number; chain?: string[] } = {}): Promise<T> {
  const chain = [...new Set([model, ...(opts.chain ?? GEMINI_CHAIN)])]
  const textOnly = typeof input === 'string' // Groq can't see video/audio/PDF
  const { hasGroq } = await serverStatus()
  let last: unknown = null
  for (let round = 0; round < 2; round++) {
    // Only models that are not benched: a dead model costs zero requests and zero seconds.
    const ready = chain.filter(m => !benched(m))
    for (const m of ready) {
      try { return await geminiJSON<T>(m, system, input, schema, opts.timeoutMs) } catch (e) {
        // A 400 on media means the media is the problem (private video, bad file), not the model: stop, don't bench.
        if (!textOnly && (e as { status?: number })?.status === 400) throw e
        last = e; benchFor(m, e)
      }
    }
    if (textOnly && hasGroq && !benched('groq')) {
      try { return await groqJSON<T>(system, input, schema) } catch (e) { last = e; benchFor('groq', e) }
    }
    // Second round only if a model comes back soon.
    const soon = nextModelIn(chain)
    if (round === 0 && soon > 0 && soon <= 20) await sleep(soon * 1000 + 300)
    else if (round === 0 && ready.length) await sleep(3000)
    else break
  }
  throw last instanceof Error ? last : new Error(last ? String(last) : 'All AI models are busy right now')
}

/**
 * For things that are only useful NOW (a word while you're stuck mid-sentence): the light models first,
 * at most two tries, short timeout, no waiting. Throws if nothing answers in time; callers show a fallback.
 */
export async function quickJSON<T>(system: string, input: string, schema: object, timeoutMs = 3000): Promise<T> {
  const light = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'].filter(m => !benched(m)).slice(0, 2)
  let last: unknown = new Error('all light models are busy')
  for (const m of light) {
    try { return await geminiJSON<T>(m, system, input, schema, timeoutMs) } catch (e) { last = e; benchFor(m, e) }
  }
  throw last
}

export type { Word }

function parseTime(v: any): number | null {
  if (v == null) return null
  if (typeof v === 'number') return v
  if (typeof v === 'string') { const n = parseFloat(v.replace(/s$/, '')); return isNaN(n) ? null : n }
  if (typeof v === 'object' && ('seconds' in v || 'nanos' in v)) return Number(v.seconds ?? 0) + Number(v.nanos ?? 0) / 1e9
  return null
}

function collectWords(node: any, out: Word[]) {
  if (Array.isArray(node)) { node.forEach(n => collectWords(n, out)); return }
  if (!node || typeof node !== 'object') return
  if (node.type === 'word_info') {
    const w = node.word ?? node.text ?? node.value
    const s = parseTime(node.start_offset ?? node.start_time ?? node.start ?? node.startOffset)
    const e = parseTime(node.end_offset ?? node.end_time ?? node.end ?? node.endOffset)
    if (w != null && s != null && e != null) out.push({ w: String(w), s, e })
  }
  for (const k of Object.keys(node)) if (k !== 'data') collectWords(node[k], out)
}

/**
 * @deprecated Callers move to the Judge port (`judge.hear()` in src/adapters/judge.ts) in R2.7.
 * Kept so screens owned by other lanes keep working; it goes through the very same chain.
 */
export function transcribe(model: string, audio: Blob): Promise<{ text: string; words: Word[] }> {
  return judgeWithModel(model).hear(audio)
}

// ---------- Transcription engines (the Judge adapter chains them; nothing else should call these) ----------

/** Gemini rejected `custom_vocabulary` once (400): stop sending it for this page load instead of benching the model. */
let vocabRejected = false
const isBadRequest = (e: unknown) => (e as { status?: number })?.status === 400

/**
 * Gemini verbatim transcript with word times. `vocab` biases spelling only (target chunks): the audio itself,
 * and so every phoneme score computed from it, is untouched.
 */
export async function geminiHear(model: string, audio: Blob, vocab: string[] = []): Promise<{ text: string; words: Word[] }> {
  if (benched(model)) throw new Error('transcriber benched')
  const data = await blobToBase64(audio)
  const ask = (withVocab: boolean) => interact({
    model,
    input: [{ type: 'audio', data, mime_type: audio.type.split(';')[0] || 'audio/webm' }],
    generation_config: {
      transcription_config: {
        language_codes: ['en'],
        mode: { type: 'verbatim', timestamp_granularities: ['word'] },
        ...(withVocab ? { custom_vocabulary: vocab } : {}),
      },
    },
  }, 45_000)
  const useVocab = vocab.length > 0 && !vocabRejected
  // A 400 on audio means THIS recording/file is the problem (odd format, too big), not the model:
  // never bench the judge for a week over one bad file (benchFor treats a plain 400 as "gone").
  const benchUnlessMedia = (e: unknown) => {
    if (isBadRequest(e) && !/not found|no longer available|not supported for/i.test(String((e as Error)?.message ?? ''))) return
    benchFor(model, e)
  }
  let j: any
  try {
    j = await ask(useVocab)
  } catch (e) {
    if (!(useVocab && isBadRequest(e))) { benchUnlessMedia(e); throw e }
    try { j = await ask(false) } catch (e2) { benchUnlessMedia(e2); throw e2 }
    vocabRejected = true // it only worked without the hint: the hint was the problem, stop sending it
  }
  const words: Word[] = []
  collectWords(j?.steps ?? j, words)
  words.sort((a, b) => a.s - b.s)
  return { text: outputText(j), words }
}

/** Backup engine: Whisper on Groq. Hides some um/uh, keeps word times. `prompt` = spelling context (target chunks). */
export async function groqHear(audio: Blob, prompt = ''): Promise<{ text: string; words: Word[] }> {
  const fd = new FormData()
  fd.append('file', audio, `speech.${/mpeg|mp3/.test(audio.type) ? 'mp3' : /wav/.test(audio.type) ? 'wav' : /mp4|m4a|aac/.test(audio.type) ? 'm4a' : /ogg/.test(audio.type) ? 'ogg' : 'webm'}`)
  fd.append('model', 'whisper-large-v3-turbo')
  fd.append('language', 'en')
  fd.append('response_format', 'verbose_json')
  fd.append('timestamp_granularities[]', 'word')
  if (prompt) fd.append('prompt', prompt)
  const r = await fetch('/api/groq/audio/transcriptions', { method: 'POST', body: fd })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Groq ${r.status}`), { status: r.status })
  const words: Word[] = (j.words ?? []).map((w: any) => ({ w: String(w.word), s: Number(w.start), e: Number(w.end) }))
  return { text: j.text ?? '', words }
}

/**
 * Mean length of run: words spoken between pauses (≥0.4 s) or filler sounds.
 * Uses timestamps when present, otherwise the live recognizer's own pause-split segments.
 */
export function meanLengthOfRun(words: Word[], fallbackSegments: string[]): number {
  const runs: number[] = []
  if (words.length) {
    let run = 0
    let prevEnd = words[0].s
    for (const w of words) {
      const filler = FILLERS.has(toWords(w.w)[0] ?? '')
      if (w.s - prevEnd >= 0.4 || filler) { if (run) runs.push(run); run = 0 }
      if (!filler) run++
      prevEnd = w.e
    }
    if (run) runs.push(run)
  } else {
    for (const seg of fallbackSegments) {
      let run = 0
      for (const w of toWords(seg)) {
        if (FILLERS.has(w)) { if (run) runs.push(run); run = 0 } else run++
      }
      if (run) runs.push(run)
    }
  }
  if (!runs.length) return 0
  return Math.round((runs.reduce((a, b) => a + b, 0) / runs.length) * 10) / 10
}

// ---------- The three prompts ----------

const COACH = `You are the engine of "SpeakOut", a strict English speaking trainer for one adult learner.
Facts about him: Arabic (Libyan) native speaker, around B1-B2. Good grammar, understands well, already THINKS in English (never use Arabic). After 2.5 years without practice his active vocabulary is rusty: he knows what he wants to say but can't find the precise words, so he falls back on simple crutch words. He has ADHD: keep everything short, sharp and provocative. Never teach lessons, never praise.`

export async function makeSpark(model: string, level: string, interests: string, recent: string[]) {
  return askJSON<{ spark: string }>(
    model,
    COACH,
    `Write ONE provocative, debatable opinion (max 2 short sentences, ${level} English) that he will want to argue against.
Pick from his interests: ${interests || 'technology, money, social media, work, society'}.
Do not repeat these recent topics: ${recent.slice(-8).join(' | ') || 'none'}.`,
    { type: 'object', properties: { spark: { type: 'string' } }, required: ['spark'] },
  )
}

export async function makeCounter(model: string, level: string, spark: string, said: string) {
  return askJSON<{ counter: string }>(
    model,
    COACH,
    `Opening opinion: "${spark}"
His reply (speech-to-text, may be rough): "${said || '(he said almost nothing)'}"
Hit back with ONE sharp counter-argument aimed at his weakest point (max 2 short sentences, ${level} English). End with a direct question.`,
    { type: 'object', properties: { counter: { type: 'string' } }, required: ['counter'] },
  )
}

export type Analysis = {
  missed: { quote: string; kind: 'pause' | 'crutch'; banned: string; better: string }[]
  strongCount: number
  newPhrases: { phrase: string; hint: string }[]
  mirror: string[]
}

export type AnalyseCtx = { spark: string; counter: string; wave1: string; wave2: string; weapons: string[]; crutches: Record<string, number> }

export async function analyse(model: string, level: string, ctx: AnalyseCtx) {
  return askJSON<Analysis>(
    model,
    COACH,
    `Analyse his two speaking waves like a chess engine reviewing a game.

Opening opinion: "${ctx.spark}"
Wave 1 (verbatim transcript): "${ctx.wave1 || '(silence)'}"
Counter-argument: "${ctx.counter}"
Wave 2 (verbatim transcript): "${ctx.wave2 || '(silence)'}"
Phrases he was supposed to use: ${ctx.weapons.join(' | ') || 'none'}
Crutch words detected: ${JSON.stringify(ctx.crutches)}

Return:
- missed: EXACTLY 2 moments. quote = his exact words at that moment (max 14 words). kind = "pause" if he hesitated/stalled or "crutch" if he used a vague word. banned = the single lowercase crutch word to forbid when he retries ("" if kind is pause). better = how a native speaker would naturally say the same idea (max 16 words, ${level}).
- strongCount: how many precise, natural, above-basic expressions he produced himself.
- newPhrases: EXACTLY 2 reusable spoken chunks (2-5 words each) he was missing today, taken from your "better" lines or the mirror. hint = a short English meaning that does NOT contain any word of the phrase.
- mirror: rewrite HIS OWN ideas and opinions from both waves as 6 to 8 short lines of natural spoken native English (max 14 words per line, ${level}). Keep his stance. Replace his crutch words with precise expressions. Mark each newPhrase exactly once with [[double brackets]], and put both marked phrases in the LAST TWO lines. If he said very little, expand his idea naturally in his own voice.`,
    {
      type: 'object',
      properties: {
        missed: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              quote: { type: 'string' },
              kind: { type: 'string', enum: ['pause', 'crutch'] },
              banned: { type: 'string' },
              better: { type: 'string' },
            },
            required: ['quote', 'kind', 'banned', 'better'],
          },
        },
        strongCount: { type: 'integer' },
        newPhrases: {
          type: 'array',
          items: { type: 'object', properties: { phrase: { type: 'string' }, hint: { type: 'string' } }, required: ['phrase', 'hint'] },
        },
        mirror: { type: 'array', items: { type: 'string' } },
      },
      required: ['missed', 'strongCount', 'newPhrases', 'mirror'],
    },
  )
}
