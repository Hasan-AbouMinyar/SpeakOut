// The one feedback path (ADR-009, 05 §A.8, C-6). A verdict is one of three states, never more:
//   hit   — right (after an `again` it is "you fixed it yourself": uptake, the strongest moment, Lyster & Ranta 1997);
//   again — one more try: `near` (it was close) or `prompt` (a hint first, the answer is not given yet);
//   miss  — the model answer is shown, the item goes back to the queue.
// One self-repair chance only: prompt → one try → the model. `feedback()` is the single side effect: the outcome sound
// (sfx keeps it quiet while a mic is open), a short vibration on Android (muted with the mic, 04 §5.8) and ONE
// screen-reader announcement, for the final verdict only.
// The cards (AnswerFooter, ResultFrame) are visual only and never carry aria-live themselves.
import { safeGet, safeSet } from './prefs'
import { sfx, sfxState } from './sfx'
import type { Tier } from './phonemes'

export type Verdict = 'hit' | 'again' | 'miss'
export type AgainKind = 'near' | 'prompt'

export type Outcome = {
  verdict: Verdict
  /** Only on `again`: which retry copy to show. */
  again?: AgainKind
  /** A hit right after an `again`: the learner repaired it themselves (logged as uptake). */
  uptake: boolean
  /** No more tries on this item: the verdict screen readers hear. */
  final: boolean
}

/**
 * The verdict of an attempt, from its tier and what came before on the same item.
 * `promptFirst` (reviews, post-call, Retell takeaways): a miss on the first try earns a hint and one more try
 * instead of the answer. Exercises leave it off: a clear miss shows the model at once.
 */
export function judge(t: Tier, prev: Outcome | null, { promptFirst = false }: { promptFirst?: boolean } = {}): Outcome {
  const retried = prev?.verdict === 'again'
  if (t === 'ok') return { verdict: 'hit', uptake: retried, final: true }
  if (!retried && (t === 'close' || promptFirst)) return { verdict: 'again', again: t === 'close' ? 'near' : 'prompt', uptake: false, final: false }
  return { verdict: 'miss', uptake: false, final: true }
}

/** A tier straight to its outcome (a single-shot item with no retry, e.g. a read-aloud line already judged). */
export const outcomeOf = (t: Tier): Outcome =>
  t === 'ok' ? { verdict: 'hit', uptake: false, final: true }
    : t === 'close' ? { verdict: 'again', again: 'near', uptake: false, final: false }
      : { verdict: 'miss', uptake: false, final: true }

export type FeedbackCopy = { title: string; action: string }

/**
 * The words of each state (Libyan-friendly Arabic, no guilt, no score). `hint` = what to look at on a prompt
 * ("الفعل", "أول صوت"…); without one the prompt still asks for one more try.
 */
export function feedbackCopy(o: Outcome, hint?: string): FeedbackCopy {
  if (o.verdict === 'hit') return { title: o.uptake ? 'صلّحتها بروحك!' : 'ممتاز!', action: 'التالي' }
  if (o.verdict === 'again') {
    if (o.again === 'prompt') return { title: hint ? `جرّب مرة كمان — شوف ${hint}` : 'جرّب مرة كمان', action: 'عاود' }
    return { title: 'قريب، مرة كمان', action: 'عاود' }
  }
  return { title: 'الجواب الصحيح', action: 'فهمت' }
}

/** What a screen reader hears for a final verdict (the answer is read in English on a miss). */
export function announcement(o: Outcome, answer?: string): string | null {
  if (!o.final) return null
  const { title } = feedbackCopy(o)
  return o.verdict === 'miss' && answer ? `${title}: ${answer}` : title
}

const SOUND: Record<Verdict, 'ok' | 'close' | 'miss'> = { hit: 'ok', again: 'close', miss: 'miss' }

// ---------- Haptics (04 §5.8): Android only, one «اهتزاز» switch, never while the mic is open or in a call ----------

const VIBRATE_KEY = 'the-run-vibrate'
/** Can this device vibrate at all (Android Chrome; iOS Safari has no navigator.vibrate)? */
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
/** The «اهتزاز» switch: on by default where the device can vibrate. */
export const vibrateOn = () => safeGet(VIBRATE_KEY) !== 'off'
export const setVibrateOn = (on: boolean) => safeSet(VIBRATE_KEY, on ? 'on' : 'off')

/** One short pattern per verdict (ms). A hit is a single tap, a miss a soft double. */
export const HAPTIC: Record<Verdict, number | number[]> = { hit: 12, again: [8, 40, 8], miss: [18, 60, 18] }

/** Is an open-mic task on screen (data-mic="open", the same signal Companion holds still for)? */
const micOnScreen = () => typeof document !== 'undefined' && !!document.querySelector('[data-mic="open"]')

/** Pure policy: the pattern to play, or null (switch off, no motor, mic open, live call). */
export function hapticFor(v: Verdict, g: { on: boolean; able: boolean; listening: boolean; call: boolean }): number | number[] | null {
  if (!g.on || !g.able || g.listening || g.call) return null
  return HAPTIC[v]
}

function haptic(v: Verdict) {
  const { call, listening } = sfxState()
  const p = hapticFor(v, { on: vibrateOn(), able: canVibrate(), listening: listening || micOnScreen(), call })
  if (p == null) return
  try { navigator.vibrate(p) } catch { /* not allowed without a gesture: skip */ }
}

// ---------- The one live region ----------

let region: HTMLElement | null = null
let pending = 0

/** The app's single polite live region, created on first use (no layout, visually hidden). */
function liveRegion(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  if (region?.isConnected) return region
  region = document.createElement('div')
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('aria-atomic', 'true')
  region.setAttribute('role', 'status')
  region.dataset.feedback = ''
  Object.assign(region.style, {
    position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: '0', overflow: 'hidden',
    clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: '0',
  })
  document.body.appendChild(region)
  return region
}

/**
 * Say something once to screen readers through the shared region. The text is cleared first and set on the next
 * frame, so the same words twice in a row are announced twice.
 */
export function announce(text: string) {
  const el = liveRegion()
  if (!el) return
  el.textContent = ''
  cancelAnimationFrame(pending)
  pending = requestAnimationFrame(() => { el.textContent = text })
}

/**
 * THE outcome side effect: the sound of the verdict, and the announcement when it is final.
 * Call it once per attempt. AnswerFooter calls it for you when it shows an outcome; screens without a footer call it directly.
 */
export function feedback(o: Outcome, { answer }: { answer?: string } = {}) {
  sfx(SOUND[o.verdict])
  haptic(o.verdict)
  const line = announcement(o, answer)
  if (line) announce(line)
}
