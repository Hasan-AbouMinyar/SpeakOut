// Builds public/data/tatoeba-b{1..6}.json: English–Arabic sentence pairs, TEXT ONLY, ≥95% covered by
// NGSL/NAWL (needs src/content/freq.json built first), each pair with its Tatoeba ids for attribution.
// Licence: CC BY 2.0 FR. Never Tatoeba audio (licences differ per speaker).
//
//   node --experimental-strip-types --import ./scripts/data/ts-resolve.mjs scripts/data/build-tatoeba.ts --download
//   … or with files you fetched and unpacked yourself:  --dir <folder with eng_sentences.tsv, ara_sentences.tsv, eng-ara_links.tsv>
//
// Source (Tatoeba per-language exports, bz2): https://downloads.tatoeba.org/exports/per_language/
import { createReadStream, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { tableOf, type FreqFile } from '../../src/lib/freq'
import { buildShards, type Pair } from '../../src/lib/examples'
import { ROOT, args, download, fail, requireLicence } from './common'

const MAX_TOTAL_MB = 2
const BASE = 'https://downloads.tatoeba.org/exports/per_language'
const FILES = {
  eng: { url: `${BASE}/eng/eng_sentences.tsv.bz2`, name: 'eng_sentences.tsv' },
  ara: { url: `${BASE}/ara/ara_sentences.tsv.bz2`, name: 'ara_sentences.tsv' },
  links: { url: `${BASE}/eng/eng-ara_links.tsv.bz2`, name: 'eng-ara_links.tsv' },
}

async function* rows(path: string) {
  for await (const line of createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity })) if (line) yield line.split('\t')
}

async function fetchAll(): Promise<string> {
  let dir: string | undefined
  for (const f of Object.values(FILES)) {
    const got = await download(f.url, `${f.name}.bz2`, dir)
    dir = got.dir
    execFileSync('bunzip2', ['-f', got.path]) // decompress only; the data is never executed
  }
  return dir!
}

const a = args()
requireLicence('tatoeba')
const freq = JSON.parse(readFileSync(join(ROOT, 'src/content/freq.json'), 'utf8')) as FreqFile
const table = tableOf(freq)
if (table.size < 2500) fail('src/content/freq.json is empty: run build-freq.ts first')
const dir = a.download ? await fetchAll() : typeof a.dir === 'string' ? a.dir : fail('use --download or --dir <folder>')
for (const f of Object.values(FILES)) if (!existsSync(join(dir, f.name))) fail(`missing ${join(dir, f.name)}`)

// links: eng id → ara ids (pairs only, so the big sentence files are streamed once and mostly skipped)
const links = new Map<number, number[]>()
for await (const [e, r] of rows(join(dir, FILES.links.name))) {
  const ids = links.get(+e) ?? []
  ids.push(+r)
  links.set(+e, ids)
}
const araIds = new Set([...links.values()].flat())
const eng = new Map<number, string>(), ara = new Map<number, string>()
for await (const [id, , text] of rows(join(dir, FILES.eng.name))) if (links.has(+id)) eng.set(+id, text)
for await (const [id, , text] of rows(join(dir, FILES.ara.name))) if (araIds.has(+id)) ara.set(+id, text)

function* pairs(): Generator<Pair> {
  for (const [e, rs] of links) for (const r of rs) {
    const en = eng.get(e), ar = ara.get(r)
    if (en && ar) yield [e, en, r, ar]
  }
}

const shards = buildShards(pairs(), table)
const out = join(ROOT, 'public/data')
mkdirSync(out, { recursive: true })
let bytes = 0
for (const s of shards) {
  const text = JSON.stringify(s)
  bytes += Buffer.byteLength(text)
  writeFileSync(join(out, `tatoeba-b${s.band}.json`), text)
}
const mb = bytes / 1024 / 1024
if (mb >= MAX_TOTAL_MB) fail(`shards total ${mb.toFixed(2)} MB (limit ${MAX_TOTAL_MB}): lower perBand`)
console.log(`✓ tatoeba: ${shards.map(s => `b${s.band}=${s.pairs.length}`).join(' ')} · ${mb.toFixed(2)} MB`)
