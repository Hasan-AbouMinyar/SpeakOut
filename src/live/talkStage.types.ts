// Props for the presentational "Talk with Ava" stage (08 §4, Talk with Mimo pattern). No engine code here:
// lane 3B maps the live engine's state onto these props.
import type { Mood } from '../domain/companion/mood'
import type { IlloKind } from '../Illo'
import type { Pastel } from '../art'
import type { MouthFrame } from '../lib/visemes'
import type { MimoColor } from '../companion/MimoBall'
import type { ReactNode } from 'react'

/** One caption bubble. `partial` = still being transcribed (drawn faded, no tail). */
export type TalkCaption = {
  id: string
  who: 'you' | 'noor'
  /** English line (always LTR). */
  en: string
  /** Optional Arabic gloss under Ava's line (by level). */
  ar?: string
  /** The Arabic is being fetched (after a tap on Ava's line). */
  arBusy?: boolean
  partial?: boolean
  /** Scene calls: which cast member said this Ava-side line (a `TalkCastMember.id`); the bubble takes their colour. */
  speaker?: string
}

/** A scene character on the call stage: a coloured MimoBall (Ava herself is always blue, 08 §2.9). */
export type TalkCastMember = {
  id: string
  /** Arabic role name under the ball, e.g. «مديرة التوظيف». */
  nameAr: string
  color: Exclude<MimoColor, 'blue'>
}

export type TalkStatus = 'connecting' | 'live' | 'reconnecting' | 'ended' | 'error'

/** tap = tap to talk / tap to send, hold = push-to-talk, handsfree = open mic with VAD. */
export type TalkMicMode = 'tap' | 'hold' | 'handsfree'

/** A phrase offered by «ما لقيتش الكلمة؟». */
export type TalkHint = { en: string; ar?: string }

export type TalkQuick = 'repeat' | 'slower' | 'arabic'

export type TalkStageProps = {
  status: TalkStatus
  /** Ava's face (callMood). */
  mood: Mood
  /** 0–1, Ava's voice, read every frame (mouth + rings). */
  noorLevel?: () => number
  /** Her lip shape from the voice she plays, read every frame (src/lib/visemes.ts). */
  avaMouth?: () => MouthFrame
  /** 0–1, the learner's mic, read every frame (ring around the mic). */
  micLevel?: () => number
  micMode: TalkMicMode
  /** Mic is capturing right now. */
  micActive: boolean
  /** Ava is talking (mic button shows "wait / interrupt"). */
  noorSpeaking?: boolean
  onMicToggle?: () => void
  onMicDown?: () => void
  onMicUp?: () => void
  onMicModeChange?: (m: TalkMicMode) => void
  captions: TalkCaption[]
  /** Show the English/Arabic caption text (off = bubbles hidden, just the stage). Default true. */
  showCaptions?: boolean
  /** Current hint phrase; undefined = strip collapsed. */
  hint?: TalkHint | null
  hintLoading?: boolean
  onHintRequest?: () => void
  onHintClose?: () => void
  /** Seconds since the call started. */
  elapsedSec: number
  /** Soft cap; when set, the pill counts down instead. */
  capSec?: number
  /** e.g. «اللي تبيه» or the chosen scenario name. */
  topicLabel?: string
  topicIllo?: IlloKind
  /** Suggested topic chips (only until the first turn). */
  topicChips?: { id: string; ar: string; illo: IlloKind }[]
  onTopicChip?: (id: string) => void
  onQuick?: (q: TalkQuick) => void
  /** Level-B "light call" badge, no error text. */
  lite?: boolean
  onEnd: () => void
  onRetry?: () => void
  onMore?: () => void
  /** Scene calls: the characters on stage (first = the main one, who gets the voice rings). Ava shrinks to a coach. */
  cast?: TalkCastMember[]
  /** Tap one of Ava's (or a character's) lines → its Arabic. Left out: the lines are not tappable. */
  onCaptionTap?: (c: TalkCaption) => void
  /**
   * Replaces the mic row (no mic: the typed-turn form). The hint strip and «سكّر المكالمة» stay; the stage owns the
   * layout, so nothing overlays the captions.
   */
  typingSlot?: ReactNode
}

export type TalkTopic = { id: string; ar: string; en?: string; illo: IlloKind; tone: Pastel }
export type TalkScenario = { id: string; ar: string; en: string; illo: IlloKind; tone: Pastel; minutes?: number }

export type TalkMenuProps = {
  /** Open conversation, no topic. The main action. */
  onStartOpen: () => void
  topics?: TalkTopic[]
  onTopic?: (t: TalkTopic) => void
  scenarios?: TalkScenario[]
  onScenario?: (s: TalkScenario) => void
  onBack?: () => void
  /** Greeting line under the title; defaults to «عن شنو تبي تحكي اليوم؟». */
  greeting?: string
  /** Disabled with a reason (e.g. offline). */
  disabledReason?: string
}
