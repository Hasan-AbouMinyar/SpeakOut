/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Runs on the audio thread: downsample the mic to 16 kHz mono and post ~40 ms Int16 chunks.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / 16000
    this.pos = 0
    this.buf = new Int16Array(640)
    this.n = 0
    this.f = new Float32Array(640)
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (!ch) return true
    // Linear-interpolation resampler, continuous across blocks.
    while (this.pos < ch.length) {
      const i = Math.floor(this.pos), t = this.pos - i
      const a = ch[i], b = i + 1 < ch.length ? ch[i + 1] : a
      const v = a + (b - a) * t
      this.f[this.n] = v
      this.buf[this.n++] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)))
      if (this.n === this.buf.length) {
        this.port.postMessage({ pcm: this.buf.slice(0), f32: this.f.slice(0) })
        this.n = 0
      }
      this.pos += this.ratio
    }
    this.pos -= ch.length
    return true
  }
}
registerProcessor('pcm-capture', Capture)
