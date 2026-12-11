// The mistake map: your corrections grouped by KIND, with a trend (are you fixing it?), computed from
// the calls themselves (each call is a dated sample), so no extra bookkeeping is needed.
import { delivery, type Turn } from '../delivery/metrics'

export type MistakeKind = 'grammar' | 'word' | 'phrasing' | 'calque' | 'collocation' | 'pronunciation'
export type Example = { said: string; better: string; why_ar: string; at: number }
export type MistakeGroup = {
  kind: MistakeKind
  total: number
  recentRate: number // per 100 words, last 3 calls
  earlierRate: number | null // per 100 words, the 3 calls before
  trend: 'better' | 'worse' | 'same' | 'new'
  examples: Example[] // newest first, distinct
}

type Fb = { kind: string; said: string; better: string; why_ar: string }
type Call = { at: number; mode?: string; turns: Turn[]; feedback: Fb[]; accuracy?: { mistakes: Fb[] } }

/** Ava's notes, plus the on-device corrector's finds in sentences she didn't note (one mistake per sentence). */
export function mistakesOf(c: Pick<Call, 'feedback' | 'accuracy'>): Fb[] {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim()
  const noted = c.feedback.map(f => key(f.said)).filter(Boolean)
  const extra = (c.accuracy?.mistakes ?? []).filter(m => { const k = key(m.said); return !noted.some(n => k.includes(n) || n.includes(k)) })
  return [...c.feedback, ...extra]
}
export const KINDS: MistakeKind[] = ['grammar', 'word', 'collocation', 'calque', 'phrasing', 'pronunciation']

export function mistakeMap(calls: Call[], window = 3): MistakeGroup[] {
  // Typed solo rows have no words: they would only dilute the window.
  const sorted = calls.filter(c => c.mode !== 'solo').sort((a, b) => b.at - a.at)
  const words = sorted.map(c => delivery(c.turns).words)
  const found = sorted.map(mistakesOf)
  // Calls checked sentence by sentence find more than Ava's notes alone: never compare the two (a false "worse").
  const checked = sorted.map(c => !!c.accuracy)
  const rate = (from: number, to: number, kind: string) => {
    const slice = sorted.slice(from, to)
    const w = words.slice(from, to).reduce((a, b) => a + b, 0)
    if (!slice.length || w < 30) return null
    return (found.slice(from, to).reduce((n, f) => n + f.filter(x => x.kind === kind).length, 0) / w) * 100
  }
  return KINDS.map(kind => {
    const all = sorted.flatMap((c, i) => found[i].filter(f => f.kind === kind).map(f => ({ ...f, at: c.at })))
    const same = checked.slice(0, window).some(Boolean) === checked.slice(window, 2 * window).some(Boolean)
    const recent = rate(0, window, kind) ?? 0, earlier = same ? rate(window, 2 * window, kind) : null
    const trend: MistakeGroup['trend'] = earlier === null ? 'new'
      : recent < earlier * 0.7 ? 'better' : recent > earlier * 1.3 + 0.2 ? 'worse' : 'same'
    const seen = new Set<string>()
    const examples = all.filter(e => { const k = e.said.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 4)
    return { kind, total: all.length, recentRate: Math.round(recent * 10) / 10, earlierRate: earlier === null ? null : Math.round(earlier * 10) / 10, trend, examples }
  }).filter(g => g.total > 0).sort((a, b) => b.recentRate - a.recentRate || b.total - a.total)
}
