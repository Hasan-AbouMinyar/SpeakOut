// Read-aloud tracking. Two layers:
//  • live (instant, browser recognizer): where you are, which words landed, which you skipped/swapped;
//  • judge (after the sentence, verbatim transcript): which words were really said wrong, and what was heard instead.
// The live recognizer "autocorrects" accents, so it never marks a word red on its own; only the judge does.
// When the recognizer is biased toward the line (`phrases`, ADR-001) its words may be the target's rather than yours:
// then it moves the cursor and nothing else — every word behind it is just "said" (neutral), never ok or amber.
import { norm, similar, toWords } from './text'

export type WordState = 'todo' | 'said' | 'ok' | 'unsure' | 'wrong'
export type Track = { states: WordState[]; heard: (string | null)[]; cursor: number }

const LOOKAHEAD = 3

/** Live pass: walk the heard words against the target with a cursor. */
export function liveTrack(target: string[], spokenText: string): Track {
  const heardWords = toWords(spokenText)
  const states: WordState[] = target.map(() => 'todo')
  const heard: (string | null)[] = target.map(() => null)
  let j = 0
  for (let i = 0; i < heardWords.length && j < target.length; i++) {
    const h = heardWords[i]
    let k = -1
    for (let x = j; x < Math.min(target.length, j + LOOKAHEAD + 1); x++) if (similar(target[x], h)) { k = x; break }
    if (k >= 0) {
      for (let x = j; x < k; x++) states[x] = 'unsure' // skipped or said differently
      states[k] = 'ok'
      j = k + 1
    } else if (heardWords[i + 1] && j + 1 < target.length && similar(target[j + 1], heardWords[i + 1])) {
      states[j] = 'unsure' // a different word stood where this one should be
      heard[j] = h
      j++
    }
  }
  return { states, heard, cursor: j }
}

/** What the live layer may show. A biased transcript only places the cursor: the colours never read its words. */
export function liveView(target: string[], spokenText: string, biased: boolean): Track {
  const t = liveTrack(target, spokenText)
  if (!biased) return t
  return { states: target.map((_, i) => (i < t.cursor ? 'said' : 'todo')), heard: target.map(() => null), cursor: t.cursor }
}

/**
 * Judge pass on a verbatim transcript: strict word equality (no fuzzy tolerance),
 * aligned with edit distance so one wrong word doesn't shift everything after it.
 */
export function judgeTrack(target: string[], transcript: string): Track {
  const H = toWords(transcript).filter(w => !/^(um|uh|erm|er|hmm|ah)$/.test(w))
  const T = target
  const eq = (a: string, b: string) => norm(a).replace(/'/g, '') === norm(b).replace(/'/g, '')
  // Levenshtein alignment over words.
  const n = T.length, m = H.length
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (eq(T[i - 1], H[j - 1]) ? 0 : 1))
  const states: WordState[] = T.map(() => 'wrong')
  const heard: (string | null)[] = T.map(() => null)
  let i = n, j = m
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (eq(T[i - 1], H[j - 1]) ? 0 : 1)) {
      if (eq(T[i - 1], H[j - 1])) states[i - 1] = 'ok'
      else heard[i - 1] = H[j - 1] // substitution: you said H instead of T
      i--; j--
    } else if (d[i][j] === d[i - 1][j] + 1) { i-- } // omitted word
    else j-- // extra word
  }
  return { states, heard, cursor: n }
}

/** Merge: the judge decides; where it has no opinion (failed), live "unsure" stays amber. */
export function mergeTracks(live: Track, judge: Track | null): Track {
  if (!judge) return live
  return { states: judge.states, heard: judge.heard.map((h, i) => h ?? live.heard[i]), cursor: judge.cursor }
}

/**
 * The sound model (on-device, unbiased) has the last word on each word it scored:
 * the right word with the wrong sounds is still wrong ("people" said as "beeble"); a neutral "said" word becomes ok or wrong.
 * `pass` = SOUND_PASS. Words it couldn't score keep their state.
 */
export function withSounds(t: Track, soundScores: readonly (number | null | undefined)[], pass: number): Track {
  const states = t.states.map((s, i): WordState => {
    const sc = soundScores[i]
    if (sc == null || (s !== 'ok' && s !== 'said')) return s
    return sc < pass ? 'wrong' : 'ok'
  })
  return { ...t, states }
}

/** Share of the line that went right. "said" (unjudged, biased) counts: there was no evidence against it, and an unjudged read records no mistakes. */
export const scoreOf = (t: Track) => t.states.length ? t.states.filter(s => s === 'ok' || s === 'said').length / t.states.length : 0
