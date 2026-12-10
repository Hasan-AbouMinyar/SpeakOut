// WCAG 2.x contrast for the design tokens in src/index.css (pure; used by contrast.test.ts).
// Reads the light palette (@theme + :root) and the dark one (light overridden by the prefers-color-scheme: dark block).

export type Rgb = [number, number, number]
export type Palette = Record<string, string>

export function parseHex(hex: string): Rgb {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3) h = [...h].map(c => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`not a #rgb / #rrggbb colour: ${hex}`)
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb
}

const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

/** Contrast ratio 1–21 between two colours (hex strings or rgb triplets). */
export function contrast(a: string | Rgb, b: string | Rgb): number {
  const [x, y] = [a, b].map(c => luminance(typeof c === 'string' ? parseHex(c) : c))
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `fg` laid over `bg` at `alpha` (e.g. Tailwind `bg-miss/10` over the page = blend(miss, paper, .1)). */
export function blend(fg: string, bg: string, alpha: number): Rgb {
  const f = parseHex(fg), g = parseHex(bg)
  return f.map((v, i) => Math.round(v * alpha + g[i] * (1 - alpha))) as Rgb
}

/** WCAG AA: 4.5 for body text, 3 for large text (≥24px, or ≥18.66px bold) and UI glyphs. */
export const AA = { text: 4.5, large: 3 } as const

/** The text between the braces that open right after `from`. */
function block(css: string, from: number): string {
  const open = css.indexOf('{', from)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  throw new Error('unbalanced braces')
}

const DECL = /--([\w-]+)\s*:\s*([^;}]+)/g
function decls(text: string, into: Record<string, string> = {}) {
  for (const m of text.matchAll(DECL)) into[m[1]] = m[2].trim()
  return into
}

/** `var(--x)` chains resolved; only colours that end in a hex value are kept. */
function resolve(raw: Record<string, string>): Palette {
  const out: Palette = {}
  for (const name of Object.keys(raw)) {
    let v = raw[name], hops = 0
    while (hops++ < 8) { const m = /^var\(--([\w-]+)\)$/.exec(v); if (!m || !(m[1] in raw)) break; v = raw[m[1]] }
    if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) out[name.replace(/^color-/, '')] = v.toLowerCase()
  }
  return out
}

/** Light and dark palettes, keyed without the `color-` prefix (`ink`, `tint-hit`, `on-tint-hit` …). */
export function readPalettes(css: string): { light: Palette; dark: Palette } {
  const theme = block(css, css.indexOf('@theme'))
  const darkAt = css.indexOf('@media (prefers-color-scheme: dark)')
  if (darkAt < 0) throw new Error('no dark block')
  const rootAt = css.indexOf(':root')
  if (rootAt < 0 || rootAt > darkAt) throw new Error('no light :root block before the dark one')
  const light = decls(block(css, rootAt), decls(theme))
  const dark = decls(block(block(css, darkAt), 0), { ...light })
  return { light: resolve(light), dark: resolve(dark) }
}
