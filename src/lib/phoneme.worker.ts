// Runs the phoneme model (wav2vec2 fine-tuned to output IPA) off the main thread, on this device.
// First use downloads ~240 MB once; the browser caches it after that.
import { AutoModelForCTC, AutoProcessor, env, pipeline, type PreTrainedModel, type Processor } from '@huggingface/transformers'
import { energyTrack, pitchTrack } from '../domain/pronunciation/features'

const M = 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX'
env.allowLocalModels = false
// Files come through the app's own server (/hf), which keeps a copy on disk: fast after the first time.
env.remoteHost = `${self.location.origin}/hf/`
// The runtime's WebAssembly from the app's own server too (server/models.ts ortRoute), not a public CDN.
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = `${self.location.origin}/ort/`

let ready: Promise<{ proc: Processor; model: PreTrainedModel; id2: Record<number, string> }> | null = null

function load() {
  if (!ready) {
    ready = (async () => {
      const files: Record<string, { loaded: number; total: number }> = {}
      const progress = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file) return
        files[p.file] = { loaded: p.loaded ?? 0, total: p.total ?? 0 }
        const all = Object.values(files)
        const total = all.reduce((s, f) => s + f.total, 0)
        postMessage({ type: 'progress', value: total ? all.reduce((s, f) => s + f.loaded, 0) / total : 0 })
      }
      const webgpu = 'gpu' in navigator && !!(await (navigator as any).gpu?.requestAdapter?.().catch(() => null))
      const [vocab, proc, model] = await Promise.all([
        fetch(`${self.location.origin}/hf/${M}/resolve/main/vocab.json`).then(r => r.json() as Promise<Record<string, number>>),
        AutoProcessor.from_pretrained(M),
        AutoModelForCTC.from_pretrained(M, { dtype: 'q4', device: webgpu ? 'webgpu' : 'wasm', progress_callback: progress as any }),
      ])
      const id2: Record<number, string> = {}
      for (const [k, v] of Object.entries(vocab)) id2[v] = k
      return { proc, model, id2 }
    })()
    ready.catch(() => { ready = null })
  }
  return ready
}

/**
 * One pass of the model + the acoustic features:
 * • tokens: greedy CTC decode (best token per 20 ms frame, repeats merged, blank dropped),
 * • lp: log-probabilities of every token at every frame (for forced alignment / GOP),
 * • pitch & loudness every 10 ms (for word stress and intonation).
 */
async function analyse(audio: Float32Array) {
  const { proc, model, id2 } = await load()
  const inputs = await proc(audio)
  const { logits } = await model(inputs)
  const [, T, V] = logits.dims as number[]
  const d = logits.data as Float32Array
  const lp = new Float32Array(T * V)
  const tokens: string[] = []
  let prev = -1
  for (let i = 0; i < T; i++) {
    let best = 0, bv = -Infinity
    for (let v = 0; v < V; v++) { const x = d[i * V + v]; if (x > bv) { bv = x; best = v } }
    let sum = 0
    for (let v = 0; v < V; v++) sum += Math.exp(d[i * V + v] - bv)
    const norm = bv + Math.log(sum)
    for (let v = 0; v < V; v++) lp[i * V + v] = d[i * V + v] - norm
    if (best !== prev && id2[best] !== '<pad>') tokens.push(id2[best])
    prev = best
  }
  const blank = Number(Object.keys(id2).find(k => id2[Number(k)] === '<pad>') ?? 0)
  return { tokens, lp, T, V, blank, pitch: pitchTrack(audio), energy: energyTrack(audio) }
}

// ---- 5E trial: local Moonshine STT (only reached when the sttLocalMoonshine flag is on; see lib/flags) ----
// Loaded lazily on the first 'stt' message, never by 'load'/'run': the phoneme path is untouched.
type Asr = (audio: Float32Array, opts?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>
const asrs = new Map<string, Promise<Asr>>()
function loadAsr(model: string) {
  let p = asrs.get(model)
  if (!p) {
    p = (async () => {
      const webgpu = 'gpu' in navigator && !!(await (navigator as any).gpu?.requestAdapter?.().catch(() => null))
      try {
        return (await pipeline('automatic-speech-recognition', model, { device: webgpu ? 'webgpu' : 'wasm', dtype: webgpu ? 'q4' : 'q8' } as any)) as unknown as Asr
      } catch (e) {
        if (!webgpu) throw e
        return (await pipeline('automatic-speech-recognition', model, { device: 'wasm', dtype: 'q8' } as any)) as unknown as Asr
      }
    })()
    p.catch(() => { asrs.delete(model) })
    asrs.set(model, p)
  }
  return p
}

async function transcribe(model: string, audio: Float32Array, maxNewTokens: number) {
  const asr = await loadAsr(model)
  const out = await asr(audio, { max_new_tokens: maxNewTokens })
  return (Array.isArray(out) ? out.map(o => o.text).join(' ') : out.text).trim()
}

const post = (m: unknown, transfer: Transferable[]) => (self as unknown as Worker).postMessage(m, transfer)

onmessage = async (e: MessageEvent<{ id: number; type: 'load' | 'run' | 'stt'; audio?: Float32Array; model?: string; maxNewTokens?: number }>) => {
  const { id, type, audio } = e.data
  try {
    if (type === 'stt') {
      postMessage({ id, ok: true, text: await transcribe(e.data.model!, audio!, e.data.maxNewTokens!) })
    } else if (type === 'load') {
      const { id2 } = await load()
      const vocab: string[] = []
      for (const [k, v] of Object.entries(id2)) vocab[Number(k)] = v
      postMessage({ id, ok: true, vocab })
    } else {
      const r = await analyse(audio!)
      post({ id, ok: true, ...r }, [r.lp.buffer as ArrayBuffer, r.pitch.buffer as ArrayBuffer, r.energy.buffer as ArrayBuffer])
    }
  } catch (err) {
    postMessage({ id, ok: false, error: String((err as Error)?.message ?? err) })
  }
}
