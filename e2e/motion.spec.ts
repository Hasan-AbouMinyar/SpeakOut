// 08 §5 / ADR-013: motion is short and purposeful, and «reduce motion» keeps the meaning without the movement.
// Reads document.getAnimations() on the main screens: with full motion every finite animation is brief; with
// prefers-reduced-motion nothing loops and nothing moves for long.
import { expect, test, type Page } from './fixtures'
import { openScreen, SCREENS } from './screens'

type Anim = { name: string; duration: number; iterations: number; state: string; target: string }

const animations = (page: Page) => page.evaluate(() => document.getAnimations().map(a => {
  const t = a.effect?.getComputedTiming()
  const el = (a.effect as KeyframeEffect | null)?.target as Element | null
  return {
    name: (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.constructor.name,
    duration: Number(t?.duration ?? 0),
    iterations: Number(t?.iterations ?? 1),
    state: a.playState,
    target: el ? `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(/\s+/).slice(0, 3).join('.')}` : '',
  }
}) as Anim[])

/** The idle loops allowed: Mimo and the ambient art (drift, twinkle, float). They stop under reduced motion. */
const IDLE_LOOPS = /^mimo-|^art-|^pulse$|^spin$|^shimmer$|^breathe$/

/** A finished day's confetti may fall for longer (it never blocks a tap). */
const CELEBRATE = /^art-(fall|rain)$/

const MAIN = SCREENS.filter(s => ['today', 'practice', 'my-map', 'settings', 'talk-menu', 'library', 'sounds'].includes(s.id))

test.describe('motion: full', () => {
  for (const s of MAIN) {
    test(`${s.id}: entrances run, and each finite animation is brief`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await openScreen(page, s)
      const all = await animations(page)
      const long = all.filter(a => Number.isFinite(a.iterations) && a.duration > 1200 && !CELEBRATE.test(a.name))
      expect(long, JSON.stringify(long)).toEqual([])
      const loops = all.filter(a => !Number.isFinite(a.iterations) && a.state === 'running' && !IDLE_LOOPS.test(a.name))
      expect(loops, JSON.stringify(loops)).toEqual([])
    })
  }
})

test.describe('motion: reduced', () => {
  for (const s of MAIN) {
    test(`${s.id}: nothing loops, nothing lingers`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await openScreen(page, s)
      await page.waitForTimeout(300)
      const all = await animations(page)
      const looping = all.filter(a => !Number.isFinite(a.iterations) && a.state === 'running' && a.duration > 1)
      expect(looping, JSON.stringify(looping)).toEqual([])
      // seg-flash (.6 s) is the one kept on purpose: a colour flash, no movement.
      const lingering = all.filter(a => a.state === 'running' && a.duration > 650)
      expect(lingering, JSON.stringify(lingering)).toEqual([])
    })
  }
})
