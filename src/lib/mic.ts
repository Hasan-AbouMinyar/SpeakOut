// The app's own microphone: one stream for the whole site (asked once, reused everywhere),
// cleaned up by the browser's echo cancellation / noise suppression, plus a live input level for the UI.
// MicHealth (ADR-001): the stream is re-acquired when its track ends or the set of mics changes, and one shared
// state (ok | denied | lost | none) feeds the single recovery card on every screen.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { HEALTHY, deriveMicState, inputsChanged, micErrorState, type MicFacts, type MicState } from '../domain/mic/health'

export type { MicState } from '../domain/mic/health'

const CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
}

let stream: Promise<MediaStream> | null = null // the request in flight, or the one that gave `current`
let current: MediaStream | null = null
let inputs: string[] | null = null // mic ids when `current` was opened (null = unknown)

// ---- shared state ----
let facts: MicFacts = HEALTHY
let state: MicState = 'ok'
const watchers = new Set<() => void>()
const interrupted = new Set<AudioContext>()
function setFacts(f: Partial<MicFacts>) {
  facts = { ...facts, ...f, interrupted: interrupted.size > 0 }
  const s = deriveMicState(facts)
  if (s !== state) { state = s; watchers.forEach(w => w()) }
}
export const micState = () => state
export const onMicState = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn) } }
/** The Web Speech recognizer was refused the mic: same permission, same card. */
export const reportMicDenied = () => setFacts({ error: 'denied' })

// ---- the stream ----
const swaps = new Set<(s: MediaStream) => void>()
/** Live consumers (level meter, call capture) re-wire their source when a new stream replaces the old one. */
export const onMicSwap = (fn: (s: MediaStream) => void) => { swaps.add(fn); return () => { swaps.delete(fn) } }

const stale = (s: MediaStream) => facts.muted || s.getAudioTracks().every(t => t.readyState === 'ended')

export function micStream(): Promise<MediaStream> {
  if (stream && !(current && stale(current))) return stream
  return acquire()
}

let outgoing: MediaStream | null = null // the stream being replaced, until the new one arrives

function acquire(): Promise<MediaStream> {
  if (current) outgoing = current
  current = null
  listenForDevices()
  // No mediaDevices (insecure http page, very old browser): reject like "no mic" instead of throwing synchronously.
  const ask: Promise<MediaStream> = navigator.mediaDevices?.getUserMedia
    ? navigator.mediaDevices.getUserMedia(CONSTRAINTS)
    : Promise.reject(Object.assign(new Error('mediaDevices unavailable'), { name: 'NotFoundError' }))
  const p: Promise<MediaStream> = ask.then(s => {
    if (stream !== p && stream) { stopTracks(s); return stream } // a newer request replaced this one
    current = s
    for (const t of s.getAudioTracks()) watchTrack(s, t)
    setFacts({ error: null, ended: false, muted: s.getAudioTracks().some(t => t.muted) })
    void snapshotInputs().then(ids => { if (current === s) inputs = ids })
    const prev = outgoing
    outgoing = null
    if (prev && prev !== s) { swaps.forEach(f => f(s)); retire(prev) }
    return s
  }, (e: unknown) => {
    if (stream !== p) { if (stream) return stream; throw e } // a newer request owns the outcome
    const prev = outgoing
    outgoing = null
    // A re-acquire failed but the old mic still works (e.g. after a devicechange): keep using it, and so do the callers.
    if (prev && !stale(prev)) { current = prev; return prev }
    stream = null // ask again next time
    if (prev) retire(prev)
    setFacts({ error: micErrorState(e) })
    throw e
  })
  p.catch(() => {}) // callers handle it; the shared state already says what went wrong
  stream = p
  return p
}

/** Ask again now (the recovery card's button). */
export function retryMic(): Promise<MediaStream> {
  resumeAll() // an iOS-interrupted meter / call context counts as "lost" too
  stream = null
  return acquire()
}

function watchTrack(s: MediaStream, t: MediaStreamTrack) {
  // Unplugged / revoked: drop it and ask for the mic again straight away.
  t.addEventListener('ended', () => {
    if (current !== s) return
    setFacts({ ended: true })
    retryMic().catch(() => {})
  })
  // iOS mutes the track while a phone call / Siri / another app holds the mic; the next request re-acquires.
  t.addEventListener('mute', () => { if (current === s) setFacts({ muted: true }) })
  t.addEventListener('unmute', () => { if (current === s) setFacts({ muted: false }) })
}

// A Recorder keeps its own stream alive until it stops (a new stream mid-recording would split the clip).
const holds = new Map<MediaStream, number>()
const retired = new Set<MediaStream>()
const stopTracks = (s: MediaStream) => s.getTracks().forEach(t => t.stop())
function retire(s: MediaStream) { if (holds.get(s)) retired.add(s); else stopTracks(s) }
export function holdMic(s: MediaStream) {
  holds.set(s, (holds.get(s) ?? 0) + 1)
  let done = false
  return () => {
    if (done) return
    done = true
    const n = (holds.get(s) ?? 1) - 1
    if (n > 0) { holds.set(s, n); return }
    holds.delete(s)
    if (retired.delete(s)) stopTracks(s)
  }
}

async function snapshotInputs(): Promise<string[] | null> {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').map(d => d.deviceId) }
  catch { return null }
}

let devicesWatched = false
let deviceTimer = 0
function listenForDevices() {
  if (devicesWatched || !navigator.mediaDevices?.addEventListener) return
  devicesWatched = true
  // A headset plugged in or out: once the list of mics really changed, take the (new) default mic.
  navigator.mediaDevices.addEventListener('devicechange', () => {
    clearTimeout(deviceTimer)
    deviceTimer = window.setTimeout(async () => {
      if (!current) return
      const now = await snapshotInputs()
      if (!now || !current) return
      // No baseline yet (Safari fires devicechange right after the permission prompt): take one, don't re-ask.
      if (!inputs) { inputs = now; return }
      if (inputsChanged(inputs, now)) { inputs = now; retryMic().catch(() => {}) }
    }, 300)
  })
}

// ---- iOS: AudioContexts reading the mic can be "interrupted" (a call, Siri) ----
const watched = new Set<AudioContext>()
let resumeHooked = false
function resumeAll() {
  for (const c of watched) {
    if (c.state === 'closed') { watched.delete(c); continue }
    if (c.state !== 'running') c.resume().catch(() => {})
  }
}
/** Report this mic context's interruptions to MicHealth and resume it on the next tap / return to the tab. */
export function watchContext(ctx: AudioContext) {
  watched.add(ctx)
  ctx.addEventListener('statechange', () => {
    if ((ctx.state as string) === 'interrupted') interrupted.add(ctx); else interrupted.delete(ctx)
    if (ctx.state === 'closed') watched.delete(ctx)
    setFacts({})
  })
  if (!resumeHooked) {
    resumeHooked = true
    addEventListener('pointerdown', resumeAll, { passive: true })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resumeAll() })
  }
}

/** The shared mic state for any screen, plus the recovery action. */
export function useMicHealth() {
  const s = useSyncExternalStore(onMicState, micState, micState)
  return { state: s, retry: () => retryMic().then(() => true, () => false) }
}

// ---- live level for the UI ----
let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let source: MediaStreamAudioSourceNode | null = null

async function getAnalyser() {
  if (analyser) return analyser
  const s = await micStream()
  if (analyser) return analyser
  ctx = new AudioContext()
  watchContext(ctx)
  analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  analyser.smoothingTimeConstant = 0.6
  const plug = (m: MediaStream) => { source?.disconnect(); source = ctx!.createMediaStreamSource(m); source.connect(analyser!) }
  plug(s)
  onMicSwap(plug)
  return analyser
}

/** Live voice level 0–1 (and a few band heights for a waveform), only while `active`. */
export function useMicLevel(active: boolean, bands = 5) {
  const [level, setLevel] = useState(0)
  const [bars, setBars] = useState<number[]>(() => Array(bands).fill(0))
  useEffect(() => {
    if (!active) { setLevel(0); setBars(Array(bands).fill(0)); return }
    let raf = 0
    let alive = true
    getAnalyser().then(a => {
      if (!alive) return
      if (ctx?.state === 'suspended') ctx.resume()
      const time = new Uint8Array(a.fftSize)
      const freq = new Uint8Array(a.frequencyBinCount)
      const loop = () => {
        a.getByteTimeDomainData(time)
        let sum = 0
        for (const v of time) { const x = (v - 128) / 128; sum += x * x }
        const rms = Math.sqrt(sum / time.length)
        setLevel(Math.min(1, rms * 4))
        a.getByteFrequencyData(freq)
        // Voice lives in the low bins: split ~80–3000 Hz into `bands` columns.
        const top = Math.floor(freq.length * 0.25)
        const step = Math.max(1, Math.floor(top / bands))
        setBars(Array.from({ length: bands }, (_, i) => {
          let m = 0
          for (let k = i * step; k < (i + 1) * step; k++) m = Math.max(m, freq[k])
          return m / 255
        }))
        raf = requestAnimationFrame(loop)
      }
      loop()
    }).catch(() => {})
    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [active, bands])
  return { level, bars }
}

// ---- quick mic check (FirstRun, Settings) ----
/** Pure: a voice was heard when the level stayed above `floor` for `need` frames in a row (one cough is not enough). */
export function heardVoice(levels: readonly number[], floor = 0.12, need = 6) {
  let run = 0
  for (const l of levels) { run = l >= floor ? run + 1 : 0; if (run >= need) return true }
  return false
}

/** Opens the shared mic while `active` and reports whether a voice came through (latches true until `active` goes off). */
export function useMicCheck(active: boolean) {
  const { level, bars } = useMicLevel(active, 7)
  const health = useMicHealth()
  const [seen, setSeen] = useState<{ levels: number[]; heard: boolean }>({ levels: [], heard: false })
  if (!active && (seen.heard || seen.levels.length)) setSeen({ levels: [], heard: false })
  else if (active && !seen.heard && level > 0 && seen.levels.at(-1) !== level) {
    const levels = [...seen.levels.slice(-30), level]
    setSeen({ levels, heard: heardVoice(levels) })
  }
  return { level, bars, heard: seen.heard, state: health.state, retry: health.retry }
}
