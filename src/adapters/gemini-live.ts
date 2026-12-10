// Adapter: Gemini Live (gemini-4-live) over WebSocket, authenticated with a one-use token from our server.
// Full duplex: your mic streams the whole time; the server's voice-activity detection decides turns,
// and talking over the agent interrupts it (barge-in).
import { FunctionResponseScheduling, GoogleGenAI, type LiveConnectConfig, type LiveServerMessage, type Session } from '@google/genai'
import type { LiveEvents, LiveOptions, LiveSession, SpeechToSpeech, TokenCheck } from '../ports/speech'
import { PcmCapture, PcmPlayer } from './audio/pcm'
import { canResume, nextHandle } from '../domain/live/resume'
import { feedbackFrom } from '../domain/talk/feedback'
import { SCENE_OPENING } from '../domain/talk/instruction'
import { noteRequest } from '../lib/usage'

type Listeners = { [K in keyof LiveEvents]: Set<LiveEvents[K]> }

/** How long one resume attempt may take before the call ends gracefully. */
const RESUME_TIMEOUT_MS = 10_000
/** A token minted early (prepare) is used only while younger than this; the server gives 60 s to connect. */
export const TOKEN_FRESH_MS = 50_000

/** Ephemeral tokens work on v1alpha only (@google/genai 3.7); must equal LIVE_API_VERSION in server/live.ts (pinned by a test). */
export const LIVE_API_VERSION = 'v1alpha'

type Minted = { token: string; model: string; config: LiveConnectConfig }

async function getToken(opts: LiveOptions, handle?: string): Promise<Minted> {
  const r = await fetch('/api/live/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instruction: opts.instruction, voice: opts.voice, accent: opts.accent, mode: opts.mode ?? 'scene', handle }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error || `token ${r.status}`), { status: r.status })
  return j as Minted
}

// One early token (minted on the call screen's mount), for exactly the options it was minted for. One use.
const tokenKey = (o: LiveOptions) => JSON.stringify([o.instruction, o.voice, o.accent, o.mode ?? 'scene'])
let early: { key: string; at: number; minted: Promise<Minted> } | null = null
function takeEarly(opts: LiveOptions): Promise<Minted> | null {
  const e = early
  early = null
  return e && e.key === tokenKey(opts) && Date.now() - e.at < TOKEN_FRESH_MS ? e.minted : null
}

class GeminiLiveSession implements LiveSession {
  readonly engine = 'live' as const
  private ls: Listeners = { open: new Set(), transcript: new Set(), turn: new Set(), interrupted: new Set(), feedback: new Set(), target: new Set(), input: new Set(), reconnecting: new Set(), resumed: new Set(), error: new Set(), close: new Set() }
  private mic = new PcmCapture()
  private out = new PcmPlayer()
  private s: Session | null = null
  private opts!: LiveOptions // the instruction follows updateInstruction(), so a resume gets the latest
  private gen = 0 // the current connection; callbacks from replaced ones are ignored
  private resumeHandle: string | null = null // newest resumable handle (ADR-003)
  private retrying = false
  private resumes = 0 // successful resumes this call (bounded: each costs a token)
  private hungUp = false
  private spoke = false // did the agent say anything this turn?
  private toolsThisTurn = false

  on<K extends keyof LiveEvents>(event: K, fn: LiveEvents[K]) {
    (this.ls[event] as Set<LiveEvents[K]>).add(fn)
    return () => { (this.ls[event] as Set<LiveEvents[K]>).delete(fn) }
  }
  private emit<K extends keyof LiveEvents>(event: K, ...args: Parameters<LiveEvents[K]>) {
    for (const fn of this.ls[event]) (fn as (...a: Parameters<LiveEvents[K]>) => void)(...args)
  }

  async open(opts: LiveOptions) {
    this.opts = opts
    await this.connect()
    if (this.done) throw new Error('انقطع الاتصال')
    await this.mic.start(b64 => this.s?.sendRealtimeInput({ audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } }))
    // The line died while the mic permission prompt was up: don't leave a live mic behind a dead call.
    if (this.done) { this.mic.stop(); throw new Error('انقطع الاتصال') }
    // The agent opens the conversation (once: never again after a resume).
    this.s?.sendRealtimeInput({ text: opts.opening ?? SCENE_OPENING })
  }

  /** Open a connection (a fresh one, or the same conversation from `handle`) and make it the current one. */
  private async connect(handle?: string) {
    const gen = this.gen + 1
    // The new socket's messages count at once; the old one's stop counting when this one takes over.
    const mine = () => gen >= this.gen && !this.done
    const { token, model, config } = await ((!handle && takeEarly(this.opts)) || getToken(this.opts, handle))
    const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: LIVE_API_VERSION } })
    const s = await ai.live.connect({
      model, config,
      callbacks: {
        onopen: () => { if (mine() && !handle) this.emit('open') },
        onmessage: m => { if (mine()) this.handle(m) },
        onerror: e => { if (mine()) this.emit('error', String((e as ErrorEvent).message || 'connection error'), false) },
        onclose: e => { if (mine()) this.dropped(e.reason, gen) },
      },
    })
    if (this.done) { s.close(); throw new Error('hung up') }
    const old = this.s
    this.gen = gen
    this.s = s
    if (old && old !== s) old.close()
  }

  /** The socket closed or the server said goAway: one resume per drop, else end gracefully. */
  private dropped(reason?: string, gen?: number) {
    if (this.hungUp || this.done) return this.finish()
    // While resuming: the old socket died (stop sending to it). The NEW one closing before setup
    // is handled by connect() rejecting; it must not null the old socket that still carries audio.
    if (this.retrying) { if (gen === this.gen) this.s = null; return }
    if (!canResume({ handle: this.resumeHandle, retrying: this.retrying, hungUp: this.hungUp, resumes: this.resumes })) {
      this.emit('error', reason || 'انقطع الاتصال', true)
      return this.finish()
    }
    void this.resume(reason !== undefined)
  }

  private async resume(socketGone: boolean) {
    this.retrying = true
    if (socketGone) this.s = null // goAway: the old socket still carries audio until the new one is up
    this.emit('reconnecting')
    let timer = 0
    try {
      await Promise.race([
        this.connect(this.resumeHandle!),
        new Promise((_, no) => { timer = window.setTimeout(() => no(new Error('timeout')), RESUME_TIMEOUT_MS) }),
      ])
      this.spoke = false
      this.toolsThisTurn = false
      this.retrying = false
      this.resumes++
      this.updateInstruction(this.opts.instruction) // the latest pressure level, not the opening one
      this.emit('resumed')
    } catch {
      if (this.done) return
      this.emit('error', 'ما قدرتش نرجع للمكالمة', true)
      this.hangup()
    } finally { clearTimeout(timer) }
  }

  private handle(m: LiveServerMessage) {
    const c = m.serverContent
    const now = Date.now()
    for (const p of c?.modelTurn?.parts ?? []) if (p.inlineData?.data) { this.out.play(p.inlineData.data); this.spoke = true }
    if (c?.inputTranscription?.text) this.emit('transcript', { who: 'you', text: c.inputTranscription.text, at: now })
    if (c?.outputTranscription?.text) this.emit('transcript', { who: 'agent', text: c.outputTranscription.text, at: now })
    if (c?.interrupted) { this.out.clear(); this.emit('interrupted') }
    // google_search ran (open mode only): it costs like a request, so it counts in today's budget.
    if (c?.groundingMetadata?.webSearchQueries?.length) noteRequest('google_search', true)
    if (c?.turnComplete) {
      // A turn spent only on silent tool calls leaves you hanging: ask the agent to actually answer.
      if (!this.spoke && this.toolsThisTurn) this.s?.sendRealtimeInput({ text: '(Now reply to the learner aloud, in character.)' })
      else this.emit('turn')
      this.spoke = false
      this.toolsThisTurn = false
    }
    if (m.toolCall?.functionCalls?.length) {
      this.toolsThisTurn = true
      for (const f of m.toolCall.functionCalls) {
        const a = (f.args ?? {}) as Record<string, unknown>
        const fb = f.name === 'note_feedback' ? feedbackFrom(a, now) : null
        if (fb) this.emit('feedback', fb)
        if (f.name === 'target_used' && typeof a.phrase === 'string' && a.phrase) this.emit('target', a.phrase)
      }
      // Acknowledge silently: the agent keeps talking, nothing is said about it.
      this.s?.sendToolResponse({ functionResponses: m.toolCall.functionCalls.map(f => ({ id: f.id, name: f.name, response: { ok: true }, scheduling: FunctionResponseScheduling.SILENT })) })
    }
    this.resumeHandle = nextHandle(this.resumeHandle, m.sessionResumptionUpdate)
    if (m.goAway) this.dropped() // the server will close soon: move to a new connection now
  }

  input() { return 'voice' as const } // Live needs the mic: no mic → the call goes to chain-talk, which can type
  levels() { return { agent: this.out.level(), you: this.mic.muted ? 0 : this.mic.level, mouth: this.out.mouth() } }
  setMuted(v: boolean) {
    this.mic.muted = v
    if (v) this.s?.sendRealtimeInput({ audioStreamEnd: true })
  }
  /** The mic is always open in full duplex: starting a turn just unmutes (talking over Ava interrupts her). */
  startTurn() { this.setMuted(false) }
  /** «خلصت»: end the turn now instead of waiting for 2.5 s of silence. */
  endTurn() { this.s?.sendRealtimeInput({ audioStreamEnd: true }) }
  sendText(text: string) { if (text.trim()) this.s?.sendRealtimeInput({ text }) }
  typeTurn(text: string) {
    const t = text.trim()
    if (!t || !this.s) return
    this.emit('transcript', { who: 'you', text: t, at: Date.now() })
    this.s.sendRealtimeInput({ text: t })
  }
  updateInstruction(text: string) {
    this.opts = { ...this.opts, instruction: text }
    this.s?.sendContextUpdate({ systemInstruction: { parts: [{ text }] } })
  }

  hangup() { this.hungUp = true; this.s?.close(); this.finish() }
  private done = false
  private finish() {
    if (this.done) return // hangup(), a failed resume and the socket's onclose all land here
    this.done = true
    this.mic.stop()
    this.out.close()
    this.s = null
    if (!this.ls.close.size) return
    this.emit('close')
    this.ls.close.clear()
  }
}

export const geminiLive: SpeechToSpeech = {
  id: 'live',
  name: 'Gemini 4 Live',
  /** Mint the token now (the screen's mount): the call then starts instantly, and a refusal (429/502/503) is known early. */
  async prepare(opts): Promise<TokenCheck> {
    const minted = getToken(opts)
    early = { key: tokenKey(opts), at: Date.now(), minted }
    minted.catch(() => { if (early?.minted === minted) early = null })
    try { await minted; return { ok: true } } catch (e) {
      return { ok: false, status: (e as { status?: number }).status, message: (e as Error).message }
    }
  },
  async connect(opts) {
    const s = new GeminiLiveSession()
    try { await s.open(opts) } catch (e) { s.hangup(); throw e }
    return s
  },
}
