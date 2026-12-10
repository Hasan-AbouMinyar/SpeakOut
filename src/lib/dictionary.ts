// Free dictionary layer (07 §7): Free Dictionary API = Wiktionary data (CC BY-SA), no key, CORS.
// Called straight from the browser with the WORD ONLY, stored in db.cache as `dict:<word>` forever,
// so a second look-up of the same word never touches the network. Gives IPA, plain definitions, an example
// and a human recording; Gemini is then asked only for what a dictionary can't give (Arabic meaning in context).
import { db } from './db'

export const DICT_ATTRIBUTION = 'Wiktionary · CC BY-SA'
const API = 'https://api.dictionaryapi.dev/api/v2/entries/en/'
const FOREVER = Number.MAX_SAFE_INTEGER
/** A word the dictionary doesn't know is asked again after a month (entries get added). */
const MISS_DAYS = 30
const TIMEOUT_MS = 6000

export type DictSense = { pos: string; def: string; example?: string }
export type DictEntry = {
  word: string
  /** IPA without slashes ('' when the dictionary has none). */
  ipa: string
  /** A human recording (prefers US); played before any synthetic voice. */
  audio?: string
  senses: DictSense[]
}

/** Only plain English words are looked up (and nothing else is ever sent). */
export function dictKey(word: string): string | null {
  const w = word.toLowerCase().replace(/[’`]/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, '')
  return /^[a-z][a-z'-]{0,39}$/.test(w) ? w : null
}

const stripSlashes = (s = '') => s.trim().replace(/^[/[]|[/\]]$/g, '').trim()

/** Free Dictionary API JSON → one compact entry (pure; null when nothing useful). */
export function parseDictionary(json: unknown, word: string): DictEntry | null {
  if (!Array.isArray(json) || !json.length) return null
  type Phon = { text?: string; audio?: string }
  type Def = { definition?: string; example?: string }
  type Meaning = { partOfSpeech?: string; definitions?: Def[] }
  type Raw = { phonetic?: string; phonetics?: Phon[]; meanings?: Meaning[] }
  const entries = json as Raw[]
  const phon = entries.flatMap(e => e.phonetics ?? [])
  const withAudio = phon.filter(p => p.audio)
  const us = withAudio.find(p => /-us\.mp3$/i.test(p.audio!)) ?? withAudio[0]
  const ipa = stripSlashes(us?.text || entries.find(e => e.phonetic)?.phonetic || phon.find(p => p.text)?.text)
  const senses: DictSense[] = []
  for (const e of entries) for (const m of e.meanings ?? []) {
    const d = (m.definitions ?? []).find(x => x.definition?.trim())
    if (!d) continue
    senses.push({ pos: m.partOfSpeech ?? '', def: d.definition!.trim(), ...(d.example?.trim() ? { example: d.example.trim() } : {}) })
  }
  if (!senses.length && !ipa && !us) return null
  return { word, ipa, ...(us?.audio ? { audio: us.audio.replace(/^\/\//, 'https://') } : {}), senses: senses.slice(0, 4) }
}

/** Where entries are kept. The default is the persistent db.cache table (no new table, no Dexie bump). */
export type DictStore = {
  get(key: string): Promise<{ value: DictEntry | null; until: number } | undefined>
  put(key: string, value: DictEntry | null, until: number): Promise<void>
}

const dbStore: DictStore = {
  get: key => db.cache.get(key).then(r => (r ? { value: r.value as DictEntry | null, until: r.until } : undefined)),
  put: (key, value, until) => db.cache.put({ key, value, at: Date.now(), until }).then(() => {}),
}

export function makeDictionary(deps: { fetch: typeof fetch; store: DictStore; now?: () => number }) {
  const now = deps.now ?? Date.now
  const inflight = new Map<string, Promise<DictEntry | null>>()

  async function ask(w: string, key: string): Promise<DictEntry | null> {
    const hit = await deps.store.get(key).catch(() => undefined)
    if (hit && hit.until > now()) return hit.value
    // A slow/hung network must not keep the word card waiting: give up after a few seconds (not cached).
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), TIMEOUT_MS)
    const r = await deps.fetch(API + encodeURIComponent(w), { headers: { Accept: 'application/json' }, signal: ctl.signal })
      .finally(() => clearTimeout(t))
    if (r.status === 404) {
      await deps.store.put(key, null, now() + MISS_DAYS * 86_400_000).catch(() => {})
      return null
    }
    if (!r.ok) throw new Error(`dictionary ${r.status}`) // busy/offline: not stored, asked again next time
    const entry = parseDictionary(await r.json(), w)
    await deps.store.put(key, entry, entry ? FOREVER : now() + MISS_DAYS * 86_400_000).catch(() => {})
    return entry
  }

  /** The entry for a word, or null (unknown word, not an English word, or offline). Never throws. */
  return function lookup(word: string): Promise<DictEntry | null> {
    const w = dictKey(word)
    if (!w) return Promise.resolve(null)
    const key = `dict:${w}`
    if (!inflight.has(key)) inflight.set(key, ask(w, key).catch(() => null).finally(() => inflight.delete(key)))
    return inflight.get(key)!
  }
}

export const lookupWord = makeDictionary({ fetch: (input, init) => fetch(input, init), store: dbStore })
