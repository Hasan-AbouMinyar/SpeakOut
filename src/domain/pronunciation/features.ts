// Acoustic features every 10 ms: pitch (McLeod pitch method via `pitchy`) and loudness.
import { PitchDetector } from 'pitchy'

export const HOP_SEC = 0.01

/** Pitch in Hz per 10 ms frame (0 = unvoiced / unsure). Speech range 70–450 Hz. */
export function pitchTrack(audio: Float32Array, sr = 16000): Float32Array {
  const win = 1024, hop = Math.round(sr * HOP_SEC)
  const det = PitchDetector.forFloat32Array(win)
  det.minVolumeDecibels = -45
  const n = Math.max(0, Math.floor((audio.length - win) / hop) + 1)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const [f, clarity] = det.findPitch(audio.subarray(i * hop, i * hop + win), sr)
    out[i] = clarity > 0.85 && f >= 70 && f <= 450 ? f : 0
  }
  // The analysis window is centred 32 ms later than the frame start: shift so index i ≈ time i*10ms.
  const shift = Math.round(win / 2 / hop)
  return Float32Array.from({ length: out.length + shift }, (_, i) => (i >= shift ? out[i - shift] : 0))
}

/** Loudness in dB per 10 ms frame. */
export function energyTrack(audio: Float32Array, sr = 16000): Float32Array {
  const hop = Math.round(sr * HOP_SEC), win = hop * 2
  const n = Math.max(0, Math.floor(audio.length / hop))
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0
    for (let k = i * hop; k < Math.min(audio.length, i * hop + win); k++) { s += audio[k] * audio[k]; c++ }
    out[i] = 10 * Math.log10(s / Math.max(c, 1) + 1e-10)
  }
  return out
}

export const semitones = (hz: number, ref: number) => 12 * Math.log2(hz / ref)

export function median(xs: number[]) {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
