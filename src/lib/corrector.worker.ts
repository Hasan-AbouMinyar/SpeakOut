// The on-device grammar corrector (T5-small trained for grammatical error correction, Unbabel/gec-t5_small,
// Apache-2.0; ONNX int8 export, ~94 MB once). It reads one sentence and writes it back corrected; edits.ts says
// what changed and why. Runs off the main thread with plain ONNX Runtime: encoder once, then the decoder one word
// at a time (greedy: as good as beam search on our learner set, and much faster).
import * as ort from 'onnxruntime-web/webgpu'
import { AutoTokenizer, env, type PreTrainedTokenizer } from '@huggingface/transformers'

const REPO = 'JonaWhisper/jonawhisper-gec-t5-small-onnx'
const base = `${self.location.origin}/hf/${REPO}/resolve/main/`
env.allowLocalModels = false
env.remoteHost = `${self.location.origin}/hf/`
// The runtime's WebAssembly from the app's own server (server/models.ts ortRoute), not a public CDN.
ort.env.wasm.wasmPaths = `${self.location.origin}/ort/`
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = `${self.location.origin}/ort/`

const START = 0, END = 1
/** Spoken sentences are short; anything longer is cut (the model was trained on ≤128 tokens). */
const MAX_IN = 96, MAX_OUT = 96

type Loaded = { tok: PreTrainedTokenizer; enc: ort.InferenceSession; dec: ort.InferenceSession }
let ready: Promise<Loaded> | null = null

async function session(file: string) {
  const r = await fetch(base + file)
  if (!r.ok) throw new Error(`${file}: ${r.status}`)
  return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] })
}

function load() {
  if (!ready) {
    ready = (async () => {
      const [tok, enc, dec] = await Promise.all([
        AutoTokenizer.from_pretrained(REPO),
        session('encoder_model_int8.onnx'),
        session('decoder_model_int8.onnx'),
      ])
      return { tok, enc, dec }
    })()
    ready.catch(() => { ready = null })
  }
  return ready
}

const ids = (a: number[]) => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, a.length])

async function correct(sentence: string): Promise<string> {
  const { tok, enc, dec } = await load()
  const input = (tok.encode(`gec: ${sentence}`) as number[]).slice(0, MAX_IN)
  const mask = ids(input.map(() => 1))
  const { last_hidden_state: h } = await enc.run({ input_ids: ids(input), attention_mask: mask })
  const out = [START]
  for (let step = 0; step < MAX_OUT; step++) {
    const { logits } = await dec.run({ input_ids: ids(out), encoder_hidden_states: h, encoder_attention_mask: mask })
    const V = logits.dims[2], data = logits.data as Float32Array, off = (out.length - 1) * V
    let best = 0, top = -Infinity
    for (let v = 0; v < V; v++) if (data[off + v] > top) { top = data[off + v]; best = v }
    if (best === END) break
    out.push(best)
  }
  return tok.decode(out.slice(1), { skip_special_tokens: true }).trim()
}

self.onmessage = async (e: MessageEvent<{ id: number; type: 'load' | 'fix'; text?: string }>) => {
  const { id, type, text = '' } = e.data
  try {
    if (type === 'load') { await load(); postMessage({ id, ok: true }); return }
    postMessage({ id, ok: true, text: await correct(text) })
  } catch (err) {
    postMessage({ id, ok: false, error: String(err) })
  }
}
