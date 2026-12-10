// Tap one of Noor's lines → its Arabic. One light AI call per line, cached in IndexedDB (aicache) and in memory for
// this tab, so a line is never asked twice. Rejects when no model answers; the caller shows a quiet retry.
import { cached, hashKey } from '../lib/aicache'
import { askJSON, quickJSON } from '../lib/gemini'

const SYSTEM = `Translate one spoken English line into natural, simple Arabic that a Libyan adult reads easily: Modern Standard Arabic with an everyday, friendly tone (no heavy formal words). Keep names and English brand words as they are. Translate the meaning, not word by word. No notes, no transliteration.`
const SCHEMA = { type: 'object', properties: { ar: { type: 'string' } }, required: ['ar'] }
const FALLBACK_MODEL = 'gemini-3.5-flash-lite'

const mem = new Map<string, string>()

/** The memory copy only (instant, no promise): lets the stage draw a line already translated this session. */
export const knownArabic = (en: string) => mem.get(en.trim()) ?? null

export async function translateLine(en: string, model: string = FALLBACK_MODEL): Promise<string> {
  const text = en.trim()
  if (!text) return ''
  const hit = mem.get(text)
  if (hit) return hit
  // An empty answer throws inside `ask`, so it is never cached (a blank would stick for 60 days).
  const nonEmpty = (r: { ar?: string } | null | undefined) => { if (!r?.ar?.trim()) throw new Error('empty translation'); return r }
  const r = await cached(`talk-ar:${hashKey(text)}`, 60, () =>
    quickJSON<{ ar: string }>(SYSTEM, text, SCHEMA, 5000).then(nonEmpty)
      .catch(() => askJSON<{ ar: string }>(model, SYSTEM, text, SCHEMA, { timeoutMs: 12_000 }).then(nonEmpty)))
  const ar = (r?.ar ?? '').trim()
  if (!ar) throw new Error('empty translation')
  mem.set(text, ar)
  return ar
}
