// Shared helpers for the data build scripts (07 §7 rules): download into a temp folder only, never execute
// anything downloaded, write plain JSON into the repo, and refuse to build data whose licence isn't recorded.
import { readFileSync, mkdtempSync, createWriteStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { gzipSync } from 'node:zlib'

// fileURLToPath, not .pathname: the project folder has a space ("The Run"), which .pathname leaves as %20.
export const ROOT = fileURLToPath(new URL('../../', import.meta.url))

/** `--key value` and `--flag` arguments. */
export function args(): Record<string, string | true> {
  const out: Record<string, string | true> = {}
  const a = process.argv.slice(2)
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue
    const k = a[i].slice(2)
    out[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true
  }
  return out
}

export function fail(msg: string): never {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

/** docs/licenses.md must carry `<!-- <id>:verified -->` (added by a human after reading the licence text). */
export function requireLicence(id: string) {
  const doc = readFileSync(join(ROOT, 'docs/licenses.md'), 'utf8')
  if (!doc.includes(`<!-- ${id}:verified -->`)) fail(`licence for "${id}" is not marked verified in docs/licenses.md (add <!-- ${id}:verified --> after checking its wording)`)
}

export const gzipKB = (text: string) => gzipSync(text).length / 1024

/** Fetch a file into a fresh temp folder (data only: it is read, never executed). */
export async function download(url: string, name: string, dir = mkdtempSync(join(tmpdir(), 'the-run-data-'))) {
  const r = await fetch(url)
  if (!r.ok || !r.body) fail(`download failed ${r.status}: ${url}`)
  const path = join(dir, name)
  await pipeline(Readable.fromWeb(r.body as never), createWriteStream(path))
  return { dir, path }
}

/** Minimal CSV/TSV row splitter (quoted fields, doubled quotes). */
export function splitRow(line: string, sep = ','): string[] {
  const out: string[] = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === sep) { out.push(cur); cur = '' } else cur += c
  }
  out.push(cur)
  return out.map(s => s.trim())
}
