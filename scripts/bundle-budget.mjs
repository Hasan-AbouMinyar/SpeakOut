// Ratcheting bundle budget (ADR-014): the JS the first screen must download, gzipped, may only go down.
// Counts the entry script and the chunks index.html preloads. Run after `vite build` (part of `npm run check`).
// Budget lives in package.json → "bundleBudget.initialGzipKB". When you shrink the bundle, lower it.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = resolve(root, process.argv[2] ?? 'dist')
const budget = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).bundleBudget?.initialGzipKB
if (typeof budget !== 'number') { console.error('bundle-budget: package.json has no bundleBudget.initialGzipKB'); process.exit(1) }

const html = readFileSync(join(dist, 'index.html'), 'utf8')
const files = [...html.matchAll(/<(?:script[^>]*\bsrc|link[^>]*rel="modulepreload"[^>]*\bhref)="\/?([^"]+\.js)"/g)].map(m => m[1])
if (!files.length) { console.error('bundle-budget: no entry script found in index.html'); process.exit(1) }

const kb = files.reduce((sum, f) => sum + gzipSync(readFileSync(join(dist, f)), { level: 9 }).length, 0) / 1024
const line = `bundle-budget: initial JS ${kb.toFixed(1)} KB gzip (budget ${budget} KB) — ${files.join(', ')}`
if (kb > budget) { console.error(`${line}\n  Over budget. Lazy-load what the first screen does not need (see ADR-014).`); process.exit(1) }
console.log(line)
if (budget - kb > 2) console.log(`  ${(budget - kb).toFixed(1)} KB under budget: lower bundleBudget.initialGzipKB to ${Math.ceil(kb)} to lock the gain in.`)
