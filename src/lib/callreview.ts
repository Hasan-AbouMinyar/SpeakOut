// The end of a call = session station 4 (06 §6.6, R3.5). A level-aware coach reads the whole transcript ONCE and
// returns: what you said well, ≤3 recasts, reusable phrases, what Noor helped you say, what she should remember
// (facts), the topics, and two pieces you can say now. Coherence is judged for scenes only.
// Local parts (fluency, targets, the agent's silent notes) never wait for the AI; when the AI fails the call goes to
// the background queue (lib/queue) and its review lands later. Pure helpers are unit-tested.
import { askJSON } from './gemini'
import { addPhrases, db, markPhrasesUsed, recordErrors } from './db'
import { addFacts, FACT_CATEGORIES, rememberOn } from './facts'
import { coverage, toWords } from './text'
import { drain, enqueue } from './queue'
import type { Band } from '../domain/learner/cefr'
import type { TalkMode } from '../domain/talk/talk.types'
import type { Gap } from '../session/frame'
import type { TalkCallRow } from '../live/Talk.types'

export type Register = 'professional' | 'casual' | 'concise' | 'persuasive'
export type CallReview = {
  summaryAr: string
  /** Scenes only: did the answers hold together under questions? 1–5. */
  coherence?: { score: number; noteAr: string }
  /** 1–2 of the learner's own lines that were good, and why (positive first, 05). */
  wellSaid?: { en: string; whyAr: string }[]
  rephrasings: { said: string; native: string; register: Register; whyAr: string }[]
  phrases: { text: string; ar: string; context: string }[]
  nextFocusAr: string
  /** What Noor should remember (only when the learner said it about themself). */
  facts?: { text: string; category: string }[]
  /** Where Noor gave the English for something the learner said in Arabic or could not say. */
  helped?: { ar: string; en: string }[]
  topics?: string[]
  /** Two short pieces the learner can say now (from this call). */
  canSayNow?: string[]
}

export type ReviewInput = {
  mode: TalkMode
  band: Band | null
  /** Scene: the agent's role. Open/qa: a short topic line (or empty). */
  scene?: string
  topic?: string
  turns: { who: string; text: string }[]
  corrections: { said: string; better: string }[]
}

const S = { type: 'string' }
const arr = (props: Record<string, object>, required = Object.keys(props)) => ({ type: 'array', items: { type: 'object', properties: props, required } })
const SCHEMA = {
  type: 'object',
  properties: {
    summaryAr: S,
    coherence: { type: 'object', properties: { score: { type: 'integer' }, noteAr: S }, required: ['score', 'noteAr'] },
    wellSaid: arr({ en: S, whyAr: S }),
    rephrasings: arr({ said: S, native: S, register: { type: 'string', enum: ['professional', 'casual', 'concise', 'persuasive'] }, whyAr: S }),
    phrases: arr({ text: S, ar: S, context: S }),
    nextFocusAr: S,
    facts: arr({ text: S, category: { type: 'string', enum: [...FACT_CATEGORIES] } }),
    helped: arr({ ar: S, en: S }),
    topics: { type: 'array', items: S },
    canSayNow: { type: 'array', items: S },
  },
  required: ['summaryAr', 'wellSaid', 'rephrasings', 'phrases', 'nextFocusAr', 'facts', 'helped', 'topics', 'canSayNow'],
}

function system(i: Pick<ReviewInput, 'mode' | 'band'>, remember = true) {
  const lvl = i.band ? `The learner's level is about ${i.band}: pick fixes and phrases one small step above it, never far above.` : 'Their level is not measured yet (assume about B1).'
  return `You are a warm, level-aware English speaking coach reviewing a voice call between a Libyan Arabic speaker (LEARNER) and Noor (AGENT).
${lvl}
Write every *Ar field in short, plain Libyan-friendly Arabic (no lectures, no grades).
- wellSaid: 1–2 of the LEARNER's own lines that were natural or brave; whyAr = one short line of real praise (what exactly was good).
- rephrasings: at most 3 of the LEARNER's own sentences that were understandable but wrong, literal-from-Arabic or unnatural. native = the natural version keeping their meaning, changing as little as possible (one clear difference is best). whyAr = one short line. Skip ones already in the given live corrections.
- phrases: 3–5 reusable chunks (2–6 words: collocations, discourse markers) that would have helped in THIS conversation; prefer ones Noor used. context = one natural example sentence.
- helped: each time the learner said something in Arabic or got stuck and Noor gave them the English: ar = what they meant (Arabic), en = the English Noor gave (short).
${remember ? `- facts: up to 5 short facts the learner said about THEIR OWN life (third person, e.g. "Has a sister called Mona", "Job interview next Tuesday"); category person|place|job|goal|like|event. Nothing sensitive (health, religion, money, politics). None if nothing was said.` : '- facts: always an empty list (the learner switched memory off).'}
- topics: 1–3 short English topic names. canSayNow: exactly 2 short pieces (2–6 words) from this call the learner can now say.
- summaryAr: 2 short sentences: what went well first, then one thing to grow. nextFocusAr: one concrete thing for the next call.
${i.mode === 'scene' ? '- coherence: 1–5, how well their answers stayed structured under follow-up questions; noteAr says why in one line.' : '- Do not judge coherence (this was a free conversation); leave it out.'}`
}

/** At most this many corrections per review: more than ~3 overloads the learner (05 §A.8, Lyster & Saito 2010). */
export const MAX_REPHRASINGS = 3
const MAX_PHRASES = 6
const short = (s: string | undefined, n = 8) => !!s?.trim() && s.trim().split(/\s+/).length <= n

/** Clean the model's answer: clamp, drop empty or over-long items, cap the corrections. Coherence only for scenes. Pure. */
export function tidyReview(r: CallReview, mode: TalkMode = 'scene'): CallReview {
  const coh = r.coherence
  return {
    ...r,
    summaryAr: r.summaryAr ?? '',
    nextFocusAr: r.nextFocusAr ?? '',
    coherence: mode === 'scene' ? { noteAr: coh?.noteAr ?? '', score: Math.max(1, Math.min(5, Math.round(coh?.score || 3))) } : undefined,
    wellSaid: (r.wellSaid ?? []).filter(w => w.en?.trim()).slice(0, 2),
    rephrasings: (r.rephrasings ?? []).filter(x => x.said?.trim() && x.native?.trim() && x.said.trim().toLowerCase() !== x.native.trim().toLowerCase()).slice(0, MAX_REPHRASINGS),
    phrases: (r.phrases ?? []).filter(p => short(p.text)).slice(0, MAX_PHRASES),
    facts: (r.facts ?? []).filter(f => f.text?.trim() && (FACT_CATEGORIES as readonly string[]).includes(f.category)).slice(0, 5),
    helped: (r.helped ?? []).filter(h => short(h.en, 10)).slice(0, 5),
    topics: (r.topics ?? []).map(t => t?.trim()).filter(Boolean).slice(0, 3),
    canSayNow: [...new Set((r.canSayNow ?? []).map(t => t?.trim()).filter(t => short(t)))].slice(0, 2),
  }
}

/** The line that tells the coach what the call was. */
export function scenarioLine(i: Pick<ReviewInput, 'mode' | 'scene' | 'topic'>) {
  if (i.mode === 'scene') return `Roleplay scene. The agent played: ${i.scene ?? 'a role'}.`
  if (i.mode === 'qa') return `A talk about a text the learner just read${i.topic ? ` ("${i.topic}")` : ''}.`
  return `Open conversation${i.topic ? ` about: ${i.topic}` : ' (the learner chose the topics)'}.`
}

export async function reviewCall(model: string, i: ReviewInput) {
  const transcript = i.turns.map(t => `${t.who === 'you' ? 'LEARNER' : 'AGENT'}: ${t.text.trim()}`).join('\n').slice(-12_000)
  const input = `${scenarioLine(i)}\n\nLive corrections already noted:\n${i.corrections.map(c => `- "${c.said}" → "${c.better}"`).join('\n') || '(none)'}\n\nTranscript:\n${transcript}`
  // Memory off (R3.7): nothing is extracted — the coach is told so, and anything it returns anyway is dropped.
  const remember = rememberOn()
  const r = tidyReview(await askJSON<CallReview>(model, system(i, remember), input, SCHEMA), i.mode)
  return remember ? r : { ...r, facts: [] }
}

// ---------- the review screen's pure parts ----------

export type Correction = { said: string; better: string; whyAr: string; from: 'note' | 'review' }
const key = (s: string) => toWords(s).join(' ')

/**
 * ≤3 corrections: the agent's silent notes by severity (3 first), then the coach's rephrasings, no repeats (06 §6.6).
 */
export function pickCorrections(
  feedback: readonly { said: string; better: string; why_ar?: string; severity?: number }[],
  rephrasings: CallReview['rephrasings'] = [],
  max = MAX_REPHRASINGS,
): Correction[] {
  const out: Correction[] = []
  const seen = new Set<string>()
  const add = (c: Correction) => {
    const k = key(c.said)
    if (!k || seen.has(k) || key(c.better) === k || out.length >= max) return
    seen.add(k)
    out.push(c)
  }
  const notes = feedback.map((f, i) => ({ f, i })).sort((a, b) => (b.f.severity ?? 2) - (a.f.severity ?? 2) || a.i - b.i)
  for (const { f } of notes) add({ said: f.said, better: f.better, whyAr: f.why_ar ?? '', from: 'note' })
  for (const r of rephrasings) add({ said: r.said, better: r.native, whyAr: r.whyAr, from: 'review' })
  return out
}

/** The ONE difference a GapCard marks: the words between the common start and the common end. Pure. */
export function gapOf(said: string, better: string): Gap {
  const a = said.trim().split(/\s+/), b = better.trim().split(/\s+/)
  const eq = (x?: string, y?: string) => !!x && !!y && toWords(x).join() === toWords(y).join()
  let i = 0
  while (i < a.length && i < b.length && eq(a[i], b[i])) i++
  let j = 0
  while (j < a.length - i && j < b.length - i && eq(a[a.length - 1 - j], b[b.length - 1 - j])) j++
  const from = a.slice(i, a.length - j).join(' ')
  const to = b.slice(i, b.length - j).join(' ')
  // Nothing removed (a pure insertion): mark the inserted words; nothing at all: the whole line.
  return to ? { from, to } : { from: said.trim(), to: better.trim() }
}

/** Did the learner's new try say the better form? (most of the changed words, and most of the line) → uptake. */
export function repaired(heard: string, better: string, gap = gapOf('', better)) {
  const h = toWords(heard)
  if (!h.length) return false
  return coverage(toWords(gap.to), h) >= 0.75 && coverage(toWords(better), h) >= 0.6
}

const learnerLines = (turns: readonly { who: string; text: string }[]) => turns.filter(t => t.who === 'you' && t.text.trim()).map(t => t.text.trim())

/** Mean length of run: the learner's words per stretch between pauses (approximated by punctuation). Pure. */
export function mlrOf(turns: readonly { who: string; text: string }[]) {
  const runs = learnerLines(turns).flatMap(t => t.split(/[.!?,;…—]+|\s-\s/)).map(r => toWords(r).length).filter(n => n > 0)
  return runs.length ? Math.round((runs.reduce((s, n) => s + n, 0) / runs.length) * 10) / 10 : 0
}

/** Your share of the words in the call (0–1): the learner should talk more than Noor. */
export function talkShare(turns: readonly { who: string; text: string }[]) {
  let you = 0, all = 0
  for (const t of turns) { const n = toWords(t.text).length; all += n; if (t.who === 'you') you += n }
  return all ? you / all : 0
}

/** «قلتها مزبوط» without the AI: your longest lines with no note on them, a used target first. Pure. */
export function wellSaidLocal(turns: readonly { who: string; text: string }[], feedback: readonly { said: string }[], used: readonly string[] = [], n = 2) {
  const noted = feedback.map(f => key(f.said)).filter(Boolean)
  const usedK = used.map(key).filter(Boolean)
  return learnerLines(turns)
    .flatMap(t => t.split(/(?<=[.!?])\s+/))
    .map(s => s.trim())
    .filter(s => toWords(s).length >= 4 && !noted.some(k => key(s).includes(k)))
    .map(s => ({ s, score: (usedK.some(k => key(s).includes(k)) ? 100 : 0) + toWords(s).length }))
    .sort((a, b) => b.score - a.score)
    .filter((x, i, all) => all.findIndex(y => key(y.s) === key(x.s)) === i)
    .slice(0, n)
    .map(x => x.s)
}

/** A real try: at least one learner line of ≥3 words. */
export const spokeIn = (turns: readonly { who: string; text: string }[]) => learnerLines(turns).some(t => toWords(t).length >= 3)

// ---------- saving (side effects) ----------

/** The local save, once per call (`at` is its identity). Notes → errors (top 3), used targets → Good. Returns true when new. */
export async function saveTalkCall(row: TalkCallRow): Promise<boolean> {
  if (await db.calls.where('at').equals(row.at).count()) return false
  await db.calls.add(row)
  const top = [...row.feedback].sort((a, b) => (b.severity ?? 2) - (a.severity ?? 2)).slice(0, 3)
  await recordErrors(top)
  await markPhrasesUsed(row.targetsUsed)
  return true
}

/** Apply a review: help → recall cards, phrases → bank, facts → memory; the review is kept on the call row. */
export async function applyReview(at: number, r: CallReview): Promise<{ saved: number; facts: number }> {
  const helped = (r.helped ?? []).map(h => ({ text: h.en, ar: h.ar, source: 'help' as const }))
  const saved = await addPhrases([
    ...helped,
    ...r.phrases.map(p => ({ text: p.text, ar: p.ar, context: p.context, source: 'live' as const })),
  ])
  const facts = r.facts?.length ? await addFacts(r.facts, `call:${at}`) : 0
  await db.calls.where('at').equals(at).modify({ review: r })
  return { saved, facts }
}

export type TalkReviewJob = { at: number; model: string; input: ReviewInput }

/** Review + apply: the screen's path and the queue's path are the same function. */
export async function runTalkReview(job: TalkReviewJob) {
  const r = await reviewCall(job.model, job.input)
  const res = await applyReview(job.at, r)
  return { review: r, ...res }
}

export const queueTalkReview = (job: TalkReviewJob) => enqueue('talkReview', String(job.at), job)
/** Run the waiting call reviews (on the call screen's mount and when back online). */
export const drainTalkReviews = () => drain<TalkReviewJob>('talkReview', async j => { await runTalkReview(j) })
