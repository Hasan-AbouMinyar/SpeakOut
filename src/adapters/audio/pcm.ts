// Browser audio I/O for live conversations: mic → streamed 16 kHz PCM frames (nothing is kept), and 24 kHz PCM → speakers
// with a jitter-free queue that can be cut instantly when you interrupt (barge-in).
import { MouthReader, type MouthFrame } from '../../lib/visemes'
import { micStream, onMicSwap, watchContext } from '../../lib/mic'
import workletUrl from './capture.worklet.js?url'

const rms = (a: Float32Array) => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / Math.max(a.length, 1)) }

export class PcmCapture {
  private ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private src: MediaStreamAudioSourceNode | null = null
  private unswap: (() => void) | null = null
  level = 0
  muted = false

  private run = 0 // bumped by stop(): a start() still awaiting the mic/worklet must not build a graph nobody will close

  async start(onChunk: (base64: string) => void) {
    const run = ++this.run
    const stream = await micStream() // echo cancellation + noise suppression already on
    if (run !== this.run) return
    const ctx = new AudioContext()
    this.ctx = ctx
    watchContext(ctx) // iOS interruptions → MicHealth, and resume on the next tap
    // stop() during the load closes the context and the load fails: that is a cancel, not an error (the caller sees
    // its own 'line dropped' state). Only a real failure of a still-wanted start is thrown.
    await ctx.audioWorklet.addModule(workletUrl).catch(e => { if (run !== this.run) return; if (this.ctx === ctx) this.stop(); throw e })
    if (run !== this.run || this.ctx !== ctx) return
    const node = new AudioWorkletNode(ctx, 'pcm-capture')
    this.node = node
    this.node.port.onmessage = (e: MessageEvent<{ pcm: Int16Array; f32: Float32Array }>) => {
      this.level = Math.min(1, rms(e.data.f32) * 5)
      if (this.muted) return
      onChunk(toBase64(new Uint8Array(e.data.pcm.buffer)))
    }
    // Headset unplugged / track ended: the shared mic re-acquires, and the call keeps streaming from the new one.
    const plug = (m: MediaStream) => { this.src?.disconnect(); this.src = ctx.createMediaStreamSource(m); this.src.connect(node) }
    plug(stream)
    this.unswap = onMicSwap(plug)
  }

  stop() {
    this.run++
    this.unswap?.(); this.unswap = null
    this.src?.disconnect(); this.src = null
    if (this.node) this.node.port.onmessage = null
    this.node?.disconnect()
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {})
    this.node = null; this.ctx = null; this.level = 0
  }
}

export class PcmPlayer {
  private ctx = new AudioContext({ sampleRate: 24000 })
  private gain = this.ctx.createGain()
  private analyser = this.ctx.createAnalyser()
  private next = 0
  private live = new Set<AudioBufferSourceNode>()
  private buf = new Float32Array(512)

  private lips: MouthReader

  constructor() {
    this.analyser.fftSize = 512
    this.gain.connect(this.analyser).connect(this.ctx.destination)
    this.lips = new MouthReader(this.analyser)
  }

  play(base64: string) {
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}) // suspended, or iOS 'interrupted'
    const bytes = fromBase64(base64)
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1)
    const ab = this.ctx.createBuffer(1, pcm.length, 24000)
    const ch = ab.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768
    const src = this.ctx.createBufferSource()
    src.buffer = ab
    src.connect(this.gain)
    // Small lead (60 ms) so network jitter doesn't make gaps; then buffers are glued back to back.
    const at = Math.max(this.next, this.ctx.currentTime + 0.06)
    src.start(at)
    this.next = at + ab.duration
    this.live.add(src)
    src.onended = () => this.live.delete(src)
  }

  /** Cut the agent off right now (you started talking). */
  clear() {
    for (const s of this.live) { try { s.stop() } catch { /* already stopped */ } }
    this.live.clear()
    this.next = 0
  }

  get speaking() { return this.live.size > 0 }

  level() {
    this.analyser.getFloatTimeDomainData(this.buf)
    return Math.min(1, rms(this.buf) * 5)
  }

  /** The mouth shape for what is playing right now (lib/visemes). Read once per frame. */
  mouth(): MouthFrame { return this.lips.read() }

  close() { this.clear(); if (this.ctx.state !== 'closed') this.ctx.close().catch(() => {}) }
}

function toBase64(u8: Uint8Array) {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
function fromBase64(b64: string) {
  const s = atob(b64)
  const u8 = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i)
  return u8
}
