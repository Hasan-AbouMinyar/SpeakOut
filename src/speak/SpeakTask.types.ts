// Contract of the one "speak on a prompt" engine (06 §4 cluster 2, STRUCTURE-3):
// prompt → optional timer → record → Judge → (optional) evaluate. Voice and typing are two input modes of the same task.
// Presets: the level test, VoiceQuestions ("about this"), the A2 say-it question, the run's waves → Retell (R3.8),
// and the typing mode of the prep panel (R3.x).
import type { ReactNode } from 'react'
import type { JudgeEngine, Word } from '../ports/judge'
import type { Tier, WordSound } from '../lib/phonemes'

export type SpeakMode = 'voice' | 'text'

/** What the learner's answer turned out to be. */
export type SpeakAnswer = {
  /** Verbatim transcript (voice) or the typed text. */
  text: string
  /** Word times when the judge gives them; empty for typing. */
  words: Word[]
  /** Who produced `text`: a judge engine, or the learner's own keyboard. */
  engine: JudgeEngine | 'typed'
}

/** One recorded (or typed) answer, handed back the moment the learner stops: nobody waits for the judge to move on. */
export type SpeakTake = {
  mode: SpeakMode
  /** The recording; null when typed. */
  blob: Blob | null
  /** Seconds of speaking (0 when typed). */
  seconds: number
  /** What the browser's live ears caught (only when the task listened live); a fallback, never the verdict. */
  live: string
  /** The live ears' pause-split pieces (fluency fallback when the judge gives no word times). */
  segments: string[]
  /**
   * The judge's transcript. Started the moment the take exists; a failed call is NOT cached, so calling again retries.
   * Rejects when every engine is busy — callers decide (retry later, or fall back to `live`).
   */
  answer(): Promise<SpeakAnswer>
  /**
   * Per-word sound report of this answer (on-device GOP over the transcript, 07 MODELS-4), already written to db.sounds.
   * Resolves null when the sound model is off, the judge failed, or the answer was typed. Never rejects.
   */
  sounds(): Promise<WordSound[] | null>
}

/** An optional judgement of the answer's content, shown under the prompt (e.g. "did you get the idea?"). */
export type SpeakVerdict = {
  tier: Tier
  /** One short Arabic line: what went right, what to fix. */
  noteAr?: string
  /** A natural way to say it (English, with a listen button). */
  better?: string
  /** Voice that reads `better` (e.g. the podcast's other speaker). */
  voice?: string
}

export type SpeakPrompt = {
  /** The English prompt (shown LTR). */
  en?: string
  /** The Arabic instruction above it. */
  ar?: string
  /** Show a "listen" button that reads `en` aloud. */
  listen?: boolean
  /** Voice for the listen button (e.g. a podcast speaker). */
  voice?: string
}

export type SpeakTaskProps = {
  prompt: SpeakPrompt
  /** Optional answer timer: the mic closes by itself at 0. Absent = open-ended. */
  seconds?: number
  /** "خلصت" stays off until this many seconds were spoken (a fair try). */
  minSeconds?: number
  /** Quiet thinking time before the mic opens, with "جاهز" to cut it short (Retell, the prep panel). */
  planSeconds?: number
  /** A 3-2-1 count, then the mic opens by itself (the run's waves). */
  countdown?: boolean
  /** Open the mic at once (no tap). Ignored when `planSeconds` or `countdown` is set: they open it. */
  autoStart?: boolean
  /** 'voice' (default), 'text', or 'both' (a switch to type instead of speaking). */
  input?: 'voice' | 'text' | 'both'
  /** Today's target chunks: they fix the judge's SPELLING of them only (ADR-011); scores never come from them. */
  hints?: readonly string[]
  /** Listen live while recording (shows the words as they come, fills `take.live`). Off by default. */
  ears?: boolean
  /** Offer "تخطّى" before the answer starts. */
  skippable?: boolean
  /** Extra content under the prompt (a target chip, an image). */
  children?: ReactNode
  /**
   * Judge the content. When given, the task waits for the transcript, runs this, shows the verdict and calls `onDone`
   * with it. When absent, `onDone` fires the moment the take exists (the transcript keeps working in the background).
   */
  evaluate?: (answer: SpeakAnswer, take: SpeakTake) => Promise<SpeakVerdict>
  /** The mic just opened (e.g. start a "recall it first" timer). */
  onStart?: () => void
  /** The answer (and its verdict when `evaluate` is set). `take` is null when skipped. */
  onDone: (take: SpeakTake | null, verdict?: SpeakVerdict) => void
  /** Let the learner answer again after a verdict. Default true when `evaluate` is set. */
  again?: boolean
  /** Compact layout for lists (several questions on one card). */
  compact?: boolean
}
