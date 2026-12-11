// After a git pull that added a library, install it before the dev server starts,
// instead of failing with "Failed to resolve import". Run by vite.config.ts and `npm run predev`.
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Names from package.json whose folder is missing in node_modules. */
export function missingDeps(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  return names.filter(n => !existsSync(join(root, 'node_modules', n, 'package.json')))
}

/** Installs if anything is missing. Returns what is still missing afterwards (empty when all is well). */
export function ensureDeps(root) {
  const missing = missingDeps(root)
  if (!missing.length) return []
  console.log(`\n  ⏳ New libraries after the pull (${missing.join(', ')}): running npm install…\n`)
  try {
    execSync('npm install --no-audit --no-fund', { cwd: root, stdio: 'inherit' })
  } catch {
    console.warn('\n  ⚠ npm install failed. Run it yourself and read the error: npm install\n')
  }
  return missingDeps(root)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
  ensureDeps(root)
}
