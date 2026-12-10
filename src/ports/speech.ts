// Port: a voice conversation with Ava. Business logic talks to this interface only. Two adapters sit behind it:
// Gemini Live (level A, full duplex) and chain-talk (level B, «مكالمة خفيفة», turn by turn). Both emit the SAME
// events, so the review, FSRS and memory never know which engine ran (06 §6.1.4).
import type { MouthFrame } from '../lib/visemes'
import type { EngineId, InputMode, TalkMode } from '../domain/talk/talk.types'

export type { EngineId, InputMode, TalkMode }
export type Speaker = 'you' | 'agent'
export type TranscriptChunk = { who: Speaker; text: string; at: number }
/** 1 = a small slip, 2 = noticeable (a native wouldn't say it), 3 = the meaning got lost. */
export type Severity = 1 | 2 | 3
export type Feedback = { kind: string; said: string; better: string; why_ar: string; severity: Severity; at: number }

export type LiveEvents = {
  open: () => void
  /** Streaming transcript of both sides (pieces: append to the current turn). */
  transcript: (c: TranscriptChunk) => void
  /** The agent finished its turn. */
  turn: () => void
  /** You spoke over the agent (or tapped the mic while it talked): its audio was cut (barge-in). */
  interrupted: () => void
  /** A silent correction the agent logged while it kept talking. Shown only in the review (ADR-009). */
  feedback: (f: Feedback) => void
  /** You used one of the target phrases. */
  target: (phrase: string) => void
  /** How your turns arrive changed (no mic → typing). */
  input: (mode: InputMode) => void
  /** The connection dropped (or the server asked us to move): trying ONE resume of the same conversation. */
  reconnecting: () => void
  /** The resume worked: same conversation, nothing lost but the seconds in between. */
  resumed: () => void
  /** Connection problem; `fatal` = the session is over. */
  error: (message: string, fatal: boolean) => void
  close: () => void
}

export interface LiveSession {
  readonly engine: EngineId
  /** Voice (the mic) or typing (no mic: send turns with typeTurn). */
  input(): InputMode
  /** 0–1 loudness of the agent's voice and of yours, for the UI. */
  /** mouth: the agent's lip shape this frame (lib/visemes), when the engine can hear its own voice. */
  levels(): { agent: number; you: number; mouth?: MouthFrame }
  setMuted(muted: boolean): void
  /** You start talking. A: the mic is always open (unmutes). B: starts listening; cuts Ava off if she is talking. */
  startTurn(): void
  /** «خلصت»: you finished your turn. A: audioStreamEnd (no waiting for the 2.5 s silence). B: sends the turn. */
  endTurn(): void
  /** Text the agent reads but you did not say (a topic or help chip). No transcript line. */
  sendText(text: string): void
  /** A turn you typed (no mic): shown as your line and answered like speech. */
  typeTurn(text: string): void
  /** Swap the agent's instructions mid-call. Callers keep it ≤1 per 30 s (each one resets Live's prefix cache). */
  updateInstruction(text: string): void
  hangup(): void
  on<K extends keyof LiveEvents>(event: K, fn: LiveEvents[K]): () => void
}

export type LiveOptions = {
  instruction: string
  voice: string
  accent: string
  /** The hidden first message that makes the agent open the call (composeOpening). Default: the scene opening. */
  opening?: string
  /** open → the server may add google_search (level A). Default: scene. */
  mode?: TalkMode
}

/** The result of minting a token early (on mount): ok, or the HTTP status that will send the call to level B. */
export type TokenCheck = { ok: true } | { ok: false; status?: number; message?: string }

export interface SpeechToSpeech {
  readonly id: EngineId
  readonly name: string
  connect(opts: LiveOptions): Promise<LiveSession>
  /** Optional warm-up: mint what connect() needs now, so the call starts instantly and a refusal is known early. */
  prepare?(opts: LiveOptions): Promise<TokenCheck>
}
