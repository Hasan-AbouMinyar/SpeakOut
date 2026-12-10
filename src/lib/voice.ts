// The reading model: a clear English voice that reads a line and reports which word it is on,
// so the page can light that word up (see + hear at the same moment).
import { useCallback, useEffect, useRef, useState } from 'react'
import { safeGet, safeSet } from './prefs'
import { getSpeed, speedToRate } from './storage'
import { MouthReader, REST, type MouthFrame } from './visemes'

/**
 * Named reading speeds (browser-style rates: 0.92 ≈ natural). Callers use these instead of pasted numbers.
 * `normal` is the fallback only: speak() without a rate uses the learner's saved speed (Settings).
 */
export const RATE = {
  crawl: 0.5, // one word, pulled apart
  syllable: 0.7, // a syllable / a sound on its own
  slow: 0.74, // "slower" replay of a line
  slowWord: 0.8, // a word typed / drilled
  word: 0.85, // a single word heard in passing
  normal: 0.92,
} as const
export type RateName = keyof typeof RATE

type Listener = (speaking: boolean) => void
const listeners = new Set<Listener>()
/** The live recognizer pauses while the model speaks, so it never "hears" the app's own voice. */
export const onSpeaking = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const notify = (v: boolean) => listeners.forEach(l => l(v))

const browserTts = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const ttsSupported = () => typeof window !== 'undefined' // pro voice plays as audio; browser voice is the fallback

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null
function voices() {
  return (voicesReady ??= new Promise(res => {
    const v = speechSynthesis.getVoices()
    if (v.length) return res(v)
    speechSynthesis.onvoiceschanged = () => res(speechSynthesis.getVoices())
    setTimeout(() => res(speechSynthesis.getVoices()), 1500)
  }))
}

// Natural-sounding voices first. Local voices report word boundaries; most network voices do not.
const GOOD = /(Samantha|Ava|Allison|Aria|Jenny|Guy|Natural|Enhanced|Premium|Daniel|Karen|Serena|Google US English|Google UK English)/i
export async function bestVoice(): Promise<SpeechSynthesisVoice | null> {
  const all = (await voices()).filter(v => /^en[-_]/i.test(v.lang))
  const score = (v: SpeechSynthesisVoice) =>
    (GOOD.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (/en[-_]US/i.test(v.lang) ? 1 : 0) + (/compact|novelty|bad news|bells|whisper|zarvox|bubbles/i.test(v.name) ? -10 : 0)
  return all.sort((a, b) => score(b) - score(a))[0] ?? null
}

/** Char offset where each word starts, so a boundary event maps to a word index. */
function wordStarts(text: string) {
  const starts: number[] = []
  const re = /\S+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) starts.push(m.index)
  return starts
}

let token = 0

export function stopSpeaking() {
  token++
  if (browserTts()) speechSynthesis.cancel()
  if (audio) { audio.pause(); audio = null }
  if (raf) cancelAnimationFrame(raf)
  notify(false)
}

// ---------- Professional voice (Microsoft neural / ElevenLabs via the local server) ----------

type ProWord = { text: string; start: number; end: number }
type ProWire = { audio: string; mime: string; words: ProWord[]; engine: string }
/** The decoded clip: audio held once as a Blob (object URL), not a base64 string per play. */
type Pro = { blob: Blob; url: string; words: ProWord[]; engine: string; revoked?: boolean }

const VOICE_KEY = 'the-run-voice'
export const getVoice = () => safeGet(VOICE_KEY) || 'en-US-AvaNeural'
export const setVoice = (v: string) => safeSet(VOICE_KEY, v)

let audio: HTMLAudioElement | null = null
let raf = 0

// Lip sync for the reading voice: each clip is routed through one analyser (only while the audio context runs, so a
// clip can never go silent behind a suspended context) and voiceMouth() reads the mouth shape from its sound.
let lipCtx: AudioContext | null = null
let lips: MouthReader | null = null
let lipNode: AnalyserNode | null = null
function hearLips(el: HTMLAudioElement) {
  try {
    if (typeof AudioContext === 'undefined') return
    lipCtx ??= new AudioContext()
    if (lipCtx.state !== 'running') { void lipCtx.resume().catch(() => {}); return }
    if (!lipNode) { lipNode = lipCtx.createAnalyser(); lipNode.fftSize = 1024; lipNode.connect(lipCtx.destination); lips = new MouthReader(lipNode) }
    lipCtx.createMediaElementSource(el).connect(lipNode)
  } catch { /* no lip sync for this clip; it still plays */ }
}
/** The reading voice's mouth this frame (rest when nothing plays through the analyser). */
export const voiceMouth = (): MouthFrame => (audio && lips ? lips.read() : REST)
let proDownUntil = 0 // no local voice server at all (not running / no /api/tts): browser voice for a minute
/** How many decoded clips stay in memory; the oldest is dropped (and its object URL revoked) past this. */
export const PRO_CACHE_MAX = 40
const proCache = new Map<string, Promise<Pro>>()
let playingUrl = '' // never revoke the clip that is playing right now

function toPro(w: ProWire): Pro {
  const bin = atob(w.audio)
  const blob = new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: w.mime })
  return { blob, url: URL.createObjectURL(blob), words: w.words, engine: w.engine }
}

function evict() {
  while (proCache.size > PRO_CACHE_MAX) {
    const [k, p] = proCache.entries().next().value as [string, Promise<Pro>]
    proCache.delete(k)
    p.then(pro => { if (pro.url !== playingUrl) { pro.revoked = true; URL.revokeObjectURL(pro.url) } }, () => {})
  }
}

/** The voice server is not there at all (as opposed to one slow or failed line). */
class NoServer extends Error {}

function fetchPro(text: string, rate: number, voice = getVoice()): Promise<Pro> {
  const k = `${voice}|${rate}|${text}`
  const hit = proCache.get(k)
  if (hit) { proCache.delete(k); proCache.set(k, hit); return hit } // most recently used goes last
  const p = fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice, rate }) })
    .catch(() => Promise.reject(new NoServer('tts unreachable')))
    .then(r => (r.ok ? (r.json() as Promise<ProWire>) : Promise.reject(r.status === 404 ? new NoServer('no /api/tts') : new Error(`tts ${r.status}`))))
    .then(toPro)
  p.catch(() => proCache.delete(k))
  proCache.set(k, p)
  evict()
  return p
}

/** The native recording of a line (same voice as Listen), for comparing your melody with it. */
export async function nativeClip(text: string): Promise<Blob | null> {
  try {
    return (await fetchPro(text, 1)).blob
  } catch { return null }
}

/** Warm the cache so the line plays instantly when you press listen. */
export const prefetchSpeech = (text: string, rate = 1, voice?: string) => { if (text.trim()) fetchPro(text, rate, voice).catch(() => {}) }

/** Map the engine's words (no punctuation) onto the page's whitespace-separated words. */
function tokenIndexes(text: string, words: ProWord[]) {
  const toks = text.split(/\s+/).filter(Boolean).map(t => t.toLowerCase().replace(/[^a-z0-9']/g, ''))
  const out: number[] = []
  let j = 0
  for (const w of words) {
    const n = w.text.toLowerCase().replace(/[^a-z0-9']/g, '')
    if (!n) { out.push(-1); continue }
    let k = j
    while (k < toks.length && !(toks[k] === n || toks[k].startsWith(n) || n.startsWith(toks[k]))) k++
    if (k < toks.length) { out.push(k); j = k + 1 } else out.push(Math.min(j, toks.length - 1))
  }
  return out
}

async function speakPro(text: string, rate: number, onWord: ((i: number) => void) | undefined, my: number, voice?: string) {
  const pro = await fetchPro(text, rate, voice)
  if (my !== token) return
  // Evicted while we waited (many prefetches at once): play from the Blob with a fresh URL, freed after.
  const fresh = pro.revoked ? URL.createObjectURL(pro.blob) : ''
  const el = new Audio(fresh || pro.url)
  hearLips(el)
  audio = el
  playingUrl = fresh || pro.url
  const idx = tokenIndexes(text, pro.words)
  await new Promise<void>((resolve, reject) => {
    let last = -2
    const tick = () => {
      if (audio !== el) return
      const t = el.currentTime
      let w = -1
      for (let i = 0; i < pro.words.length; i++) if (pro.words[i].start <= t + 0.04) w = i
      const tokIdx = w >= 0 ? idx[w] : 0
      if (tokIdx !== last) { last = tokIdx; onWord?.(tokIdx) }
      raf = requestAnimationFrame(tick)
    }
    el.onplay = () => { notify(true); tick() }
    el.onended = () => resolve()
    el.onpause = () => resolve() // stopped by stopSpeaking()
    el.onerror = () => reject(new Error('audio error'))
    el.play().catch(reject)
  }).finally(() => { if (fresh) URL.revokeObjectURL(fresh) })
}

/**
 * Speak `text`. onWord(i) fires as word i is spoken (i = index among whitespace-separated words).
 * Resolves when finished or interrupted.
 */
export async function speak(text: string, opts: { rate?: number; onWord?: (i: number) => void; voice?: string } = {}) {
  if (!text.trim()) return
  // No rate from the caller: the learner's speed from Settings (4D).
  opts = { ...opts, rate: opts.rate ?? speedToRate(getSpeed()) }
  stopSpeaking()
  const my = ++token
  // The model's voice always comes first. One failed line (a slow network, the voice service busy) is tried
  // again; the browser voice is only the last resort for that one line, and it takes over for a minute only
  // when the local voice server is not running at all.
  if (Date.now() > proDownUntil) {
    // Callers pass browser-style rates (0.92 ≈ normal); the neural voice is natural at 1.0.
    const r = Math.round(Math.min(1.1, (opts.rate ?? RATE.normal) / RATE.normal) * 20) / 20
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      try {
        await speakPro(text, r, opts.onWord, my, opts.voice)
        if (my === token) { opts.onWord?.(-1); notify(false); if (raf) cancelAnimationFrame(raf); audio = null }
        return
      } catch (e) {
        if (my !== token) return
        if (e instanceof NoServer) { proDownUntil = Date.now() + 60_000; break }
      }
    }
  }
  return speakBrowser(text, opts, my)
}

/** Fallback: the browser's own voice. */
async function speakBrowser(text: string, opts: { rate?: number; onWord?: (i: number) => void }, my: number) {
  if (!browserTts()) return
  const voice = await bestVoice()
  if (my !== token) return
  const starts = wordStarts(text)
  const rate = opts.rate ?? RATE.normal
  const u = new SpeechSynthesisUtterance(text)
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? 'en-US'
  u.rate = rate

  let gotBoundary = false
  let timer: ReturnType<typeof setInterval> | null = null
  const wordAt = (char: number) => { let i = 0; while (i + 1 < starts.length && starts[i + 1] <= char) i++; return i }

  return new Promise<void>(resolve => {
    const finish = () => {
      if (timer) clearInterval(timer)
      if (my === token) { opts.onWord?.(-1); notify(false) }
      resolve()
    }
    u.onstart = () => {
      notify(true)
      opts.onWord?.(0)
      // Voices without boundary events: move the highlight by estimated timing instead.
      setTimeout(() => {
        if (gotBoundary || my !== token) return
        const words = text.split(/\s+/).filter(Boolean)
        const weights = words.map(w => w.replace(/[^a-z']/gi, '').length + 2)
        const total = weights.reduce((a, b) => a + b, 0)
        const ms = (words.length * 380) / rate
        const t0 = Date.now() - 300
        timer = setInterval(() => {
          const p = ((Date.now() - t0) / ms) * total
          let acc = 0, i = 0
          while (i < weights.length - 1 && acc + weights[i] < p) acc += weights[i++]
          opts.onWord?.(i)
        }, 60)
      }, 300)
    }
    u.onboundary = e => {
      if (e.name && e.name !== 'word') return
      gotBoundary = true
      opts.onWord?.(wordAt(e.charIndex))
    }
    u.onend = finish
    u.onerror = finish
    speechSynthesis.speak(u)
  })
}

/**
 * A play button's view of the voice: `playing` is true while THIS hook's line is being spoken (another button
 * starting cuts it off and clears it). `toggle` plays, or stops when already playing. Stops on unmount.
 */
export function useSpeak() {
  const [playing, setPlaying] = useState(false)
  const mine = useRef(0) // the voice token of this hook's current line
  const alive = useRef(true)

  const play = useCallback(async (text: string, opts: { rate?: number; onWord?: (i: number) => void; voice?: string } = {}) => {
    if (!text.trim()) return
    const p = speak(text, opts)
    mine.current = token // speak() took its token synchronously (stopSpeaking + ++token run before any await)
    const my = mine.current
    if (alive.current) setPlaying(true)
    try { await p } finally { if (alive.current && mine.current === my) setPlaying(false) }
  }, [])

  const stop = useCallback(() => {
    if (mine.current === token) stopSpeaking()
    mine.current = 0
    setPlaying(false)
  }, [])

  const toggle = useCallback((text: string, opts?: { rate?: number; onWord?: (i: number) => void; voice?: string }) => {
    if (playing) stop(); else void play(text, opts).catch(() => {})
  }, [playing, play, stop])

  // Someone else took the voice: this button is no longer playing.
  useEffect(() => onSpeaking(v => { if (!v && mine.current !== token) setPlaying(false) }), [])
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; if (mine.current && mine.current === token) stopSpeaking() }
  }, [])

  return { playing, play, stop, toggle }
}
