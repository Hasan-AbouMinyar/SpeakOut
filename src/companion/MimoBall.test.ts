import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MOOD_AR, type Mood } from '../domain/companion/mood'
import MimoBall from './MimoBall'

const html = (props: Parameters<typeof MimoBall>[0]) => renderToStaticMarkup(createElement(MimoBall, props))

describe('MimoBall', () => {
  it('is a static SVG named by her mood', () => {
    const s = html({ face: 'sleepy', size: 72 })
    expect(s.startsWith('<svg')).toBe(true)
    expect(s).toContain('role="img"')
    expect(s).toContain(`aria-label="إيفا: ${MOOD_AR.sleepy}"`)
  })
  it('decoration is hidden from screen readers', () => {
    const s = html({ size: 40, label: null })
    expect(s).toContain('aria-hidden="true"')
    expect(s).not.toContain('role="img"')
  })
  it('roleplay colours come from the shared tokens; no gradient ids to clash between copies', () => {
    const s = html({ size: 40, color: 'pink', label: 'النادلة' })
    expect(s).toContain('mimo--pink')
    expect(s).toContain('robot/pink.webp')
    expect(s).not.toMatch(/\sid="/)
  })
  it('draws every mood, each one different, never a blush', () => {
    const all = (Object.keys(MOOD_AR) as Mood[]).map(m => html({ face: m, size: 56, label: null }))
    for (const s of all) { expect(s).toContain('robot/blue.webp'); expect(s).not.toMatch(/255 128 160/) }
    expect(new Set(all).size).toBe(all.length)
  })
  it('the animated copy carries every lip shape, hidden until speech', () => {
    const s = html({ size: 56, label: null, rig: { viseme: () => {} } })
    for (const v of ['rest', 'aa', 'ee', 'oo', 'ss']) expect(s).toContain(`data-viseme="${v}"`)
    expect(s.match(/display:none/g)?.length).toBe(5)
  })
  it('60 copies render in under 16ms', () => {
    const moods = Object.keys(MOOD_AR) as Mood[]
    const sixty = () => createElement('div', null, Array.from({ length: 60 }, (_, i) => createElement(MimoBall, { key: i, face: moods[i % moods.length], size: 32, label: null })))
    for (let k = 0; k < 10; k++) renderToStaticMarkup(sixty()) // warm up the JIT
    let best = Infinity
    for (let k = 0; k < 10; k++) { const t = performance.now(); renderToStaticMarkup(sixty()); best = Math.min(best, performance.now() - t) }
    expect(best).toBeLessThan(16)
  })
})
