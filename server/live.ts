// POST /api/live/token → a one-use, short-lived token for ONE Gemini Live session.
// The real API key never leaves this machine; the browser only gets a token that is locked to
// our model, our tools and the instruction it asked for (it can't be reused for anything else).
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Behavior, EndSensitivity, GoogleGenAI, Modality, Type, type LiveConnectConfig, type Tool } from '@google/genai'
import { cleanHandle } from '../src/domain/live/resume'

export const LIVE_MODEL = 'gemini-4-live'
/**
 * @google/genai 3.7: ephemeral tokens (auth_tokens/…) work on v1alpha ONLY — on v1beta the SDK warns and the
 * constrained Live endpoint refuses them. Minting (here) and connecting (src/adapters/gemini-live.ts) must match.
 */
export const LIVE_API_VERSION = 'v1alpha'
/** The token request body is a system instruction (≤ 20 000 chars, up to 4 bytes each in UTF-8) plus a few fields. */
export const LIVE_MAX_BYTES = 96 * 1024

/**
 * Same-origin JSON only (R5.1). A page on another site can POST `text/plain` without a CORS preflight
 * (a "simple request"), so the content type and the Origin header are both checked before anything is read.
 * No Origin (curl, same-origin GET-less tools) is allowed: browsers always send it on cross-origin POSTs.
 */
export function apiGuard(req: { method?: string; origin?: string | null; host?: string | null; contentType?: string | null }):
  { ok: true } | { ok: false; status: number; error: string } {
  if ((req.method ?? 'GET').toUpperCase() !== 'POST') return { ok: false, status: 405, error: 'POST only' }
  if (req.origin) {
    let h: string
    try { h = new URL(req.origin).host } catch { return { ok: false, status: 403, error: 'bad origin' } }
    if (!req.host || h !== req.host) return { ok: false, status: 403, error: 'other origin' }
  }
  if (!/^application\/json\b/i.test(req.contentType ?? '')) return { ok: false, status: 415, error: 'JSON only' }
  return { ok: true }
}

/**
 * Reads a request body up to `max` BYTES (joined before decoding, so a multi-byte letter split across chunks stays whole).
 * Past the limit it stops buffering but keeps draining, so the 413 still reaches the client instead of a reset socket.
 */
export function readBody(req: IncomingMessage, max: number): Promise<{ body: string; tooLarge: boolean }> {
  const declared = Number(req.headers['content-length'])
  return new Promise((resolve, reject) => {
    if (Number.isFinite(declared) && declared > max) { req.resume(); resolve({ body: '', tooLarge: true }); return }
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer | string) => {
      const b = typeof c === 'string' ? Buffer.from(c) : c
      size += b.length
      if (size <= max) chunks.push(b)
    })
    req.on('end', () => resolve(size > max ? { body: '', tooLarge: true } : { body: Buffer.concat(chunks).toString('utf8'), tooLarge: false }))
    req.on('error', reject)
  })
}

const headerOf = (req: IncomingMessage) => ({
  method: req.method,
  origin: req.headers.origin ?? null,
  host: req.headers.host ?? null,
  contentType: req.headers['content-type'] ?? null,
})
const VOICES = new Set(['Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Alnilam', 'Algieba', 'Achird', 'Achernar', 'Algenib'])
const ACCENTS = new Set(['en-US', 'en-GB', 'en-AU', 'en-IN'])

/** Grounded answers about real, recent events — open conversation only, and switchable off (LIVE_SEARCH=off). */
export const SEARCH_TOOL: Tool = { googleSearch: {} }
export const searchAllowed = (mode: unknown, env: string | undefined = process.env.LIVE_SEARCH) => mode === 'open' && env !== 'off'

/** Tools the agent calls silently while it keeps talking. */
export const LIVE_TOOLS: Tool[] = [{
  functionDeclarations: [
    {
      name: 'note_feedback', behavior: Behavior.NON_BLOCKING,
      description: 'Silently log one English mistake or unnatural phrasing from the learner\'s LAST turn. Call once per mistake, in the same turn as your spoken reply. Never mention it aloud.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          kind: { type: Type.STRING, enum: ['grammar', 'word', 'phrasing', 'calque', 'collocation', 'pronunciation'] },
          said: { type: Type.STRING, description: 'exactly what the learner said (short fragment)' },
          better: { type: Type.STRING, description: 'what a native speaker would say' },
          why_ar: { type: Type.STRING, description: 'one short reason in Arabic' },
          severity: { type: Type.INTEGER, minimum: 1, maximum: 3, description: '1 = small slip, 2 = noticeable (a native would not say it), 3 = the meaning got lost' },
        },
        required: ['kind', 'said', 'better', 'why_ar', 'severity'],
      },
    },
    {
      name: 'target_used', behavior: Behavior.NON_BLOCKING,
      description: 'Call when the learner correctly and naturally used one of the TARGET PHRASES in their last turn.',
      parameters: { type: Type.OBJECT, properties: { phrase: { type: Type.STRING } }, required: ['phrase'] },
    },
  ],
}]

/** `handle` (from a dropped connection) resumes that conversation instead of starting a new one. `search` adds google_search. */
export function liveConfig(systemInstruction: string, voice: string, accent: string, handle?: string, search = false): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }, languageCode: accent },
    // A learner pauses to think mid-sentence: wait ~2.5 s of silence before ending their turn
    // (Live's default ends turns fast, which makes the agent cut learners off). The app shows
    // word hints during that pause (see domain/delivery/live.ts).
    realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW, silenceDurationMs: 2500 } },
    contextWindowCompression: { slidingWindow: {} }, // sessions longer than 15 min keep going
    sessionResumption: handle ? { handle } : {}, // a dropped connection can come back to the same conversation
    systemInstruction: { parts: [{ text: systemInstruction }] },
    tools: search ? [...LIVE_TOOLS, SEARCH_TOOL] : LIVE_TOOLS,
  }
}

export function liveTokenRoute(apiKey: string) {
  const ai = apiKey ? new GoogleGenAI({ apiKey, httpOptions: { apiVersion: LIVE_API_VERSION } }) : null
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, body: object) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
    const g = apiGuard(headerOf(req))
    if (!g.ok) { req.resume(); return send(g.status, { error: g.error }) }
    const { body: raw, tooLarge } = await readBody(req, LIVE_MAX_BYTES).catch(() => ({ body: '', tooLarge: false }))
    if (tooLarge) return send(413, { error: 'too large' })
    if (!ai) return send(503, { error: 'no GEMINI_API_KEY' })
    let body: { instruction?: string; voice?: string; accent?: string; handle?: unknown; mode?: unknown }
    try { body = JSON.parse(raw || '{}') } catch { return send(400, { error: 'bad json' }) }
    const instruction = String(body.instruction ?? '').slice(0, 20_000)
    const voice = VOICES.has(body.voice ?? '') ? body.voice! : 'Kore'
    const accent = ACCENTS.has(body.accent ?? '') ? body.accent! : 'en-US'
    if (!instruction) return send(400, { error: 'instruction required' })
    // A resume with a bad handle must fail (the call ends with its review), not silently start a
    // fresh conversation that has forgotten everything while the app says "resumed".
    const handle = cleanHandle(body.handle)
    if (body.handle != null && !handle) return send(400, { error: 'bad handle' })
    // The handle and the tools are locked into the token's config like everything else (it only works for our model).
    const config = liveConfig(instruction, voice, accent, handle, searchAllowed(body.mode))
    try {
      const token = await ai.authTokens.create({
        config: {
          uses: 1,
          expireTime: new Date(Date.now() + 30 * 60_000).toISOString(), // the session may last 30 min
          newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(), // must connect within 1 min
          liveConnectConstraints: { model: LIVE_MODEL, config },
        },
      })
      send(200, { token: token.name, model: LIVE_MODEL, config })
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      send(/429|quota|exhaust/i.test(msg) ? 429 : 502, { error: msg.slice(0, 300) })
    }
  }
}
