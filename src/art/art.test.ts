import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { gzipSync } from 'node:zlib'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALL_ILLO_KINDS, ILLO_KINDS, Illo } from '../Illo'
import { Scene, SCENE_NAMES, SCENES, NODE_SCENE } from './scenes'
import { Backdrop } from './Backdrop'
import { Confetti } from './Confetti'

const NEEDED = ['ear', 'mouth', 'map', 'calendar', 'bookOpen', 'bulb', 'bag', 'cards', 'wave', 'moon', 'flag', 'compass'] as const
const SCREENS = ['today', 'think', 'listenTry', 'speak', 'takeAway', 'talk', 'listenRead', 'sounds', 'map', 'review', 'welcome', 'empty', 'offline', 'error', 'finish'] as const
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

describe('art kit', () => {
  it('keeps the 29 core kinds and adds the v2 kinds', () => {
    expect(ILLO_KINDS).toHaveLength(29)
    for (const k of NEEDED) expect(ALL_ILLO_KINDS).toContain(k)
    expect(new Set(ALL_ILLO_KINDS).size).toBe(ALL_ILLO_KINDS.length)
  })

  it.each(ALL_ILLO_KINDS)('picture %s is hidden decoration with a file in public/icons3d', kind => {
    const h = html(createElement(Illo, { kind, size: 40 }))
    expect(h).toContain('aria-hidden="true"')
    expect(existsSync(new URL(`../../public/icons3d/${kind}.webp`, import.meta.url))).toBe(true)
  })

  it('has a scene for every screen and node, with 2–4 props', () => {
    for (const n of SCREENS) expect(SCENE_NAMES).toContain(n)
    for (const n of Object.values(NODE_SCENE)) expect(SCENE_NAMES).toContain(n)
    for (const n of SCENE_NAMES) { const c = SCENES[n].p.length; expect(c).toBeGreaterThanOrEqual(2); expect(c).toBeLessThanOrEqual(4) }
  })

  it.each(SCENE_NAMES)('scene %s is hidden decoration, themed by CSS vars, no NaN', name => {
    const h = html(createElement(Scene, { name, size: 200 }))
    expect(h).toContain('aria-hidden="true"')
    expect(h).toMatch(/class="deco/)
    expect(h).toContain('var(--color-p-')
    expect(h).not.toMatch(/NaN|undefined|url\(http/)
    expect(h).toContain('icons3d/') // the props are the 3D pictures
  })

  it('animations only exist under reduced-motion: no-preference', () => {
    const css = readFileSync(new URL('./ArtStyle.tsx', import.meta.url), 'utf8')
    const before = css.split('prefers-reduced-motion: no-preference')[0]
    expect(before).not.toMatch(/animation:/)
  })

  it('finish confetti rotates by CSS (no transform attr that transform-origin would skew)', () => {
    const h = html(createElement(Scene, { name: 'finish' }))
    expect(h).toContain('class="art-c"')
    expect(h).not.toMatch(/<rect[^>]*class="art-c"[^>]*transform="/)
  })

  it('hides the confetti rain under reduced motion', () => {
    const css = readFileSync(new URL('./ArtStyle.tsx', import.meta.url), 'utf8')
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\{\.art-rain\{display:none\}/)
  })

  it('renders backdrop and confetti as non-interactive decoration', () => {
    for (const el of [createElement(Backdrop), createElement(Confetti, { count: 6 })]) {
      const h = html(el)
      expect(h).toContain('aria-hidden="true"')
      expect(h).toContain('pointer-events:none')
    }
  })

  it('stays small (all art sources well under 12 KB gzip)', () => {
    const files = ['./scenes.tsx', './Backdrop.tsx', './Confetti.tsx', './ArtStyle.tsx', '../Illo.tsx']
    const src = files.map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
    expect(gzipSync(src).length).toBeLessThan(12_000)
  })
})
