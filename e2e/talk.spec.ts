// Lane 3Q (R3.4–R3.7): احكي مع نور. The menu has ONE big open button; a scene goes through the pressure sheet; the call
// stage shows no correction, sound or score; «سكّر المكالمة» ends the call and the review opens. Gemini Live is faked.
import { AR, expect, mockJudge, mockLiveSocket, mockLiveToken, test } from './fixtures'

const review = (body: Record<string, unknown>) => (JSON.stringify(body).includes('Transcript:')
  ? JSON.stringify({ summaryAr: 'مكالمة زينة', rephrasings: [], phrases: [], nextFocusAr: 'كمّل هكي' })
  : 'ok')

test.describe('3Q: احكي مع نور', () => {
  test('the menu: one open button, topics, scenes behind «اختار مشهد», no page scroll', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await expect(page.getByRole('button', { name: AR.dial })).toBeVisible()
    await expect(page.getByText('اختار مشهد')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1)
    // A scene asks for the pressure first, then dials.
    await page.getByRole('button', { name: /مقابلة عمل/ }).first().click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('radiogroup', { name: 'الضغط' })).toBeVisible()
    await sheet.getByRole('button', { name: 'سكّر' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('an open call: no scores during the call, «سكّر المكالمة» ends it, the review opens', async ({ page }) => {
    await mockJudge(page, review)
    await mockLiveToken(page)
    const live = await mockLiveSocket(page)
    await page.goto('/')
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    await expect(page.getByRole('button', { name: AR.endCall })).toBeVisible()
    await expect.poll(() => live.sent[0]?.some(m => JSON.stringify(m).includes('just joined the call'))).toBe(true)

    live.send(0, { serverContent: { inputTranscription: { text: 'Yesterday I cooked dinner for my family and it was great.' } } })
    live.send(0, { serverContent: { outputTranscription: { text: 'What did you cook?' } } })
    live.send(0, { serverContent: { turnComplete: true } })
    await expect(page.getByText('Yesterday I cooked dinner for my family and it was great.')).toBeVisible()
    // R3.4: nothing graded on the stage.
    await expect(page.getByText(/%|نقطة|درجة/)).toHaveCount(0)

    await page.getByRole('button', { name: AR.endCall }).click()
    await expect(page.getByRole('button', { name: AR.endCall })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /التالي/ }).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })
})
