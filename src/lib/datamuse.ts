// Datamuse (free, no key, CORS-open): word statistics from large English corpora.
// Used for collocations ("pay attention", "make a decision", "heavy rain") and next-word hints.
// Only single dictionary words are ever sent — never your sentences.

export const FUNCTION_WORDS = new Set(('the a an and of to in is that it for on this his her its their our your my as at by with from or but be was were are been has have had ' +
  'do does did not no so than then there these those which who whom what when where why how all any some such very more most other into about over after before ' +
  'between under again further once here same own only both each few too can will just should now he she they we you i me him them us one two also would could ' +
  'may might must shall um uh like').split(' '))

const cache = new Map<string, Promise<string[]>>()
function words(query: string, keep = 8): Promise<string[]> {
  if (!cache.has(query)) {
    cache.set(query, fetch(`https://api.datamuse.com/words?${query}&max=60`)
      .then(r => (r.ok ? r.json() : []))
      .then((xs: { word: string }[]) => xs.map(x => x.word).filter(w => /^[a-z]{3,}$/.test(w) && !FUNCTION_WORDS.has(w)))
      .catch(() => { cache.delete(query); return [] }))
  }
  return cache.get(query)!.then(xs => xs.slice(0, keep))
}

const q = (w: string) => encodeURIComponent(w.toLowerCase().replace(/[^a-z'-]/g, ''))

export type Collocations = { before: string[]; after: string[]; adjectives: string[]; nouns: string[] }

/** What a word likes to sit next to. Empty lists when offline or for function words. */
export async function collocations(word: string): Promise<Collocations | null> {
  const w = q(word)
  if (!w || FUNCTION_WORDS.has(w) || w.length < 3) return null
  const [before, after, adjectives, nouns] = await Promise.all([words(`rel_bgb=${w}`, 6), words(`rel_bga=${w}`, 6), words(`rel_jjb=${w}`, 6), words(`rel_jja=${w}`, 6)])
  return before.length + after.length + adjectives.length + nouns.length ? { before, after, adjectives, nouns } : null
}

/** Content words that most often come right after `prev` (instant hint when you're stuck). */
export const nextWords = (prev: string) => (q(prev) ? words(`rel_bga=${q(prev)}`, 4) : Promise.resolve([]))
