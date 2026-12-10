// Lip sync from the sound itself: every frame, the spectrum of Ava's voice says which mouth shape fits.
// No timings or text needed, so it works the same for the live call (PCM stream) and the reading voice (<audio>).
//   rest — silence: lips together
//   ss   — hiss / fricatives (s, sh, f, th, t…): energy high up, teeth showing
//   oo   — rounded vowels (oo, oh, w): low first formant, almost nothing in the second
//   ee   — front vowels (ee, i, e): a strong second formant
//   aa   — open vowels (a, ah, uh): the default voiced shape
// `open` (0–1) is how far the jaw drops, from the loudness. classify() is pure; MouthReader adds smoothing.

export type Viseme = 'rest' | 'aa' | 'ee' | 'oo' | 'ss'
export const VISEMES: readonly Viseme[] = ['rest', 'aa', 'ee', 'oo', 'ss']
export type MouthFrame = { shape: Viseme; open: number }
export const REST: MouthFrame = { shape: 'rest', open: 0 }

/** Energy (linear power) in [lo, hi) Hz from a dB spectrum (AnalyserNode.getFloatFrequencyData). */
export function band(db: Float32Array, sampleRate: number, lo: number, hi: number) {
  const hz = sampleRate / 2 / db.length
  let sum = 0
  for (let i = Math.max(1, Math.floor(lo / hz)); i < Math.min(db.length, Math.ceil(hi / hz)); i++) {
    const v = db[i]
    if (Number.isFinite(v)) sum += 10 ** (v / 10)
  }
  return sum
}

/** One frame → a shape. `rms` is the loudness of the same frame (time domain, 0–1). */
export function classify(db: Float32Array, sampleRate: number, rms: number): MouthFrame {
  if (rms < 0.012) return REST
  const low = band(db, sampleRate, 150, 900) // F1
  const mid = band(db, sampleRate, 900, 2600) // F2
  const high = band(db, sampleRate, 3200, Math.min(8000, sampleRate / 2)) // hiss
  const all = low + mid + high || 1
  const open = Math.min(1, Math.max(0.15, (rms - 0.012) * 9))
  if (high / all > 0.42) return { shape: 'ss', open: Math.min(open, 0.35) }
  const f2 = mid / (low || 1e-9)
  if (f2 < 0.22) return { shape: 'oo', open: Math.min(open, 0.6) }
  if (f2 > 0.85) return { shape: 'ee', open: Math.min(open, 0.55) }
  return { shape: 'aa', open }
}

/**
 * Reads an AnalyserNode once per animation frame. A new shape must hold for ~2 frames before it shows (no flicker),
 * and the jaw eases toward its target, quicker to open than to close (like a real mouth).
 */
export class MouthReader {
  private db: Float32Array<ArrayBuffer>
  private td: Float32Array<ArrayBuffer>
  private shape: Viseme = 'rest'
  private pending: Viseme = 'rest'
  private seen = 0
  private open = 0
  constructor(private analyser: AnalyserNode) {
    analyser.smoothingTimeConstant = 0.35
    this.db = new Float32Array(analyser.frequencyBinCount)
    this.td = new Float32Array(analyser.fftSize)
  }
  read(): MouthFrame {
    this.analyser.getFloatFrequencyData(this.db)
    this.analyser.getFloatTimeDomainData(this.td)
    let s = 0
    for (let i = 0; i < this.td.length; i++) s += this.td[i] * this.td[i]
    const f = classify(this.db, this.analyser.context.sampleRate, Math.sqrt(s / this.td.length))
    if (f.shape === this.pending) this.seen++
    else { this.pending = f.shape; this.seen = 1 }
    if (this.seen >= 2 || f.shape === 'rest' || this.shape === 'rest') this.shape = this.pending
    this.open += (f.open - this.open) * (f.open > this.open ? 0.6 : 0.35)
    return { shape: this.shape, open: this.shape === 'rest' ? 0 : this.open }
  }
}
