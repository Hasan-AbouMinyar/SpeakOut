import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { EDGE_VOICES, makeTts, ttsStats } from './server/tts'
import { modelMirror, modelsRoute } from './server/models'
import { apiGuard, liveTokenRoute, readBody } from './server/live'
import { ltRoute } from './server/lt'

const root = fileURLToPath(new URL('.', import.meta.url))
/** A TTS request is one line of text plus a voice name and a rate. */
const TTS_MAX_BYTES = 16 * 1024

// Keys live in .env.local on this machine only. The browser talks to /api/*;
// this dev server adds the key and forwards: Gemini (required) and Groq (optional backup engine).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '')
  // After a pull that added a library, the dev server fails with "Failed to resolve import".
  // Say the real fix up front.
  const noThree = !existsSync(join(root, 'node_modules', 'three', 'package.json'))
  if (noThree) console.warn('\n  ⚠ three.js is missing, so Ava shows as a still picture. Run: npm install, then restart npm run dev\n')
  const key = env.GEMINI_API_KEY || ''
  const groq = env.GROQ_API_KEY || ''
  return {
    root,
    // Without three, load a stand-in so the page doesn't break (Ava stays a still picture).
    resolve: noThree ? { alias: [{ find: /^\.\/robot3d$/, replacement: join(root, 'src/companion/robot3d.missing.ts') }] } : undefined,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'key-status',
        configureServer(server) {
          server.middlewares.use('/api/status', (_req, res) => {
            res.setHeader('Content-Type', 'application/json')
            res.setHeader('Cache-Control', 'no-store') // the client caches 30 s itself (lib/gemini.ts); no HTTP cache on top
            res.end(JSON.stringify({ hasKey: key.length > 0, hasGroq: groq.length > 0, hasEleven: !!env.ELEVENLABS_API_KEY, voices: EDGE_VOICES, tts: ttsStats() }))
          })
          // Professional voice: POST {text, voice, rate} → {audio(base64 mp3), words:[{text,start,end}], engine}
          const synth = makeTts(join(root, '.tts-cache'), env)
          server.middlewares.use('/hf', modelMirror(join(root, '.model-cache')))
          // What the dev server has mirrored + the voice engine's health today (Settings › storage & models, 4D).
          server.middlewares.use('/api/models', modelsRoute(join(root, '.model-cache'), ttsStats))
          server.middlewares.use('/api/live/token', liveTokenRoute(key))
          // Post-task grammar on TYPED planning text (R3.9, ADR-015): same origin, JSON only, ≤ 20 KB (server/lt.ts).
          server.middlewares.use('/api/lt', ltRoute())
          // Same-origin JSON only (R5.1); the only caller (src/lib/voice.ts) sends application/json.
          server.middlewares.use('/api/tts', async (req, res) => {
            const send = (code: number, body: object) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
            const g = apiGuard({ method: req.method, origin: req.headers.origin ?? null, host: req.headers.host ?? null, contentType: req.headers['content-type'] ?? null })
            if (!g.ok) { req.resume(); return send(g.status, { error: g.error }) }
            const read = await readBody(req, TTS_MAX_BYTES).catch(() => null)
            if (!read) return send(400, { error: 'bad body' })
            const { body, tooLarge } = read
            if (tooLarge) return send(413, { error: 'too large' })
            let parsed: { text?: unknown; voice?: unknown; rate?: unknown }
            try { parsed = JSON.parse(body || '{}') } catch { return send(400, { error: 'bad json' }) }
            const v = typeof parsed.voice === 'string' && EDGE_VOICES.includes(parsed.voice) ? parsed.voice : EDGE_VOICES[0]
            try {
              send(200, await synth(String(parsed.text ?? ''), v, Number(parsed.rate) || 1))
            } catch (e) {
              send(502, { error: e instanceof Error ? e.message : String(e) })
            }
          })
        },
      },
    ],
    server: {
      port: 5179,
      proxy: {
        '/api/interactions': {
          target: 'https://generativelanguage.googleapis.com',
          changeOrigin: true,
          rewrite: () => '/v1beta/interactions',
          headers: { 'x-goog-api-key': key },
        },
        '/api/groq': {
          target: 'https://api.groq.com',
          changeOrigin: true,
          rewrite: p => p.replace(/^\/api\/groq/, '/openai/v1'),
          headers: { Authorization: `Bearer ${groq}` },
        },
      },
    },
  }
})
