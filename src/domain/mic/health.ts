// MicHealth (ADR-001, part 2): pure rules behind the app's one shared microphone.
// lib/mic.ts owns the stream and the browser events; everything decidable without a browser lives here.

/** ok = usable · denied = permission refused · lost = it was working and stopped (unplugged, muted, iOS interruption) · none = no microphone found. */
export type MicState = 'ok' | 'denied' | 'lost' | 'none'

/** What we currently know about the mic; the state is derived from it, never stored on its own. */
export type MicFacts = {
  /** The last getUserMedia() failed like this (cleared by the next success). */
  error: Exclude<MicState, 'ok'> | null
  /** The current track ended (device unplugged, permission revoked) and no new one has arrived yet. */
  ended: boolean
  /** The current track is muted by the system (iOS: a call, Siri, another app took the mic). */
  muted: boolean
  /** An AudioContext reading the mic is "interrupted" (iOS Safari). */
  interrupted: boolean
}

export const HEALTHY: MicFacts = { error: null, ended: false, muted: false, interrupted: false }

export function deriveMicState(f: MicFacts): MicState {
  if (f.error) return f.error
  return f.ended || f.muted || f.interrupted ? 'lost' : 'ok'
}

/** Map a getUserMedia() rejection to a state the learner can act on. */
export function micErrorState(e: unknown): Exclude<MicState, 'ok'> {
  const name = (e as { name?: string } | null)?.name ?? ''
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'none'
  return 'lost' // NotReadableError (mic busy in another app), AbortError, anything else: worth a retry
}

/** Desktop and iOS Safari (not Chrome/Firefox/Edge on iOS or Android, which also say "Safari"). */
export const isSafari = (ua: string) => /safari/i.test(ua) && !/chrome|chromium|crios|fxios|edg|android/i.test(ua)

/**
 * The recording format for the judge. Safari records AAC in MP4 natively (its WebM support is newer and patchier),
 * everyone else Opus in WebM. '' = let the browser pick.
 */
export function recorderMime(supported: (type: string) => boolean, ua: string): string {
  const order = isSafari(ua)
    ? ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  return order.find(t => { try { return supported(t) } catch { return false } }) ?? ''
}

/** Did the set of microphones change? (devicechange also fires for cameras/speakers, and some browsers fire it after a permission prompt.) */
export function inputsChanged(before: readonly string[], after: readonly string[]): boolean {
  if (before.length !== after.length) return true
  const a = new Set(before)
  return after.some(id => !a.has(id))
}

/** The one Arabic recovery card's words, per state. */
export const MIC_COPY: Record<Exclude<MicState, 'ok'>, { title: string; body: string; action: string }> = {
  denied: {
    title: 'المايك مقفول',
    body: 'اسمح للموقع يستعمل المايك من القفل اللي جنب العنوان فوق، وبعدين اضغط «جرّب مرة ثانية».',
    action: 'جرّب مرة ثانية',
  },
  lost: {
    title: 'المايك وقف',
    body: 'يمكن تفصلت السماعة أو مكالمة أو تطبيق ثاني خذا المايك. رجّعه واضغط «رجّع المايك».',
    action: 'رجّع المايك',
  },
  none: {
    title: 'ما لقيناش مايك',
    body: 'وصّل سماعة فيها مايك أو شغّل مايك الجهاز، وبعدين اضغط «دوّر من جديد».',
    action: 'دوّر من جديد',
  },
}
