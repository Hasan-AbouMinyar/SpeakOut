// Word rescue: you stopped mid-sentence → three ways to continue, shown silently (never spoken).
// Instant and free first: Datamuse word statistics (what usually follows your last word).
// Then, usually within ~1–2 s, a light AI model that reads the conversation and finishes the thought.
import { quickJSON } from './gemini'
export { nextWords } from './datamuse'

export type Rescue = { options: string[]; source: 'stats' | 'ai' }

const SCHEMA = { type: 'object', properties: { options: { type: 'array', items: { type: 'string' } } }, required: ['options'] }
const SYSTEM = `A learner of English stopped in the middle of a sentence during a spoken conversation.
Give exactly 3 different natural ways to CONTINUE their sentence from where it stopped: 2–6 words each, spoken English,
at a level slightly above theirs, that fit the conversation. Return only the continuation (not the words already said).`

/** AI continuations of your unfinished sentence (throws when no light model answers in time). */
export async function finishThought(partial: string, agentLast: string): Promise<string[]> {
  const r = await quickJSON<{ options: string[] }>(SYSTEM, `The other person said: "${agentLast.slice(-300)}"\nLearner so far: "${partial.slice(-300)}"`, SCHEMA, 3500)
  return (r.options ?? []).map(o => o.trim().replace(/^\.\.\.\s*/, '')).filter(o => o && o.split(' ').length <= 8).slice(0, 3)
}

const KEEP_SYSTEM = `A learner of English is answering in a spoken conversation and went silent, searching for words.
Give exactly 3 short natural phrases (3–7 words) they can say RIGHT NOW to keep talking and move their answer forward,
fitted to the question they were asked (e.g. "The main reason is…", "What I mean is…", "For example, last week…").
End each with "…" where they would continue.`

/** Phrases to keep talking when we don't know your words yet (no browser recognizer). */
export async function keepTalking(agentLast: string): Promise<string[]> {
  const r = await quickJSON<{ options: string[] }>(KEEP_SYSTEM, `They were asked: "${agentLast.slice(-300)}"`, SCHEMA, 3500)
  return (r.options ?? []).map(o => o.trim()).filter(o => o && o.split(' ').length <= 9).slice(0, 3)
}

/** Offline / busy fallback: classic phrases that buy time and push the answer on. */
export const KEEP_GOING = ['The main reason is…', 'What I mean is…', 'For example…', 'Let me put it another way…']
