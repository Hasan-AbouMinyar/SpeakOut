// Builds src/content/cefr.json (word → CEFR level A1…C2, headwords only) from the CEFR-J Vocabulary Profile 1.5
// (A1–B2, © Tono Laboratory, TUFS: free for research and commercial use with citation) and the Octanove
// Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0). Source: github.com/openlanguageprofiles/olp-en-cefrj
//
//   node --experimental-strip-types --import ./scripts/data/ts-resolve.mjs scripts/data/build-cefr.ts --download
//   … or with the two CSVs you fetched yourself:  --cefrj <csv> --octanove <csv>
//
// One word, one level: the LOWEST level any of its senses/parts of speech has (a learner meets it there first).
// Multi-word entries are dropped (the app profiles single words); "a.m./A.M./am/AM" gives each spelling.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { frontCode, frontDecode } from '../../src/lib/freq'
import { CEFR_LEVELS, type CefrFile } from '../../src/lib/cefrWords'
import { ROOT, args, download, fail, gzipKB, requireLicence, splitRow } from './common'

const MAX_GZIP_KB = 40
const BASE = 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master'

function rows(file: string): { word: string; level: number }[] {
  const out: { word: string; level: number }[] = []
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  const head = splitRow(lines[0]).map(h => h.toLowerCase())
  const iw = head.indexOf('headword'), il = head.indexOf('cefr')
  if (iw < 0 || il < 0) fail(`${file}: no headword/CEFR columns`)
  for (const line of lines.slice(1)) {
    const r = splitRow(line)
    const level = CEFR_LEVELS.indexOf(r[il] as (typeof CEFR_LEVELS)[number])
    if (level < 0) continue
    for (const w of (r[iw] ?? '').split('/').map(x => x.trim().toLowerCase())) if (/^[a-z][a-z'-]*$/.test(w)) out.push({ word: w, level })
  }
  return out
}

const a = args()
requireLicence('cefrj')
let cefrj = a.cefrj as string | undefined, octanove = a.octanove as string | undefined
if (a.download) {
  const one = await download(`${BASE}/cefrj-vocabulary-profile-1.5.csv`, 'cefrj.csv')
  cefrj = one.path
  octanove = (await download(`${BASE}/octanove-vocabulary-profile-c1c2-1.0.csv`, 'octanove.csv', one.dir)).path
}
if (!cefrj || !octanove) fail('pass --download, or --cefrj <csv> --octanove <csv>')

const level = new Map<string, number>()
for (const { word, level: l } of [...rows(cefrj), ...rows(octanove)]) level.set(word, Math.min(l, level.get(word) ?? 9))
if (level.size < 8000) fail(`only ${level.size} words: wrong files?`)

const levels = CEFR_LEVELS.map((_, i) => frontCode([...level].filter(([, l]) => l === i).map(([w]) => w)))
const file: CefrFile = {
  v: 1,
  source: 'CEFR-J Wordlist 1.5 (Yukio Tono, TUFS) + Octanove Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0)',
  levels,
}
const text = JSON.stringify(file)
const kb = gzipKB(text)
if (kb >= MAX_GZIP_KB) fail(`cefr.json is ${kb.toFixed(1)} KB gzip (limit ${MAX_GZIP_KB})`)
writeFileSync(join(ROOT, 'src/content/cefr.json'), `${text}\n`)
console.log(`✓ cefr.json: ${level.size} words, ${kb.toFixed(1)} KB gzip`, levels.map((c, i) => `${CEFR_LEVELS[i]}=${frontDecode(c).length}`).join(' '))
