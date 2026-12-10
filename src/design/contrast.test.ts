import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AA, blend, contrast, parseHex, readPalettes, type Palette } from './contrast'

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const { light, dark } = readPalettes(css)

const PASTELS = ['p-blue', 'p-pink', 'p-yellow', 'p-mint', 'p-lilac', 'p-peach', 'p-sky', 'p-lime']
const VERDICTS = ['hit', 'again', 'miss'] as const

type Pair = { fg: string; bg: string; min: number; soft?: number }
/** Every text-on-surface pair the screens use. `soft`: the bg is `fg` at that alpha over `bg` (e.g. bg-miss/10). */
const PAIRS: Pair[] = [
  ...['paper', 'sheet', 'card', ...PASTELS].flatMap(bg => [
    { fg: 'ink', bg, min: AA.text },
    { fg: 'muted', bg, min: AA.text },
  ]),
  ...['paper', 'sheet', 'card', 'act-soft'].map(bg => ({ fg: 'act', bg, min: AA.text })),
  { fg: 'on-act', bg: 'act', min: AA.text },
  { fg: 'on-cta', bg: 'cta', min: AA.text },
  { fg: 'listen', bg: 'sheet', min: AA.text },
  { fg: 'listen', bg: 'paper', min: AA.text },
  ...['hit', 'miss', 'ambush'].flatMap(fg => [
    { fg, bg: 'sheet', min: AA.text },
    { fg, bg: 'paper', min: AA.text },
    { fg, bg: 'paper', min: AA.text, soft: 0.1 },
    { fg, bg: 'sheet', min: AA.text, soft: 0.1 }, // e.g. the call's error line (bg-miss/10) inside a sheet
    { fg, bg: 'card', min: AA.text },
  ]),
  { fg: 'listen', bg: 'card', min: AA.text },
  { fg: 'muted', bg: 'act-soft', min: AA.text },
  ...VERDICTS.flatMap(v => [
    { fg: `on-tint-${v}`, bg: `tint-${v}`, min: AA.text },
    { fg: 'ink', bg: `tint-${v}`, min: AA.text },
  ]),
  // The hero stage: small white text on its upper half, large titles anywhere.
  { fg: 'on-hero', bg: 'hero-a', min: AA.text },
  { fg: 'on-hero', bg: 'hero-b', min: AA.large },
]

function ratio(p: Pair, pal: Palette) {
  const fg = pal[p.fg], bg = pal[p.bg]
  if (!fg || !bg) throw new Error(`missing token ${!fg ? p.fg : p.bg}`)
  return contrast(fg, p.soft ? blend(fg, bg, p.soft) : bg)
}

describe('contrast math', () => {
  it('matches WCAG reference values', () => {
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
    expect(contrast('#fff', '#fff')).toBe(1)
  })
  it('parses short and long hex, and rejects junk', () => {
    expect(parseHex('#abc')).toEqual([170, 187, 204])
    expect(parseHex('4a63ee')).toEqual([74, 99, 238])
    expect(() => parseHex('red')).toThrow()
  })
  it('blends a colour over a background', () => {
    expect(blend('#000000', '#ffffff', 0.5)).toEqual([128, 128, 128])
  })
})

describe('design tokens (src/index.css)', () => {
  it('reads both palettes, with dark overriding light', () => {
    expect(light.ink).toBe('#0e1230')
    expect(dark.ink).not.toBe(light.ink)
    for (const v of VERDICTS) for (const k of [`tint-${v}`, `on-tint-${v}`]) {
      expect(light[k], k).toBeTruthy()
      expect(dark[k], k).toBeTruthy()
      expect(dark[k], k).not.toBe(light[k])
    }
  })

  for (const [mode, pal] of [['light', light], ['dark', dark]] as const) {
    it.each(PAIRS.map(p => [`${p.fg} on ${p.bg}${p.soft ? `/${p.soft * 100}` : ''}`, p] as const))(`${mode}: %s passes AA`, (_, p) => {
      expect(ratio(p, pal)).toBeGreaterThanOrEqual(p.min)
    })
  }

  it('hit text passes on plain white (the old #138a50 did not)', () => {
    expect(contrast(light.hit, '#ffffff')).toBeGreaterThanOrEqual(AA.text)
  })

  it('no new text uses --pastel-ink (it fails on dark pastels)', () => {
    const uses = css.match(/var\(--pastel-ink\)/g) ?? []
    expect(uses).toHaveLength(0)
  })

  it('keeps the motion and layout hooks the screens rely on', () => {
    expect(css).toMatch(/\[data-mic=open\] \.deco[^{]*\{[^}]*animation-play-state:\s*paused/)
    expect(css).toMatch(/@custom-variant short \(@media \(max-height: 640px\)\)/)
    for (const c of ['pink', 'yellow', 'mint', 'orange', 'lilac']) expect(css).toContain(`.mimo--${c} {`)
    expect(css).toMatch(/\.mimo \{[^}]*--mimo-a:[^}]*--mimo-b:[^}]*--mimo-c:/)
  })
})
