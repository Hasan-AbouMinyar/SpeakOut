// Contracts of «احكي مع نور» (06 §6, lane 2E): what the call screen (3B), the session runner (3A) and the review
// hand to the conversation core. Types only — the core's pure logic lives next to this file.
import type { Band } from '../learner/cefr'
import type { ThreadFact } from '../session/thread'
import type { Pressure, Scenario } from '../roleplay/scenarios'

/** The call's mode, as saved in db.calls: open conversation, a roleplay scene, or talk about a text you just met («عن هذا»). */
export type TalkMode = 'open' | 'scene' | 'qa'

/** Level A = Gemini Live (full duplex); level B = «مكالمة خفيفة», turn by turn (chain-talk). */
export type EngineId = 'live' | 'chain'

/** How the learner's turns arrive: the mic, or typed when there is no mic. */
export type InputMode = 'voice' | 'typing'

/** What the call is about. `open` = the learner leads; scenes keep their role, goal and pressure. */
export type TalkTopic =
  | { kind: 'open' }
  | { kind: 'learner'; topic: string }
  | { kind: 'source'; text: string; title?: string }
  | { kind: 'scene'; scene: Scenario; pressure: Pressure }

export type Pace = 'natural' | 'slow'

/** Every slot of Nour's instruction (06 §6.3). Empty slots are left out of the text. */
export type TalkSlots = {
  /** The learner's first name, when known. */
  name?: string
  /** overall(mastery): the one level. Null = not measured yet. */
  band: Band | null
  /** Recent words the learner already uses (≤20 are kept). */
  knownWords?: readonly string[]
  interests?: string
  topic: TalkTopic
  /** `slow`: the «شوية بشوية» chip or the «هادئ» switch. */
  pace?: Pace
  /** What Nour remembers (≤8, newest first) and the one event to ask about. */
  facts?: readonly ThreadFact[]
  followUp?: ThreadFact | null
  /** Today's 2–3 due phrases: offered, never demanded. */
  targets?: readonly string[]
  /** topErrors(): recast chances only (≤3 in the open modes). */
  mistakes?: readonly { said: string; better: string }[]
  /** Words they struggle to pronounce (scenes only, as before). */
  weakWords?: readonly string[]
}

/** A local chip (no AI): tapping it sends `prompt` through LiveSession.sendText(). */
export type TopicChip = {
  id: string
  kind: 'fact' | 'interest' | 'phrase' | 'new'
  /** Arabic label prefix, e.g. «احكي عن». */
  ar: string
  /** The English topic shown after the label (LTR); empty for «موضوع جديد». */
  topic: string
  /** Hidden text for the agent. */
  prompt: string
}

export type HelpChipId = 'again' | 'slow' | 'arabic'
export type HelpChip = { id: HelpChipId; ar: string; prompt: string }
