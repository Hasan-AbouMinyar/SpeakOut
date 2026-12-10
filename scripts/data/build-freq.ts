// Builds src/content/freq.json (word → band, headwords only) from NGSL 1.2, NGSL-Spoken and NAWL.
// Licence: CC BY-SA 4.0 (verify the wording first, then mark it in docs/licenses.md).
//
// Get the CSVs by hand from https://www.newgeneralservicelist.com (NGSL 1.2, NGSL-Spoken 1.2, NAWL 1.2):
// their download links move, so this script reads local files instead of guessing URLs.
//
//   node --experimental-strip-types --import ./scripts/data/ts-resolve.mjs scripts/data/build-freq.ts \
//     --ngsl NGSL_1.2_stats.csv --spoken NGSL-Spoken_1.2_stats.csv --nawl NAWL_1.2_stats.csv
//
// Any CSV works whose FIRST column is the headword, rows in frequency order (a header row is skipped).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BANDS, frontCode, frontDecode, type FreqFile } from '../../src/lib/freq'
import { ROOT, args, fail, gzipKB, requireLicence, splitRow } from './common'

const MAX_GZIP_KB = 15

function headwords(file: string): string[] {
  const out: string[] = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const w = splitRow(line, line.includes('\t') ? '\t' : ',')[0]?.toLowerCase() ?? ''
    if (!/^[a-z][a-z'-]*$/.test(w) || /^(lemma|headword|word|rank)$/.test(w) || out.includes(w)) continue
    out.push(w)
  }
  return out
}

const a = args()
for (const k of ['ngsl', 'spoken', 'nawl']) if (typeof a[k] !== 'string') fail(`missing --${k} <csv>`)
requireLicence('ngsl')

const band = new Map<string, number>()
const put = (w: string, b: number) => { if (!band.has(w)) band.set(w, b) }
headwords(a.spoken as string).forEach(w => put(w, 1))
headwords(a.ngsl as string).forEach((w, i) => put(w, i < 500 ? 2 : i < 1000 ? 3 : i < 2000 ? 4 : 5))
headwords(a.nawl as string).forEach(w => put(w, 6))
if (band.size < 2500) fail(`only ${band.size} headwords: wrong files?`)

// Front-coded, alphabetical inside a band (the band is the unit of rank): ~20% smaller after gzip.
const bands = Array.from({ length: BANDS }, (_, i) => frontCode([...band].filter(([, b]) => b === i + 1).map(([w]) => w)))
const file: FreqFile = { v: 1, source: 'NGSL 1.2 + NGSL-Spoken 1.2 + NAWL 1.2 (Browne, Culligan & Phillips), CC BY-SA 4.0', bands }
const text = JSON.stringify(file)
const kb = gzipKB(text)
if (kb >= MAX_GZIP_KB) fail(`freq.json is ${kb.toFixed(1)} KB gzip (limit ${MAX_GZIP_KB})`)
writeFileSync(join(ROOT, 'src/content/freq.json'), `${text}\n`)
console.log(`✓ freq.json: ${band.size} headwords, ${kb.toFixed(1)} KB gzip`, bands.map((b, i) => `b${i + 1}=${frontDecode(b).length}`).join(' '))
