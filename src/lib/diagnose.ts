// The 5-minute CEFR diagnostic: 1 line read aloud + 3 short spoken answers.
// • pronunciation comes from the read-aloud judge (words + sounds), measured on this device;
// • fluency mixes what we MEASURE (speed, fillers, restarts, turn length) with the examiner's view;
// • vocabulary and grammar come from an AI examiner reading the verbatim transcripts with a CEFR rubric.
import { BANDS, clampScale, valueOf, type Band } from '../domain/learner/cefr'
import { fluencyOfCall, fromReadAcc } from '../domain/learner/mastery'
import { db, type DiagnosticLog } from './db'
import { askJSON } from './gemini'

export type Task = { id: 'describe' | 'rephrase' | 'pressure'; seconds: number; en: string; ar: string }
export type Answer = { task: Task; text: string; seconds: number }

const BANK: Record<Task['id'], { en: string; ar: string }[]> = {
  describe: [
    { en: 'Describe a normal day at your work or studies. What do you enjoy, and what would you change?', ar: 'وصف يوم عادي في شغلك أو قرايتك: شن يعجبك وشن تبي تغيّر؟' },
    { en: 'Tell me about a place in your city you like. Why do people go there?', ar: 'احكيلي على مكان في مدينتك يعجبك: علاش الناس يمشوله؟' },
    { en: 'Talk about a piece of technology you use every day. How did it change your life?', ar: 'احكي على تقنية تستعملها كل يوم: كيف غيّرت حياتك؟' },
  ],
  rephrase: [
    { en: 'Say this politely to a colleague: "Send me the file now. You are late."', ar: 'قولها بأدب لزميلك في الشغل.' },
    { en: 'Say this professionally to a client: "Your idea is bad. It will not work."', ar: 'قولها بطريقة مهنية لعميل.' },
    { en: 'Say this diplomatically to your manager: "I don\'t want to work this weekend."', ar: 'قولها بدبلوماسية لمديرك.' },
  ],
  pressure: [
    { en: 'Your manager: "The client says the app is broken. What happened, and what will you do now?"', ar: 'مديرك يسألك فجأة — جاوب بسرعة.' },
    { en: 'An interviewer: "Why should we hire you and not the other candidate?"', ar: 'سؤال مقابلة شغل — جاوب بسرعة.' },
    { en: 'A friend: "Should I quit my job to start my own business? Be honest."', ar: 'صاحبك يبي رأيك الصريح — جاوب بسرعة.' },
  ],
}
const SECONDS: Record<Task['id'], number> = { describe: 45, rephrase: 25, pressure: 20 }

export const READ_LINES = [
  'The photographer thought the weather would be perfect, but the light changed very quickly.',
  'Before the meeting, we prepared three clear options for the development team.',
  'I usually walk to the park with my brother when the evening is cool.',
]

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
export function makeTest() {
  return {
    read: pick(READ_LINES),
    tasks: (['describe', 'rephrase', 'pressure'] as const).map(id => ({ id, seconds: SECONDS[id], ...pick(BANK[id]) })),
  }
}

type Rated = { band: Band; within: 'low' | 'mid' | 'high'; why_ar: string; said?: string; better?: string }
type Examiner = { fluency: Rated; lexis: Rated; grammar: Rated; summaryAr: string; focusAr: string }

const rated = (withExample: boolean) => ({
  type: 'object',
  properties: {
    band: { type: 'string', enum: [...BANDS] }, within: { type: 'string', enum: ['low', 'mid', 'high'] }, why_ar: { type: 'string' },
    ...(withExample ? { said: { type: 'string' }, better: { type: 'string' } } : {}),
  },
  required: ['band', 'within', 'why_ar'],
})
const SCHEMA = {
  type: 'object',
  properties: { fluency: rated(false), lexis: rated(true), grammar: rated(true), summaryAr: { type: 'string' }, focusAr: { type: 'string' } },
  required: ['fluency', 'lexis', 'grammar', 'summaryAr', 'focusAr'],
}

const SYSTEM = `You are a certified CEFR speaking examiner. The candidate's first language is Libyan Arabic.
You get VERBATIM transcripts (fillers and restarts kept) of three short spoken answers, plus measured delivery numbers.
Rate ONLY what is in the transcripts, using the CEFR spoken qualitative aspects:
- fluency (and coherence): flow, hesitation, linking ideas, length of turns. Use the measured numbers.
- lexis (range): precision, idioms, collocations, register (the rephrase task tests politeness/register).
- grammar (accuracy + range): errors, complex structures, control.
Band anchors: A2 short simple phrases, frequent errors; B1 connected simple speech, noticeable pauses and errors;
B2 clear, detailed, few errors that don't block meaning, some complex sentences; C1 fluent, flexible, precise, rare errors;
C2 effortless, idiomatic, nuanced. Very short or empty answers cannot score above A2 for that aspect.
"within": low/mid/high position inside the band. "why_ar": one short sentence in simple Libyan-friendly Arabic, with a concrete detail.
For lexis and grammar, "said"/"better": one real phrase from the transcript and its natural correction (empty if none).
All Arabic text speaks TO the learner ("you" — أنت / قلت / حاولت), warm and direct, never "the candidate".
summaryAr: 2 short Arabic sentences (strength first). focusAr: the ONE thing to work on next, in Arabic, concrete.`

const shift = { low: -0.3, mid: 0, high: 0.3 } as const
const scale = (r: Rated) => clampScale(valueOf(r.band) + shift[r.within])

/** Rate everything and save it. `readAcc` = share of words read right (with sounds when the model is on). */
export async function rateDiagnostic(model: string, read: { text: string; acc: number } | null, answers: Answer[]): Promise<DiagnosticLog> {
  const turns = answers.map(a => ({ who: 'you' as const, text: a.text, start: 0, end: a.seconds * 1000 }))
  const measured = fluencyOfCall(turns)
  const words = answers.map(a => a.text.split(/\s+/).filter(Boolean).length)
  const input = answers.map((a, i) =>
    `TASK ${i + 1} (${a.task.id}) — prompt: ${a.task.en}\nspoke ${a.seconds.toFixed(0)} s, ${words[i]} words (${a.seconds > 3 ? Math.round(words[i] / (a.seconds / 60)) : 0} wpm)\nTRANSCRIPT: ${a.text || '(silence)'}`,
  ).join('\n\n')
  const ex = await askJSON<Examiner>(model, SYSTEM, input, SCHEMA)
  const fl = scale(ex.fluency)
  const log: DiagnosticLog = {
    at: Date.now(),
    skills: {
      pron: read ? fromReadAcc(read.acc) : undefined,
      fluency: measured === null ? fl : clampScale(0.6 * measured + 0.4 * fl),
      lexis: scale(ex.lexis),
      grammar: scale(ex.grammar),
    },
    notes: [
      { skill: 'fluency', why_ar: ex.fluency.why_ar },
      { skill: 'lexis', why_ar: ex.lexis.why_ar, said: ex.lexis.said || undefined, better: ex.lexis.better || undefined },
      { skill: 'grammar', why_ar: ex.grammar.why_ar, said: ex.grammar.said || undefined, better: ex.grammar.better || undefined },
    ],
    summaryAr: ex.summaryAr, focusAr: ex.focusAr,
    answers: answers.map(a => ({ task: a.task.id, prompt: a.task.en, text: a.text, seconds: a.seconds })),
  }
  log.id = await db.diagnostics.add(log)
  return log
}
