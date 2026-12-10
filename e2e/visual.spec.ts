// 08 §7: every screen at five sizes, light and dark. Each gets a full-page screenshot (e2e/.results/visual/…, for a
// human eye; no pixel baselines) and must not scroll the document. Runs once, under the laptop project, with its own
// viewport per block (phones get touch + mobile emulation).
import { join } from 'node:path'
import { expect, test } from './fixtures'
import { DEEP, openScreen, pageScroll, SCREENS } from './screens'

const SIZES = [
  { w: 360, h: 640 }, { w: 375, h: 812 }, { w: 768, h: 1024 }, { w: 1280, h: 800 }, { w: 1440, h: 900 },
] as const
const SCHEMES = ['light', 'dark'] as const

for (const { w, h } of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`visual ${w}x${h} ${scheme}`, () => {
      const mobile = w < 768
      test.use({ viewport: { width: w, height: h }, colorScheme: scheme, isMobile: mobile, hasTouch: mobile })

      for (const s of [...SCREENS, ...DEEP]) {
        test(s.id, async ({ page }) => {
          test.skip(test.info().project.name !== 'laptop', 'one run is enough: the size is set here')
          const errors: string[] = []
          page.on('pageerror', e => errors.push(e.message))
          await openScreen(page, s)
          await page.waitForTimeout(450) // let the enter animations settle before the picture
          await page.screenshot({ path: join(test.info().project.outputDir, 'visual', `${w}x${h}-${scheme}`, `${s.id}.png`), fullPage: true })
          expect(await pageScroll(page), `${s.id} scrolls the page at ${w}x${h}`).toBeLessThanOrEqual(1)
          expect(errors).toEqual([])
        })
      }
    })
  }
}
