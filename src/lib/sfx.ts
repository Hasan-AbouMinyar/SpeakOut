// Small audio cues, synthesised with Web Audio: no files, no downloads, instant.
// What a sound means (ADR-009):
// • a sound marks an outcome (right, close, wrong, owned, done) or a start signal, never routine taps or navigation;
// • zero sounds during a live call (`setCallActive`): the call is for talking, the review is where it rings;
// • while the mic is open, outcome sounds never play (they would leak into the recognizer). An outcome that lands
//   right as the mic closes is played *instead of* the closing chime, so you still hear how it went;
// • typing clicks and the mic chimes are exempt (they are the mic and the keyboard talking).
// The AudioContext is created on the first gesture (pointer/key/touch), never on page load.
import { safeGet, safeSet } from './prefs'

const KEY = 'the-run-sound'
let ctx: AudioContext | null = null
let master: GainNode | null = null

export const soundOn = () => safeGet(KEY) !== 'off'
export const setSoundOn = (on: boolean) => safeSet(KEY, on ? 'on' : 'off')

// ---------- The context: opened by the first gesture ----------

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const

/** Create / resume the context inside a user gesture; once it runs, stop listening for gestures. */
function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = 0.32
      master.connect(ctx.destination)
      // iOS suspends / interrupts the context when the app goes to the background or a call comes in:
      // listen for the next gesture again, or every sound would stay off until a reload.
      ctx.addEventListener('statechange', () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') watch() })
    }
    if (ctx.state !== 'running') ctx.resume().then(() => { if (ctx?.state === 'running') stopWatching() }, () => {})
    else stopWatching()
  } catch { /* no Web Audio here: stay silent */ }
}
function stopWatching() { for (const g of GESTURES) removeEventListener(g, unlock, true) }
// pointerdown is the first moment we can; on touch screens only pointerup / touchend grant the gesture, so listen to all.
function watch() { for (const g of GESTURES) addEventListener(g, unlock, { capture: true, passive: true }) }
if (typeof window !== 'undefined' && typeof AudioContext !== 'undefined') watch()

/** The running context, or null (no gesture yet, or audio interrupted): sounds are skipped, never queued for later. */
function ac() { return ctx?.state === 'running' ? ctx : null }

// ---------- Synths ----------

/** One soft note with a fast attack and an exponential tail. */
function tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', peak = 0.6) {
  const c = ac()
  if (!c) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.05)
}

/** A short filtered noise sweep: the "page turns" feeling between steps of one task (never plain navigation). */
function swoosh() {
  const c = ac()
  if (!c) return
  const len = 0.22
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 1.2
  f.frequency.setValueAtTime(600, c.currentTime)
  f.frequency.exponentialRampToValueAtTime(2400, c.currentTime + len)
  const g = c.createGain()
  g.gain.value = 0.18
  src.connect(f).connect(g).connect(master!)
  src.start()
}

/**
 * A key click: a very short burst of filtered noise (how real switches sound), never a beep.
 * Pitch and brightness vary a little on every press so fast typing doesn't sound like a machine gun.
 */
function click(freq: number, gain: number, len = 0.012, decay = 55) {
  const c = ac()
  if (!c) return
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / decay)
  const src = c.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = 0.92 + Math.random() * 0.16
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq * (0.9 + Math.random() * 0.2)
  f.Q.value = 2.5
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(master!)
  src.start()
}

/** A tone that glides (pops and confirmations feel alive when the pitch moves). */
function glide(from: number, to: number, dur: number, peak = 0.3, type: OscillatorType = 'sine', at = 0) {
  const c = ac()
  if (!c) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.03)
}

let streak = 0

const cues = {
  /** Every correct key. */
  key: () => click(3800, 0.55),
  /** Space bar: deeper, like the long key. */
  space: () => click(1900, 0.6, 0.016, 80),
  /** Wrong key: a dull thud you feel more than hear. */
  keyWrong: () => { click(700, 0.7, 0.02, 120); glide(180, 120, 0.09, 0.18, 'triangle') },
  /** A word typed clean: a soft pop that climbs with your streak (resets on a mistake). */
  word: () => { const f = 520 * Math.pow(1.06, Math.min(streak++, 12)); glide(f, f * 1.5, 0.09, 0.16) },
  /** Microphone opens / closes: the app's own two-note chime (also the mic-state signal, see `sfx`). */
  micOn: () => { glide(660, 880, 0.12, 0.25); glide(880, 1320, 0.14, 0.22, 'sine', 0.07) },
  micOff: () => { glide(880, 660, 0.12, 0.22); glide(660, 440, 0.16, 0.2, 'sine', 0.07) },
  /** Countdown tick (3, 2, 1). */
  tick: () => tone(880, 0, 0.09, 'triangle', 0.35),
  /** Go: the wave starts now. */
  go: () => { tone(660, 0, 0.12, 'triangle', 0.4); tone(1320, 0.07, 0.22, 'sine', 0.35) },
  /** A line, word or phrase landed (tier "hit"). */
  ok: () => { tone(784, 0, 0.12); tone(1175, 0.07, 0.2) },
  /** Nearly (tier "near"): a short rising lift that asks for one more try. Warm, never a buzzer. */
  close: () => { tone(587, 0, 0.1, 'triangle', 0.32); glide(659, 880, 0.2, 0.26, 'sine', 0.08) },
  /** Soft "not yet". Low and short, never a buzzer. Never for a server failure: that's not you. */
  miss: () => { tone(220, 0, 0.16, 'triangle', 0.35); tone(196, 0.08, 0.2, 'triangle', 0.3) },
  /** You used a target phrase (rings in the review, never mid-call). */
  hit: () => { tone(988, 0, 0.1); tone(1319, 0.06, 0.1); tone(1568, 0.12, 0.22) },
  /** A phrase became yours (owned). Only for that. */
  earn: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.35, 'sine', 0.4)),
  /** Moving to the next step inside one task (not for screen-to-screen navigation). */
  step: swoosh,
  /** A run / session / review complete. */
  done: () => { [392, 523, 659].forEach((f, i) => tone(f, i * 0.1, 0.3, 'triangle', 0.35)); tone(784, 0.32, 0.6, 'sine', 0.4) },
  /** Opening a word card. */
  open: () => tone(1046, 0, 0.06, 'sine', 0.2),
}

export type Cue = keyof typeof cues

export const resetStreak = () => { streak = 0 }

// ---------- The guard (pure policy + a little state) ----------

/** Outcome sounds: the ones that must never play over an open mic. */
export const OUTCOMES: ReadonlySet<Cue> = new Set<Cue>(['ok', 'close', 'miss', 'hit', 'earn', 'done'])
/** An outcome asked for while the mic was open still plays if the mic closes within this window. */
export const HOLD_MS = 900

export type Gate = { sound: boolean; call: boolean; listening: boolean }
/** What happens to a cue right now: play it, hold it for the mic to close, or drop it. */
export function route(cue: Cue, g: Gate): 'play' | 'hold' | 'drop' {
  if (!g.sound || g.call) return 'drop'
  if (g.listening && OUTCOMES.has(cue)) return 'hold'
  return 'play'
}

let call = false
let listening = false
let held: { cue: Cue; at: number } | null = null
let player: (cue: Cue) => void = cue => cues[cue]()

/** A live call started / ended. Every exit path of the call must call `setCallActive(false)`. */
export function setCallActive(on: boolean) { call = on; held = null }
/** The mic opened / closed. `sfx('micOn' | 'micOff')` call this for you; use it directly when no chime fits. */
export function setListening(on: boolean) { listening = on; if (on) held = null }
/** For tests and debugging: the current guard state. */
export const sfxState = () => ({ call, listening, held: held?.cue ?? null })

export function sfx(cue: Cue) {
  // The mic chimes are also the mic-state signal: they update the guard even with sound off or during a call.
  if (cue === 'micOn') setListening(true)
  let play: Cue | null = cue
  if (cue === 'micOff') {
    listening = false
    // An outcome that just landed replaces the closing chime (one sound, and it says how it went).
    if (held && Date.now() - held.at <= HOLD_MS) play = held.cue
    held = null
  }
  const r = route(play, { sound: soundOn(), call, listening })
  if (r === 'hold') { held = { cue: play, at: Date.now() }; return }
  if (r === 'drop') return
  try { player(play) } catch { /* audio not allowed yet: stay silent */ }
}

/** Tests only: swap the synth for a recorder. Returns the restore function. */
export function __setPlayer(p: (cue: Cue) => void) { const prev = player; player = p; return () => { player = prev } }
