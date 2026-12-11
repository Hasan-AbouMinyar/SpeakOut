// Model files for the on-device models (phoneme analyser, meaning check, grammar corrector), mirrored from Hugging Face and kept on disk.
// The browser asks /hf/<repo>/resolve/main/<file>; the first request downloads once, every later one is local and instant.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'

/** The only repos the mirror will fetch. Anything else is a 404 (tested). */
export const ALLOWED_REPOS = [
  { repo: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX', label: 'تحليل النطق الدقيق', approxMB: 240 },
  { repo: 'Xenova/nli-deberta-v3-xsmall', label: 'فهم المعنى (يقبل إجابتك لو قلتها بكلمات ثانية)', approxMB: 87 },
  { repo: 'JonaWhisper/jonawhisper-gec-t5-small-onnx', label: 'مصحّح الجمل (يحلل كل جملة قلتها في المكالمة)', approxMB: 94 },
] as const

/** "repo/resolve/main/file" for an allowed repo, with a plain file path (no "..", no absolute parts). */
export function allowedPath(path: string): boolean {
  if (path.includes('..') || path.includes('\\')) return false
  return ALLOWED_REPOS.some(({ repo }) => {
    const pre = `${repo}/resolve/main/`
    const rest = path.slice(pre.length)
    return path.startsWith(pre) && rest.length > 0 && /^[\w./-]+$/.test(rest) && !rest.startsWith('/')
  })
}

export function modelMirror(cacheDir: string) {
  const pending = new Map<string, Promise<void>>()
  return async (req: IncomingMessage, res: ServerResponse) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '')
    if (!allowedPath(path)) { res.statusCode = 404; res.end(); return }
    const file = normalize(join(cacheDir, path.replace('/resolve/main/', '/')))
    try {
      if (!existsSync(file)) {
        if (!pending.has(file)) pending.set(file, download(`https://huggingface.co/${path}`, file).finally(() => pending.delete(file)))
        await pending.get(file)
      }
      res.setHeader('Content-Length', statSync(file).size)
      res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream')
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      createReadStream(file).pipe(res)
    } catch (e) {
      res.statusCode = (e as { status?: number }).status ?? 502
      res.end()
    }
  }
}

async function download(url: string, file: string) {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw Object.assign(new Error(`HF ${r.status}`), { status: r.status === 404 ? 404 : 502 })
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.part`
  await new Promise<void>((ok, fail) => {
    const out = createWriteStream(tmp)
    Readable.fromWeb(r.body as any).pipe(out).on('finish', ok).on('error', fail)
  })
  renameSync(tmp, file)
}

/** Bytes and file count of one mirrored repo on disk (partial downloads excluded). */
export function repoOnDisk(cacheDir: string, repo: string): { files: number; bytes: number } {
  const root = join(cacheDir, repo)
  let files = 0, bytes = 0
  const walk = (d: string) => {
    let names: string[]
    try { names = readdirSync(d) } catch { return }
    for (const n of names) {
      const f = join(d, n)
      const st = statSync(f)
      if (st.isDirectory()) walk(f)
      else if (!n.endsWith('.part')) { files++; bytes += st.size }
    }
  }
  if (normalize(root).startsWith(normalize(cacheDir) + sep)) walk(root)
  return { files, bytes }
}

export type ModelsReport = {
  models: { repo: string; label: string; approxMB: number; files: number; bytes: number; cached: boolean }[]
  tts?: unknown
  at: number
}

export function listModels(cacheDir: string): ModelsReport['models'] {
  return ALLOWED_REPOS.map(m => { const d = repoOnDisk(cacheDir, m.repo); return { ...m, ...d, cached: d.files > 0 } })
}

/** GET /api/models → { models, tts, at }: what the dev server has mirrored, plus the voice engine's health for today. */
export function modelsRoute(cacheDir: string, health?: () => unknown) {
  return (req: IncomingMessage, res: ServerResponse) => {
    if (req.method && req.method !== 'GET') { res.statusCode = 405; res.end(); return }
    const body: ModelsReport = { models: listModels(cacheDir), tts: health?.(), at: Date.now() }
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(body))
  }
}

/** The ONNX runtime's WebAssembly files, served from this machine (node_modules) instead of a public CDN:
 *  works offline, no third party sees the request. Only the runtime's own file names. */
export const ORT_FILE = /^ort-wasm-simd-threaded(?:\.(?:jsep|asyncify|jspi))?\.(?:wasm|mjs)$/
export function ortRoute(distDir: string) {
  return (req: IncomingMessage, res: ServerResponse) => {
    const name = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '')
    const file = join(distDir, name)
    if (!ORT_FILE.test(name) || !existsSync(file)) { res.statusCode = 404; res.end(); return }
    res.setHeader('Content-Length', statSync(file).size)
    res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
    res.setHeader('Cache-Control', 'public, max-age=86400')
    createReadStream(file).pipe(res)
  }
}
