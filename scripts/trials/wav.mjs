/* global Buffer */
// Tiny WAV helpers (no deps): read 16-bit PCM / float WAV -> Float32 mono, write Float32 -> 16-bit WAV,
// linear resample. Good enough for a bench; not for production audio.
import { readFileSync, writeFileSync } from 'node:fs'

export function readWav(path) {
  const b = readFileSync(path)
  let p = 12, fmt = null, data = null
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4)
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) }
    if (id === 'data') { data = b.subarray(p + 8, p + 8 + size); break }
    p += 8 + size + (size & 1)
  }
  if (!fmt || !data) throw new Error('bad wav ' + path)
  const n = data.length / (fmt.bits / 8) / fmt.ch, out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const o = i * fmt.ch * (fmt.bits / 8)
    out[i] = fmt.tag === 3 ? data.readFloatLE(o) : data.readInt16LE(o) / 32768
  }
  return { rate: fmt.rate, samples: out }
}

export function writeWav(path, samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2)
  writeFileSync(path, b)
}

export function resample(x, from, to) {
  if (from === to) return x
  const n = Math.round(x.length * to / from), y = new Float32Array(n), r = from / to
  for (let i = 0; i < n; i++) { const t = i * r, k = Math.floor(t), f = t - k; y[i] = (x[k] ?? 0) * (1 - f) + (x[k + 1] ?? x[k] ?? 0) * f }
  return y
}

// Word error rate on normalised text (lowercase, no punctuation, contractions kept as one token).
export function norm(s) { return s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').trim().split(/\s+/).filter(Boolean) }
export function wer(ref, hyp) {
  const r = norm(ref), h = norm(hyp), d = Array.from({ length: r.length + 1 }, (_, i) => [i, ...Array(h.length).fill(0)])
  for (let j = 1; j <= h.length; j++) d[0][j] = j
  for (let i = 1; i <= r.length; i++) for (let j = 1; j <= h.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1))
  return { errors: d[r.length][h.length], words: r.length }
}
