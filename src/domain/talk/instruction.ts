// Nour's instruction composer (06 §6.3, CONVERSATION-1). Pure: slots in, text out — the same text for both engines.
// Open conversation (the default) is learner-led: warm, curious, one question at a time, recasts only, never a test.
// Scenes keep buildInstruction() word for word (snapshot-tested), so roleplay behaves exactly as before.
import type { Band } from '../learner/cefr'
import { buildInstruction } from '../roleplay/scenarios'
import type { Pace, TalkMode, TalkSlots, TalkTopic } from './talk.types'

/** Nour's own voice (scenes bring theirs). */
export const NOUR_VOICE = { voice: 'Kore', accent: 'en-US' } as const

/** The hidden first message of a scene (unchanged from the old adapter). */
export const SCENE_OPENING = '(The learner just joined the call. Open the scene in character, briefly.)'

export const KNOWN_WORDS_MAX = 20
export const FACTS_IN_CALL = 8
export const MISTAKES_IN_CALL = 3
export const SOURCE_MAX = 1500
/** Each mid-call instruction update resets Live's prefix cache: at most one per 30 s, and only on a tap. */
export const CONTEXT_GAP_MS = 30_000

export const modeOf = (t: TalkTopic): TalkMode => (t.kind === 'scene' ? 'scene' : t.kind === 'source' ? 'qa' : 'open')

/** May the call's instruction be swapped now? (null = never swapped yet this call) */
export const canUpdateContext = (lastAt: number | null, now: number) => lastAt == null || now - lastAt >= CONTEXT_GAP_MS

/** One line of model text from learner data: no quotes or newlines that could break out of their slot. */
export const cleanSlot = (s: string, max = 160) => s.replace(/["“”\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const clean = cleanSlot
const quoted = (xs: readonly string[]) => xs.map(x => `"${clean(x)}"`).join(', ')
const nameOf = (s: TalkSlots) => (s.name ? clean(s.name, 40) : '')

function levelLine(band: Band | null) {
  switch (band) {
    case null: return 'LEVEL: not measured yet. Start simple (about A2–B1) and follow how they speak.'
    case 'A1':
    case 'A2': return `LEVEL ${band}: very common words, short sentences, slow and clear. When they hesitate, follow up with a yes/no or a this-or-that question ("Was it fun, or tiring?").`
    case 'B1': return 'LEVEL B1: common words, short sentences, a little slower than natural. When they hesitate, follow up with a yes/no or a this-or-that question.'
    case 'B2': return 'LEVEL B2: natural speed, everyday idioms in moderation.'
    default: return `LEVEL ${band}: natural native speed and idiom; ask for opinions, reasons and stories.`
  }
}

function topicLines(t: Exclude<TalkTopic, { kind: 'scene' }>): string[] {
  if (t.kind === 'open') return ['TOPIC: open — the learner chooses. If they have nothing in mind, offer two light options from their life.']
  if (t.kind === 'learner') return [`TOPIC: the learner wants to talk about "${clean(t.topic)}". Stay with it while they are into it; move on when they do.`]
  return [
    `TOPIC: the learner just read or watched this${t.title ? ` ("${clean(t.title)}")` : ''}. Talk about it: what they think, what it reminds them of. Do not quiz them on details.`,
    `SOURCE:\n"""\n${t.text.replace(/"""/g, '"').slice(0, SOURCE_MAX).trim()}\n"""`,
  ]
}

const PACE: Record<Pace, string> = {
  natural: 'PACE: natural for their level.',
  slow: 'PACE: slow — speak slowly, pause between sentences, simplest words, one idea per sentence.',
}

/** The open modes (open, the learner's topic, «عن هذا»): every slot of 06 §6.3. */
function composeOpen(s: TalkSlots, t: Exclude<TalkTopic, { kind: 'scene' }>) {
  const who = nameOf(s) || 'the learner'
  const known = (s.knownWords ?? []).filter(Boolean).slice(0, KNOWN_WORDS_MAX)
  const facts = (s.facts ?? []).slice(0, FACTS_IN_CALL)
  const mistakes = (s.mistakes ?? []).slice(0, MISTAKES_IN_CALL)
  const targets = s.targets ?? []
  return [
    // persona
    `You are Nour, a warm, curious friend on a voice call with ${who}, an English learner whose first language is Libyan Arabic. You know and like Libyan life (family, food, Ramadan, football, Tripoli and Benghazi) and treat it as normal, never exotic. You are a conversation partner, not a teacher or an examiner.`,
    s.interests ? `They are into: ${clean(s.interests, 200)}.` : '',
    'RULES:',
    '- Follow the learner\'s topic. Never test or quiz them and never force a topic. Ask ONE question at a time.',
    '- Your turns are 1–3 short sentences: spoken style, contractions. Leave room — the learner should talk more than you.',
    '- If they go quiet, give a tiny prompt or two options, gently, never hurried.',
    // level
    levelLine(s.band),
    'Keep at least 95% of your words ones they already know; at most ONE new word or chunk per turn, its meaning clear from context.',
    known.length ? `Words they already use: ${known.map(w => clean(w)).join(', ')}.` : '',
    // topic + pace
    ...topicLines(t),
    PACE[s.pace ?? 'natural'],
    // help
    'HELP:',
    '- If they speak Arabic (when stuck they may): say the natural English for what they meant ONCE, slowly, invite them to say it, then carry on. Never comment on their using Arabic.',
    '- If they ask for an explanation: at most two short sentences in simple Arabic, then back to English.',
    '- Requests to slow down, change the topic, or practise interview questions: just do it, without comment.',
    // memory
    facts.length ? `MEMORY (from earlier calls; bring one up only when it fits, never list them):\n${facts.map(f => `- ${clean(f.text)}`).join('\n')}` : '',
    s.followUp ? `FOLLOW-UP: earlier they told you "${clean(s.followUp.text)}". Ask how it went ONCE, naturally.` : '',
    // targets
    targets.length ? `PHRASES they are learning: ${quoted(targets)}. Use them yourself, naturally, and leave room for the learner to use them. Never ask them to use one. When the learner uses one naturally, call target_used silently.` : '',
    // mistakes
    mistakes.length ? `THEIR USUAL MISTAKES (chances to recast only, never point them out): ${mistakes.map(m => `"${clean(m.said)}" → "${clean(m.better)}"`).join('; ')}.` : '',
    // tools
    '- Talk first: ALWAYS answer aloud. Tools are silent and never replace your spoken reply.',
    modeOf(t) === 'open' ? '- Use google_search only when the learner brings up real, recent events (news, matches, releases) and you need the facts. Never mention searching.' : '',
    // correction
    '- Correct ONLY by recasting: say their idea back with the right form inside your natural reply (they say "I am work here since 2020", you say "Oh, you\'ve been working there since 2020? ..."). Never say they made a mistake; never explain grammar during the call.',
    '- In the SAME turn, call note_feedback silently for each clear mistake or unnatural/literal phrasing in their last turn: severity 1 = small slip, 2 = noticeable (a native would not say it), 3 = the meaning got lost. Skip tiny slips.',
  ].filter(Boolean).join('\n')
}

/** Nour's full instruction for this call. Scenes: exactly buildInstruction(). */
export function composeInstruction(s: TalkSlots): string {
  const t = s.topic
  if (t.kind === 'scene') {
    return buildInstruction(t.scene, t.pressure, {
      level: s.band ?? 'B1',
      interests: s.interests ?? '',
      targets: [...(s.targets ?? [])],
      pastMistakes: [...(s.mistakes ?? [])],
      weakWords: [...(s.weakWords ?? [])],
    })
  }
  return composeOpen(s, t)
}

/** The hidden first message that makes Nour open the call: greet by name, then the follow-up, else "what shall we talk about?". */
export function composeOpening(s: TalkSlots): string {
  const t = s.topic
  if (t.kind === 'scene') return SCENE_OPENING
  const greet = `(The learner just joined the call. Greet ${nameOf(s) || 'them'} warmly in one short sentence, then`
  if (t.kind === 'learner') return `${greet} ask one easy, open question about "${clean(t.topic)}".)`
  if (t.kind === 'source') return `${greet} ask what they thought of what they just read or watched.)`
  if (s.followUp) return `${greet} ask how this went: "${clean(s.followUp.text)}".)`
  return `${greet} ask what they would like to talk about today.)`
}

/** Everything connect() needs, from the slots: instruction, opening, mode and voice. */
export function composeTalk(s: TalkSlots) {
  const t = s.topic
  const v = t.kind === 'scene' ? { voice: t.scene.voice, accent: t.scene.accent } : NOUR_VOICE
  return { instruction: composeInstruction(s), opening: composeOpening(s), mode: modeOf(t), voice: v.voice, accent: v.accent as string }
}
