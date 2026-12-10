// The real engines behind a take: the app's one judge (ADR-011), the on-device sound model, and db.sounds.
import { judge } from '../adapters/judge'
import { recordSounds } from '../lib/learner'
import { analyseSounds } from '../lib/pronModel'
import { makeTake, speechSounds, type TakeDeps, type TakeInput } from './take'

export const appDeps: TakeDeps = {
  judge,
  sounds: (audio, words) => analyseSounds(audio, words).then(l => l?.words ?? null),
  record: recordSounds,
}

export const takeOf = (input: TakeInput) => makeTake(input, appDeps)

/** Sound report of a clip whose transcript is already known (a call turn): per word, `soundTiers()` gives the tier. */
export const soundsOfSpeech = (audio: Blob, transcript: string) => speechSounds(audio, transcript, appDeps)
