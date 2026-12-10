// Word frequency bands from NGSL 1.2 + NGSL-Spoken + NAWL (07 §7, R1.10).
// The data (src/content/freq.json, built by scripts/data/build-freq.ts) holds HEADWORDS only to stay tiny;
// inflections are folded back to their headword here (rules + a short irregular table).
// No static imports on purpose: scripts/data/* run this file directly with Node.

/**
 * Bands, most useful first:
 * 1 NGSL-Spoken core · 2 NGSL 1–500 · 3 NGSL 501–1000 · 4 NGSL 1001–2000 · 5 NGSL 2001+ · 6 NAWL (academic).
 * 0 = not on any list.
 */
export type Band = 0 | 1 | 2 | 3 | 4 | 5 | 6
export const BANDS = 6

/**
 * freq.json: band n's headwords are `bands[n-1]`, sorted and FRONT-CODED to stay small:
 * each word is one digit (letters shared with the previous word, 0–9) + the rest ("0about5t" = about, abut).
 */
export type FreqFile = { v: 1; source: string; bands: string[] }
export type FreqTable = Map<string, Band>

export function frontCode(words: string[]): string {
  let prev = ''
  return [...new Set(words)].sort().map(w => {
    let k = 0
    while (k < 9 && k < prev.length && k < w.length && prev[k] === w[k]) k++
    prev = w
    return `${k}${w.slice(k)}`
  }).join('')
}

export function frontDecode(code: string): string[] {
  const out: string[] = []
  let prev = ''
  for (const [, k, rest] of code.matchAll(/(\d)([^\d]*)/g)) out.push((prev = prev.slice(0, +k) + rest))
  return out
}

export function tableOf(file: FreqFile): FreqTable {
  const t: FreqTable = new Map()
  file.bands.forEach((code, i) => {
    for (const w of frontDecode(code)) if (w && !t.has(w)) t.set(w, (i + 1) as Band)
  })
  return t
}

/** Irregular forms of the most frequent verbs, plurals and comparatives (NGSL top ~500). */
const IRREGULAR: Record<string, string> = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be', "isn't": 'be', "aren't": 'be', "wasn't": 'be', "weren't": 'be',
  has: 'have', had: 'have', "hasn't": 'have', "haven't": 'have', "hadn't": 'have',
  does: 'do', did: 'do', done: 'do', "doesn't": 'do', "don't": 'do', "didn't": 'do',
  went: 'go', gone: 'go', goes: 'go', said: 'say', says: 'say', made: 'make', got: 'get', gotten: 'get',
  knew: 'know', known: 'know', thought: 'think', took: 'take', taken: 'take', saw: 'see', seen: 'see',
  came: 'come', gave: 'give', given: 'give', found: 'find', told: 'tell', felt: 'feel', became: 'become',
  left: 'leave', brought: 'bring', began: 'begin', begun: 'begin', kept: 'keep', held: 'hold', wrote: 'write',
  written: 'write', stood: 'stand', heard: 'hear', meant: 'mean', met: 'meet', ran: 'run', paid: 'pay',
  sat: 'sit', spoke: 'speak', spoken: 'speak', led: 'lead', grew: 'grow', grown: 'grow', lost: 'lose',
  fell: 'fall', fallen: 'fall', sent: 'send', built: 'build', understood: 'understand', drew: 'draw',
  drawn: 'draw', broke: 'break', broken: 'break', spent: 'spend', rose: 'rise', risen: 'rise', drove: 'drive',
  driven: 'drive', bought: 'buy', wore: 'wear', worn: 'wear', chose: 'choose', chosen: 'choose', sold: 'sell',
  taught: 'teach', caught: 'catch', fought: 'fight', threw: 'throw', thrown: 'throw', ate: 'eat', eaten: 'eat',
  forgot: 'forget', forgotten: 'forget', slept: 'sleep', won: 'win', hung: 'hang', shot: 'shoot', laid: 'lay',
  lay: 'lie', lain: 'lie', flew: 'fly', flown: 'fly', knelt: 'kneel', hid: 'hide', hidden: 'hide', sang: 'sing',
  sung: 'sing', swam: 'swim', woke: 'wake', woken: 'wake', drank: 'drink', drunk: 'drink', fed: 'feed',
  "can't": 'can', cannot: 'can', could: 'can', "couldn't": 'can', "won't": 'will', would: 'will', "wouldn't": 'will',
  might: 'may', should: 'shall', "shouldn't": 'shall', "i'm": 'i', "it's": 'it', "that's": 'that',
  men: 'man', women: 'woman', children: 'child', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse',
  lives: 'life', wives: 'wife', knives: 'knife', leaves: 'leaf', halves: 'half', selves: 'self',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', more: 'much', most: 'much', less: 'little', least: 'little',
  further: 'far', farther: 'far', him: 'he', his: 'he', her: 'she', hers: 'she', them: 'they', their: 'they',
  us: 'we', our: 'we', me: 'i', my: 'i', an: 'a', these: 'this', those: 'that',
}

const VOWEL = /[aeiou]/
const DOUBLE = /([bdfgklmnprstvz])\1$/

/** Every plausible headword for a written form, most likely first (includes the form itself). */
export function lemmaCandidates(raw: string): string[] {
  const w = raw.toLowerCase().replace(/[’`]/g, "'").replace(/^[^a-z]+|[^a-z']+$/g, '')
  if (!w) return []
  const out: string[] = [w]
  const add = (s: string) => { if (s.length > 1 && !out.includes(s)) out.push(s) }
  if (IRREGULAR[w]) add(IRREGULAR[w])
  if (w.endsWith("'s")) add(w.slice(0, -2))
  if (w.endsWith("s'")) add(w.slice(0, -2))
  // Contractions: I'll, you're, we've, she'd, I'm -> the pronoun; needn't, mustn't -> the verb.
  const con = w.match(/^(.+?)(?:'ll|'re|'ve|'d|'m)$/) ?? w.match(/^(.+?)n't$/)
  if (con && !out.includes(con[1])) out.push(con[1]) // may be one letter ("i")
  const stem = (s: string) => {
    add(s)
    add(`${s}e`) // making → make, used → use
    if (DOUBLE.test(s)) add(s.slice(0, -1)) // running → run, stopped → stop
  }
  if (w.endsWith('ies') && w.length > 4) add(`${w.slice(0, -3)}y`)
  if (/(ches|shes|sses|xes|zes|oes)$/.test(w)) add(w.slice(0, -2))
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 2) add(w.slice(0, -1))
  if (w.endsWith('ied') && w.length > 4) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ed') && w.length > 3) stem(w.slice(0, -2))
  if (w.endsWith('ing') && w.length > 4 && VOWEL.test(w.slice(0, -3))) stem(w.slice(0, -3))
  if (w.endsWith('ier') || w.endsWith('iest')) add(`${w.replace(/i(er|est)$/, '')}y`)
  if (w.endsWith('er') && w.length > 4) stem(w.slice(0, -2))
  if (w.endsWith('est') && w.length > 5) stem(w.slice(0, -3))
  if (w.endsWith('ily') && w.length > 4) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ly') && w.length > 4) add(w.slice(0, -2))
  return out
}

/** The band of a written form: the form itself if listed, else its most likely listed headword. */
export function bandOf(word: string, table: FreqTable): Band {
  for (const c of lemmaCandidates(word)) {
    const b = table.get(c)
    if (b) return b
  }
  return 0
}

let loaded: Promise<FreqTable> | null = null
/** Lazy: freq.json is its own small chunk, never in the first bundle. */
export const loadFreq = (): Promise<FreqTable> =>
  (loaded ??= import('../content/freq.json').then(m => tableOf((m.default ?? m) as unknown as FreqFile)))
