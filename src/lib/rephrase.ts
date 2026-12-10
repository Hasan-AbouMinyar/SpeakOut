// One sentence you said → how a native speaker would say it in 4 registers (Yoodli/Fluently-style).
import { cached, hashKey } from './aicache'
import { askJSON } from './gemini'

export const REGISTERS = ['professional', 'casual', 'concise', 'persuasive'] as const
export type Register = (typeof REGISTERS)[number]
export type Rephrasing = { register: Register; text: string; noteAr: string }

const item = { type: 'object', properties: { text: { type: 'string' }, noteAr: { type: 'string' } }, required: ['text', 'noteAr'] }
const SCHEMA = { type: 'object', properties: Object.fromEntries(REGISTERS.map(r => [r, item])), required: [...REGISTERS] }
const SYSTEM = `Rewrite the learner's spoken sentence the way a native English speaker would SAY it, in 4 registers:
professional (work, polite, clear), casual (friends, relaxed, natural contractions), concise (shortest natural version),
persuasive (confident, convincing). Keep the learner's meaning; fix any mistakes; spoken style, 1–2 sentences each.
noteAr: one short Arabic note on the key change (a phrase worth stealing), simple Libyan-friendly Arabic.`

const cache = new Map<string, Promise<Rephrasing[]>>()
export function rephrase(model: string, sentence: string, context = ''): Promise<Rephrasing[]> {
  const key = sentence.trim().toLowerCase()
  if (!cache.has(key)) {
    const p = cached(`rephrase:${hashKey(key)}`, 60, () => askJSON<Record<Register, { text: string; noteAr: string }>>(model, SYSTEM, `${context ? `Context: ${context}\n` : ''}Learner said: "${sentence}"`, SCHEMA))
      .then(r => REGISTERS.filter(k => r[k]?.text).map(k => ({ register: k, text: r[k].text.trim(), noteAr: r[k].noteAr?.trim() ?? '' })))
    p.catch(() => cache.delete(key))
    cache.set(key, p)
  }
  return cache.get(key)!
}
