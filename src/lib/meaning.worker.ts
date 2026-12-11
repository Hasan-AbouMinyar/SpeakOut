// Runs the meaning model (NLI cross-encoder, ~87 MB once) off the main thread, on this device.
import { AutoModelForSequenceClassification, AutoTokenizer, env, type PreTrainedModel, type PreTrainedTokenizer } from '@huggingface/transformers'

const M = 'Xenova/nli-deberta-v3-xsmall'
env.allowLocalModels = false
// Files come through the app's own server (/hf), which keeps a copy on disk: fast after the first time.
env.remoteHost = `${self.location.origin}/hf/`
// The runtime's WebAssembly from the app's own server too (server/models.ts ortRoute), not a public CDN.
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = `${self.location.origin}/ort/`

let ready: Promise<{ tok: PreTrainedTokenizer; model: PreTrainedModel; ent: number }> | null = null
function load() {
  if (!ready) {
    ready = (async () => {
      const [tok, model] = await Promise.all([
        AutoTokenizer.from_pretrained(M),
        AutoModelForSequenceClassification.from_pretrained(M, { dtype: 'q8', device: 'wasm' }),
      ])
      const labels = (model.config as unknown as { id2label: Record<string, string> }).id2label
      const ent = Number(Object.entries(labels).find(([, v]) => /entail/i.test(v))?.[0] ?? 1)
      return { tok, model, ent }
    })()
    ready.catch(() => { ready = null })
  }
  return ready
}

async function entail(a: string, b: string) {
  const { tok, model, ent } = await load()
  const { logits } = await model(tok(a, { text_pair: b, truncation: true }))
  const l = Array.from(logits.data as Float32Array)
  const m = Math.max(...l)
  const e = l.map(x => Math.exp(x - m))
  return e[ent] / e.reduce((s, x) => s + x, 0)
}

self.onmessage = async (e: MessageEvent<{ id: number; type: 'load' | 'pair'; a?: string; b?: string }>) => {
  const { id, type, a = '', b = '' } = e.data
  try {
    if (type === 'load') { await load(); postMessage({ id, ok: true }); return }
    const [ab, ba] = [await entail(a, b), await entail(b, a)]
    postMessage({ id, ok: true, ab, ba })
  } catch (err) {
    postMessage({ id, ok: false, error: String(err) })
  }
}
