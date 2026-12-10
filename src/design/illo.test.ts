import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { gzipSync } from 'node:zlib'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ILLO_KINDS, Illo, SKILL_STICKER } from '../Illo'

const NEW = ['mouth', 'ear', 'pencil', 'film', 'pin', 'bulb', 'moon', 'compass', 'loop', 'brain'] as const

describe('Illo stickers', () => {
  it('has 29 core kinds, the header comment counts all 38, and the ten new ones are there', () => {
    expect(ILLO_KINDS).toHaveLength(29)
    expect(new Set(ILLO_KINDS).size).toBe(29)
    for (const k of NEW) expect(ILLO_KINDS).toContain(k)
    expect(readFileSync(new URL('../Illo.tsx', import.meta.url), 'utf8')).toMatch(/\(38 kinds\)/)
  })

  it.each(ILLO_KINDS)('%s renders as hidden decoration with its own 3D picture', kind => {
    const html = renderToStaticMarkup(createElement(Illo, { kind, size: 40 }))
    expect(html).toContain('aria-hidden="true"')
    expect(html).toMatch(/class="deco ?/)
    expect(html).toContain(`icons3d/${kind}.webp`)
    expect(existsSync(new URL(`../../public/icons3d/${kind}.webp`, import.meta.url))).toBe(true)
  })

  it('maps every skill to an existing sticker', () => {
    for (const { kind } of Object.values(SKILL_STICKER)) expect(ILLO_KINDS).toContain(kind)
  })

  it('stays small: the whole sticker file is well under the 10 KB gzip budget for the ten new kinds', () => {
    const src = readFileSync(new URL('../Illo.tsx', import.meta.url), 'utf8')
    expect(gzipSync(src).length).toBeLessThan(10_000)
  })
})
