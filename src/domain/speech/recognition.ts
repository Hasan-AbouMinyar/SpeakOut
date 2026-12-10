// The live recognizer's rules (ADR-001 part 3): every Web Speech error code, the restart backoff, and what the learner is told.
// lib/speech.ts owns the browser object; everything decidable without a browser lives here.

/**
 * off = not listening · on = listening (or recovering quietly) ·
 * unsupported = no Web Speech in this browser (Firefox) · stalled = gave up after MAX_RETRIES ·
 * denied = mic permission refused (the shared MicRecovery card speaks) ·
 * service = the speech service refused (iOS: Dictation is off) · language = no en-US recognizer.
 * In every state but on/off/denied the recording for the judge goes on; only the live colours stop.
 */
export type ListenStatus = 'off' | 'on' | 'unsupported' | 'stalled' | 'denied' | 'service' | 'language'

/** Restarts allowed in a row without a single result before the live colours are switched off. */
export const MAX_RETRIES = 5
const BASE_MS = 250
const CAP_MS = 4000
/** A session that ends faster than this without hearing anything counts as a failed start (some browsers loop like that). */
export const QUICK_END_MS = 1000

/** 250 ms, 500, 1 s, 2 s, 4 s (capped). `attempt` starts at 1. */
export const backoffDelay = (attempt: number) => Math.min(CAP_MS, BASE_MS * 2 ** Math.max(0, attempt - 1))

type ErrorClass = 'benign' | 'retry' | 'phrases' | Exclude<ListenStatus, 'off' | 'on' | 'unsupported' | 'stalled'>

/** Every SpeechRecognitionErrorEvent.error code, mapped to what we do about it. Unknown codes are retried. */
export function classifySpeechError(code: string): ErrorClass {
  switch (code) {
    case 'no-speech': // silence timeout: just listen again
    case 'aborted': // we aborted it ourselves (reset, the reading model talking)
      return 'benign'
    case 'not-allowed': return 'denied'
    case 'service-not-allowed': return 'service'
    case 'language-not-supported': return 'language'
    case 'bad-grammar':
    case 'phrases-not-supported': // contextual biasing refused: listen on without it
      return 'phrases'
    case 'network':
    case 'audio-capture':
    default:
      return 'retry'
  }
}

/** Recognizer bookkeeping between events. */
export type RecState = { status: ListenStatus; retries: number; failing: boolean; dropPhrases: boolean }
export const REC_START: RecState = { status: 'on', retries: 0, failing: false, dropPhrases: false }

export type RecEvent =
  | { type: 'result' }
  | { type: 'error'; code: string }
  /** The session ended. `selfAbort` = we stopped it on purpose; `ranMs`/`heard` describe the session that just ended. */
  | { type: 'end'; ranMs: number; heard: boolean; selfAbort: boolean }

/** What lib/speech.ts must do next: nothing, start again now, start again later, or stop for good. */
export type RecAction = { kind: 'none' } | { kind: 'restart'; delay: number } | { kind: 'stop' }

const NONE: RecAction = { kind: 'none' }

/** The recognizer as a pure state machine, so the backoff and every stop path are unit-tested. */
export function recStep(s: RecState, e: RecEvent): { state: RecState; action: RecAction } {
  if (s.status !== 'on') return { state: s, action: NONE } // already given up: ignore stragglers
  if (e.type === 'result') return { state: { ...s, retries: 0, failing: false }, action: NONE }
  if (e.type === 'error') {
    const c = classifySpeechError(e.code)
    if (c === 'benign') return { state: s, action: NONE } // the 'end' that follows restarts it
    if (c === 'retry') return { state: { ...s, failing: true }, action: NONE }
    if (c === 'phrases') return { state: { ...s, dropPhrases: true }, action: NONE }
    return { state: { ...s, status: c }, action: { kind: 'stop' } }
  }
  // end
  if (e.selfAbort) return { state: { ...s, failing: false }, action: { kind: 'restart', delay: 0 } }
  const failed = s.failing || (e.ranMs < QUICK_END_MS && !e.heard)
  if (!failed) return { state: s, action: { kind: 'restart', delay: 0 } }
  const retries = s.retries + 1
  if (retries > MAX_RETRIES) return { state: { ...s, retries, failing: false, status: 'stalled' }, action: { kind: 'stop' } }
  return { state: { ...s, retries, failing: false }, action: { kind: 'restart', delay: backoffDelay(retries) } }
}

/** No live colours, but the screen still works (recording + judge, or the «قلتها» button). */
export const liveOff = (s: ListenStatus) => s === 'unsupported' || s === 'stalled' || s === 'service' || s === 'language'

/** iPhone / iPad (iPadOS 13+ says "Macintosh" but has touch). */
export const isIOS = (ua: string, touchPoints = 0) => /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)

/** The one short Arabic line under a screen whose live colours are off. null = nothing to say (or the MicRecovery card speaks). */
export function listenNotice(s: ListenStatus, ios: boolean): string | null {
  switch (s) {
    case 'unsupported': return 'متصفحك ما يعطيش ألوان حية للكلمات. كمّل عادي: التسجيل والسماع الدقيق شغّالين.'
    case 'stalled': return 'الألوان الحية متوقفة، والتسجيل مستمر.'
    case 'service': return ios
      ? 'الألوان الحية تحتاج «الإملاء»: الإعدادات ← عام ← لوحة المفاتيح ← فعّل الإملاء. التسجيل مستمر.'
      : 'خدمة السماع المباشر رافضة توا: الألوان الحية متوقفة، والتسجيل مستمر.'
    case 'language': return 'المتصفح ما عندهش الإنجليزي للسماع المباشر: الألوان الحية متوقفة، والتسجيل مستمر.'
    default: return null
  }
}

/** On-device recognition is used only when the en-US pack is already installed (never triggers a download). */
export const localReady = (availability: unknown) => availability === 'available'
