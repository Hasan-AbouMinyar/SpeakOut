// Learning database (IndexedDB via Dexie): every line typed, every word read, every answer.
// The content itself (stories, rules) ships with the app in src/content; this stores YOUR history with it.
import Dexie, { type Table } from 'dexie'
import type { Story } from '../content/types'
import type { Band } from '../domain/learner/cefr'
import { isSlip } from '../domain/learner/slip'
import { contentWords, isStopword } from '../domain/learner/stopwords'
import { rankTargets, targetCount } from '../domain/session/thread'
import type { Segment } from '../domain/immersion/segments'
import { gradeOf, nextStage, rate, sameSession, strengthOf, type Card, type Grade, type Stage } from './memory'
import { bankable, kindOf, legacyRows, type LegacyBag, mergeLegacy, migratePhrase, migrateWord, normPhrase, type PhraseKind, type PhraseSource } from './migrate'
import { safeGet, safeSet } from './prefs'
import { parseState, STATE_KEY } from './store'

export type { PhraseKind, PhraseSource, Stage }

export type StoryProgress = {
  storyId: string
  line: number // next line to practise
  done: boolean
  bestAcc: number // best typing accuracy across lines (0–1)
  readScore: number // share of words read correctly on the last pass (0–1)
  quiz: number | null // last quiz score (0–1)
  updatedAt: number
}

export type LineAttempt = {
  id?: number
  storyId: string
  line: number
  mode: 'type' | 'read'
  acc: number // typing accuracy, or share of words read right
  wpm: number
  wrong: string[] // words mistyped / misread
  at: number
  device?: 'webgpu' | 'wasm' // where the on-device sound model ran (07 MODELS-4), to compare engines later
  dtype?: string // its quantisation, e.g. 'q4'
  judged?: boolean // reads: false = live-only (the judge never answered), not evidence for the level; absent on old rows
}

/** One row per English word you've met: the review queue is built from here. */
export type WordStat = {
  word: string
  seen: number
  typeErrors: number // real spelling misses (2+ letters off): these are forgetting
  slips?: number // typos one letter off: counted apart, never graded "again" (ADR-007)
  legacyTypeErrors?: number // typing errors from before v7, when typos and misses were mixed (kept, not graded)
  sayErrors: number
  heardAs: string[] // what the judge heard instead (last few)
  strength: number // 0 new … 5 solid
  due: number // next review time
  card?: Card // FSRS memory state
}

/** A sound you keep getting wrong, e.g. key 'p>b' = said b instead of p. */
export type SoundStat = { key: string; count: number; words: string[]; at: number }

/** A phrase in the one bank (ADR-005): moving from "I understand it" to "I can say it" to "it's mine". */
export type MinedPhrase = {
  id?: number
  text: string // the phrase itself, e.g. "it boils down to"
  ar: string
  hint?: string // a short English meaning without the phrase's words (recall prompt when there is no Arabic)
  context: string // the sentence it came from
  source: PhraseSource
  kind: PhraseKind // chunk ("it depends on") or a single word (05 §A.21)
  status: Stage // passive → active (clean recall) → owned (used unprompted twice); see memory.nextStage
  uses: number // unprompted uses in speech, one per session (memory.USE_GAP)
  usedAt?: number // when the last counted use was
  card?: Card
  due: number
  createdAt: number
}

/** A mistake pattern that keeps coming back: grammar, literal translation, collocation, word choice… */
export type ErrorStat = {
  key: string; type: string; said: string; better: string; why_ar: string; count: number; lastSeen: number
  /** «صلّح جملتك»: the mistake as a review card (review/fix.ts). No card yet = new, due now. */
  card?: Card
  due?: number
  /** The main change, from the on-device corrector (edits.ts): what to mark, and its Arabic kind. */
  edit?: { type: string; from: string; to: string }
}

/**
 * One speaking session, kept for the review and for trends: an old roleplay call, a Live talk (LiveTalk), or a
 * Retell ×3 (turns = the rounds). Retell rows carry no corrections: they feed fluency only (mastery skips the rest).
 */
export type CallLog = {
  id?: number
  /** 'typed': a talk held by typing only (TALK lane hand-off). Kept out of fluency (no voice), still counts for targets. */
  kind: 'roleplay' | 'talk' | 'retell' | 'typed'
  /** Talk calls: open / scene / about, the engine that ran it, and the topic. */
  mode?: string
  engine?: string
  topic?: string
  scenario: string
  at: number
  seconds: number
  pressure: number
  /** `typed`: this turn was typed, not spoken (optional; older rows have none = spoken). Typed turns carry no timing. */
  turns: { who: 'you' | 'agent'; text: string; start: number; end: number; typed?: boolean }[]
  feedback: { kind: string; said: string; better: string; why_ar: string; severity?: number }[]
  targets: string[]
  targetsUsed: string[]
  voicedMs?: number // how long your voice was on (from M3; speed = words ÷ this)
  review?: unknown
}

/** One CEFR diagnostic (5 minutes: read aloud, describe, rephrase, answer under pressure). */
export type DiagnosticLog = {
  id?: number
  at: number
  skills: { pron?: number; fluency?: number; lexis?: number; grammar?: number } // CEFR scale 0–6 (A1=0 … C2=5)
  notes: { skill: string; why_ar: string; said?: string; better?: string }[]
  summaryAr: string
  focusAr: string
  answers: { task: string; prompt: string; text: string; seconds: number }[]
}

/** A story the AI wrote for you. */
/** Something real you imported to listen to: a YouTube video, an audio file, a text, or a podcast made for you. */
export type ImmersionSource = {
  id?: number
  kind: 'youtube' | 'audio' | 'text' | 'podcast'
  title: string
  ref?: string // YouTube video id
  audio?: Blob // the imported audio file (kept on this device only)
  segments: Segment[]
  questions?: { q: string; qAr: string; hint: string }[] // podcast: questions you answer by voice
  level: string
  createdAt: number
  openedAt: number
}

/** A sentence you saved from immersion, with its real audio when there is one, on its own FSRS card (audio-first review). */
export type MinedSentence = {
  id?: number
  key: string // sentenceKey(en): one card per sentence
  en: string
  ar: string
  note: string
  sourceId: number
  sourceKind: ImmersionSource['kind']
  title: string
  ref?: string // YouTube id: the clip replays from the video
  start?: number
  end?: number
  audio?: Blob // WAV clip cut from an audio file
  voice?: string // podcast speaker voice
  card?: Card
  due: number
  createdAt: number
}

/** One graded review, whatever the source: the log FSRS can be re-fitted on later (ADR-004). */
export type ReviewLog = {
  id?: number
  kind: 'word' | 'phrase' | 'mined' | 'fix'
  key: string // word / phrase text / mined sentence key / mistake key
  grade: Grade
  at: number
  src: string // what produced the grade: 'type' | 'say' | 'used' | 'recall' | 'rate' …
}

export type FactCategory = 'person' | 'place' | 'job' | 'goal' | 'like' | 'event'
/** Something Ava remembers about you (06 §6.5). lastUsed = when it was last put in a call (0 = never). */
export type Fact = { id?: number; text: string; norm: string; category: FactCategory; at: number; lastUsed: number; source: string }

/** A saved AI answer, so the same question never spends the free quota twice. */
export type AiCache = { key: string; value: unknown; at: number; until: number }

export type MyStory = Story & { createdAt: number; targets: string[] }

export type QuizAnswer = { id?: number; storyId: string; q: number; right: boolean; at: number }

class LearnDB extends Dexie {
  progress!: Table<StoryProgress, string>
  attempts!: Table<LineAttempt, number>
  words!: Table<WordStat, string>
  answers!: Table<QuizAnswer, number>
  sounds!: Table<SoundStat, string>
  stories!: Table<MyStory, string>
  phrases!: Table<MinedPhrase, number>
  errors!: Table<ErrorStat, string>
  calls!: Table<CallLog, number>
  diagnostics!: Table<DiagnosticLog, number>
  sources!: Table<ImmersionSource, number>
  mined!: Table<MinedSentence, number>
  cache!: Table<AiCache, string>
  reviews!: Table<ReviewLog, number>
  facts!: Table<Fact, number>
  constructor() {
    super('the-run-learn')
    this.version(1).stores({
      progress: 'storyId, updatedAt, done',
      attempts: '++id, storyId, [storyId+line], mode, at',
      words: 'word, due, strength, sayErrors, typeErrors',
      answers: '++id, storyId, at',
    })
    // v2: FSRS cards on words, sound mistakes, personal stories.
    this.version(2).stores({ sounds: 'key, count, at', stories: 'id, createdAt' })
    // v3: sentence mining (phrases with FSRS + passive/active), persistent error memory, call logs.
    this.version(3).stores({ phrases: '++id, &text, status, due, createdAt, [status+due]', errors: 'key, type, count, lastSeen', calls: '++id, kind, at' })
    // v4: CEFR diagnostics (the starting point of the mastery model).
    this.version(4).stores({ diagnostics: '++id, at' })
    // v5: immersion (imported videos/audio/texts/podcasts) and sentences mined from them.
    this.version(5).stores({ sources: '++id, kind, createdAt, openedAt', mined: '++id, &key, due, sourceId, createdAt' })
    // v6: persistent AI answer cache (saves the free quota).
    this.version(6).stores({ cache: 'key, until' })
    // v7, the one coordinated upgrade (ADR-004, C-13): the review log, the phrase bank's kind/source/owned stage,
    // what Ava remembers, and typos split from forgetting. No v8 in this plan.
    this.version(7).stores({
      reviews: '++id, kind, key, at',
      facts: '++id, &norm, category, at, lastUsed',
      phrases: '++id, &text, status, due, createdAt, [status+due], kind, source',
    }).upgrade(async tx => {
      await tx.table('words').toCollection().modify((w: WordStat) => { Object.assign(w, migrateWord(w)) })
      await tx.table('phrases').toCollection().modify((p: MinedPhrase) => { Object.assign(p, migratePhrase(p)) })
    })
  }
}

export const db = new LearnDB()

// Rows written in the v6 shape (an older backup being restored) get the same v7 migration as the upgrade.
db.words.hook('creating', (_k, w) => { Object.assign(w, migrateWord(w)) })
db.phrases.hook('creating', (_k, p) => { Object.assign(p, migratePhrase(p)) })
// The old localStorage bag joins the bank before anything reads it (idempotent; the old key stays untouched).
db.on('ready', () => bankLegacyPhrases().catch(() => { /* retried on the next start */ }))


export async function getProgress(storyId: string): Promise<StoryProgress> {
  return (await db.progress.get(storyId)) ?? { storyId, line: 0, done: false, bestAcc: 0, readScore: 0, quiz: null, updatedAt: 0 }
}

export const saveProgress = (p: StoryProgress) => db.progress.put({ ...p, updatedAt: Date.now() })

const newWord = (word: string, now: number): WordStat => ({ word, seen: 0, typeErrors: 0, slips: 0, sayErrors: 0, heardAs: [], strength: 0, due: now })

/**
 * Record how each word of a line went, on its FSRS card, with one `reviews` row per grade (ADR-004/007):
 *  - function words never enter (stopwords.ts);
 *  - typing: a word one letter off (`got[w]` = what you typed) is a slip — counted apart, never "again";
 *  - reading aloud is a sound test, not a memory test: a misread word is counted (and what the judge heard kept)
 *    but its memory card is not touched. Sounds go to recordSounds.
 * The caller only passes `wrong` when the attempt was really judged (r.judged).
 */
export async function recordWords(words: string[], wrong: Set<string>, kind: 'type' | 'say', got: Record<string, string> = {}) {
  const now = Date.now()
  const list = contentWords(words)
  if (!list.length) return
  await db.transaction('rw', db.words, db.reviews, async () => {
    const prev = await db.words.bulkGet(list)
    const rows: WordStat[] = [], logs: ReviewLog[] = []
    list.forEach((w, i) => {
      const cur = prev[i] ?? newWord(w, now)
      cur.seen++
      const missed = wrong.has(w)
      const slip = missed && kind === 'type' && isSlip(w, got[w])
      if (slip) cur.slips = (cur.slips ?? 0) + 1
      else if (missed && kind === 'type') cur.typeErrors++
      else if (missed) {
        cur.sayErrors++
        if (got[w]) cur.heardAs = [got[w], ...cur.heardAs.filter(h => h !== got[w])].slice(0, 3)
      }
      const forgot = missed && kind === 'type' && !slip
      const gradeIt = !(missed && kind === 'say') && (forgot || cur.due <= now || cur.seen === 1)
      if (gradeIt) {
        const g = gradeOf(cur.card, forgot, cur.typeErrors + cur.sayErrors > 0)
        const card = rate(cur.card, g, new Date(now))
        cur.card = card
        cur.due = card.due.getTime()
        cur.strength = strengthOf(card)
        logs.push({ kind: 'word', key: w, grade: g, at: now, src: kind })
      }
      rows.push(cur)
    })
    await db.words.bulkPut(rows)
    if (logs.length) await db.reviews.bulkAdd(logs)
  })
}

/** Words you got wrong and that are due again, hardest first. */
export async function reviewQueue(limit = 12) {
  const now = Date.now()
  const due = await db.words.where('due').belowOrEqual(now).toArray()
  return due
    .filter(w => !isStopword(w.word) && (w.sayErrors + w.typeErrors > 0 || (w.card?.lapses ?? 0) > 0))
    .sort((a, b) => a.strength - b.strength || (b.sayErrors + b.typeErrors) - (a.sayErrors + a.typeErrors))
    .slice(0, limit)
}

export const wordCount = () => db.words.where('strength').aboveOrEqual(3).count()

// ---------- The phrase bank (ADR-005): db.phrases is the only phrase memory ----------

export type NewPhrase = { text: string; ar: string; hint?: string; context?: string; source: PhraseSource; kind?: PhraseKind }

/** Save new phrases (duplicates ignored, any case). One indexed lookup for the whole batch. Returns how many are new. */
export async function addPhrases(items: NewPhrase[]) {
  const now = Date.now()
  const clean = items.map(i => ({ ...i, text: normPhrase(i.text) })).filter(i => bankable(i.text))
  if (!clean.length) return 0
  const existing = new Set((await db.phrases.where('text').anyOfIgnoreCase(clean.map(i => i.text)).toArray()).map(p => p.text.toLowerCase()))
  const fresh = [...new Map(clean.filter(i => !existing.has(i.text.toLowerCase())).map(i => [i.text.toLowerCase(), i])).values()]
  await db.phrases.bulkAdd(fresh.map(i => ({
    text: i.text, ar: i.ar ?? '', hint: i.hint ?? '', context: i.context ?? '', source: i.source, kind: i.kind ?? kindOf(i.text),
    status: 'passive' as const, uses: 0, due: now, createdAt: now,
  })))
  return fresh.length
}

/**
 * THE source of targets (ADR-005, STRUCTURE-2): the 2–3 due phrases offered in the next call, retell, run or story.
 * band = overall(mastery); theme = this week's theme or your interest. See thread.rankTargets for the order.
 */
export async function pickTargets(band: Band | null, theme: string | null, n = targetCount(band), now = Date.now()) {
  return rankTargets(await db.phrases.where('due').belowOrEqual(now).toArray(), band, theme, now, n)
}

/**
 * Grade phrases on their FSRS cards, one `reviews` row each, and move their stage (memory.nextStage):
 *  ev 'used'   = you said it yourself, unprompted (good)          ev 'recall' = a clean recall on demand (good, no hint)
 *  no ev       = any other grade (hard with a hint, again when missed or helped).
 */
export async function gradePhrases(items: { text: string; grade: Grade; ev?: 'used' | 'recall' }[], src: string) {
  if (!items.length) return
  const now = Date.now()
  const by = new Map(items.map(i => [normPhrase(i.text).toLowerCase(), i]))
  await db.transaction('rw', db.phrases, db.reviews, async () => {
    const hits = await db.phrases.where('text').anyOfIgnoreCase([...by.keys()]).toArray()
    const logs: ReviewLog[] = []
    for (const p of hits) {
      const it = by.get(p.text.toLowerCase())!
      // Said again in the same session (same call, or the next one right after): already graded, nothing new learned.
      if (it.ev === 'used' && it.grade === 'good' && sameSession(p, now)) continue
      const card = rate(p.card, it.grade, new Date(now))
      Object.assign(p, { card, due: card.due.getTime() }, it.ev && it.grade === 'good' ? nextStage(p, it.ev, now) : {})
      logs.push({ kind: 'phrase', key: p.text, grade: it.grade, at: now, src })
    }
    await db.phrases.bulkPut(hits.filter(p => logs.some(l => l.key === p.text)))
    if (logs.length) await db.reviews.bulkAdd(logs)
  })
}

/** You used these phrases yourself in speech, unprompted: good, and the second use makes a phrase yours. */
export const markPhrasesUsed = (texts: string[]) => gradePhrases(texts.map(text => ({ text, grade: 'good' as const, ev: 'used' as const })), 'used')

/** How far your phrases have come (Home, Progress, MyMap). */
export async function phraseCounts() {
  const [passive, active, owned] = await Promise.all((['passive', 'active', 'owned'] as const).map(s => db.phrases.where('status').equals(s).count()))
  return { passive, active, owned }
}

/** Rate a saved immersion sentence (audio-first review), with its `reviews` row. */
export async function rateMined(id: number, g: Grade) {
  const now = Date.now()
  await db.transaction('rw', db.mined, db.reviews, async () => {
    const m = await db.mined.get(id)
    if (!m) return
    const card = rate(m.card, g, new Date(now))
    await db.mined.update(id, { card, due: card.due.getTime() })
    await db.reviews.add({ kind: 'mined', key: m.key, grade: g, at: now, src: 'rate' })
  })
}

// ---------- The old localStorage bag → the bank (once per change; the old key is never deleted) ----------

const LEGACY_DONE = 'run.bank.legacy'
type LegacyState = { bag?: LegacyBag['bag']; pending?: LegacyBag['pending']; graduated?: LegacyBag['graduated'] }
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h >>> 0) }

/**
 * Bring state.bag / pending / graduated into db.phrases. Safe to run any number of times.
 * `from`: a State just restored from a backup — merged even when it matches the last one (the import replaced the
 * phrases table, so the marker no longer says anything about what the bank holds).
 */
export async function bankLegacyPhrases(from?: LegacyState | null, now = Date.now()) {
  const s = from ?? parseState(safeGet(STATE_KEY))
  if (!s) return 0
  const legacy = { bag: s.bag, pending: s.pending, graduated: s.graduated }
  const mark = hash(JSON.stringify(legacy))
  if (!from && safeGet(LEGACY_DONE) === mark) return 0
  const rows = legacyRows(legacy, now)
  let n = 0
  if (rows.length) await db.transaction('rw', db.phrases, async () => {
    const have = new Map((await db.phrases.where('text').anyOfIgnoreCase(rows.map(r => r.text)).toArray()).map(p => [p.text.toLowerCase(), p]))
    const out = rows.map(r => mergeLegacy(have.get(r.text.toLowerCase()), r)).filter((r): r is MinedPhrase => r !== null)
    n = out.length
    if (out.length) await db.phrases.bulkPut(out)
  })
  safeSet(LEGACY_DONE, mark)
  return n
}

// ---------- Error memory ----------

const errKey = (type: string, said: string) => `${type}:${said.toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)}`

/** Remember every correction; the same mistake again raises its count (one bulk read + one bulk write). */
export async function recordErrors(items: { kind: string; said: string; better: string; why_ar: string; edit?: ErrorStat['edit'] }[]) {
  if (!items.length) return
  const now = Date.now()
  const keyed = items.map(i => ({ ...i, key: errKey(i.kind, i.said) }))
  await db.transaction('rw', db.errors, async () => {
    const prev = await db.errors.bulkGet(keyed.map(k => k.key))
    const map = new Map<string, ErrorStat>()
    keyed.forEach((k, i) => {
      const cur = map.get(k.key) ?? prev[i] ?? { key: k.key, type: k.kind, said: k.said, better: k.better, why_ar: k.why_ar, count: 0, lastSeen: now }
      // The same mistake again: its card comes back now (it wasn't learned yet), whatever FSRS had planned.
      map.set(k.key, { ...cur, better: k.better, why_ar: k.why_ar || cur.why_ar, count: cur.count + 1, lastSeen: now, ...(k.edit ? { edit: k.edit } : {}), ...(cur.card ? { due: now } : {}) })
    })
    await db.errors.bulkPut([...map.values()])
  })
}

/** Your most frequent recent mistakes (for the next roleplay to test again). */
export const topErrors = (n = 5) => db.errors.orderBy('count').reverse().limit(n * 3).toArray()
  .then(list => list.sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen).slice(0, n))
