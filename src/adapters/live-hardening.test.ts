// R5.1: the local API refuses cross-origin / non-JSON posts and oversized bodies; Live tokens use v1alpha on both ends.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { apiGuard, LIVE_API_VERSION, LIVE_MAX_BYTES, liveTokenRoute, readBody } from '../../server/live'
import { ltRoute } from '../../server/lt'
import { LIVE_API_VERSION as CLIENT_VERSION } from './gemini-live'

function fakeReq(method: string, headers: Record<string, string>, body = ''): IncomingMessage {
  const s = new PassThrough() as unknown as IncomingMessage & PassThrough
  Object.assign(s, { method, headers })
  ;(s as PassThrough).end(body)
  return s
}
function fakeRes() {
  const out = { statusCode: 200, body: '', headers: {} as Record<string, string> }
  const res = {
    set statusCode(v: number) { out.statusCode = v }, get statusCode() { return out.statusCode },
    setHeader: (k: string, v: string) => { out.headers[k] = v },
    end: (b?: string) => { out.body = b ?? '' },
  } as unknown as ServerResponse
  return { res, out }
}
const same = { host: 'localhost:5179', origin: 'http://localhost:5179', 'content-type': 'application/json' }

describe('apiGuard', () => {
  it('rejects a cross-origin text/plain POST (the CSRF "simple request")', () => {
    expect(apiGuard({ method: 'POST', origin: 'https://evil.example', host: 'localhost:5179', contentType: 'text/plain' })).toMatchObject({ ok: false, status: 403 })
    expect(apiGuard({ method: 'POST', origin: 'http://localhost:5179', host: 'localhost:5179', contentType: 'text/plain' })).toMatchObject({ ok: false, status: 415 })
    expect(apiGuard({ method: 'POST', origin: 'null', host: 'localhost:5179', contentType: 'application/json' })).toMatchObject({ ok: false, status: 403 })
  })
  it('allows same-origin JSON and refuses other methods', () => {
    expect(apiGuard({ method: 'POST', origin: 'http://localhost:5179', host: 'localhost:5179', contentType: 'application/json; charset=utf-8' })).toEqual({ ok: true })
    expect(apiGuard({ method: 'GET', origin: null, host: 'localhost:5179', contentType: 'application/json' })).toMatchObject({ ok: false, status: 405 })
  })
})

describe('readBody', () => {
  it('counts bytes, not characters, and keeps multi-byte text whole', async () => {
    const ar = 'مرحبا'.repeat(10)
    expect(await readBody(fakeReq('POST', {}, ar), 1000)).toEqual({ body: ar, tooLarge: false })
    expect((await readBody(fakeReq('POST', {}, ar), ar.length + 1)).tooLarge).toBe(true) // 2 bytes per letter
  })
  it('refuses on a declared Content-Length above the limit without buffering', async () => {
    expect(await readBody(fakeReq('POST', { 'content-length': '999999' }), 10)).toEqual({ body: '', tooLarge: true })
  })
})

describe('liveTokenRoute', () => {
  it('rejects cross-origin and oversized posts before touching the API', async () => {
    const route = liveTokenRoute('')
    const a = fakeRes(); await route(fakeReq('POST', { ...same, origin: 'https://evil.example', 'content-type': 'text/plain' }, '{"instruction":"x"}'), a.res)
    expect(a.out.statusCode).toBe(403)
    const b = fakeRes(); await route(fakeReq('POST', same, 'x'.repeat(LIVE_MAX_BYTES + 1)), b.res)
    expect(b.out.statusCode).toBe(413)
    const c = fakeRes(); await route(fakeReq('POST', same, '{"instruction":"x"}'), c.res)
    expect(c.out.statusCode).toBe(503) // guard passed; no key configured
  })
})

describe('ltRoute', () => {
  it('proxies same-origin JSON and refuses cross-origin text/plain', async () => {
    let sent = ''
    const fake = (async (_u: string, init?: RequestInit) => { sent = String(init?.body); return new Response('{"matches":[]}', { status: 200 }) }) as typeof fetch
    const route = ltRoute('http://lt.test', fake)
    const ok = fakeRes(); await route(fakeReq('POST', same, '{"text":"he go"}'), ok.res)
    expect(ok.out).toMatchObject({ statusCode: 200, body: '{"matches":[]}' })
    expect(sent).toContain('text=he+go')
    const bad = fakeRes(); await route(fakeReq('POST', { ...same, origin: 'https://evil.example', 'content-type': 'text/plain' }, 'text=x'), bad.res)
    expect(bad.out.statusCode).toBe(403)
    const big = fakeRes(); await route(fakeReq('POST', same, JSON.stringify({ text: 'a'.repeat(30_000) })), big.res)
    expect(big.out.statusCode).toBe(413)
  })
})

describe('Live API version', () => {
  it('server mint and client connect both use v1alpha (the SDK supports ephemeral tokens there only)', () => {
    expect(LIVE_API_VERSION).toBe('v1alpha')
    expect(CLIENT_VERSION).toBe(LIVE_API_VERSION)
    const sdk = readFileSync(join(process.cwd(), 'node_modules/@google/genai/dist/node/index.mjs'), 'utf8')
    expect(sdk).toMatch(/ephemeral token support is in v1alpha only/i)
  })
})
