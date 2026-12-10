// Tatoeba English–Arabic example pairs, TEXT ONLY (07 §7, R1.12). Licence CC BY 2.0 FR: every pair keeps
// its Tatoeba sentence ids so it can be credited and linked. Never Tatoeba audio (per-speaker licences).
// Built offline by scripts/data/build-tatoeba.ts into public/data/tatoeba-b{1..6}.json; one band per load.
// Pure parts first (shared with the build script, which runs this file with Node), then the browser loader.
import { BANDS, bandOf, lemmaCandidates, loadFreq, type Band, type FreqTable } from './freq'

export const TATOEBA_ATTRIBUTION = 'Tatoeba · CC BY 2.0 FR'
export const tatoebaUrl = (id: number) => `https://tatoeba.org/en/sentences/show/${id}`

/** One pair: [English id, English, Arabic id, Arabic]. */
export type Pair = [number, string, number, string]
export type Shard = { v: 1; band: number; license: string; pairs: Pair[] }
export type Example = { en: string; ar: string; enId: number; arId: number }

export const MIN_COVERAGE = 0.95
const MIN_WORDS = 3
const MAX_WORDS = 14

/** The listed headword a written form stands for (null when on no list). */
export function headword(word: string, table: FreqTable): string | null {
  for (const c of lemmaCandidates(word)) if (table.has(c)) return c
  return null
}

/**
 * How much of a sentence the learner's word lists cover, and its band (= its hardest listed word).
 * Capitalised words on no list are names (Tom, Paris): they count neither for nor against.
 */
export function sentenceProfile(en: string, table: FreqTable): { words: number; coverage: number; band: Band } {
  const toks = en.match(/[A-Za-z][A-Za-z']*/g) ?? []
  let counted = 0, covered = 0, band = 1
  for (const t of toks) {
    const h = headword(t, table)
    if (!h && /^[A-Z]/.test(t)) continue // a name
    counted++
    if (h) { covered++; band = Math.max(band, table.get(h)!) }
  }
  return { words: counted, coverage: counted ? covered / counted : 0, band: band as Band }
}

/** Keep a pair? Short spoken-length English, real Arabic, ≥95% covered by NGSL/NAWL. */
export function keepPair(en: string, ar: string, table: FreqTable): Band | 0 {
  if (!/[؀-ۿ]/.test(ar)) return 0
  const p = sentenceProfile(en, table)
  if (p.words < MIN_WORDS || p.words > MAX_WORDS || p.coverage < MIN_COVERAGE) return 0
  return p.band
}

/**
 * Pairs → one shard per band. Deterministic (by English id); one English sentence keeps one translation;
 * each band capped so all shards stay under ~2 MB together.
 */
export function buildShards(pairs: Iterable<Pair>, table: FreqTable, perBand = 2500): Shard[] {
  const byBand: Pair[][] = Array.from({ length: BANDS }, () => [])
  const seen = new Set<number>()
  for (const p of [...pairs].sort((a, b) => a[0] - b[0] || a[2] - b[2])) {
    if (seen.has(p[0])) continue
    const band = keepPair(p[1], p[3], table)
    if (!band || byBand[band - 1].length >= perBand) continue
    seen.add(p[0])
    byBand[band - 1].push(p)
  }
  return byBand.map((ps, i) => ({ v: 1, band: i + 1, license: TATOEBA_ATTRIBUTION, pairs: ps }))
}

/** Pairs in a shard that use the word (any inflection), shortest first. */
export function findExamples(shard: Shard, word: string, table: FreqTable, max = 3): Example[] {
  const target = headword(word, table) ?? word.toLowerCase()
  return shard.pairs
    .filter(([, en]) => (en.match(/[A-Za-z][A-Za-z']*/g) ?? []).some(t => (headword(t, table) ?? t.toLowerCase()) === target))
    .sort((a, b) => a[1].length - b[1].length)
    .slice(0, max)
    .map(([enId, en, arId, ar]) => ({ en, ar, enId, arId }))
}

// ---------- Browser loader ----------

/** A fetched file is data from outside the bundle: accept it only in the expected shape. */
export function asShard(j: unknown): Shard | null {
  const s = j as Shard
  if (!s || s.v !== 1 || !Array.isArray(s.pairs)) return null
  const pairs = s.pairs.filter(p => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'string' && typeof p[2] === 'number' && typeof p[3] === 'string')
  return { ...s, pairs }
}

const shards = new Map<number, Promise<Shard | null>>()
/** One band slice, fetched once per page load (then the browser's HTTP cache). Missing shard → null. */
export function loadShard(band: number): Promise<Shard | null> {
  if (band < 1 || band > BANDS) return Promise.resolve(null)
  if (!shards.has(band)) {
    shards.set(band, fetch(`/data/tatoeba-b${band}.json`)
      // Not shipped yet: a 404, or the SPA fallback's index.html with a 200. Both mean "no shard" for this load.
      .then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json().then(asShard, () => null) : null))
      .catch(() => { shards.delete(band); return null })) // offline: try again later
  }
  return shards.get(band)!
}

/** Up to `max` real example pairs for a word, from the band the word belongs to (or the band given). */
export async function examplesFor(word: string, opts: { band?: number; max?: number } = {}): Promise<Example[]> {
  const table = await loadFreq().catch(() => null)
  if (!table) return []
  const band = opts.band ?? bandOf(word, table)
  const shard = band ? await loadShard(band) : null
  return shard ? findExamples(shard, word, table, opts.max) : []
}
