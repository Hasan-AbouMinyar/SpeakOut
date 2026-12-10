// Shared e2e fixtures: every test starts offline-safe (no real Gemini, Groq, TTS or model downloads),
// and gets reusable fakes for the key status, the Judge, the Live token and the Live socket.
import { test as base, expect, type Page, type WebSocketRoute } from '@playwright/test'

export { expect }
export type { Page }

/** Arabic strings the scenarios look for, in one place (they belong to the screens; update here if a screen renames them). */
export const AR = {
  errSaved: 'صار خطأ، تقدّمك محفوظ',
  chunkFailed: 'الشاشة ما تحمّلتش',
  back: 'رجوع',
  settings: 'الإعدادات',
  backup: 'نسخة احتياطية',
  export: 'صدّر',
  pickFile: 'اختار الملف',
  confirmImport: 'نبدّلو تقدّمك بالنسخة؟',
  replace: 'بدّل',
  imported: 'رجع تقدّمك من النسخة.',
  newerBackup: 'النسخة من إصدار أحدث من التطبيق',
  /** The «احكي مع إيفا» button (bottom bar / rail). */
  callAva: 'احكي مع إيفا',
  /** TalkMenu's one big «open conversation» button: no choices, it dials. */
  dial: 'احكي على أي حاجة',
  /** On the call stage only: the red end-call button. */
  endCall: 'سكّر المكالمة',
  reconnecting: 'الخط قطع شوية',
} as const

// ---------- Key status ----------

export async function mockStatus(page: Page, s: { hasKey?: boolean; hasGroq?: boolean } = {}) {
  await page.route('**/api/status', r => r.fulfill({ json: { hasKey: s.hasKey ?? true, hasGroq: s.hasGroq ?? false, hasEleven: false, voices: [] } }))
}

// ---------- Judge (all text / transcription calls) ----------

type JudgeReply = string | ((body: Record<string, unknown>) => string)
/** Every Gemini Interactions call and Groq call answers with `reply` (a transcript, or JSON text for analysis prompts). */
export async function mockJudge(page: Page, reply: JudgeReply = 'I would rather stay home tonight.') {
  const text = (body: Record<string, unknown>) => (typeof reply === 'function' ? reply(body) : reply)
  const calls: Record<string, unknown>[] = []
  await page.route('**/api/interactions', async r => {
    const body = (r.request().postDataJSON() ?? {}) as Record<string, unknown>
    calls.push(body)
    await r.fulfill({ json: { steps: [{ type: 'model_output', content: [{ type: 'text', text: text(body) }] }] } })
  })
  await page.route('**/api/groq/**', async r => {
    const url = r.request().url()
    if (url.endsWith('/models')) return r.fulfill({ json: { data: [] } })
    if (url.includes('/audio/transcriptions')) return r.fulfill({ json: { text: text({}), words: [] } })
    return r.fulfill({ json: { choices: [{ message: { content: text({}) } }] } })
  })
  return { calls }
}

// ---------- Gemini Live ----------

export type TokenRequest = { instruction?: string; voice?: string; accent?: string; handle?: string }

/** POST /api/live/token: records each request; `respond` can delay or fail one (n = 0 for the first). */
export async function mockLiveToken(page: Page, respond?: (req: TokenRequest, n: number) => Promise<{ status: number } | void> | { status: number } | void) {
  const requests: TokenRequest[] = []
  await page.route('**/api/live/token', async r => {
    const req = (r.request().postDataJSON() ?? {}) as TokenRequest
    const n = requests.push(req) - 1
    const out = await respond?.(req, n)
    if (out && out.status !== 200) return r.fulfill({ status: out.status, json: { error: `mock ${out.status}` } })
    // The SDK switches to the constrained endpoint for tokens named auth_tokens/…
    await r.fulfill({ json: { token: `auth_tokens/e2e-${n}`, model: 'gemini-4-live', config: { responseModalities: ['AUDIO'] } } })
  })
  return { requests }
}

export type LiveServer = {
  /** Every socket the app opened, in order. */
  sockets: WebSocketRoute[]
  /** Messages the app sent on socket i (parsed JSON). */
  sent: Record<string, unknown>[][]
  send: (i: number, msg: object) => void
  /** The server drops socket i (as a dead connection would). */
  drop: (i: number, reason?: string) => Promise<void>
}

/** A fake Live server: answers setup, hands out a resumption handle per socket, and lets a test drop the line. */
export async function mockLiveSocket(page: Page): Promise<LiveServer> {
  const server: LiveServer = {
    sockets: [], sent: [],
    send: (i, msg) => server.sockets[i].send(JSON.stringify(msg)),
    drop: (i, reason = 'e2e drop') => server.sockets[i].close({ code: 1011, reason }),
  }
  await page.routeWebSocket(/BidiGenerateContent/, ws => {
    const i = server.sockets.push(ws) - 1
    server.sent[i] = []
    ws.onMessage(raw => {
      let msg: Record<string, unknown>
      try { msg = JSON.parse(String(raw)) } catch { return }
      server.sent[i].push(msg)
      if ('setup' in msg) {
        ws.send(JSON.stringify({ setupComplete: {} }))
        ws.send(JSON.stringify({ sessionResumptionUpdate: { newHandle: `handle-${i}`, resumable: true } }))
      }
    })
  })
  return server
}

// ---------- Mic ----------

/** Counts getUserMedia calls and lets a test refuse the mic (window.__micDeny = true). Run before page.goto. */
export async function watchMic(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __gum: number; __micDeny: boolean }
    w.__gum = 0
    w.__micDeny = false
    const md = navigator.mediaDevices
    if (!md?.getUserMedia) return
    const real = md.getUserMedia.bind(md)
    md.getUserMedia = (c?: MediaStreamConstraints) => {
      w.__gum++
      if (w.__micDeny) return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
      return real(c)
    }
  })
}

// ---------- The base test ----------

/** Nothing leaves localhost; model downloads are refused (screens must cope without them). */
async function offline(page: Page) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort())
  await page.route('**/hf/**', r => r.abort())
  await page.route('**/api/tts', r => r.fulfill({ status: 503, json: { error: 'e2e: no tts' } }))
}

/** A learner who already went through FirstRun (R3.10): every test but the FirstRun one starts past the welcome. */
export const WELCOMED = { goal: 'talk', comfort: 'some', anchor: 'coffee', interests: ['food'], mic: 'skipped', phrase: 'Nice to meet you.', heard: false, at: 1 }

export const test = base.extend<{ judge: Awaited<ReturnType<typeof mockJudge>>; fresh: boolean }>({
  /** true = a brand-new learner (no FirstRun profile), so FirstRun shows. */
  fresh: [false, { option: true }],
  // (the fixture callback is named `provide`, not `use`, so the React hooks lint rule leaves it alone)
  page: async ({ page, fresh }, provide) => {
    await offline(page)
    await mockStatus(page)
    if (!fresh) await page.addInitScript(p => { if (!localStorage.getItem('run.first-run')) localStorage.setItem('run.first-run', p) }, JSON.stringify(WELCOMED))
    await provide(page)
  },
  judge: async ({ page }, provide) => { await provide(await mockJudge(page)) },
})

/** Open a tab from the phone tab bar or the laptop rail (whichever is visible). */
export async function openTab(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name }).filter({ visible: true }).first().click()
}
