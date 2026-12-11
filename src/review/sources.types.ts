// The contract between the one review screen (Recall, ADR-007) and the memory tables it reviews
// (06 §5.6, STRUCTURE-4). Merged at the screen and engine level, never in storage: words, phrases and mined
// sentences keep their own FSRS tables and card shapes; each one plugs in through a ReviewSource adapter.
import type { Grade } from '../lib/memory'

/** The review queues, in the order a session meets them (sequential by source, C-4). */
export type ReviewKind = 'words' | 'phrases' | 'mined' | 'fixes'

/**
 * How the item asks for its English:
 *  meaning = the Arabic meaning (or an English hint) + the sentence with a gap → say or type the missing English;
 *  audio   = mined sentences only: you hear the real clip (YouTube / imported audio / podcast voice) and say what you heard;
 *  fix     = your own mistakes: the sentence you said, the wrong words marked → say or type it right (review/fix.ts).
 */
export type PromptKind = 'meaning' | 'audio' | 'fix'

/** say = the mic, judged · type = the keyboard · rate = self-rating with FaceRate (mined sentences without a mic only). */
export type InputMode = 'say' | 'type' | 'rate'

/** Where an audio prompt plays from. YouTube and imported blobs replay the real recording; otherwise the voice reads it. */
export type ReviewAudio = {
  blob?: Blob
  youtube?: { id: string; start: number; end: number }
  /** A podcast speaker's voice for the reading voice. */
  voice?: string
}

export type ReviewItem = {
  /** `${kind}:${key}`: unique across the session. */
  id: string
  kind: ReviewKind
  /** The row's key in its own table (word, phrase text, mined sentence key / id). */
  key: string
  /** The English the learner has to produce. */
  answer: string
  prompt: PromptKind
  /** Arabic meaning ('' when unknown). */
  ar: string
  /** An English meaning that does not contain the answer ('' when none). Shown when there is no Arabic. */
  hint: string
  /** The sentence the answer lives in ('' when none): shown with a gap on the front, whole on the back. */
  context: string
  /** A short caption: the story / video title it came from ('' when none). */
  from: string
  audio?: ReviewAudio
  /** Never reviewed before. New items are only ever met in blocks of their own kind and group (C-4, 05 §3). */
  isNew: boolean
  /** Theme / source group: new items stay blocked by it; old ones may be interleaved (05 §3). */
  group: string
  /** Fix cards: what you said, the words to change, and why (Arabic). */
  fix?: { said: string; from: string; to: string; typeAr: string; whyAr: string }
}

/** What one item ended with. `ms` = time to the first answer: logged on the review row, never graded (ADR-007). */
export type RecallResult = { grade: Grade; hints: number; ms: number; mode: InputMode; slip?: boolean }

/** One memory table seen through the review screen. */
export interface ReviewSource {
  readonly kind: ReviewKind
  /** Due items, at most `limit`, in this source's own order. */
  due(limit: number, now: number): Promise<ReviewItem[]>
  /** How many are due (for badges: the screen shows min(total, 12)). */
  count(now: number): Promise<number>
  /** One FSRS grade + one `reviews` row (with the time). Called once per item per session: retries are practice. */
  grade(item: ReviewItem, r: RecallResult, now: number): Promise<void>
}
