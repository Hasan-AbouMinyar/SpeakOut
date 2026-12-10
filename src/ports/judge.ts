// Port: the judge that turns a learner's recorded speech into a verbatim transcript (ADR-011).
// It is the ONLY transcription port. Screens never pick a model or a fallback: the adapter does, silently.

/** One heard word with its start/end time in seconds. */
export type Word = { w: string; s: number; e: number }

export type JudgeEngine = 'gemini' | 'groq'

export type Heard = {
  /** Verbatim transcript (keeps um/uh and repeats when the engine allows it). */
  text: string
  /** Word times when the engine gives them; empty otherwise. */
  words: Word[]
  /** Which engine answered (for attempt logs and engine comparisons). */
  engine: JudgeEngine
}

export type JudgeOptions = {
  /**
   * Target chunks for this moment (today's thread targets, the line being read).
   * They fix SPELLING of those chunks only; scores never come from them (phoneme scores come from the audio).
   */
  hints?: readonly string[]
}

export interface Judge {
  hear(audio: Blob, opts?: JudgeOptions): Promise<Heard>
}
