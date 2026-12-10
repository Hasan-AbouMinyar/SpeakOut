// Which engine carries the call (06 §6.2): level A = Gemini Live; level B = chain-talk («مكالمة خفيفة»).
// pickEngine() is pure. connectTalk() applies it to two SpeechToSpeech adapters, falling back to B silently when A
// cannot start. A fatal error MID-call never switches engines (ADR-003): the screen ends the call and reviews it.
import type { LiveOptions, LiveSession, SpeechToSpeech, TokenCheck } from '../../ports/speech'
import type { EngineId } from './talk.types'

/** The learner's choice in «⋯»: let the app decide, or always the light call. */
export type EnginePref = 'auto' | 'light'
/** Why the call is on level B (null = level A). `socket` = the WebSocket could not be opened. */
export type EngineReason = 'pref' | 'budget' | 'token' | 'socket'
export type EngineChoice = { engine: EngineId; reason: EngineReason | null }

/** The token refusals the plan names (rate limit, upstream down). Any other refusal also goes to B: a call beats no call. */
export const FALLBACK_STATUSES: readonly number[] = [429, 502, 503]

export type EngineState = {
  pref: EnginePref
  /** liveLeft(...).over: today's Live minutes are spent. */
  liveOver: boolean
  /** The early token check (prepare()); null/undefined = not checked (yet). */
  token?: TokenCheck | null
  /** Live's connect() already failed once this call attempt. */
  socketFailed?: boolean
}

export function pickEngine(s: EngineState): EngineChoice {
  if (s.pref === 'light') return { engine: 'chain', reason: 'pref' }
  if (s.liveOver) return { engine: 'chain', reason: 'budget' }
  if (s.token && !s.token.ok) return { engine: 'chain', reason: 'token' }
  if (s.socketFailed) return { engine: 'chain', reason: 'socket' }
  return { engine: 'live', reason: null }
}

/** «مكالمة خفيفة» badge: shown whenever the call runs on level B. */
export const isLight = (c: EngineChoice) => c.engine === 'chain'

export type Engines = { live: SpeechToSpeech; chain: SpeechToSpeech }

/**
 * Start the call on the right engine. Live is tried only when pickEngine says so; if its token or socket fails at
 * connect, the call starts on chain-talk instead, with no error shown (the badge tells).
 */
export async function connectTalk(engines: Engines, opts: LiveOptions, state: Omit<EngineState, 'socketFailed'>): Promise<{ session: LiveSession; choice: EngineChoice }> {
  let choice = pickEngine(state)
  if (choice.engine === 'live') {
    try {
      return { session: await engines.live.connect(opts), choice }
    } catch (e) {
      const status = (e as { status?: number })?.status
      choice = pickEngine({ ...state, ...(status ? { token: { ok: false, status } } : { socketFailed: true }) })
    }
  }
  return { session: await engines.chain.connect(opts), choice }
}
