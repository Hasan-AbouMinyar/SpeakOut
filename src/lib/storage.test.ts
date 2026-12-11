import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clearModel, estimate, fmtBytes, isModelUrl, MODEL_REPO, modelSize, SPEEDS, speedToRate, usedShare } from './storage'
import { ALLOWED_REPOS, allowedPath, listModels, modelMirror, ORT_FILE, ortRoute } from '../../server/models'
import { resetTtsStats, ttsStats } from '../../server/tts'

describe('storage', () => {
  it('formats bytes in short Arabic units', () => {
    expect(fmtBytes(0)).toBe('0 ك.ب')
    expect(fmtBytes(512)).toBe('1 ك.ب')
    expect(fmtBytes(240 * 1024 * 1024)).toBe('240 ميغا')
    expect(fmtBytes(1.5 * 1024 ** 3)).toBe('1.5 جيغا')
  })
  it('share of quota is clamped and safe on unknown quota', () => {
    expect(usedShare({ used: 5, quota: 10 })).toBe(0.5)
    expect(usedShare({ used: 50, quota: 10 })).toBe(1)
    expect(usedShare({ used: 5, quota: 0 })).toBe(0)
  })
  it('only the model repo counts as model files', () => {
    expect(isModelUrl(`http://localhost:5179/hf/${MODEL_REPO}/resolve/main/onnx/model.onnx`)).toBe(true)
    expect(isModelUrl('http://localhost:5179/hf/other/repo/resolve/main/x.onnx')).toBe(false)
  })
  it('APIs missing → null / 0, never throws', async () => {
    expect(await modelSize()).toBeNull()
    expect(await clearModel()).toBe(0)
    expect(await estimate()).toBeNull()
  })
  it('speeds map to browser-style rates that stay within the neural voice cap', () => {
    expect(speedToRate(1)).toBe(0.92)
    for (const s of SPEEDS) expect(speedToRate(s) / 0.92).toBeLessThanOrEqual(1.1)
  })
})

describe('local ONNX runtime files', () => {
  it('serves only the runtime\'s own file names', () => {
    for (const ok of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) expect(ORT_FILE.test(ok)).toBe(true)
    for (const no of ['../package.json', 'ort.all.bundle.min.mjs', 'ort-wasm-simd-threaded.wasm.map', 'x/ort-wasm-simd-threaded.wasm']) expect(ORT_FILE.test(no)).toBe(false)
  })
  it('anything else → 404', () => {
    const res = { statusCode: 200, setHeader() {}, end() {} }
    ortRoute('/nonexistent')({ url: '/../../etc/passwd' } as never, res as never)
    expect(res.statusCode).toBe(404)
  })
})

describe('server model allowlist', () => {
  it('includes the meaning model', () => expect(ALLOWED_REPOS.map(r => r.repo)).toContain('Xenova/nli-deberta-v3-xsmall'))
  it('includes the grammar corrector, and only its files', () => {
    expect(ALLOWED_REPOS.map(r => r.repo)).toContain('JonaWhisper/jonawhisper-gec-t5-small-onnx')
    expect(allowedPath('JonaWhisper/jonawhisper-gec-t5-small-onnx/resolve/main/decoder_model_int8.onnx')).toBe(true)
    expect(allowedPath('JonaWhisper/other-model/resolve/main/model.onnx')).toBe(false)
  })
  const repo = ALLOWED_REPOS[0].repo
  it('is an array and accepts only listed repos with plain file paths', () => {
    expect(Array.isArray(ALLOWED_REPOS)).toBe(true)
    expect(allowedPath(`${repo}/resolve/main/config.json`)).toBe(true)
    expect(allowedPath(`${repo}/resolve/main/onnx/model_quantized.onnx`)).toBe(true)
    expect(allowedPath(`${repo}/resolve/main/`)).toBe(false)
    expect(allowedPath(`${repo}/resolve/main/../../etc/passwd`)).toBe(false)
    expect(allowedPath('someone/else/resolve/main/model.onnx')).toBe(false)
    expect(allowedPath(`${repo}/resolve/dev/model.onnx`)).toBe(false)
  })
  it('unknown repo → 404 without touching the network', async () => {
    const res = { statusCode: 200, ended: false, setHeader() {}, end() { this.ended = true } }
    await modelMirror('/nonexistent')({ url: '/evil/repo/resolve/main/x.onnx' } as never, res as never)
    expect(res.statusCode).toBe(404)
    expect(res.ended).toBe(true)
  })
  it('lists mirrored sizes from disk, ignoring partial downloads', () => {
    const dir = mkdtempSync(join(tmpdir(), 'models-'))
    mkdirSync(join(dir, repo, 'onnx'), { recursive: true })
    writeFileSync(join(dir, repo, 'config.json'), '{}')
    writeFileSync(join(dir, repo, 'onnx', 'model.onnx'), 'abcd')
    writeFileSync(join(dir, repo, 'onnx', 'big.onnx.part'), 'xxxxxxxx')
    const [m] = listModels(dir)
    expect(m).toMatchObject({ repo, files: 2, bytes: 6, cached: true })
    expect(listModels(join(dir, 'empty'))[0].cached).toBe(false)
  })
})

describe('tts meter', () => {
  it('starts at zero for today and reports ok', () => {
    resetTtsStats()
    const s = ttsStats()
    expect(s).toMatchObject({ synth: 0, cached: 0, edgeFail: 0, fallback: 0, ok: true })
    expect(s.day).toBe(new Date().toISOString().slice(0, 10))
  })
})
