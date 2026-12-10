// Post-task grammar feedback on TYPED planning text (07 §6, R3.9). LanguageTool public API, free tier, through the
// same-origin `/api/lt` proxy (ADR-015). Called once, AFTER the task, never during it. Any failure (429, offline, no
// proxy) falls back silently to the tutor's checkSentence; if that fails too, no feedback. Never on speech transcripts:
// unpunctuated speech gives LanguageTool many false positives, so the entry point only accepts origin 'typed'.

export const LT_PUBLIC = 'https://api.languagetool.org/v2/check'
export const LT_ENDPOINT = '/api/lt'
/** The public API takes at most 20 KB per request. */
export const LT_MAX_BYTES = 20 * 1024
/** Shorter typed notes are not worth a grammar pass (3C): a 6-word floor keeps LanguageTool off fragments. */
export const LT_MIN_WORDS = 6

export type LTMatch = {
  message?: string
  shortMessage?: string
  offset: number
  length: number
  replacements?: { value?: string }[]
  rule?: { id?: string; issueType?: string; category?: { id?: string; name?: string } }
}

export type GrammarItem = {
  wrong: string
  right: string
  /** Short Arabic label for the kind of slip (from rule.category). */
  kindAr: string
  /** LanguageTool's English explanation, or the tutor's Arabic one. */
  why: string
  category: string
  rule: string
  offset: number
  length: number
}

export type GrammarResult = {
  source: 'lt' | 'tutor' | 'none'
  items: GrammarItem[]
  /** ≤1 item for the review station's self-repair prompt (07 §6). */
  pick: GrammarItem | null
}

const CATEGORY_AR: Record<string, string> = {
  GRAMMAR: 'قواعد',
  TYPOS: 'إملاء',
  CONFUSED_WORDS: 'كلمة في غير مكانها',
  COLLOCATIONS: 'كلمات ما تمشيش مع بعض',
  NONSTANDARD_PHRASES: 'عبارة مش طبيعية',
  SEMANTICS: 'المعنى',
  REDUNDANCY: 'تكرار',
  STYLE: 'أسلوب',
  PUNCTUATION: 'ترقيم',
  CASING: 'حروف كبيرة',
  TYPOGRAPHY: 'كتابة',
  MISC: 'ملاحظة',
}

export const categoryAr = (id?: string) => CATEGORY_AR[(id ?? '').toUpperCase()] ?? 'ملاحظة'

/** Most useful first; categories not listed are never picked for review (punctuation, casing, typography, style). */
const PRIORITY = ['GRAMMAR', 'CONFUSED_WORDS', 'COLLOCATIONS', 'NONSTANDARD_PHRASES', 'SEMANTICS', 'TYPOS', 'REDUNDANCY']

/** UTF-8 byte size (the 20 KB limit is in bytes). */
export const byteSize = (s: string) => new TextEncoder().encode(s).length

/** The form body LanguageTool wants. */
export function ltForm(text: string) {
  return new URLSearchParams({ text, language: 'en-US', motherTongue: 'ar', level: 'default' }).toString()
}

/** LanguageTool matches → our items. Drops matches with no replacement or offsets outside the text. */
export function parseLT(json: unknown, text: string): GrammarItem[] {
  const matches = (json as { matches?: LTMatch[] } | null)?.matches
  if (!Array.isArray(matches)) return []
  const out: GrammarItem[] = []
  for (const m of matches) {
    if (typeof m?.offset !== 'number' || typeof m?.length !== 'number') continue
    if (m.offset < 0 || m.length <= 0 || m.offset + m.length > text.length) continue
    const right = m.replacements?.find(r => typeof r?.value === 'string')?.value
    if (right === undefined) continue
    const wrong = text.slice(m.offset, m.offset + m.length)
    if (wrong === right) continue
    const category = (m.rule?.category?.id ?? 'MISC').toUpperCase()
    out.push({ wrong, right, kindAr: categoryAr(category), why: m.shortMessage || m.message || '', category, rule: m.rule?.id ?? '', offset: m.offset, length: m.length })
  }
  return out
}

/** ≤1 item worth a self-repair prompt: highest priority category, then earliest in the text. */
export function pickOne(items: GrammarItem[]): GrammarItem | null {
  let best: GrammarItem | null = null
  let bestRank = Infinity
  for (const it of items) {
    const rank = PRIORITY.indexOf(it.category)
    if (rank < 0) continue
    if (rank < bestRank || (rank === bestRank && best && it.offset < best.offset)) { best = it; bestRank = rank }
  }
  return best
}

/** The sentence around an item, for the self-repair card. */
export function sentenceAround(text: string, offset: number) {
  const start = Math.max(text.lastIndexOf('.', offset - 1), text.lastIndexOf('!', offset - 1), text.lastIndexOf('?', offset - 1), text.lastIndexOf('\n', offset - 1)) + 1
  const ends = ['.', '!', '?', '\n'].map(c => text.indexOf(c, offset)).filter(i => i >= 0)
  const end = ends.length ? Math.min(...ends) + 1 : text.length
  return text.slice(start, end).trim()
}

/** The review station's self-repair prompt: show the sentence, ask the learner to fix it before seeing the answer. */
export function selfRepair(text: string, it: GrammarItem) {
  return { sentence: sentenceAround(text, it.offset), wrong: it.wrong, right: it.right, kindAr: it.kindAr, askAr: `فيه غلطة صغيرة (${it.kindAr}) في الجملة هذي. تقدر تصلّحها؟` }
}

/**
 * Guard for the `/api/lt` proxy (ADR-015), pure so the middleware owner can reuse it and tests can pin it:
 * same origin only, JSON only, body ≤ 20 KB, a non-empty `text` string.
 */
export function ltGuard(req: { method?: string; origin?: string | null; host?: string | null; contentType?: string | null; body: string }):
  { ok: true; text: string } | { ok: false; status: number; error: string } {
  if ((req.method ?? 'POST').toUpperCase() !== 'POST') return { ok: false, status: 405, error: 'POST only' }
  if (req.origin) {
    let h: string
    try { h = new URL(req.origin).host } catch { return { ok: false, status: 403, error: 'bad origin' } }
    if (!req.host || h !== req.host) return { ok: false, status: 403, error: 'other origin' }
  }
  if (!/^application\/json\b/i.test(req.contentType ?? '')) return { ok: false, status: 415, error: 'JSON only' }
  if (byteSize(req.body) > LT_MAX_BYTES + 64) return { ok: false, status: 413, error: 'too large' }
  let v: unknown
  try { v = JSON.parse(req.body) } catch { return { ok: false, status: 400, error: 'bad JSON' } }
  const text = (v as { text?: unknown } | null)?.text
  if (typeof text !== 'string' || !text.trim()) return { ok: false, status: 400, error: 'no text' }
  if (byteSize(text) > LT_MAX_BYTES) return { ok: false, status: 413, error: 'too large' }
  return { ok: true, text }
}

type TutorCheck = (sentence: string, before: string, level: string) => Promise<{ ok: boolean; issues: { wrong: string; right: string; whyAr: string }[] }>

export type CheckOpts = {
  level?: string
  fetch?: typeof fetch
  endpoint?: string
  timeoutMs?: number
  /** Injected for tests; defaults to tutor.checkSentence (lazy import keeps it out of the first load). */
  tutor?: TutorCheck | null
}

const NONE: GrammarResult = { source: 'none', items: [], pick: null }

/** Tutor items carry no offsets: find each `wrong` in the text. */
export function tutorItems(text: string, issues: { wrong: string; right: string; whyAr: string }[]): GrammarItem[] {
  const out: GrammarItem[] = []
  for (const i of issues) {
    if (!i?.wrong || !i.right || i.wrong === i.right) continue
    const offset = text.indexOf(i.wrong)
    if (offset < 0) continue
    out.push({ wrong: i.wrong, right: i.right, kindAr: categoryAr('GRAMMAR'), why: i.whyAr, category: 'GRAMMAR', rule: 'tutor', offset, length: i.wrong.length })
  }
  return out
}

/**
 * Check what the learner TYPED while planning, once, after the task. `origin` must be 'typed': speech transcripts are
 * refused (returns no feedback) so LanguageTool never sees them. Fewer than LT_MIN_WORDS (6) words: no check.
 */
export async function checkTyped(text: string, origin: 'typed', opts: CheckOpts = {}): Promise<GrammarResult> {
  if (origin !== 'typed') return NONE
  const t = text.trim()
  if (t.split(/\s+/).length < LT_MIN_WORDS || byteSize(t) > LT_MAX_BYTES) return NONE
  const f = opts.fetch ?? (typeof fetch === 'function' ? fetch : null)
  if (f) {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 6000)
    try {
      const r = await f(opts.endpoint ?? LT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t }), signal: ctl.signal })
      if (r.ok) {
        const items = parseLT(await r.json(), t)
        return { source: 'lt', items, pick: pickOne(items) }
      }
    } catch { /* silent: fall back */ } finally { clearTimeout(timer) }
  }
  try {
    const tutor = opts.tutor === undefined ? (await import('./tutor')).checkSentence : opts.tutor
    if (!tutor) return NONE
    const res = await tutor(t.slice(-600), '', opts.level ?? 'B1')
    const items = res.ok ? [] : tutorItems(t, res.issues ?? [])
    return { source: 'tutor', items, pick: items[0] ?? null }
  } catch {
    return NONE
  }
}
