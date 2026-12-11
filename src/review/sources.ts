// The three memory tables behind the one review screen (06 §5.6, STRUCTURE-4): words, phrases, mined sentences.
// Each adapter reads its own FSRS table and writes its grade back there, plus one `reviews` row with the time
// (ADR-004/007). Storage is never merged: the screen and the session rules (rules.ts) are.
import type { IndexableType, Table } from 'dexie'
import type { Story } from '../content/types'
import { db, reviewQueue, type ErrorStat, type MinedPhrase, type MinedSentence, type ReviewLog, type WordStat } from '../lib/db'
import { lookupWord } from '../lib/dictionary'
import { nextStage, rate, strengthOf, type Card } from '../lib/memory'
import { personalStories } from '../lib/storymaker'
import { toWords } from '../lib/text'
import { buildQueue, canInterleave, cloze, hideAnswer, REVIEW_CAP } from './rules'
import type { RecallResult, ReviewItem, ReviewKind, ReviewSource } from './sources.types'

export type { RecallResult, ReviewItem, ReviewKind, ReviewSource } from './sources.types'

/** The review row, with how long the answer took and how many hints it needed: logged, never graded (ADR-007). */
type TimedReview = ReviewLog & { ms: number; hints: number }

/**
 * One grade on one row of any FSRS table, and its `reviews` row, in one transaction.
 * `patch` adds the table's own fields (word strength, phrase stage…) from the row and its new card.
 */
async function commit<T extends { card?: Card; due: number }, K extends IndexableType>(
  table: Table<T, K>, id: K, log: { kind: ReviewLog['kind']; key: (row: T) => string; src: string },
  r: RecallResult, now: number, patch: (row: T, card: Card) => Partial<T> = () => ({}),
) {
  await db.transaction('rw', table, db.reviews, async () => {
    const row = await table.get(id)
    if (!row) return
    const card = rate(row.card, r.grade, new Date(now))
    await table.put({ ...row, card, due: card.due.getTime(), ...patch(row, card) })
    const entry: TimedReview = { kind: log.kind, key: log.key(row), grade: r.grade, at: now, src: log.src, ms: Math.round(r.ms), hints: r.hints }
    await db.reviews.add(entry)
  })
}

// ---------- Words: forgotten words, asked from their meaning in the sentence you met them in ----------

type WordHome = { context: string; ar: string; from: string; group: string }

/** The first story line holding the word: its gloss (or the line's Arabic) is the meaning, the line is the context. */
function homeOf(word: string, stories: readonly Story[]): WordHome | null {
  for (const s of stories) {
    const l = s.lines.find(x => toWords(x.en).includes(word))
    if (l) return { context: l.en, ar: s.gloss[word] || l.ar, from: s.title, group: s.id }
  }
  return null
}

/** No story has it (met in a call or the word card): a dictionary definition without the word, and its example. */
async function dictionaryHome(word: string): Promise<(WordHome & { hint: string }) | null> {
  const e = await lookupWord(word)
  const sense = e?.senses[0]
  if (!sense) return null
  const example = e.senses.find(s => s.example && cloze(s.example, word))?.example ?? ''
  return { context: example, ar: '', hint: hideAnswer(sense.def, word), from: '', group: 'dictionary' }
}

const words: ReviewSource = {
  kind: 'words',
  async due(limit) {
    const due = await reviewQueue(limit * 2) // some may have no meaning to ask from: they wait for the next session
    if (!due.length) return []
    const stories = [...(await import('../content/stories')).STORIES, ...(await personalStories())]
    const items = await Promise.all(due.map(async (w): Promise<ReviewItem | null> => {
      const home = homeOf(w.word, stories)
      const at = home ? { ...home, hint: '' } : await dictionaryHome(w.word)
      if (!at) return null
      return { id: `words:${w.word}`, kind: 'words', key: w.word, answer: w.word, prompt: 'meaning', isNew: false, ...at }
    }))
    return items.filter((i): i is ReviewItem => i !== null).slice(0, limit)
  },
  count: async () => (await reviewQueue(Infinity)).length,
  grade: (item, r, now) => commit<WordStat, string>(db.words, item.key, { kind: 'word', key: w => w.word, src: 'recall' }, r, now, (w, card) => ({
    strength: strengthOf(card),
    ...(r.slip ? { slips: (w.slips ?? 0) + 1 } : {}),
    ...(r.grade === 'again' && r.mode === 'type' ? { typeErrors: w.typeErrors + 1 } : {}),
  })),
}

// ---------- Phrases: the one bank (ADR-005), from their meaning in context ----------

/** Phrase grades of the last 60 days decide whether old phrases may be interleaved (05 §3: ≥85% retention). */
const INTERLEAVE_WINDOW = 60 * 86_400_000

async function phrasesInterleave(now: number) {
  const logs = await db.reviews.where('at').above(now - INTERLEAVE_WINDOW).filter(l => l.kind === 'phrase').toArray()
  return canInterleave(logs.map(l => l.grade))
}

const phraseItem = (p: MinedPhrase): ReviewItem | null => {
  const hint = p.hint ? hideAnswer(p.hint, p.text) : ''
  if (!p.ar && !hint) return null // nothing to ask it from
  return {
    id: `phrases:${p.text}`, kind: 'phrases', key: String(p.id), answer: p.text, prompt: 'meaning',
    ar: p.ar, hint, context: cloze(p.context, p.text) ? p.context : '', from: '', isNew: !p.card, group: p.source,
  }
}

const phrases: ReviewSource = {
  kind: 'phrases',
  async due(limit, now) {
    const rows = await db.phrases.where('due').belowOrEqual(now).sortBy('due')
    return rows.map(phraseItem).filter((i): i is ReviewItem => i !== null).slice(0, limit)
  },
  count: now => db.phrases.where('due').belowOrEqual(now).filter(p => !!phraseItem(p)).count(),
  // A clean recall (no hint, first try) moves passive → active; owned only ever comes from speech (memory.nextStage).
  grade: (item, r, now) => commit<MinedPhrase, number>(db.phrases, Number(item.key), { kind: 'phrase', key: p => p.text, src: 'recall' }, r, now,
    p => (r.grade === 'good' ? nextStage(p, 'recall', now) : {})),
}

// ---------- Mined sentences: audio first, the real clip (YouTube / imported audio) when there is one ----------

const minedItem = (m: MinedSentence): ReviewItem => ({
  id: `mined:${m.key}`, kind: 'mined', key: String(m.id), answer: m.en, prompt: 'audio', ar: m.ar, hint: '', context: m.en, from: m.title,
  audio: { blob: m.audio, voice: m.voice, ...(m.ref ? { youtube: { id: m.ref, start: m.start ?? 0, end: m.end ?? (m.start ?? 0) + 5 } } : {}) },
  isNew: !m.card, group: String(m.sourceId),
})

const mined: ReviewSource = {
  kind: 'mined',
  due: async (limit, now) => (await db.mined.where('due').belowOrEqual(now).sortBy('due')).slice(0, limit).map(minedItem),
  count: now => db.mined.where('due').belowOrEqual(now).count(),
  grade: (item, r, now) => commit<MinedSentence, number>(db.mined, Number(item.key), { kind: 'mined', key: m => m.key, src: r.mode === 'rate' ? 'rate' : 'recall' }, r, now),
}

// ---------- Your own mistakes: «صلّح جملتك» (review/fix.ts judges the answer) ----------

/** A mistake worth a card: a sentence (3–30 words) with a real change. Pure. */
export const fixWorthy = (said: string, better: string) => {
  // Contractions expanded (a light copy of edits.ts words(), which stays out of the first screen's bundle).
  const plain = (s: string) => toWords(s.replace(/[’‘]/g, "'").replace(/\bcan't\b/gi, 'can not').replace(/\bwon't\b/gi, 'will not')
    .replace(/n't\b/gi, ' not').replace(/'m\b/gi, ' am').replace(/'re\b/gi, ' are').replace(/'ve\b/gi, ' have').replace(/'ll\b/gi, ' will'))
  const a = plain(said), b = plain(better)
  return a.length >= 3 && a.length <= 30 && b.length > 0 && a.join(' ') !== b.join(' ')
}

const fixDue = (e: ErrorStat, now: number) => (e.due ?? e.lastSeen) <= now && fixWorthy(e.said, e.better)
type DueError = ErrorStat & { due: number }

const fixes: ReviewSource = {
  kind: 'fixes',
  async due(limit, now) {
    const rows = (await db.errors.toArray()).filter(e => fixDue(e, now))
      .sort((a, b) => (a.due ?? a.lastSeen) - (b.due ?? b.lastSeen) || b.count - a.count).slice(0, limit)
    if (!rows.length) return []
    // The classifier only loads when there is something to review (it is not needed for the badge).
    const { editsOf, mainEdit, TYPE_AR } = await import('../domain/learner/edits')
    return rows.map((e): ReviewItem => {
      const m = e.edit ?? mainEdit(editsOf(e.said, e.better))
      return {
        id: `fixes:${e.key}`, kind: 'fixes', key: e.key, answer: e.better, prompt: 'fix', ar: '', hint: '', context: '', from: '',
        isNew: !e.card, group: 'fixes',
        fix: { said: e.said, from: m?.from ?? '', to: m?.to ?? '', typeAr: m ? TYPE_AR[m.type as keyof typeof TYPE_AR] ?? '' : '', whyAr: e.why_ar },
      }
    })
  },
  count: async now => (await db.errors.toArray()).filter(e => fixDue(e, now)).length,
  grade: (item, r, now) => commit<DueError, string>(db.errors as unknown as Table<DueError, string>, item.key, { kind: 'fix', key: e => e.key, src: 'recall' }, r, now),
}

// ---------- The session ----------

/** Session order (04 §4.2, C-4): forgotten words, phrases, mined sentences, then your own mistakes. Never mixed. */
export const SOURCES: readonly ReviewSource[] = [words, phrases, mined, fixes]

export const sourceOf = (kind: ReviewKind) => SOURCES.find(s => s.kind === kind)!

/** Today's review: min(due, 12) items, each source's fair share, sources in order. A source that fails is skipped. */
export async function loadReview(now = Date.now(), cap = REVIEW_CAP, kinds: readonly ReviewKind[] = SOURCES.map(s => s.kind)) {
  const use = SOURCES.filter(s => kinds.includes(s.kind))
  const [lists, mix] = await Promise.all([
    Promise.all(use.map(s => s.due(cap, now).catch(() => [] as ReviewItem[]))),
    phrasesInterleave(now).catch(() => false),
  ])
  return buildQueue(lists, cap, new Set<ReviewKind>(mix ? ['phrases'] : []))
}

/** The badge on the review door: min(due, 12) across all sources. */
export async function reviewDueCount(now = Date.now(), cap = REVIEW_CAP) {
  const counts = await Promise.all(SOURCES.map(s => s.count(now).catch(() => 0)))
  return Math.min(cap, counts.reduce((a, b) => a + b, 0))
}

/** How many of your mistakes are due as «صلّح جملتك» cards (the Practice link's badge). */
export const fixDueCount = (now = Date.now()) => fixes.count(now)

/** Grade one item through its own source. */
export const gradeItem = (item: ReviewItem, r: RecallResult, now = Date.now()) => sourceOf(item.kind).grade(item, r, now)
