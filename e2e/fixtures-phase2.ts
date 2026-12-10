// Fixtures for the three Phase 2 fixme scenarios (e2e/phase2.spec.ts): Recall with seeded due rows, the level test through
// SpeakTask, and chain-talk taking over when Live answers 429. The gate wires them into the spec; nothing here runs alone.
// Everything stays on localhost: rows are written through the app's own Dexie module, the Judge is a route fake.
import type { Page } from '@playwright/test'
import { mockLiveToken } from './fixtures'

// ---------- Seeded data (the app's own IndexedDB, through its own module) ----------

export type DueItem = { text: string; ar?: string; hint?: string; context?: string }

/** Three short due phrases with an Arabic prompt each: enough for one Recall round (R2.9). */
export const DUE_ITEMS: readonly DueItem[] = [
  { text: 'it depends on', ar: 'يعتمد على', context: 'It depends on the weather.' },
  { text: 'on my way', ar: 'في الطريق', context: 'I am on my way home.' },
  { text: 'make sense', ar: 'منطقي', context: 'That does not make sense.' },
]

/**
 * Seed due rows in db.phrases (status passive, due a minute ago). Call after page.goto, once the app has opened the db.
 * Returns the ids. The phrase hook fills the migrated fields (kind, uses, card) the same way a real save does.
 */
export async function seedDuePhrases(page: Page, items: readonly DueItem[] = DUE_ITEMS): Promise<number[]> {
  return page.evaluate(async rows => {
    const url = '/src/lib/db.ts'
    const { db } = await import(/* @vite-ignore */ url)
    const now = Date.now()
    const ids: number[] = []
    for (const r of rows) {
      ids.push(await db.phrases.add({
        text: r.text, ar: r.ar ?? '', hint: r.hint ?? '', context: r.context ?? '', source: 'run', status: 'passive',
        uses: 0, due: now - 60_000, createdAt: now - 86_400_000,
      }))
    }
    return ids
  }, items as DueItem[])
}

/** All rows of one Dexie table (phrases, reviews, sounds, calls, diagnostics…), for before/after checks. */
export async function readTable<T = Record<string, unknown>>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(async name => {
    const url = '/src/lib/db.ts'
    const { db } = await import(/* @vite-ignore */ url)
    const t = (db as unknown as Record<string, { toArray(): Promise<unknown[]> } | undefined>)[name]
    return t ? t.toArray() : []
  }, table) as Promise<T[]>
}

// ---------- Mic ----------

/** Refuse or allow the mic from now on (needs watchMic(page) before goto). */
export async function setMicDenied(page: Page, denied: boolean) {
  await page.evaluate(d => { (window as unknown as { __micDeny: boolean }).__micDeny = d }, denied)
}

// ---------- A Judge that answers by request shape ----------

/** One examiner verdict at B1 for the level test (diagnose.ts SCHEMA). */
export const EXAMINER_B1 = {
  fluency: { band: 'B1', within: 'mid', why_ar: 'كلامك ماشي مع وقفات قصيرة.' },
  lexis: { band: 'B1', within: 'mid', why_ar: 'كلمات واضحة وبسيطة.', said: 'I go yesterday', better: 'I went yesterday' },
  grammar: { band: 'B1', within: 'low', why_ar: 'أخطاء صغيرة في الماضي.', said: 'I go yesterday', better: 'I went yesterday' },
  summaryAr: 'تحكي بوضوح. تقدر تكمّل جملك.',
  focusAr: 'ركّز على الماضي: went، saw، had.',
}

/** One chain-talk turn (chain-core CHAIN_SCHEMA): Noor's short reply and one gentle recast. */
export const CHAIN_REPLY = {
  reply: 'Nice! What did you eat there?',
  feedback: [{ kind: 'grammar', said: 'I go yesterday', better: 'I went yesterday', why_ar: 'الماضي من go هو went.', severity: 1 }],
}

export type SmartJudgeOptions = {
  /** Expected answers (e.g. DUE_ITEMS texts): a transcription whose request mentions one gets that one back. */
  answers?: readonly string[]
  /** The transcript when nothing matches. */
  fallback?: string
  examiner?: object
  chain?: object
}

const schemaOf = (body: Record<string, unknown>) => {
  const rf = body.response_format as { schema?: { properties?: Record<string, unknown> } } | undefined
  return rf?.schema?.properties ?? {}
}

/**
 * Like fixtures.mockJudge, but the reply fits the request: an examiner schema gets EXAMINER_B1, a chain-talk schema gets
 * CHAIN_REPLY, anything else gets the expected answer the request mentions (Recall hints carry the item), else `fallback`.
 * Groq transcriptions (multipart, no body to read) answer with the next expected answer in turn.
 */
export async function mockSmartJudge(page: Page, o: SmartJudgeOptions = {}) {
  const answers = o.answers ?? []
  const fallback = o.fallback ?? answers[0] ?? 'I went to the market yesterday and I bought some bread.'
  const calls: { kind: 'examiner' | 'chain' | 'transcript'; body: Record<string, unknown> }[] = []
  let turn = 0
  const transcript = (body: Record<string, unknown>) => {
    const s = JSON.stringify(body).toLowerCase()
    return answers.find(a => s.includes(a.toLowerCase())) ?? fallback
  }
  const answer = (body: Record<string, unknown>) => {
    const p = schemaOf(body)
    if ('summaryAr' in p && 'fluency' in p) { calls.push({ kind: 'examiner', body }); return JSON.stringify(o.examiner ?? EXAMINER_B1) }
    if ('reply' in p) { calls.push({ kind: 'chain', body }); return JSON.stringify(o.chain ?? CHAIN_REPLY) }
    calls.push({ kind: 'transcript', body })
    return transcript(body)
  }
  await page.route('**/api/interactions', async r => {
    const body = (r.request().postDataJSON() ?? {}) as Record<string, unknown>
    await r.fulfill({ json: { steps: [{ type: 'model_output', content: [{ type: 'text', text: answer(body) }] }] } })
  })
  await page.route('**/api/groq/**', async r => {
    const url = r.request().url()
    if (url.endsWith('/models')) return r.fulfill({ json: { data: [] } })
    if (url.includes('/audio/transcriptions')) {
      const text = answers.length ? answers[turn++ % answers.length] : fallback
      calls.push({ kind: 'transcript', body: {} })
      return r.fulfill({ json: { text, words: [] } })
    }
    let body: Record<string, unknown> = {}
    try { body = (r.request().postDataJSON() ?? {}) as Record<string, unknown> } catch { /* not JSON */ }
    // Groq JSON mode puts the schema in the system message, not response_format.
    const s = JSON.stringify(body)
    const content = s.includes('summaryAr') ? JSON.stringify(o.examiner ?? EXAMINER_B1)
      : s.includes('\\"reply\\"') ? JSON.stringify(o.chain ?? CHAIN_REPLY)
        : transcript(body)
    return r.fulfill({ json: { choices: [{ message: { content } }] } })
  })
  return { calls }
}

// ---------- Live busy → chain-talk ----------

/** Every Live token request answers 429 (quota), so pickEngine falls back to chain-talk (R2.12). */
export async function mockLiveBusy(page: Page) {
  return mockLiveToken(page, () => ({ status: 429 }))
}
