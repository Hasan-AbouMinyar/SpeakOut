// POST /api/lt → LanguageTool's free public API for TYPED planning text (R3.9, ADR-015; hardened in R5.1).
// Same origin only, JSON only, ≤ 20 KB (ltGuard in src/lib/grammar.ts). Its 429 passes through, so the client
// falls back to the tutor in silence. Mounted by vite.config.ts in place of the inline handler.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { LT_MAX_BYTES, LT_PUBLIC, ltForm, ltGuard } from '../src/lib/grammar'
import { readBody } from './live'

type Fetch = typeof fetch

/** `upstream`/`fetchImpl` are injectable for tests; the defaults are LanguageTool's public endpoint and global fetch. */
export function ltRoute(upstream: string = LT_PUBLIC, fetchImpl: Fetch = fetch, timeoutMs = 10_000) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, body: string) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(body) }
    const head = { method: req.method, origin: req.headers.origin ?? null, host: req.headers.host ?? null, contentType: req.headers['content-type'] ?? null }
    // Method / origin / type are refused before a single byte of the body is buffered.
    const pre = ltGuard({ ...head, body: '{"text":"-"}' })
    if (!pre.ok) { req.resume(); return send(pre.status, JSON.stringify({ error: pre.error })) }
    const { body, tooLarge } = await readBody(req, LT_MAX_BYTES + 1024).catch(() => ({ body: '', tooLarge: false }))
    const g = tooLarge ? { ok: false as const, status: 413, error: 'too large' } : ltGuard({ ...head, body })
    if (!g.ok) return send(g.status, JSON.stringify({ error: g.error }))
    try {
      const r = await fetchImpl(upstream, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: ltForm(g.text),
        signal: AbortSignal.timeout(timeoutMs),
      })
      send(r.status, r.ok ? await r.text() : JSON.stringify({ error: `languagetool ${r.status}` }))
    } catch (e) {
      send(502, JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
    }
  }
}
