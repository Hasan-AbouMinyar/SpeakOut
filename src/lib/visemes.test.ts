import { describe, expect, it } from 'vitest'
import { band, classify } from './visemes'

const SR = 24000, BINS = 256
/** A dB spectrum with energy (0 dB) at the given Hz peaks and silence (-120 dB) elsewhere. */
function spectrum(peaks: [hz: number, db: number][]) {
  const s = new Float32Array(BINS).fill(-120)
  const hz = SR / 2 / BINS
  for (const [f, d] of peaks) for (let k = -1; k <= 1; k++) s[Math.round(f / hz) + k] = d
  return s
}

describe('visemes', () => {
  it('measures band energy in linear power', () => {
    const s = spectrum([[500, 0]])
    expect(band(s, SR, 150, 900)).toBeGreaterThan(2)
    expect(band(s, SR, 900, 2600)).toBeLessThan(1e-9)
  })
  it('silence closes the mouth', () => expect(classify(spectrum([[500, 0]]), SR, 0.005)).toEqual({ shape: 'rest', open: 0 }))
  it('hiss shows teeth', () => expect(classify(spectrum([[5000, 0], [500, -20]]), SR, 0.1).shape).toBe('ss'))
  it('a low F1 and no F2 rounds the lips (oo)', () => expect(classify(spectrum([[350, 0], [1200, -20]]), SR, 0.1).shape).toBe('oo'))
  it('a strong F2 spreads them (ee)', () => expect(classify(spectrum([[300, 0], [2200, 0]]), SR, 0.1).shape).toBe('ee'))
  it('in between is an open vowel (aa)', () => expect(classify(spectrum([[750, 0], [1200, -3]]), SR, 0.1).shape).toBe('aa'))
  it('louder opens the jaw more', () => {
    const s = spectrum([[750, 0], [1200, -3]])
    expect(classify(s, SR, 0.12).open).toBeGreaterThan(classify(s, SR, 0.04).open)
  })
})
