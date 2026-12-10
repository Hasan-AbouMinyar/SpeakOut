// 08 §7 reachability: every feature is at most two taps from Today; keyboard focus is always visible; and axe-core
// (when installed) finds no critical/serious accessibility violation on the main screens.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from './fixtures'
import { openScreen, SCREENS } from './screens'

const AXE = join(process.cwd(), 'node_modules/axe-core/axe.min.js')

test.describe('reachability: two taps', () => {
  for (const s of SCREENS) {
    test(`${s.id} opens in ${s.taps.length} tap(s) from Today`, async ({ page }) => {
      expect(s.taps.length).toBeLessThanOrEqual(2)
      await openScreen(page, s)
    })
  }
})

/** Tab through the page; every focused control must draw a visible focus indicator (outline or ring). */
async function focusRings(page: Page, steps = 14) {
  const missing: string[] = []
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press('Tab')
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const cs = getComputedStyle(el)
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
      const ring = cs.boxShadow && cs.boxShadow !== 'none'
      const visible = el.getClientRects().length > 0
      return { ok: !visible || outline || !!ring, what: `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}»` }
    })
    if (r && !r.ok) missing.push(r.what)
  }
  return missing
}

test.describe('reachability: focus rings', () => {
  for (const s of SCREENS.filter(x => ['today', 'practice', 'my-map', 'settings', 'talk-menu'].includes(x.id))) {
    test(`${s.id}: keyboard focus is visible`, async ({ page }, info) => {
      test.skip(info.project.name === 'phone', 'a keyboard check: the laptop run covers it')
      await openScreen(page, s)
      expect(await focusRings(page)).toEqual([])
    })
  }
})

test.describe('reachability: axe', () => {
  test.skip(!existsSync(AXE), 'axe-core is not installed (npm i -D axe-core to turn this on)')
  for (const s of SCREENS) {
    test(`${s.id}: no critical or serious axe violation`, async ({ page }) => {
      await openScreen(page, s)
      await page.waitForTimeout(400)
      await page.addScriptTag({ path: AXE })
      const found = await page.evaluate(async () => {
        const axe = (window as unknown as { axe: { run: (ctx: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } }).axe
        const r = await axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: false } } })
        return r.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
          .map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
      })
      expect(found).toEqual([])
    })
  }
})
