// Nation's four strands (05 §A.6): roughly 25% each per week. Minutes come from timestamps the app already
// stores (line attempts, reviews, calls, runs…), with no new table: events of one strand that follow each
// other closely form one block of practice, and a block lasts from its first event to the end of its last.
// The strands never pick the session's shape; they pick the input source of station 2 and draw the ring in «خريطتي».
import type { WeekRange } from './week'

export type Strand = 'input' | 'output' | 'language' | 'fluency'
export const STRANDS: readonly Strand[] = ['input', 'output', 'language', 'fluency']

/** What the learner sees on the ring (05 §A.6). */
export const STRAND_AR: Record<Strand, string> = { input: 'سمعت', output: 'حكيت', language: 'تمرّنت', fluency: 'سرعة' }

/** One timestamped piece of practice. `seconds`: its real length when known (calls), else a typical one is assumed. */
export type StrandStamp = { strand: Strand; at: number; seconds?: number }

/** Typical length of one event when the row has no duration: a read/typed line, one recall item. */
export const TYPICAL_SECONDS: Record<Strand, number> = { input: 20, output: 30, language: 12, fluency: 30 }
/** A pause longer than this ends a block of practice (you put the phone down). */
export const BLOCK_GAP_MS = 3 * 60_000

export type StrandMinutes = Record<Strand, number>

/** Minutes per strand inside the week (only the part of a block inside the range counts). */
export function strandMinutes(stamps: readonly StrandStamp[], week: WeekRange): StrandMinutes {
  const out: StrandMinutes = { input: 0, output: 0, language: 0, fluency: 0 }
  for (const strand of STRANDS) {
    const spans = stamps
      .filter(s => s.strand === strand)
      .map(s => [s.at, s.at + 1000 * (s.seconds ?? TYPICAL_SECONDS[strand])] as const)
      .sort((a, b) => a[0] - b[0])
    let ms = 0, from = NaN, to = NaN
    const close = () => { if (to > from) ms += Math.max(0, Math.min(to, week.end) - Math.max(from, week.start)) }
    for (const [a, b] of spans) {
      if (a - to <= BLOCK_GAP_MS) { to = Math.max(to, b); continue }
      close()
      from = a
      to = b
    }
    close()
    out[strand] = Math.round(ms / 6000) / 10 // one decimal
  }
  return out
}

/** Each strand's share of the week's minutes (0–1); all zero before any practice. */
export function strandShares(m: StrandMinutes): StrandMinutes {
  const total = STRANDS.reduce((s, k) => s + m[k], 0)
  return Object.fromEntries(STRANDS.map(k => [k, total ? m[k] / total : 0])) as StrandMinutes
}

/** The strand furthest below its 25% share (ties: the order of STRANDS). Picks station 2's input source. */
export function lowestStrand(m: StrandMinutes, among: readonly Strand[] = STRANDS): Strand {
  return among.reduce((lo, k) => (m[k] < m[lo] ? k : lo), among[0])
}

// ---------- From the rows the app already keeps ----------

/** The minimal shape of stored rows this needs (structural, so this file never imports the database). */
export type StrandRows = {
  attempts?: readonly { at: number }[] // story lines read or typed: meaning-focused input (اسمع واقرأ)
  reviews?: readonly { at: number }[] // Recall, word and sound drills: language-focused learning
  calls?: readonly { at: number; seconds: number; kind?: string }[] // conversations; kind 'retell' is fluency
  runs?: readonly { at: number; seconds?: number }[] // legacy speaking rounds (meaning-focused output)
  shadowing?: readonly { at: number; seconds?: number }[] // repeat-after-the-voice: fluency
  listening?: readonly { at: number; seconds?: number }[] // imported audio / video / podcast time
}

/** Map stored rows to strand stamps. Retell (4/3/2) and shadowing are fluency; every other call is output. */
export function stampsFrom(rows: StrandRows): StrandStamp[] {
  const out: StrandStamp[] = []
  const push = (strand: Strand, xs: readonly { at: number; seconds?: number }[] | undefined) => { for (const x of xs ?? []) out.push({ strand, at: x.at, seconds: x.seconds }) }
  push('input', rows.attempts)
  push('input', rows.listening)
  push('language', rows.reviews)
  push('output', rows.runs)
  push('fluency', rows.shadowing)
  for (const c of rows.calls ?? []) out.push({ strand: c.kind === 'retell' ? 'fluency' : 'output', at: c.at, seconds: c.seconds })
  return out
}
