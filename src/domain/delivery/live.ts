// Delivery while you speak (the live call HUD): speed, fillers, and "are you stuck?".
// Gemini sends your transcript only when your turn ENDS, so timing comes from the mic level,
// and the words of the sentence in progress come from the browser's own recognizer (when present).
import { countFillers, type Turn } from './metrics'

const words = (t: string) => t.split(/\s+/).filter(w => /[a-z]/i.test(w)).length

export type LiveStats = { wpm: number | null; fillers: number; topFiller: string | null }

/** Speed = your words ÷ the time your voice was actually on (pauses under ~0.3 s included). */
export function liveStats(turns: Turn[], voicedMs: number): LiveStats {
  const mine = turns.filter(t => t.who === 'you' && t.text.trim())
  const n = mine.reduce((s, t) => s + words(t.text), 0)
  const f = countFillers(mine.slice(-3).map(t => t.text).join(' '))
  return {
    wpm: n >= 12 && voicedMs >= 4000 ? Math.round(n / (voicedMs / 60_000)) : null,
    fillers: f.reduce((s, x) => s + x.count, 0),
    topFiller: f[0]?.word ?? null,
  }
}

export type StuckInput = {
  now: number
  lastYouVoice: number // last time your mic level was above the speech threshold
  lastAgentVoice: number // last time the agent was audible
  youVoicedMs: number // how long you've spoken since the agent last spoke
  partial?: string // your sentence so far (browser recognizer), if available
}
/** How long you must be silent mid-turn before we show help (the server waits 2.5 s before ending your turn). */
export const STUCK_MS = 1200
/** We ask the AI earlier, so the hint is ready by the time you're really stuck. */
export const PREFETCH_MS = 450

/** Stuck = you started answering (≥ 0.8 s of voice), then went quiet, and the agent hasn't taken over. */
export function isStuck(i: StuckInput, after = STUCK_MS): boolean {
  if (i.youVoicedMs < 800) return false
  if (i.lastAgentVoice >= i.lastYouVoice) return false
  if (i.partial && /[.!?]["']?\s*$/.test(i.partial.trim())) return false
  const quiet = i.now - i.lastYouVoice
  return quiet >= after && quiet < 9000
}
