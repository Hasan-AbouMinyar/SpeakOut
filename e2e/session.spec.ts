// Lane 3Q (R3.1–R3.3): the daily session runs from Today to the finish on a phone and a laptop, and the day counts.
// No Web Speech here (removed before load), so station 2 takes the typing path (ADR-001) and the run is deterministic.
import { expect, test, type Page } from './fixtures'

async function noWebSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    delete w.SpeechRecognition
    delete w.webkitSpeechRecognition
  })
}

const visible = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first()

/** Drive the runner one screen at a time until the finish shows (no fixed station list: the plan decides). */
async function runToFinish(page: Page) {
  for (let step = 0; step < 30; step++) {
    if (await page.getByText('خلصت اليوم!').isVisible()) return
    if (await visible(page, 'بلا موضوع').isVisible()) { await visible(page, 'بلا موضوع').click(); continue }
    // Station 3's doorway: pick the solo turn (no call needed in this test).
    const doorway = page.getByText(/المحطة \d من \d/)
    if (await doorway.isVisible() && await page.getByRole('heading', { name: 'احكي' }).isVisible()) {
      for (let i = 0; i < 3 && !(await page.getByText('دور كلام لوحدك', { exact: true }).isVisible()); i++) await visible(page, 'غيّر').click()
    }
    if (await visible(page, 'يلا').isVisible()) { await visible(page, 'يلا').click(); continue }
    if (await visible(page, 'قولها توا').isVisible()) {
      const line = (await page.locator('main p.en').first().textContent())?.trim() ?? ''
      await visible(page, 'قولها توا').click()
      await page.waitForTimeout(300)
      await page.keyboard.type(line, { delay: 5 })
      await page.waitForTimeout(600)
      continue
    }
    if (await visible(page, 'تخطّى السؤال هذا').isVisible()) { await visible(page, 'تخطّى السؤال هذا').click(); continue }
    await page.waitForTimeout(500)
  }
  throw new Error('the session did not reach the finish')
}

test.describe('3Q: the daily session', () => {
  test('Today → every station → the finish, and Home shows the day done', async ({ page }) => {
    await noWebSpeech(page)
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('/')
    await visible(page, 'ابدأ').click()
    await runToFinish(page)
    await expect(page.getByText('أيام هذا الأسبوع')).toBeVisible()
    // No page scroll on the finish (h-dvh layout).
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1)

    await visible(page, 'الرئيسية').click()
    await expect(page.getByText('خلصت اليوم! نشوفك بكرة.').filter({ visible: true }).first()).toBeVisible()
    // Every station of the plan is marked: none is left as the current one (the station-4 mark must not drop station 3's).
    await expect(visible(page, 'نعاودو؟')).toBeVisible()
    const done = await page.evaluate(() => JSON.parse(localStorage.getItem('the-run-v1') ?? '{}').doneToday?.ids ?? [])
    expect(done).toEqual(expect.arrayContaining(['talk', 'keep']))
    expect(errors).toEqual([])
  })

  test('«دقيقتين بس» opens a short session, and leaving returns to Today', async ({ page }) => {
    await noWebSpeech(page)
    await page.goto('/')
    await visible(page, 'دقيقتين بس').click()
    await expect(page.getByRole('button', { name: 'اطلع' }).filter({ visible: true }).first()).toBeVisible()
    // No toast over the session (R3.1).
    await page.evaluate(() => { void Promise.reject(new Error('e2e: during session')) })
    await page.waitForTimeout(500)
    await expect(page.getByRole('status').filter({ hasText: 'صار خطأ' })).toHaveCount(0)
    await page.getByRole('button', { name: 'اطلع' }).filter({ visible: true }).first().click()
    await expect(visible(page, 'ابدأ')).toBeVisible()
    // The held message shows once the session is over.
    await expect(page.getByRole('status').filter({ hasText: 'صار خطأ' })).toBeVisible()
  })
})
