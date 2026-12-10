// Word help (meaning, syllables, how to read it) and live writing feedback.
// Uses the fast model first; everything is cached so a word is never asked twice.
import { askJSON } from './gemini'
import { getJSON, setJSON } from './prefs'
import { DICT_ATTRIBUTION, lookupWord, type DictEntry } from './dictionary'
import { TATOEBA_ATTRIBUTION, examplesFor } from './examples'

const FAST = 'gemini-3.5-flash-lite'

const TUTOR = `You help one adult learner: native Arabic (Libyan) speaker, around B1-B2, who understands English well but is rusty at speaking and reading aloud. He has ADHD: answers must be very short and concrete. Arabic explanations are in simple Modern Standard Arabic that a Libyan reads easily.`

// ---------- Local syllable splitter: instant, works offline; the AI answer replaces it when it arrives. ----------

const BLENDS = new Set(['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'sc', 'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sw', 'tr', 'tw', 'th', 'sh', 'ch', 'ph', 'wh', 'ck', 'qu', 'wr', 'kn'])

export function splitSyllables(word: string): string[] {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (w.length <= 3) return [w]
  const isV = (i: number) => /[aeiou]/.test(w[i]) || (w[i] === 'y' && i > 0 && !/[aeiou]/.test(w[i - 1]))
  const vowel = w.split('').map((_, i) => isV(i))
  // Silent final e (make, phone), but keep the e of a final consonant + "le" (ta-ble).
  const n = w.length
  if (w[n - 1] === 'e' && !/[aeiou]/.test(w[n - 2]) && !(w[n - 2] === 'l' && !/[aeiou]/.test(w[n - 3] ?? ''))) vowel[n - 1] = false
  // Final -es / -ed after most consonants adds no syllable (makes, played).
  if (/[^aeiou](es|ed)$/.test(w) && !/(ted|ded|ses|zes|ches|shes|ges|ces|xes)$/.test(w)) vowel[n - 2] = false

  // Vowel groups = syllable nuclei.
  const nuclei: [number, number][] = []
  for (let i = 0; i < n; i++) {
    if (!vowel[i]) continue
    if (nuclei.length && nuclei.at(-1)![1] === i - 1) nuclei.at(-1)![1] = i
    else nuclei.push([i, i])
  }
  if (nuclei.length <= 1) return [w]

  const cuts: number[] = []
  for (let k = 0; k < nuclei.length - 1; k++) {
    const a = nuclei[k][1] + 1, b = nuclei[k + 1][0] // consonants are w[a..b-1]
    const c = w.slice(a, b)
    if (c.length === 0) cuts.push(a)
    else if (c.length === 1) cuts.push(c === 'x' ? b : a) // V-CV: open syllable first (ba-by)
    else if (BLENDS.has(c.slice(-2))) cuts.push(b - 2) // keep blends together (ta-ble, ex-press)
    else cuts.push(a + 1) // VC-CV (hap-py, im-por-tant)
  }
  const out: string[] = []
  let prev = 0
  for (const c of cuts) { out.push(w.slice(prev, c)); prev = c }
  out.push(w.slice(prev))
  return out.filter(Boolean)
}

// ---------- Word card ----------
// Free data first: IPA, plain definition, example and a human recording come from the dictionary (Wiktionary)
// and Tatoeba. Gemini is asked only for what they can't give: the Arabic meaning IN THIS SENTENCE and reading help.

export type WordInfo = {
  word: string
  ipa: string // from the dictionary ('' when it has none)
  syllables: string[] // written pieces, in order
  stress: number // index of the stressed syllable (-1 = unknown)
  sayAs: string // simple respelling, stressed part in CAPS: "KUM-fer-tuh-bul"
  meaningAr: string // meaning in this sentence ('' if the AI was unreachable)
  simpleEn: string // plain English definition, from the dictionary
  tricks: string[] // reading tips in Arabic: silent letters, vowel sounds, rules
  example: string // dictionary example, else a Tatoeba sentence ('' when neither has one)
  exampleAr?: string // the Tatoeba Arabic translation, when the example came from Tatoeba
  audio?: string // human recording (Wiktionary), to play before any synthetic voice
  credit?: string // attribution line for what was shown
}

const CACHE_KEY = 'the-run-words'
const cache = getJSON<Record<string, WordInfo>>(CACHE_KEY, {})
const keyOf = (w: string, ctx: string) => `${w.toLowerCase()}::${ctx.toLowerCase().slice(0, 120)}`
const inflight = new Map<string, Promise<WordInfo>>()

export const cachedWord = (word: string, context: string) => cache[keyOf(word, context)] ?? null

type AiWord = Pick<WordInfo, 'syllables' | 'stress' | 'sayAs' | 'meaningAr' | 'tricks'>

const askWord = (word: string, context: string, level: string) => askJSON<AiWord>(
  FAST,
  TUTOR,
  `Word: "${word}"
Sentence it appears in: "${context}"
Learner level: ${level}

Return:
- syllables: the word split into its written syllables (joined they must spell the word exactly, lowercase).
- stress: index of the stressed syllable.
- sayAs: simple respelling for an Arabic speaker, stressed syllable in CAPS, joined by "-" (e.g. "KUM-fer-tuh-bul").
- meaningAr: its meaning IN THIS SENTENCE, in Arabic, max 6 words.
- tricks: 1 to 3 very short Arabic tips (max 14 words each) for READING it correctly: silent letters, which vowel sound, letter patterns (e.g. tion تُنطق "شِن"), where people from Arab countries usually mispronounce it (p/b, v/f, extra vowels between consonants). Write English letters inside the Arabic as plain Latin.`,
  {
    type: 'object',
    properties: {
      syllables: { type: 'array', items: { type: 'string' } },
      stress: { type: 'integer' },
      sayAs: { type: 'string' },
      meaningAr: { type: 'string' },
      tricks: { type: 'array', items: { type: 'string' } },
    },
    required: ['syllables', 'stress', 'sayAs', 'meaningAr', 'tricks'],
  },
)

/** A sentence to hear the word in: the dictionary's own example, else a real Tatoeba pair. */
async function exampleOf(word: string, dict: DictEntry | null): Promise<Pick<WordInfo, 'example' | 'exampleAr'> & { tatoeba: boolean }> {
  const own = dict?.senses.find(s => s.example)?.example
  if (own) return { example: own, tatoeba: false }
  const [t] = await examplesFor(word, { max: 1 }).catch(() => [])
  return t ? { example: t.en, exampleAr: t.ar, tatoeba: true } : { example: '', tatoeba: false }
}

/** Fills the word card. Rejects only when neither the dictionary nor the AI answered. */
export function explainWord(word: string, context: string, level: string): Promise<WordInfo> {
  const k = keyOf(word, context)
  if (cache[k]) return Promise.resolve(cache[k])
  if (inflight.has(k)) return inflight.get(k)!
  const clean = word.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '')
  const p = Promise.allSettled([lookupWord(clean), askWord(word, context, level)]).then(async ([d, a]) => {
    const dict = d.status === 'fulfilled' ? d.value : null
    const ai = a.status === 'fulfilled' ? a.value : null
    if (!ai && !dict) throw a.status === 'rejected' ? a.reason : new Error('no word data')
    // Guard: if the AI's pieces don't spell the word, keep the local split.
    const syl = ai?.syllables?.join('').toLowerCase() === clean.replace(/'/g, '') ? ai.syllables : splitSyllables(clean)
    const ex = await exampleOf(clean, dict)
    const credit = [dict && DICT_ATTRIBUTION, ex.tatoeba && TATOEBA_ATTRIBUTION].filter(Boolean).join(' · ')
    const info: WordInfo = {
      word: clean,
      ipa: dict?.ipa ?? '',
      syllables: syl,
      stress: ai ? Math.min(Math.max(0, ai.stress | 0), syl.length - 1) : -1,
      sayAs: ai?.sayAs ?? '',
      meaningAr: ai?.meaningAr ?? '',
      simpleEn: dict?.senses[0]?.def ?? '',
      tricks: (ai?.tricks ?? []).slice(0, 3),
      example: ex.example,
      ...(ex.exampleAr ? { exampleAr: ex.exampleAr } : {}),
      ...(dict?.audio ? { audio: dict.audio } : {}),
      ...(credit ? { credit } : {}),
    }
    if (ai) { // a card without the AI part is shown, not kept: next time the meaning is asked again
      cache[k] = info
      const keys = Object.keys(cache)
      if (keys.length > 400) delete cache[keys[0]]
      setJSON(CACHE_KEY, cache)
    }
    return info
  }).finally(() => inflight.delete(k))
  inflight.set(k, p)
  return p
}

// ---------- Writing coach ----------

export type SentenceCheck = {
  ok: boolean // already correct and natural
  corrected: string // minimal fix: grammar, spelling, word choice
  issues: { wrong: string; right: string; whyAr: string }[]
  native: string // how a native speaker would say it
}

const checks = new Map<string, Promise<SentenceCheck>>()

export function checkSentence(sentence: string, before: string, level: string, model = FAST): Promise<SentenceCheck> {
  const k = sentence.trim()
  if (checks.has(k)) return checks.get(k)!
  const p = askJSON<SentenceCheck>(
    model,
    TUTOR,
    `He is writing his opinion in English. Text so far (context only): "${before.slice(-400)}"
Check ONLY this new sentence: "${k}"

Return:
- ok: true if it is already correct AND natural.
- corrected: the same sentence with the smallest fixes (grammar, spelling, wrong word). Keep his words when they are fine.
- issues: each change you made (max 3): wrong = his words, right = fixed words, whyAr = reason in Arabic, max 10 words.
- native: how a native speaker would say the same idea, natural spoken ${level} English, max 18 words. Replace vague words (good, bad, thing, very, a lot) with precise ones.`,
    {
      type: 'object',
      properties: {
        ok: { type: 'boolean' },
        corrected: { type: 'string' },
        issues: { type: 'array', items: { type: 'object', properties: { wrong: { type: 'string' }, right: { type: 'string' }, whyAr: { type: 'string' } }, required: ['wrong', 'right', 'whyAr'] } },
        native: { type: 'string' },
      },
      required: ['ok', 'corrected', 'issues', 'native'],
    },
  )
  p.catch(() => checks.delete(k))
  checks.set(k, p)
  return p
}

/** Word-level diff (LCS) so a correction shows what was removed and what was added. */
export function diffWords(a: string, b: string): { t: string; op: 'same' | 'del' | 'add' }[] {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean)
  const eq = (x: string, y: string) => x.toLowerCase().replace(/[^a-z0-9']/g, '') === y.toLowerCase().replace(/[^a-z0-9']/g, '') && x.replace(/[a-z0-9']/gi, '') === y.replace(/[a-z0-9']/gi, '')
  const L = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(0))
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
    L[i][j] = eq(A[i], B[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: { t: string; op: 'same' | 'del' | 'add' }[] = []
  let i = 0, j = 0
  while (i < A.length && j < B.length) {
    if (eq(A[i], B[j])) { out.push({ t: B[j], op: 'same' }); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: A[i++], op: 'del' })
    else out.push({ t: B[j++], op: 'add' })
  }
  while (i < A.length) out.push({ t: A[i++], op: 'del' })
  while (j < B.length) out.push({ t: B[j++], op: 'add' })
  return out
}
