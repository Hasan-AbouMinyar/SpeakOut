// The call's chips (06 §6.4, CONVERSATION-3): built locally from what we already know — zero AI calls.
// Topic chips: your newest fact, an interest, a due phrase («احكي عن: …»), and «موضوع جديد» to bring them back.
// Help chips: «عاودها»، «شوية بشوية»، «اشرحلي بالعربي». Tapping one sends its hidden `prompt` via LiveSession.sendText().
import type { ThreadFact } from '../session/thread'
import { cleanSlot } from './instruction'
import type { HelpChip, HelpChipId, TopicChip } from './talk.types'

/** At most this many topic chips at once (06 §6.4). */
export const TOPIC_CHIPS_MAX = 3
const LABEL_MAX = 40

export type ChipSource = {
  /** Newest first (the thread's facts). The follow-up is skipped: the opening already asks about it. */
  facts?: readonly ThreadFact[]
  followUp?: ThreadFact | null
  /** The profile's free-text interests ("football, cooking, …"). */
  interests?: string
  /** Today's due phrases (thread targets). */
  targets?: readonly string[]
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const label = (s: string) => {
  const t = cleanSlot(s, 200)
  return t.length > LABEL_MAX ? `${t.slice(0, LABEL_MAX - 1).trimEnd()}…` : t
}
const ask = (about: string) => `(The learner tapped a topic chip: "${cleanSlot(about)}". Bring it up naturally and ask them ONE easy, open question about it.)`

/** "football, cooking\nmusic" → ["football", "cooking", "music"] */
export const splitInterests = (s = '') => s.split(/[,،;\n]/).map(x => x.trim()).filter(Boolean)

/** «موضوع جديد»: brings the topic chips back after the first spoken turn. */
export const NEW_TOPIC_CHIP: TopicChip = {
  id: 'new',
  kind: 'new',
  ar: 'موضوع جديد',
  topic: '',
  prompt: '(The learner wants a new topic. Without comment, offer two light options from their life and let them pick.)',
}

/** Up to 3 topic chips: newest fact, first interest, first due phrase — no AI, no repeats. */
export function topicChips(src: ChipSource): TopicChip[] {
  const seen = new Set<string>()
  const out: TopicChip[] = []
  const add = (c: TopicChip, about: string) => {
    const k = key(about)
    if (!k || seen.has(k) || out.length >= TOPIC_CHIPS_MAX) return
    seen.add(k)
    out.push(c)
  }
  const skip = src.followUp ? key(src.followUp.text) : ''
  const fact = (src.facts ?? []).find(f => key(f.text) && key(f.text) !== skip)
  if (fact) add({ id: 'fact', kind: 'fact', ar: 'احكي عن', topic: label(fact.text), prompt: ask(fact.text) }, fact.text)
  for (const i of splitInterests(src.interests)) {
    if (out.some(c => c.kind === 'interest')) break
    add({ id: 'interest', kind: 'interest', ar: 'احكي عن', topic: label(i), prompt: ask(i) }, i)
  }
  const phrase = (src.targets ?? []).find(t => key(t))
  if (phrase) {
    add({
      id: 'phrase',
      kind: 'phrase',
      ar: 'احكي عن:',
      topic: label(phrase),
      prompt: `(The learner wants a chance to use "${cleanSlot(phrase)}". Steer to a topic where it fits naturally and use it once yourself. Never ask them to say it.)`,
    }, phrase)
  }
  return out
}

/** The one row of help chips, always the same three, in this order. */
export const HELP_CHIPS: readonly HelpChip[] = [
  { id: 'again', ar: 'عاودها', prompt: '(Say your last turn again, more slowly and in simpler words. No comment.)' },
  { id: 'slow', ar: 'شوية بشوية', prompt: '(From now on speak more slowly, with the simplest words and one idea per sentence. No comment.)' },
  { id: 'arabic', ar: 'اشرحلي بالعربي', prompt: '(Explain what you just said in at most two short sentences of simple Arabic, then carry on in English.)' },
]

export const helpChip = (id: HelpChipId): HelpChip => HELP_CHIPS.find(c => c.id === id)!

/** «شوية بشوية» also slows the instruction itself (pace: 'slow'), within the ≤1-per-30 s update rule. */
export const slowsPace = (id: HelpChipId) => id === 'slow'
