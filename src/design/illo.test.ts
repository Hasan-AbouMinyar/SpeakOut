import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ILLO_KINDS, Illo, SKILL_STICKER } from '../Illo'

const NEW = ['mouth', 'ear', 'pencil', 'film', 'pin', 'bulb', 'moon', 'compass', 'loop', 'brain'] as const

describe('Illo stickers', () => {
  it('has 29 kinds, the header comment says so, and the ten new ones are there', () => {
    expect(ILLO_KINDS).toHaveLength(29)
    expect(new Set(ILLO_KINDS).size).toBe(29)
    for (const k of NEW) expect(ILLO_KINDS).toContain(k)
    expect(readFileSync(new URL('../Illo.tsx', import.meta.url), 'utf8')).toMatch(/\(29 kinds\)/)
  })

  it.each(ILLO_KINDS)('%s renders as hidden decoration with drawable paths', kind => {
    const html = renderToStaticMarkup(createElement(Illo, { kind, size: 40 }))
    expect(html).toContain('aria-hidden="true"')
    expect(html).toMatch(/class="deco ?/)
    const paths = [...html.matchAll(/ d="([^"]+)"/g)].map(m => m[1])
    expect(paths.length).toBeGreaterThan(2) // ground shadow + at least two shapes
    for (const d of paths) {
      expect(d).toMatch(/^M/)
      expect(d).not.toMatch(/NaN|undefined/)
    }
  })

  it('maps every skill to an existing sticker', () => {
    for (const { kind } of Object.values(SKILL_STICKER)) expect(ILLO_KINDS).toContain(kind)
  })

  it('stays small: the whole sticker file is well under the 10 KB gzip budget for the ten new kinds', () => {
    const src = readFileSync(new URL('../Illo.tsx', import.meta.url), 'utf8')
    expect(gzipSync(src).length).toBeLessThan(10_000)
  })
})
