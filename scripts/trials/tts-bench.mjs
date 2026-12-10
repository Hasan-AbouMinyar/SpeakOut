/* global process, performance, setTimeout, Buffer, console */
// TTS bench: msedge-tts (current, cloud, free) vs Kokoro-82M (local ONNX, Apache-2.0).
// Run from a throwaway dir that has kokoro-js@1.2.1 + msedge-tts installed (see docs/plan/trials.md):
//   cp scripts/trials/*.mjs "$TMPDIR/run-trials/" && cd "$TMPDIR/run-trials" && node tts-bench.mjs
// Writes out/<engine>-<i>.(mp3|wav) and out/tts-results.json. Edge MP3 -> 16 kHz WAV uses macOS afconvert.
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { SENTENCES } from './sentences.mjs'
import { writeWav, resample } from './wav.mjs'

mkdirSync('out', { recursive: true })
const results = { edge: [], kokoro: [], kokoroLoadMs: null, kokoroDtype: process.env.KOKORO_DTYPE || 'q8' }
const now = () => performance.now()

async function edge(text, i) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts')
  const tts = new MsEdgeTTS(), t0 = now()
  await tts.setMetadata('en-US-AvaNeural', OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)
  const { audioStream } = tts.toStream(text)
  let first = null; const chunks = []
  audioStream.on('data', d => { if (first === null) first = now() - t0; chunks.push(d) })
  await new Promise((res, rej) => { audioStream.on('end', res); audioStream.on('error', rej); setTimeout(() => rej(new Error('timeout')), 15000) })
  const total = now() - t0; tts.close()
  const mp3 = `out/edge-${i}.mp3`; writeFileSync(mp3, Buffer.concat(chunks))
  try { execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', mp3, `out/edge-${i}.wav`]) } catch { /* not macOS */ }
  return { i, firstAudioMs: Math.round(first), totalMs: Math.round(total), bytes: statSync(mp3).size }
}

const run = async () => {
  for (const [i, s] of SENTENCES.entries()) {
    try { results.edge.push(await edge(s, i)) } catch (e) { results.edge.push({ i, error: String(e) }) }
  }
  console.log('edge done', results.edge)

  const { KokoroTTS } = await import('kokoro-js')
  const t0 = now()
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: results.kokoroDtype, device: 'cpu' })
  results.kokoroLoadMs = Math.round(now() - t0)
  // warm-up (first call compiles kernels)
  await tts.generate('Hi.', { voice: 'af_heart' })
  for (const [i, s] of SENTENCES.entries()) {
    const t = now()
    const audio = await tts.generate(s, { voice: 'af_heart' })
    const ms = now() - t, dur = audio.audio.length / audio.sampling_rate
    writeWav(`out/kokoro-${i}.wav`, resample(audio.audio, audio.sampling_rate, 16000), 16000)
    results.kokoro.push({ i, firstAudioMs: Math.round(ms), totalMs: Math.round(ms), audioSec: +dur.toFixed(2), rtf: +(ms / 1000 / dur).toFixed(3) })
  }
  // streaming: time to first chunk for a 3-sentence paragraph
  try {
    const para = SENTENCES.slice(0, 3).join(' '), t = now()
    for await (const chunk of tts.stream(para, { voice: "af_heart" })) { void chunk; results.kokoroStreamFirstChunkMs = Math.round(now() - t); break }
  } catch (e) { results.kokoroStreamError = String(e) }
  writeFileSync('out/tts-results.json', JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
}
run().catch(e => { console.error(e); process.exit(1) })
