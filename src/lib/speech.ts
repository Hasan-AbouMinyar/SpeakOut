// Two ears: the browser's live recognizer (instant colours) and a recorder (audio for the strict judge).
// The live recognizer is opened ONLY through useListen() in ui.tsx (ADR-001): that hook owns the mic chimes, which are
// also sfx's "mic open" signal (outcome sounds wait while it is). This file owns the browser object and never throws from experimental APIs.
import { onSpeaking } from './voice'
import { holdMic, micStream, reportMicDenied } from './mic'
import { recorderMime } from '../domain/mic/health'
import { localReady, recStep, REC_START, type ListenStatus, type RecEvent, type RecState } from '../domain/speech/recognition'

export type { ListenStatus } from '../domain/speech/recognition'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyWin = Window & Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const srCtor = (): any => typeof window === 'undefined' ? null : (window as AnyWin).SpeechRecognition || (window as AnyWin).webkitSpeechRecognition || null

export const speechSupported = () => !!srCtor()

// On-device recognition (Chrome 139+): asked once, used only if the en-US pack is already installed.
let localProbe: Promise<boolean> | null = null
let localOn = false
export function probeLocalSpeech(): Promise<boolean> {
  if (!localProbe) localProbe = (async () => {
    try {
      const SR = srCtor()
      if (typeof SR?.available !== 'function') return false
      const status = await Promise.race([
        SR.available({ langs: ['en-US'], processLocally: true }),
        new Promise(r => setTimeout(() => r('timeout'), 1500)),
      ])
      return (localOn = localReady(status))
    } catch { return false }
  })()
  return localProbe
}
// Ask early (it is cheap and never downloads anything), so the very first session can already run on-device.
if (typeof window !== 'undefined') void probeLocalSpeech()

const live = new Set<LiveSpeech>()
/**
 * One mic line: a browser runs one recognizer at a time (a second start aborts the first, and they would fight).
 * The newest listener is the live one; the one it covers (e.g. the run's mirror under the word card) is held, then resumed.
 */
const stack: LiveSpeech[] = []
if (import.meta.env.DEV && typeof window !== 'undefined') {
  // Dev-only: simulate being heard, e.g. __say("I was walking home") in the console.
  ;(window as AnyWin).__say = (t: string) => live.forEach(l => l.inject(t))
}

export type LiveOptions = {
  /** Words/phrases to bias toward (on-device Chrome only). They help the reading cursor; never colour or score from them. */
  phrases?: readonly string[]
  onStatus?: (s: ListenStatus) => void
}

/** The browser's live recognizer with restarts, backoff and every error code handled. Use it through useListen(). */
export class LiveSpeech {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private rec: any = null
  private active = false
  private finals: string[] = []
  private interim = ''
  private paused = false // the reading model is talking, or a newer listener covers this one
  private speaking = false
  private covered = false
  private unsub: (() => void) | null = null
  private st: RecState = REC_START
  private startedAt = 0
  private heardThisRun = false
  private selfAbort = false
  private timer: ReturnType<typeof setTimeout> | null = null
  /** True while `phrases` bias the recognizer: its words may be the target's, not what was said. */
  biased = false

  constructor(private onChange: (text: string, segments: string[]) => void, private opts: LiveOptions = {}) {}

  inject(t: string) { this.finals.push(t); this.emit() }

  start() {
    const SR = srCtor()
    if (!SR) { this.setStatus('unsupported'); return }
    live.add(this)
    void probeLocalSpeech()
    // While the reading model talks, stop listening; whatever leaked in is dropped on resume.
    this.unsub = onSpeaking(sp => { this.speaking = sp; this.hold() })
    stack.at(-1)?.cover(true)
    stack.push(this)
    this.st = REC_START
    this.active = true
    this.setStatus('on')
    this.run()
  }

  private cover(on: boolean) { this.covered = on; this.hold() }

  /** Pause while the reading model talks or a newer listener is live; resume (dropping half-heard words) when both end. */
  private hold() {
    const quiet = this.speaking || this.covered
    if (quiet === this.paused) return
    this.paused = quiet
    this.interim = ''
    if (quiet) { this.clearTimer(); this.abort() }
    else { this.emit(); this.run() }
  }

  /** One recognition session. A fresh object each time: some browsers refuse to restart an ended one. */
  private run() {
    if (!this.active || this.paused) return
    this.selfAbort = false
    try { this.rec?.abort() } catch { /* already ended */ }
    let rec
    try {
      rec = new (srCtor())()
      rec.lang = 'en-US'
      rec.continuous = true
      rec.interimResults = true
      this.experimental(rec)
    } catch { this.setStatus('unsupported'); this.active = false; return }
    rec.onresult = (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => {
      if (this.paused || rec !== this.rec) return
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) { const t = r[0].transcript.trim(); if (t) this.finals.push(t) }
        else interim += r[0].transcript
      }
      this.interim = interim
      this.heardThisRun = true
      this.step({ type: 'result' })
      this.emit()
    }
    rec.onerror = (e: { error: string }) => { if (rec === this.rec) this.step({ type: 'error', code: e.error }) }
    rec.onend = () => {
      if (rec !== this.rec || !this.active || this.paused) return
      const selfAbort = this.selfAbort
      this.selfAbort = false
      this.step({ type: 'end', ranMs: Date.now() - this.startedAt, heard: this.heardThisRun, selfAbort })
    }
    this.rec = rec
    this.startedAt = Date.now()
    this.heardThisRun = false
    try { rec.start() } catch { /* already running */ }
  }

  /** processLocally + phrases: feature-detected, wrapped, and dropped for good if the browser refuses them. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private experimental(rec: any) {
    this.biased = false
    if (!localOn) return
    try { rec.processLocally = true } catch { return }
    const Phrase = (window as AnyWin).SpeechRecognitionPhrase
    const list = this.opts.phrases?.filter(Boolean) ?? []
    if (!list.length || this.st.dropPhrases || typeof Phrase !== 'function') return
    try { rec.phrases = list.slice(0, 50).map(p => new Phrase(p, 3)); this.biased = true } catch { this.biased = false }
  }

  private step(e: RecEvent) {
    const { state, action } = recStep(this.st, e)
    const was = this.st.status
    this.st = state
    if (state.status !== was) {
      if (state.status === 'denied') reportMicDenied() // the shared recovery card shows it everywhere
      this.setStatus(state.status)
    }
    if (action.kind === 'stop') { this.active = false; this.clearTimer(); try { this.rec?.abort() } catch { /* ignore */ } }
    else if (action.kind === 'restart') {
      this.clearTimer()
      if (action.delay) this.timer = setTimeout(() => { this.timer = null; this.run() }, action.delay)
      else this.run()
    }
  }

  private setStatus(s: ListenStatus) { this.opts.onStatus?.(s) }
  private clearTimer() { if (this.timer) { clearTimeout(this.timer); this.timer = null } }
  private abort() { this.selfAbort = true; try { this.rec?.abort() } catch { /* ignore */ } }

  text() { return [...this.finals, this.interim].join(' ').replace(/\s+/g, ' ').trim() }
  segments() { return [...this.finals] }
  private emit() { this.onChange(this.text(), this.segments()) }

  /** Forget what was heard so far (e.g. retrying a line). */
  reset() {
    this.finals = []
    this.interim = ''
    this.abort() // restarts via onend
    this.emit()
  }

  stop() {
    live.delete(this)
    const top = stack.at(-1) === this
    const i = stack.indexOf(this)
    if (i >= 0) stack.splice(i, 1)
    this.unsub?.()
    this.unsub = null
    this.active = false
    this.clearTimer()
    const rec = this.rec
    this.rec = null
    try { rec?.stop() } catch { /* ignore */ }
    // A failure stays visible after the stop (the screen may still need to explain why nothing was heard).
    this.setStatus(this.st.status === 'on' ? 'off' : this.st.status)
    if (top) stack.at(-1)?.cover(false)
  }
}

/** Records a clip for the judge. `start()` rejects if the mic can't be opened: callers show the recovery card, never an empty clip. */
export class Recorder {
  private mr: MediaRecorder | null = null
  private chunks: Blob[] = []
  private type = 'audio/webm'
  private release: (() => void) | null = null

  async start() {
    const stream = await micStream() // the app's shared mic: no new permission prompt each time
    const release = holdMic(stream) // a mic swap mid-clip must not cut this recording
    try {
      const type = recorderMime(t => MediaRecorder.isTypeSupported(t), navigator.userAgent) // Safari: audio/mp4
      this.mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
      this.type = this.mr.mimeType || type || this.type
      this.chunks = []
      this.mr.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data) }
      this.mr.start(1000)
    } catch (e) { this.mr = null; release(); throw e }
    this.release = release
  }

  stop(): Promise<Blob> {
    return new Promise(resolve => {
      const done = () => { this.release?.(); this.release = null; resolve(new Blob(this.chunks, { type: this.type })) }
      if (!this.mr || this.mr.state === 'inactive') { done(); return }
      this.mr.onstop = done
      this.mr.stop()
    })
  }
}

export const blobToBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = rej
    r.readAsDataURL(b)
  })
