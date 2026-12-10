// Personal stories: written by the AI for YOU, around your weak words, weak reading rules, interests and level.
// They are saved on this device and play exactly like the built-in stories.
import { PHONICS, ruleById } from '../content/phonics'
import type { CEFR, Question, Story } from '../content/types'
import { themeOf } from '../domain/session/thread'
import { db, pickTargets } from './db'
import { peekFacts } from './facts'
import { askJSON } from './gemini'
import type { Profile } from './learner'
import { toWords } from './text'
import { inputFit, knownSet, MAX_NEW_PER_TEXT, type CoverageOpts, type InputFit } from '../domain/reading/coverage'
import type { Band } from '../domain/learner/cefr'
import { loadFreq } from './freq'

type Raw = {
  title: string; titleAr: string; topic: string
  lines: { en: string; ar: string }[]
  gloss: { w: string; ar: string }[]
  questions: { kind: 'choice' | 'meaning' | 'say'; q?: string; qAr?: string; word?: string; text?: string; focus?: string; options?: string[]; answer?: number; whyAr?: string; tipAr?: string }[]
}

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' }, titleAr: { type: 'string' }, topic: { type: 'string' },
    lines: { type: 'array', items: { type: 'object', properties: { en: { type: 'string' }, ar: { type: 'string' } }, required: ['en', 'ar'] } },
    gloss: { type: 'array', items: { type: 'object', properties: { w: { type: 'string' }, ar: { type: 'string' } }, required: ['w', 'ar'] } },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['choice', 'meaning', 'say'] },
          q: { type: 'string' }, qAr: { type: 'string' }, word: { type: 'string' }, text: { type: 'string' }, focus: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, whyAr: { type: 'string' }, tipAr: { type: 'string' },
        },
        required: ['kind'],
      },
    },
  },
  required: ['title', 'titleAr', 'topic', 'lines', 'gloss', 'questions'],
}

const SYSTEM = `You write short graded reading stories for a Libyan Arabic speaker learning English.
The learner hears every line and says it aloud, line by line, so every line matters.
Rules:
- Exactly 8 lines. Each line is ONE natural sentence of 6–16 words, plain ASCII punctuation only (' " , . ? !).
- A real mini-story with a small surprise or twist at the end; concrete, modern, about the learner's interests.
- If target phrases are given, use each one once, exactly as written, in a natural place (they are the learner's phrases to practise).
- If facts about the learner are given, the story may touch them lightly (never invent private details beyond them).
- Use EVERY target word at least once (exact spelling, inflected forms allowed only if listed), spread across lines; use several words that follow the target reading rules.
- Vocabulary and grammar must match the CEFR level given. No names that are hard to pronounce.
- About 95% of the words must be ones a learner at this level already knows: at most ${MAX_NEW_PER_TEXT} new words in the whole story and at most ONE new word per line (the target words and phrases do not count as new).
- "ar": natural Modern Standard Arabic translation of the line.
- "gloss": the Arabic meaning of EVERY distinct word in the story except a, an, the, and pronouns; key "w" is the word lowercase exactly as written in the text.
- "questions": 5 items: 2 "choice" (comprehension; English q, 3–4 English options, "answer" index, Arabic "whyAr"), 2 "meaning" ("word" from the story, 3–4 Arabic options, "answer", "whyAr"), 1 "say" ("text" = one story line containing a target word, "focus" = that word, "tipAr" = short Arabic pronunciation tip).
- titleAr: Arabic title. topic: 1–3 English words.`

/** Ask the AI for a story aimed at this learner's weak points, their due phrases (the bank) and what they told Nour. */
export async function makePersonalStory(p: Profile, interests: string, model: string): Promise<Story> {
  const targets = p.weakWords.slice(0, 8)
  const rules = p.weakRules.map(r => ruleById(r.id)).filter(Boolean)
  const level: CEFR = p.level // = overall(mastery), clamped to the shelves (ADR-006)
  const [phrases, facts] = await Promise.all([pickTargets(p.band, themeOf(null, interests)), peekFacts()])
  const input = [
    `CEFR level: ${level}`,
    `Interests: ${interests || 'everyday life, technology, football'}`,
    phrases.length ? `Target phrases: ${phrases.map(x => x.text).join(' | ')}` : '',
    facts.length ? `About the learner: ${facts.slice(0, 4).map(f => f.text).join('; ')}` : '',
    `Target words (the learner keeps getting these wrong): ${targets.join(', ') || 'none yet'}`,
    rules.length ? `Target reading rules: ${rules.map(r => `${r!.title} (e.g. ${r!.examples.slice(0, 3).join(', ')})`).join('; ')}` : '',
    p.soundIssues.length ? `Sounds the learner confuses: ${p.soundIssues.map(s => s.key.replace('>', ' said as ')).join('; ')} — use words with these sounds.` : '',
  ].filter(Boolean).join('\n')

  // Coverage (04 §4.4, R4.2): ≥95% known, ≤8 new words, ≤1 per line. One rewrite when the draft misses; keep the better.
  const opts = await coverageOpts(p.band, [...targets, ...phrases.flatMap(x => x.text.split(/\s+/))])
  let story = clean(await askJSON<Raw>(model, SYSTEM, input, SCHEMA), level, rules.map(r => r!.id))
  const fit = inputFit(story.lines.map(l => l.en), opts)
  if (!fit.ok) {
    const again = await askJSON<Raw>(model, SYSTEM, `${input}\n\n${fitNote(fit, story.lines.map(l => l.en))}`, SCHEMA)
      .then(r => clean(r, level, rules.map(x => x!.id))).catch(() => null)
    if (again && fitBetter(inputFit(again.lines.map(l => l.en), opts), fit)) story = { ...again, id: story.id }
  }
  await db.stories.put({ ...story, createdAt: Date.now(), targets })
  return story
}

/** Never trust the model blindly: trim, drop broken lines/questions, fill what's missing. */
function clean(r: Raw, level: CEFR, ruleIds: string[]): Story {
  const ascii = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, ', ').replace(/\s+/g, ' ').trim()
  const lines = (r.lines ?? []).map(l => ({ en: ascii(l.en ?? ''), ar: (l.ar ?? '').trim() }))
    .filter(l => { const n = l.en.split(' ').length; return n >= 3 && n <= 22 && /^[\x20-\x7e]+$/.test(l.en) })
  if (lines.length < 4) throw new Error('story too short')
  const gloss: Record<string, string> = {}
  for (const g of r.gloss ?? []) { const w = toWords(g.w ?? '')[0]; if (w && g.ar) gloss[w] = g.ar.trim() }
  const ok = (o?: string[], a?: number) => Array.isArray(o) && o.length >= 2 && typeof a === 'number' && a >= 0 && a < o.length
  const questions: Question[] = []
  for (const q of r.questions ?? []) {
    if (q.kind === 'choice' && q.q && ok(q.options, q.answer)) questions.push({ kind: 'choice', q: q.q, qAr: q.qAr, options: q.options!, answer: q.answer!, whyAr: q.whyAr ?? '' })
    else if (q.kind === 'meaning' && q.word && ok(q.options, q.answer)) questions.push({ kind: 'meaning', word: q.word, options: q.options!, answer: q.answer!, whyAr: q.whyAr ?? '' })
    else if (q.kind === 'say' && q.text && q.focus) questions.push({ kind: 'say', text: ascii(q.text), focus: q.focus, tipAr: q.tipAr ?? '' })
  }
  const detected = new Set(lines.flatMap(l => toWords(l.en)).flatMap(w => PHONICS.filter(p => p.test.test(w)).map(p => p.id)))
  return {
    id: `my-${Date.now().toString(36)}`,
    title: ascii(r.title || 'My Story'), titleAr: r.titleAr || 'قصتك', level, topic: r.topic || 'you',
    minutes: Math.max(5, Math.round(lines.length * 1.2)),
    lines, gloss, questions,
    rules: [...new Set([...ruleIds.filter(id => detected.has(id)), ...detected])].slice(0, 3),
  }
}

export const personalStories = () => db.stories.orderBy('createdAt').reverse().toArray()

/**
 * What the learner already knows, for coverage (04 §4.4): their remembered words (strength ≥ 2), any extra words
 * (targets, phrases: practised on purpose, so never "new"), the frequency list and the one level.
 */
export async function coverageOpts(band: Band | null, extra: readonly string[] = []): Promise<CoverageOpts> {
  const [freq, words] = await Promise.all([loadFreq().catch(() => null), db.words.where('strength').aboveOrEqual(2).primaryKeys().catch(() => [] as string[])])
  return { freq, level: band, known: knownSet([...(words as string[]), ...extra.flatMap(w => toWords(w))], freq) }
}

/** The rewrite request when a draft is too hard: which words to swap and which lines carry more than one new word. */
export function fitNote(fit: InputFit, lines: readonly string[], what = 'story'): string {
  const bad = fit.badLines.map(i => `"${lines[i]}"`).join(' ')
  return [
    `Your previous draft was too hard (${Math.round(fit.ratio * 100)}% known words; it must be at least 95%).`,
    fit.newWords.length > MAX_NEW_PER_TEXT ? `It had ${fit.newWords.length} new words; keep at most ${MAX_NEW_PER_TEXT}.` : '',
    fit.newWords.length ? `Replace most of these with simpler, more common words: ${fit.newWords.slice(0, 20).join(', ')}.` : '',
    bad ? `These lines had more than one new word: ${bad}` : '',
    `Write the whole ${what} again.`,
  ].filter(Boolean).join('\n')
}

/** Is fit `a` better than `b`? Fitting beats not fitting; then higher coverage, then fewer new words. */
export const fitBetter = (a: InputFit, b: InputFit) =>
  a.ok !== b.ok ? a.ok : a.ratio !== b.ratio ? a.ratio > b.ratio : a.newWords.length < b.newWords.length
