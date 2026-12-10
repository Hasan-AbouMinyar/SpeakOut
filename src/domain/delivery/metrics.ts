// Delivery metrics from what you said (pure functions: no audio, no network).
// Fillers, speed, hesitation, and how long your turns are — the things that make speech sound fluent or not.

const FILLERS = ['um', 'uh', 'erm', 'er', 'ah', 'hmm', 'like', 'you know', 'i mean', 'kind of', 'sort of', 'basically', 'actually', 'literally', 'so yeah']
const SINGLE = new Set(FILLERS.filter(f => !f.includes(' ')))
const MULTI = FILLERS.filter(f => f.includes(' '))
/** Real words that are fillers only when set off by pauses ("It was, like, hard" vs "I like it"). */
const SOFT = new Set(['like', 'actually', 'basically', 'literally'])

export type Turn = { who: 'you' | 'agent'; text: string; start: number; end: number; typed?: boolean }

export type Delivery = {
  words: number
  wpm: number | null // your speaking speed (words per minute while it was your turn)
  fillers: { word: string; count: number }[]
  fillerRate: number // fillers per 100 words
  restarts: number // "I went— I mean I go": a word repeated or a sentence restarted
  avgTurnWords: number
  longestTurnWords: number
}

const tokens = (t: string) => t.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean)

/** Count fillers. "like" only counts when it isn't a verb/preposition used normally (heuristic: next to a comma or another filler). */
export function countFillers(text: string) {
  const plain = ` ${tokens(text).join(' ')} `
  const counts = new Map<string, number>()
  const add = (w: string, n = 1) => counts.set(w, (counts.get(w) ?? 0) + n)
  for (const m of MULTI) { const n = plain.split(` ${m} `).length - 1; if (n) add(m, n) }
  // Pieces between commas/full stops: "like" & co. are fillers only when set off by a pause.
  const pieces = text.toLowerCase().split(/[,.;!?—–-]+/).map(p => tokens(p))
  for (const p of pieces) p.forEach((w, i) => {
    if (!SINGLE.has(w)) return
    if (SOFT.has(w) && !(p.length === 1 || (i === 0 && pieces.length > 1))) return
    add(w)
  })
  return [...counts].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count)
}

/** "I I think" / "we we went": immediate repeats are restarts (a hesitation signal). */
export function countRestarts(text: string) {
  const t = tokens(text)
  let n = 0
  for (let i = 1; i < t.length; i++) if (t[i] === t[i - 1] && !SINGLE.has(t[i])) n++
  return n
}

export function delivery(turns: Turn[]): Delivery {
  const mine = turns.filter(t => t.who === 'you' && t.text.trim())
  const all = mine.map(t => t.text).join(' ')
  const words = tokens(all).length
  const secs = mine.reduce((s, t) => s + Math.max(0, t.end - t.start), 0) / 1000
  const fillers = countFillers(all)
  const fillerTotal = fillers.reduce((s, f) => s + f.count, 0)
  const lens = mine.map(t => tokens(t.text).length)
  return {
    words,
    wpm: secs >= 5 && words >= 10 ? Math.round(words / (secs / 60)) : null,
    fillers,
    fillerRate: words ? Math.round((fillerTotal / words) * 1000) / 10 : 0,
    restarts: countRestarts(all),
    avgTurnWords: lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 0,
    longestTurnWords: lens.length ? Math.max(...lens) : 0,
  }
}
