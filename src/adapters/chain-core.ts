// The turn-by-turn engine behind «مكالمة خفيفة» (level B, 06 §6.2), free of any transport: chain-talk.ts gives it the
// real ear, brain and voice; tests give it fakes. It speaks the same SpeechToSpeech port and emits the same events as
// Gemini Live, so the review, FSRS and memory never know which engine ran.
// Turn taking: tap the mic to talk, «خلصت» to send (no VAD cut-off: a slow speaker is never interrupted). Tapping
// the mic while Ava talks stops her (barge-in → `interrupted`). No mic → typing, in this same engine.
import type { Feedback, InputMode, LiveEvents, LiveOptions, LiveSession, SpeechToSpeech } from '../ports/speech'
import { feedbackFrom, FEEDBACK_KINDS } from '../domain/talk/feedback'
import { SCENE_OPENING } from '../domain/talk/instruction'
import type { MouthFrame } from '../lib/visemes'

/** Only the last turns go to the model: enough context, small and fast. */
export const HISTORY_TURNS = 12
export const REPLY_MAX_WORDS = 35
export const REPLY_MAX_SENTENCES = 2
/** One turn's thinking budget (askJSON per-request timeout). */
export const THINK_TIMEOUT_MS = 6000
/** This many failed turns in a row (no key, offline, every model down) end the call with its review instead of looping. */
export const MAX_FAILED_TURNS = 3

export type ChainLine = { who: 'you' | 'agent' | 'cue'; text: string }
export type ChainReply = { reply: string; feedback?: Record<string, unknown>[] }

/** What a turn-by-turn engine needs from the outside world (real parts below; fakes in tests). */
export type Ear = {
  /** Start hearing a turn. Rejects when the mic cannot be opened. */
  start(): Promise<void>
  /** Stop and return what was said ('' = nothing heard). */
  stop(): Promise<string>
  /** Stop and throw away. */
  cancel(): void
}
export type ChainDeps = {
  ask(system: string, input: string): Promise<ChainReply>
  say(text: string, voice: string): Promise<void>
  hush(): void
  warm(text: string, voice: string): void
  /** An ear for this call, or null when there is no usable mic (→ typing). */
  ear(): Promise<Ear | null>
  /** The voice's lip shape this frame (lib/visemes), if the voice can be heard. */
  mouth?(): MouthFrame
}

export const CHAIN_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: `what Ava says aloud: at most ${REPLY_MAX_SENTENCES} short sentences, at most ${REPLY_MAX_WORDS} words` },
    feedback: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: [...FEEDBACK_KINDS] },
          said: { type: 'string' },
          better: { type: 'string' },
          why_ar: { type: 'string' },
          severity: { type: 'integer', minimum: 1, maximum: 3 },
        },
        required: ['kind', 'said', 'better', 'severity'],
      },
    },
  },
  required: ['reply'],
} as const

/** Appended to the composed instruction: the same Ava, adapted to a text relay with no tools. */
export const CHAIN_RULES = [
  'THIS CALL IS TURN BY TURN: your reply is read aloud by a voice, then the learner answers.',
  `- "reply": what you say aloud. At most ${REPLY_MAX_SENTENCES} short sentences and ${REPLY_MAX_WORDS} words. Plain spoken text: no emojis, lists or stage directions.`,
  '- There are no tools here. Every correction you would log with note_feedback goes into "feedback" instead (same fields and severity). Ignore target_used and google_search.',
  '- Lines marked CUE come from the app, not from the learner\'s mouth: follow them without mentioning them.',
].join('\n')

/** ≤2 sentences, ≤35 words: the model is asked to, this makes sure. */
export function capReply(text: string): string {
  const sentences = splitSentences(text).slice(0, REPLY_MAX_SENTENCES)
  const words = sentences.join(' ').split(/\s+/).filter(Boolean)
  return words.length <= REPLY_MAX_WORDS ? words.join(' ') : `${words.slice(0, REPLY_MAX_WORDS).join(' ').replace(/[,;:]$/, '')}…`
}

/** Sentences to speak one by one (the next one is fetched while this one plays). */
// Only punctuation FOLLOWED BY A SPACE ends a sentence: "3.5 hours" stays whole.
export const splitSentences = (text: string) =>
  text.replace(/\s+/g, ' ').trim().replace(/([.!?…]+["')\]]*) /g, '$1\n').split('\n').map(s => s.trim()).filter(Boolean)

/** The conversation so far, as the model reads it. */
export function renderHistory(lines: readonly ChainLine[]): string {
  const who = { you: 'Learner', agent: 'Ava', cue: 'CUE' } as const
  const recent = lines.slice(-HISTORY_TURNS).map(l => `${who[l.who]}: ${l.who === 'cue' ? l.text : l.text.replace(/\s+/g, ' ').trim()}`)
  return `CONVERSATION SO FAR:\n${recent.join('\n')}\n\nWrite Ava's next turn as JSON.`
}

/** Gemini Live voices → the free neural voices our TTS server offers (same gender, closest accent). */
const MALE = new Set(['Puck', 'Charon', 'Fenrir', 'Alnilam', 'Algieba', 'Achird', 'Algenib'])
export function edgeVoiceFor(voice: string, accent: string): string {
  const gb = accent === 'en-GB'
  if (MALE.has(voice)) return gb ? 'en-GB-RyanNeural' : 'en-US-AndrewNeural'
  return gb ? 'en-GB-SoniaNeural' : 'en-US-AvaNeural'
}

type Listeners = { [K in keyof LiveEvents]: Set<LiveEvents[K]> }
/** `hearing` = the turn was sent and is being transcribed. */
type Phase = 'idle' | 'listening' | 'hearing' | 'thinking' | 'speaking'

export class ChainTalkSession implements LiveSession {
  readonly engine = 'chain' as const
  private ls: Listeners = { open: new Set(), transcript: new Set(), turn: new Set(), interrupted: new Set(), feedback: new Set(), target: new Set(), input: new Set(), reconnecting: new Set(), resumed: new Set(), error: new Set(), close: new Set() }
  private lines: ChainLine[] = []
  private phase: Phase = 'idle'
  private mode: InputMode
  private muted = false
  private done = false
  /** Bumped by anything that makes the reply in flight stale (barge-in, a new turn, hang-up). */
  private gen = 0
  private failed = 0
  private instruction: string
  private readonly voice: string

  constructor(private deps: ChainDeps, private ear: Ear | null, opts: LiveOptions) {
    this.mode = ear ? 'voice' : 'typing'
    this.instruction = opts.instruction
    this.voice = edgeVoiceFor(opts.voice, opts.accent)
  }

  /** After the caller has attached its listeners: say hello. */
  begin(opening: string) {
    if (this.done) return
    this.emit('open')
    if (this.mode === 'typing') this.emit('input', 'typing')
    this.lines.push({ who: 'cue', text: opening })
    void this.think()
  }

  on<K extends keyof LiveEvents>(event: K, fn: LiveEvents[K]) {
    (this.ls[event] as Set<LiveEvents[K]>).add(fn)
    return () => { (this.ls[event] as Set<LiveEvents[K]>).delete(fn) }
  }
  private emit<K extends keyof LiveEvents>(event: K, ...args: Parameters<LiveEvents[K]>) {
    for (const fn of this.ls[event]) (fn as (...a: Parameters<LiveEvents[K]>) => void)(...args)
  }

  input() { return this.mode }
  levels() {
    const mouth = this.phase === 'speaking' ? this.deps.mouth?.() : undefined
    return { agent: this.phase === 'speaking' ? Math.max(0.05, mouth?.open ?? 0.6) : 0, you: this.phase === 'listening' && !this.muted ? 0.5 : 0, mouth }
  }
  setMuted(muted: boolean) {
    this.muted = muted
    if (muted && this.phase === 'listening') { this.ear?.cancel(); this.phase = 'idle' }
  }

  /** Cut Ava off (her voice and any reply still being written). */
  private cutIn() {
    if (this.phase !== 'speaking' && this.phase !== 'thinking') return
    this.gen++
    this.deps.hush()
    this.phase = 'idle'
    this.emit('interrupted')
  }

  startTurn() {
    if (this.done || this.mode === 'typing' || this.phase === 'listening' || this.phase === 'hearing' || !this.ear) return
    this.cutIn()
    this.muted = false
    this.phase = 'listening'
    const ear = this.ear
    ear.start().catch(() => {
      if (this.done) return
      this.phase = 'idle'
      this.ear = null
      this.toTyping()
    })
  }

  async endTurn() {
    if (this.done || this.phase !== 'listening' || !this.ear) return
    this.phase = 'hearing'
    const my = this.gen
    const said = await this.ear.stop().then(t => t.trim(), () => '')
    if (this.done || my !== this.gen) return
    if (!said) {
      this.phase = 'idle'
      this.emit('error', 'ما سمعتش شي، عاود وانت ضاغط المايك', false)
      return
    }
    this.learner(said, true)
  }

  sendText(text: string) {
    const t = text.trim()
    if (this.done || !t) return
    this.stopListening()
    this.cutIn()
    this.lines.push({ who: 'cue', text: t })
    void this.think()
  }

  typeTurn(text: string) {
    const t = text.trim()
    if (this.done || !t) return
    this.stopListening()
    this.cutIn()
    this.learner(t, true)
  }

  updateInstruction(text: string) { this.instruction = text }

  hangup() {
    if (this.done) return
    this.done = true
    this.gen++
    this.deps.hush()
    this.ear?.cancel()
    this.emit('close')
    for (const k of Object.keys(this.ls) as (keyof LiveEvents)[]) this.ls[k].clear()
  }

  private stopListening() {
    if (this.phase === 'listening') { this.ear?.cancel(); this.phase = 'idle' }
  }

  private toTyping() {
    if (this.mode === 'typing') return
    this.mode = 'typing'
    this.emit('input', 'typing')
  }

  private learner(text: string, shown: boolean) {
    if (shown) this.emit('transcript', { who: 'you', text, at: Date.now() })
    this.lines.push({ who: 'you', text })
    void this.think()
  }

  private async think() {
    const my = ++this.gen
    this.phase = 'thinking'
    let r: ChainReply
    try {
      r = await this.deps.ask(`${this.instruction}\n\n${CHAIN_RULES}`, renderHistory(this.lines))
    } catch {
      if (my !== this.gen || this.done) return
      this.phase = 'idle'
      if (++this.failed >= MAX_FAILED_TURNS) {
        this.emit('error', 'إيفا ما قدرتش ترد، الاتصال ضعيف توا. نكمّلو بعدين', true)
        this.hangup()
        return
      }
      this.emit('error', 'إيفا ما ردّتش هالمرة، عاود قولها', false)
      return
    }
    this.failed = 0
    if (my !== this.gen || this.done) return
    const at = Date.now()
    for (const f of (r.feedback ?? []).map(x => feedbackFrom(x, at)).filter((x): x is Feedback => !!x)) this.emit('feedback', f)
    const reply = capReply(String(r.reply ?? ''))
    if (!reply) { this.phase = 'idle'; this.emit('turn'); return }
    this.lines.push({ who: 'agent', text: reply })
    this.phase = 'speaking'
    const parts = splitSentences(reply)
    for (let i = 0; i < parts.length; i++) {
      if (my !== this.gen || this.done) return
      if (parts[i + 1]) this.deps.warm(parts[i + 1], this.voice)
      this.emit('transcript', { who: 'agent', text: (i ? ' ' : '') + parts[i], at: Date.now() })
      await this.deps.say(parts[i], this.voice).catch(() => {})
    }
    if (my !== this.gen || this.done) return
    this.phase = 'idle'
    this.emit('turn')
  }
}

/** A chain-talk engine over any parts (tests pass fakes). */
export function makeChainTalk(deps: ChainDeps): SpeechToSpeech {
  return {
    id: 'chain',
    name: 'مكالمة خفيفة',
    async connect(opts) {
      const s = new ChainTalkSession(deps, await deps.ear().catch(() => null), opts)
      // Start on the next task, once the caller has attached its listeners.
      setTimeout(() => s.begin(opts.opening ?? SCENE_OPENING), 0)
      return s
    },
  }
}
