// Immersion (M4): real English in, sentences out.
// • YouTube link → Gemini watches the public video and writes every sentence with its time, translation and a note.
// • Audio file → verbatim transcript with word times → sentences cut on pauses → same analysis. The file stays on this device.
// • Text → sentences, read by the neural voice.
// • Podcast → two hosts talk about YOUR document (text or PDF) at your level; then questions you answer by voice.
// Any sentence can be saved: it gets its own FSRS card and keeps its real audio (a WAV clip, or the video moment).
import { encodeWav, parseClock, sentenceKey, sliceResample, splitSentences, tidyTimes, tidyTurns, wordsToSentences, type Segment } from '../domain/immersion/segments'
import { db, rateMined as rateMinedRow, type ImmersionSource, type MinedSentence } from './db'
import { cached, hashKey } from './aicache'
import { askJSON, type Part } from './gemini'
import { judge } from '../adapters/judge'
import { blobToBase64 } from './speech'
import { stripMarks } from './text'
import { coverMarks } from '../speak/cover'
import type { Story } from '../content/types'
import { inputFit, TARGET_COVERAGE } from '../domain/reading/coverage'
import type { Band } from '../domain/learner/cefr'
import { coverageOpts, fitNote } from './storymaker'

export const PODCAST_VOICES = { A: 'en-US-AndrewNeural', B: 'en-US-EmmaNeural' } as const
const VIDEO_MODELS = ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite']
const MAX_SENTENCES = 60

const chunkSchema = { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, ar: { type: 'string' } }, required: ['text', 'ar'] } }
const analysisFields = { ar: { type: 'string' }, note: { type: 'string' }, chunks: chunkSchema }

const analysisRules = (level: string) => `For every sentence:
- ar: natural Arabic translation (simple Modern Standard Arabic).
- note: ONE short Arabic note (max 20 words) on what a ${level} learner should notice: a phrasal verb, idiom, tense, word order, or how it sounds in fast speech (gonna, wanna, linking, dropped t). Empty string if nothing special.
- chunks: 0–2 useful multi-word phrases copied EXACTLY from the sentence (2–6 words: collocations, phrasal verbs, idioms, sentence starters) with their Arabic meaning. Never single words.`

const cleanChunks = (en: string, chunks?: { text?: string; ar?: string }[]) =>
  (chunks ?? []).map(c => ({ text: (c.text ?? '').trim().replace(/[.,!?]+$/, ''), ar: (c.ar ?? '').trim() }))
    .filter(c => c.text.split(' ').length >= 2 && en.toLowerCase().includes(c.text.toLowerCase())).slice(0, 2)

async function save(src: Omit<ImmersionSource, 'createdAt' | 'openedAt'>) {
  if (!src.segments.length) throw new Error('ما لقيناش كلام إنجليزي فيه')
  const now = Date.now()
  return db.sources.add({ ...src, createdAt: now, openedAt: now })
}

// ---------- YouTube ----------

type RawVideo = { title: string; segments: { start: string; end: string; en: string; ar: string; note: string; chunks: { text: string; ar: string }[] }[] }

export async function importYouTube(model: string, videoId: string, level: string): Promise<number> {
  // Already imported: open it again instead of spending the quota (a video is the same video tomorrow).
  const have = await db.sources.where('kind').equals('youtube').filter(x => x.ref === videoId).first()
  if (have?.id != null) return have.id
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      segments: { type: 'array', items: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, en: { type: 'string' }, ...analysisFields }, required: ['start', 'end', 'en', 'ar', 'note', 'chunks'] } },
    },
    required: ['title', 'segments'],
  }
  const system = `You prepare a YouTube video for a Libyan Arabic speaker learning English (level ${level}).
Transcribe the SPOKEN English exactly as said (drop um/uh), one sentence per item, in order, from the start of the video.
Cover at most the first 8 minutes and at most ${MAX_SENTENCES} sentences. start/end: when the sentence starts and ends, as M:SS (or H:MM:SS), as precise as you can.
title: the video's topic in a few English words. If there is no English speech, return no segments.
${analysisRules(level)}`
  const input: Part[] = [
    { type: 'text', text: 'Transcribe and analyse this video.' },
    { type: 'video', uri: `https://www.youtube.com/watch?v=${videoId}` },
  ]
  const raw = await askJSON<RawVideo>(model, system, input, schema, { timeoutMs: 180_000, chain: VIDEO_MODELS })
  const segs = tidyTimes((raw.segments ?? []).map(s => ({
    en: (s.en ?? '').trim(), ar: (s.ar ?? '').trim(), note: (s.note ?? '').trim(), chunks: cleanChunks(s.en ?? '', s.chunks),
    start: parseClock(s.start) ?? undefined, end: parseClock(s.end) ?? undefined,
  })).filter(s => /[a-z]/i.test(s.en)))
  return save({ kind: 'youtube', title: raw.title?.trim() || 'YouTube', ref: videoId, segments: segs.slice(0, MAX_SENTENCES), level })
}

// ---------- Text and audio: sentences first, then the analysis in batches ----------

type RawAnalysis = { items: { i: number; ar: string; note: string; chunks: { text: string; ar: string }[] }[] }

export async function analyseSentences(model: string, sentences: string[], level: string): Promise<Pick<Segment, 'ar' | 'note' | 'chunks'>[]> {
  const schema = { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' }, ...analysisFields }, required: ['i', 'ar', 'note', 'chunks'] } } }, required: ['items'] }
  const system = `You help a Libyan Arabic speaker (English level ${level}) understand real English sentences. Answer for EVERY numbered sentence, keeping its number in "i".\n${analysisRules(level)}`
  const out: Pick<Segment, 'ar' | 'note' | 'chunks'>[] = sentences.map(() => ({ ar: '', note: '', chunks: [] }))
  for (let at = 0; at < sentences.length; at += 25) {
    const batch = sentences.slice(at, at + 25)
    const input = batch.map((s, k) => `${k + 1}. ${s}`).join('\n')
    const raw = await cached(`analyse:${level}:${hashKey(input)}`, 90, () => askJSON<RawAnalysis>(model, system, input, schema))
    for (const it of raw.items ?? []) {
      const k = it.i - 1
      if (k >= 0 && k < batch.length) out[at + k] = { ar: (it.ar ?? '').trim(), note: (it.note ?? '').trim(), chunks: cleanChunks(batch[k], it.chunks) }
    }
  }
  return out
}

export async function importText(model: string, text: string, title: string, level: string): Promise<number> {
  const sentences = splitSentences(text).slice(0, MAX_SENTENCES)
  if (!sentences.length) throw new Error('ما فيش جمل إنجليزية في النص')
  const info = await analyseSentences(model, sentences, level)
  return save({ kind: 'text', title: title || sentences[0].split(' ').slice(0, 6).join(' '), segments: sentences.map((en, i) => ({ en, ...info[i] })), level })
}

export const MAX_AUDIO_MB = 15

/** The Judge picks the transcription engine (R1.8); `level` is the one level, as a content level. */
export async function importAudio(model: string, file: File, level: string): Promise<number> {
  if (file.size > MAX_AUDIO_MB * 1024 * 1024) throw new Error(`الملف أكبر من ${MAX_AUDIO_MB} ميغا: قص منه جزء (10 دقائق كفاية)`)
  const [{ text, words }, duration] = await Promise.all([judge.hear(file), durationOf(file)])
  let timed = words.length ? wordsToSentences(words) : []
  if (!timed.length) {
    // No word times: spread the sentences over the file by their length (good enough to jump around).
    const sents = splitSentences(text)
    const total = sents.reduce((n, s) => n + s.length, 0) || 1
    let t = 0
    timed = sents.map(s => { const d = (s.length / total) * (duration || sents.length * 3); const seg = { en: s, start: t, end: t + d }; t += d; return seg })
  }
  timed = timed.slice(0, MAX_SENTENCES)
  if (!timed.length) throw new Error('ما سمعناش كلام إنجليزي في الملف')
  const info = await analyseSentences(model, timed.map(s => s.en), level)
  return save({ kind: 'audio', title: file.name.replace(/\.[a-z0-9]+$/i, ''), audio: file, segments: tidyTimes(timed.map((s, i) => ({ ...s, ...info[i] })), duration || undefined), level })
}

const decoded = new WeakMap<Blob, Promise<AudioBuffer>>()
function decode(b: Blob) {
  if (!decoded.has(b)) {
    decoded.set(b, b.arrayBuffer().then(async buf => {
      const ctx = new AudioContext()
      try { return await ctx.decodeAudioData(buf) } finally { ctx.close() }
    }))
  }
  return decoded.get(b)!
}
const durationOf = (b: Blob) => decode(b).then(a => a.duration).catch(() => 0)

/** The real audio of one sentence, cut from the imported file: a small 16 kHz WAV. */
export async function clipOf(audio: Blob, start: number, end: number): Promise<Blob> {
  const buf = await decode(audio)
  const pcm = sliceResample(buf.getChannelData(0), buf.sampleRate, start, end)
  return new Blob([encodeWav(pcm, 16000) as BlobPart], { type: 'audio/wav' })
}

// ---------- Podcast from your document ----------

type RawPodcast = { title: string; turns: { speaker: string; en: string; ar: string; note: string; chunks: { text: string; ar: string }[] }[]; questions: { q: string; qAr: string; hint: string }[] }

export const MAX_PDF_MB = 15

export async function makePodcast(model: string, doc: { text?: string; pdf?: File }, level: string, interests: string): Promise<number> {
  if (doc.pdf && doc.pdf.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`الملف أكبر من ${MAX_PDF_MB} ميغا`)
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      turns: { type: 'array', items: { type: 'object', properties: { speaker: { type: 'string', enum: ['A', 'B'] }, en: { type: 'string' }, ...analysisFields }, required: ['speaker', 'en', 'ar', 'note', 'chunks'] } },
      questions: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, qAr: { type: 'string' }, hint: { type: 'string' } }, required: ['q', 'qAr', 'hint'] } },
    },
    required: ['title', 'turns', 'questions'],
  }
  const system = `You write a short two-host podcast episode about the learner's document, for a Libyan Arabic speaker learning English (level ${level}; interests: ${interests || 'technology, work, football'}).
Host A is curious and asks what a listener would ask; host B knows the material. Natural spoken English: contractions, reactions ("Right.", "Wait, so…", "Exactly."), examples, a little humour.
14–20 turns, alternating, each 1–3 sentences and at most 45 words. Vocabulary fits the level but stays natural; use phrases worth stealing.
At least 95% of the words must be ones a ${level} learner already knows (common, everyday words); explain any harder term from the document in simple words when it first comes up.
Explain the document's key ideas accurately. Never invent facts that are not in the document.
${analysisRules(level).replace('For every sentence', 'For every turn')}
questions: exactly 3 open questions about the content that the learner answers aloud in 20–40 seconds (q in English, qAr the same question in Arabic, hint = the key points of a good answer, in English).
title: the episode title in English.`
  // Plain text goes as a string so the backup engine (Groq) can make it too; a PDF needs Gemini.
  const input: string | Part[] = doc.pdf
    ? [{ type: 'text', text: 'Make the episode from this document.' }, { type: 'document', data: await blobToBase64(doc.pdf), mime_type: 'application/pdf' }]
    : `Make the episode from this document:\n\n${(doc.text ?? '').slice(0, 30_000)}`
  let raw = await askJSON<RawPodcast>(model, system, input, schema, { timeoutMs: 120_000 })
  // Coverage (04 §4.4, R4.2): the episode aims at ≥95% known words; one rewrite when it misses, keep the better.
  const opts = await coverageOpts(level as Band)
  const lines = (r: RawPodcast) => (r.turns ?? []).map(t => t.en ?? '')
  const fit = inputFit(lines(raw), opts)
  if (fit.ratio < TARGET_COVERAGE) {
    const note = fitNote(fit, lines(raw), 'episode')
    const retry: string | Part[] = typeof input === 'string' ? `${input}\n\n${note}` : [...input, { type: 'text', text: note }]
    const again = await askJSON<RawPodcast>(model, system, retry, schema, { timeoutMs: 120_000 }).catch(() => null)
    if (again?.turns?.length && inputFit(lines(again), opts).ratio > fit.ratio) raw = again
  }
  const turns = tidyTurns(raw.turns ?? [])
  const extra = new Map((raw.turns ?? []).map(t => [(t.en ?? '').replace(/\s+/g, ' ').trim(), t]))
  const segments: Segment[] = turns.map(t => ({ ...t, note: (extra.get(t.en)?.note ?? '').trim(), chunks: cleanChunks(t.en, extra.get(t.en)?.chunks) }))
  const questions = (raw.questions ?? []).filter(q => q.q?.trim()).slice(0, 3).map(q => ({ q: q.q.trim(), qAr: (q.qAr ?? '').trim(), hint: (q.hint ?? '').trim() }))
  return save({ kind: 'podcast', title: raw.title?.trim() || 'Podcast', segments, questions, level })
}

export type AnswerCheck = { understood: boolean; feedbackAr: string; better: string }

/** Your spoken answer to a podcast question: did you get the idea, and how a native would say it. */
export function checkAnswer(model: string, src: ImmersionSource, q: { q: string; hint: string }, said: string): Promise<AnswerCheck> {
  const schema = { type: 'object', properties: { understood: { type: 'boolean' }, feedbackAr: { type: 'string' }, better: { type: 'string' } }, required: ['understood', 'feedbackAr', 'better'] }
  const system = `A learner listened to a podcast and answered a question aloud (transcript below, may contain recognition errors).
understood: did the answer get the main idea right (be fair, not strict)?
feedbackAr: 1–2 short sentences in simple Libyan-friendly Arabic: what was right, what was missing, and one language fix if there was a clear mistake.
better: how a native speaker would answer in 1–2 spoken sentences, reusing phrases from the podcast.`
  const script = src.segments.map(s => `${s.speaker ?? ''}: ${s.en}`).join('\n').slice(0, 12_000)
  return askJSON<AnswerCheck>(model, system, `Podcast:\n${script}\n\nQuestion: ${q.q}\nKey points: ${q.hint}\n\nLearner said: "${said}"`, schema)
}

// ---------- Sentence mining (FSRS, audio first) ----------

export async function isMined(en: string) {
  return (await db.mined.where('key').equals(sentenceKey(en)).count()) > 0
}

/** Save one sentence with its real audio. Returns false if it was already saved. */
export async function mineSentence(src: ImmersionSource, seg: Segment): Promise<boolean> {
  const key = sentenceKey(seg.en)
  if (await isMined(seg.en)) return false
  let audio: Blob | undefined
  if (src.kind === 'audio' && src.audio && seg.start != null && seg.end != null) audio = await clipOf(src.audio, seg.start, seg.end).catch(() => undefined)
  const now = Date.now()
  const item: MinedSentence = {
    key, en: seg.en, ar: seg.ar, note: seg.note, sourceId: src.id!, sourceKind: src.kind, title: src.title,
    ref: src.ref, start: seg.start, end: seg.end, audio,
    voice: src.kind === 'podcast' && seg.speaker ? PODCAST_VOICES[seg.speaker] : undefined,
    due: now, createdAt: now,
  }
  await db.mined.add(item)
  return true
}

export const minedDue = (limit = 20) => db.mined.where('due').belowOrEqual(Date.now()).limit(limit).toArray()
export const minedDueCount = () => db.mined.where('due').belowOrEqual(Date.now()).count()

/** Rate a saved sentence: one FSRS grade and one `reviews` row, through the database's one write path (R1.4). */
export async function rateMined(m: MinedSentence, r: 'again' | 'hard' | 'good' | 'easy') {
  if (m.id != null) await rateMinedRow(m.id, r)
}

// ---------- Listen & Read: one library, one player (R4.1, 06 §5.5, 08 «اسمع واقرأ») ----------
// Every source — a built-in story, your own story, an import (YouTube, audio, text, podcast) or the mirror — becomes
// one PlayItem, and one player walks it line by line. Pure: no React, no network.

export type ContentLevel = 'A2' | 'B1' | 'B2' | 'C1'
export type PlayKind = 'story' | 'mine' | 'mirror' | ImmersionSource['kind']
export type PlayLine = {
  en: string; ar: string; note?: string; chunks?: { text: string; ar: string }[]
  start?: number; end?: number; speaker?: 'A' | 'B'
  /** Mirror lines: the phrases said from memory (one mark per word; null = shown). */
  cover?: (CoverMarkLike | null)[]
}
type CoverMarkLike = { phrase: string; first: boolean }
export type PlayItem = {
  key: string // stable id for positions: story:<id>, src:<n>, mirror
  kind: PlayKind
  title: string; titleAr?: string; level?: string
  lines: PlayLine[]
  gloss: Record<string, string>
  storyId?: string; sourceId?: number
}

export function storyItem(s: Story, mine = false): PlayItem {
  return { key: `story:${s.id}`, kind: mine ? 'mine' : 'story', title: s.title, titleAr: s.titleAr, level: s.level, lines: s.lines.map(l => ({ en: l.en, ar: l.ar })), gloss: s.gloss, storyId: s.id }
}

export function sourceItem(src: ImmersionSource): PlayItem {
  return {
    key: `src:${src.id}`, kind: src.kind, title: src.title, level: src.level, sourceId: src.id, gloss: {},
    lines: src.segments.map(s => ({ en: s.en, ar: s.ar, note: s.note, chunks: s.chunks, start: s.start, end: s.end, speaker: s.speaker })),
  }
}

/** Yesterday's speech, upgraded (state.mirror): its [[phrases]] are said from memory. Out of the bank for good (ADR-005). */
export function mirrorItem(lines: readonly string[]): PlayItem {
  return {
    key: 'mirror', kind: 'mirror', title: 'Your words, upgraded', titleAr: 'كلامك، أحسن', gloss: {},
    lines: lines.map(l => ({ en: stripMarks(l), ar: '', cover: coverMarks(l) })).filter(l => /[a-z]/i.test(l.en)),
  }
}

/** Write mode behind the pencil: dictation from B2 (hear, write), copy-typing below. Never the default mode (08). */
export const pencilDefault = (level: ContentLevel): 'type' | 'dict' => (level === 'B2' || level === 'C1' ? 'dict' : 'type')

/** Comprehension: multiple choice only at A2; from B1 «قل السطر من معناه» (06 §5.5). */
export const checkStyle = (level: ContentLevel): 'mcq' | 'meaning' => (level === 'A2' ? 'mcq' : 'meaning')

/** Shadowing step to start on (C-5, 05 §10): all three only on a first exposure, else straight to "with text". */
export const shadowStart = (firstExposure: boolean): 0 | 1 => (firstExposure ? 0 : 1)

/** The Arabic shows only after an attempt (04 §4.3); at A2 it then stays shown, above A2 it waits for «المعنى». */
export const arShown = (level: ContentLevel, attempted: boolean, asked: boolean) => attempted && (level === 'A2' || asked)

/** Cover every word: "say it from its meaning" and shadow step 3 (no text). */
export const coverAll = (en: string): CoverMarkLike[] => en.split(/\s+/).filter(Boolean).map((_, i) => ({ phrase: en, first: i === 0 }))

/** Lines for «قل السطر من معناه»: with Arabic, 4–14 words, spread over the text (start, middle, end). */
export function meaningLines(lines: readonly PlayLine[], n = 2): number[] {
  const ok = lines.map((l, i) => [l, i] as const).filter(([l]) => l.ar && /[؀-ۿ]/.test(l.ar) && l.en.split(/\s+/).length >= 4 && l.en.split(/\s+/).length <= 14).map(([, i]) => i)
  if (ok.length <= n) return ok
  return Array.from({ length: n }, (_, k) => ok[Math.round(((k + 1) * (ok.length - 1)) / (n + 1))]).filter((v, i, a) => a.indexOf(v) === i)
}

/** A line worth banking from a story (no chunks of its own): the line itself when it is short enough to be a chunk. */
export const lineChunks = (l: PlayLine) => (l.chunks?.length ? l.chunks : l.en.length <= 80 && l.en.split(/\s+/).length >= 2 ? [{ text: l.en.replace(/[.!?]+$/, ''), ar: l.ar }] : [])
