// Adapter for the Judge port (ADR-011): Gemini verbatim transcription first, Groq Whisper when Gemini is
// busy, rate-limited (429) or down. One chain for the whole app; callers never choose a model.
import type { Heard, Judge, JudgeEngine, JudgeOptions, Word } from '../ports/judge'
import { geminiHear, groqHear, serverStatus } from '../lib/gemini'
import { load } from '../lib/store'

const MAX_HINTS = 12
const MAX_HINT_WORDS = 6
/** Whisper reads at most ~224 prompt tokens; ~400 chars of short chunks stays well under. */
const MAX_PROMPT_CHARS = 400

/** Target chunks → a short, clean, de-duplicated list (English letters only; nothing else leaves the device). */
export function cleanHints(hints: readonly string[] = []): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  let chars = 0
  for (const raw of hints) {
    const h = raw.replace(/[^A-Za-z' -]+/g, ' ').replace(/\s+/g, ' ').trim()
    const words = h.split(' ').filter(Boolean).length
    const key = h.toLowerCase()
    if (!/[a-z]/i.test(h) || words > MAX_HINT_WORDS || seen.has(key)) continue
    if (chars + h.length + 2 > MAX_PROMPT_CHARS) continue // a shorter hint later may still fit
    seen.add(key)
    out.push(h)
    chars += h.length + 2
    if (out.length === MAX_HINTS) break
  }
  return out
}

/** Whisper's `prompt` is "previous text": a plain sentence listing the chunks nudges their spelling. */
export const whisperPrompt = (hints: string[]) => (hints.length ? `${hints.join(', ')}.` : '')

const norm = (s: string) => s.toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Whisper is known to "hear" its prompt on silence or noise. If the transcript is nothing but the hint
 * chunks, it would hand the learner credit for targets they never said, so the caller re-asks without hints.
 */
export function echoesHints(text: string, hints: string[]): boolean {
  const t = norm(text)
  if (!t || !hints.length) return false
  const toks = t.split(' ')
  const chunks = hints.map(h => norm(h).split(' ')).filter(c => c[0])
  // Walk the transcript: every position must start one of the hint chunks (no lookbehind: old Safari).
  for (let i = 0; i < toks.length;) {
    const c = chunks.find(c => c.every((w, k) => toks[i + k] === w))
    if (!c) return false
    i += c.length
  }
  return true
}

type Transcript = { text: string; words: Word[] }
type Engine = { name: JudgeEngine; hear(audio: Blob, hints: string[]): Promise<Transcript> }

export type JudgeChain = {
  primary: Engine
  backup: Engine
  /** Whether the backup can be used at all (e.g. a Groq key is set on this machine). */
  backupReady: () => Promise<boolean>
}

/** The fallback chain, free of any transport (unit-tested with fake engines). */
export function makeJudge(chain: JudgeChain): Judge {
  return {
    async hear(audio: Blob, opts: JudgeOptions = {}): Promise<Heard> {
      const hints = cleanHints(opts.hints)
      try {
        return { ...(await chain.primary.hear(audio, hints)), engine: chain.primary.name }
      } catch (e) {
        if (!(await chain.backupReady().catch(() => false))) throw e
        return { ...(await chain.backup.hear(audio, hints)), engine: chain.backup.name }
      }
    },
  }
}

const DEFAULT_MODEL = 'gemini-3.5-transcribe'
const modelFromSettings = () => {
  try { return load().transcribeModel || DEFAULT_MODEL } catch { return DEFAULT_MODEL }
}

const live = (model: () => string): Judge => makeJudge({
  primary: { name: 'gemini', hear: (audio, hints) => geminiHear(model(), audio, hints) },
  backup: {
    name: 'groq',
    async hear(audio, hints) {
      const heard = await groqHear(audio, whisperPrompt(hints))
      return hints.length && echoesHints(heard.text, hints) ? groqHear(audio) : heard
    },
  },
  backupReady: () => serverStatus().then(s => s.hasGroq),
})

/** The app's judge. The Gemini model comes from Settings (advanced), never from a screen. */
export const judge: Judge = live(modelFromSettings)

/** Transition only (deprecated `transcribe(model, blob)`); removed with it in R2.7. */
export const judgeWithModel = (model: string): Judge => live(() => model || modelFromSettings())
