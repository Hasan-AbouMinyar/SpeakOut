// One answer of the speak engine (SpeakTask.types.ts): a recording or a typed text → the judge's transcript and,
// for voice, a per-word sound report (07 MODELS-4: the same on-device GOP, expected sounds from the transcript).
// Free of React and of transport: the engines are injected (unit-tested with fakes); `takeOf` wires the real ones.
import type { Judge } from '../ports/judge'
import { ANY } from '../domain/pronunciation/ctc'
import { freeSpeechWords } from '../domain/pronunciation/analyse'
import type { WordSound } from '../lib/phonemes'
import type { SpeakAnswer, SpeakMode, SpeakTake } from './SpeakTask.types'

export type TakeDeps = {
  judge: Judge
  /** The sound model over a clip (null when it is off or not ready). */
  sounds: (audio: Blob, words: string[]) => Promise<WordSound[] | null>
  /** Write the sound mistakes to db.sounds. */
  record: (sounds: WordSound[]) => Promise<void>
}

export type TakeInput = {
  mode: SpeakMode
  blob?: Blob | null
  seconds?: number
  /** Typed text, or what the live ears caught. */
  text?: string
  segments?: string[]
  hints?: readonly string[]
}

/** A promise that is shared while pending or fulfilled, but forgotten when it fails: the next call retries. */
export function retrying<T>(run: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null
  return () => {
    if (!p) {
      const mine = run()
      p = mine
      mine.catch(() => { if (p === mine) p = null })
    }
    return p
  }
}

/**
 * Free speech → per-word sound report (07 MODELS-4): the expected sounds come from the transcript; fillers and
 * unknown words are walked over, not scored. Written to db.sounds. Null when the model is off or nothing scored.
 * Also for clips whose transcript is already known (a call turn, a Retell round): no second judge call.
 */
export async function speechSounds(blob: Blob, transcript: string, deps: Pick<TakeDeps, 'sounds' | 'record'>): Promise<WordSound[] | null> {
  const words = freeSpeechWords(transcript)
  if (!words.some(w => w !== ANY)) return null
  const all = await deps.sounds(blob, words).catch(() => null)
  const scored = all?.filter(w => w.word !== ANY) ?? []
  if (!scored.length) return null
  await deps.record(scored).catch(() => {})
  return scored
}

export function makeTake(input: TakeInput, deps: TakeDeps): SpeakTake {
  const blob = input.mode === 'voice' ? input.blob ?? null : null
  const typed = input.mode === 'text' ? (input.text ?? '').trim() : ''
  const answer = retrying<SpeakAnswer>(async () => {
    if (!blob) return { text: typed, words: [], engine: 'typed' }
    const h = await deps.judge.hear(blob, { hints: input.hints })
    return { text: h.text.trim(), words: h.words, engine: h.engine }
  })
  let sounds: Promise<WordSound[] | null> | null = null
  const take: SpeakTake = {
    mode: input.mode,
    blob,
    seconds: blob ? input.seconds ?? 0 : 0,
    live: input.mode === 'voice' ? input.text ?? '' : '',
    segments: input.segments ?? [],
    answer,
    sounds() {
      if (sounds) return sounds
      let mine: Promise<WordSound[] | null> | null = null
      mine = (async () => {
        if (!blob) return null
        const a = await answer().catch(() => null)
        // The judge was busy: forget this try, so a later call (after a retried answer) still scores the clip.
        if (!a) { if (sounds === mine) sounds = null; return null }
        return speechSounds(blob, a.text, deps)
      })()
      sounds = mine
      return mine
    },
  }
  answer().catch(() => {}) // started at once: the learner never waits on the judge to move on
  return take
}
