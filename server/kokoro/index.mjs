/* global process, console, Buffer */
// Kokoro-82M (q8, CPU) as its own Node process, so its transformers v3 never meets the app's v4.
// Only used when Edge TTS fails and TTS_KOKORO_FALLBACK=1 (see client.ts). Install once: `cd server/kokoro && npm i`.
// POST /tts {text, voice?, speed?} → 24 kHz WAV.  GET /health → {ok}.  Listens on 127.0.0.1 only.
import { createServer } from 'node:http'
import { KokoroTTS } from 'kokoro-js'

const PORT = Number(process.env.KOKORO_PORT || 5179)
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'
let tts = null
const ready = KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'cpu' })
  .then(async t => { tts = t; await t.generate('Hi.', { voice: 'af_heart' }); console.log(`[kokoro] warm on :${PORT}`) }) // warm-up
  .catch(e => { console.error('[kokoro] load failed', e); process.exitCode = 1 })

const body = req => new Promise((res, rej) => {
  let s = ''
  req.on('data', c => { s += c; if (s.length > 10_000) { rej(new Error('too large')); req.destroy() } })
  req.on('end', () => res(s)); req.on('error', rej)
})

createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(tts ? 200 : 503, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: !!tts }))
      return
    }
    if (req.method !== 'POST' || req.url !== '/tts') { res.writeHead(404).end(); return }
    const { text, voice = 'af_heart', speed = 1 } = JSON.parse(await body(req) || '{}')
    const clean = String(text ?? '').trim().slice(0, 600)
    const v = /^[a-z]{2}_[a-z]{1,20}$/.test(String(voice)) ? String(voice) : 'af_heart' // only well-formed voice ids reach the model
    if (!clean) { res.writeHead(400).end('no text'); return }
    await ready
    if (!tts) { res.writeHead(503).end('not ready'); return }
    const audio = await tts.generate(clean, { voice: v, speed: Math.min(2, Math.max(0.5, Number(speed) || 1)) })
    const wav = Buffer.from(audio.toWav())
    res.writeHead(200, { 'content-type': 'audio/wav', 'x-duration': String(audio.audio.length / audio.sampling_rate) }).end(wav)
  } catch (e) {
    res.writeHead(500).end(String(e?.message ?? e))
  }
}).listen(PORT, '127.0.0.1')
