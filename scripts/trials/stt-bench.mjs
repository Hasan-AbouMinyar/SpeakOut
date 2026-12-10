/* global process, performance, setTimeout, console, FormData, Blob, fetch */
// STT bench: Moonshine tiny/base vs Whisper tiny.en/base.en (transformers.js v4, CPU, Node),
// plus Groq whisper-large-v3-turbo when GROQ_API_KEY is set. Input: out/{edge,kokoro}-<i>.wav (16 kHz)
// from tts-bench.mjs. Run from a dir with @huggingface/transformers@^4 installed:
//   cp scripts/trials/*.mjs "$TMPDIR/run-trials/tx4/" && cd "$TMPDIR/run-trials/tx4" && OUT=../out node stt-bench.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SENTENCES } from './sentences.mjs'
import { readWav, writeWav, resample, wer } from './wav.mjs'

const OUT = process.env.OUT || 'out'
const MODELS = (process.env.MODELS || 'onnx-community/moonshine-tiny-ONNX,onnx-community/moonshine-base-ONNX,onnx-community/whisper-tiny.en,onnx-community/whisper-base.en').split(',')
const DTYPE = process.env.DTYPE || 'q8'
const voices = ['edge', 'kokoro'].filter(v => existsSync(`${OUT}/${v}-0.wav`))
const clips = voices.flatMap(v => SENTENCES.map((ref, i) => {
  const w = readWav(`${OUT}/${v}-${i}.wav`)
  return { v, i, ref, audio: resample(w.samples, w.rate, 16000) }
}))
const now = () => performance.now()
const results = {}

async function local(model) {
  const { pipeline } = await import('@huggingface/transformers')
  const t0 = now()
  const asr = await pipeline('automatic-speech-recognition', model, { dtype: DTYPE, device: 'cpu' })
  const loadMs = Math.round(now() - t0)
  // Moonshine truncates the last word without an explicit budget (trials.md). Opt out with CAP=0.
  const cap = /moonshine/.test(model) && process.env.CAP !== '0'
  const opts = a => (cap ? { max_new_tokens: Math.ceil((a.length / 16000) * 6.5) + 4 } : {})
  await asr(clips[0].audio, opts(clips[0].audio)) // warm-up
  const rows = []
  for (const c of clips) {
    const t = now(), out = await asr(c.audio, opts(c.audio)), ms = now() - t
    rows.push({ v: c.v, i: c.i, ms: Math.round(ms), hyp: out.text.trim(), ...wer(c.ref, out.text) })
  }
  return { loadMs, rows }
}

async function groq() {
  const key = process.env.GROQ_API_KEY
  if (!key) return { skipped: 'GROQ_API_KEY not set' }
  const rows = []
  for (const c of clips) {
    writeWav(`${OUT}/_groq.wav`, c.audio, 16000)
    const fd = new FormData()
    fd.append('file', new Blob([readFileSync(`${OUT}/_groq.wav`)], { type: 'audio/wav' }), 'a.wav')
    fd.append('model', 'whisper-large-v3-turbo'); fd.append('language', 'en'); fd.append('response_format', 'json')
    const t = now()
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd })
    const j = await r.json(), ms = now() - t
    rows.push({ v: c.v, i: c.i, ms: Math.round(ms), hyp: j.text?.trim() ?? `ERR ${r.status}`, ...wer(c.ref, j.text ?? '') })
    await new Promise(res => setTimeout(res, 3100)) // free tier: 20 req/min
  }
  return { rows }
}

function summary(r) {
  if (!r.rows) return r
  const by = {}
  for (const v of voices) {
    const rs = r.rows.filter(x => x.v === v), ms = rs.map(x => x.ms).sort((a, b) => a - b)
    by[v] = { wer: +(rs.reduce((a, x) => a + x.errors, 0) / rs.reduce((a, x) => a + x.words, 0)).toFixed(3), p50ms: ms[Math.floor(ms.length / 2)], maxMs: ms.at(-1) }
  }
  return { loadMs: r.loadMs, ...by }
}

for (const m of MODELS) {
  try { results[m] = await local(m) } catch (e) { results[m] = { error: String(e).slice(0, 300) } }
  console.log(m, JSON.stringify(summary(results[m])))
}
try { results.groq = await groq() } catch (e) { results.groq = { error: String(e) } }
console.log('groq', JSON.stringify(summary(results.groq)))
writeFileSync(`${OUT}/stt-results.json`, JSON.stringify({ dtype: DTYPE, results, summary: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, summary(v)])) }, null, 2))
