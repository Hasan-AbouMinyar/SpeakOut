// Lane 4Q (R3.10, R4.1–R4.5): every surface opens on a phone and a laptop without a crash card or a page scroll,
// and FirstRun welcomes a brand-new learner exactly once.
import { AR, expect, openTab, test, type Page } from './fixtures'

const visible = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first()
const noPageScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1)
const noCrash = (page: Page) => expect(page.getByText(AR.errSaved)).toHaveCount(0)

test.describe('4Q: the four doors', () => {
  test('اسمع واقرأ · راجع · الأصوات · جولة سريعة · فيديو وبودكاست open and close', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('/')
    await openTab(page, 'تمرّن')
    await expect(visible(page, /^احكي/)).toBeVisible()
    await noPageScroll(page)

    // Listen & read: the shelf, then a story's player, then back.
    await visible(page, /اسمع واقرأ/).click()
    await expect(page.getByRole('tablist', { name: 'الرف' })).toBeVisible()
    await noPageScroll(page)
    await page.locator('#lr-shelf button').first().click()
    await expect(visible(page, 'اسمع السطر')).toBeVisible()
    await noPageScroll(page)
    await visible(page, 'رجوع: المكتبة').click()
    await visible(page, 'رجوع: الرئيسية').click()

    // Recall: nothing due on a fresh device says so softly.
    await visible(page, /راجع/).click()
    await expect(page.getByText('ما فيش شي مستحق توا')).toBeVisible()
    await visible(page, 'رجوع').click()

    // Sounds (R4.3): the ranked list → the learn step for the top pair.
    await visible(page, /الأصوات/).click()
    await expect(page.getByText('ابدأ هنا')).toBeVisible()
    await noPageScroll(page)
    await visible(page, /ابدأ بـ/).click()
    await expect(visible(page, /جاهز؟ اسمع واختار/)).toBeVisible()
    await visible(page, 'اطلع').click()
    await visible(page, 'ارجع').click()

    // Retell ×3 from the احكي door: the picker (no week theme yet) or round 1.
    await visible(page, 'جولة سريعة ×3').click()
    await expect(page.getByRole('progressbar', { name: 'الجولات الثلاث' })).toBeVisible()
    await noPageScroll(page)
    await visible(page, 'اطلع').click()

    // Imports shelf.
    await visible(page, 'فيديو وبودكاست').click()
    await expect(page.getByRole('tablist', { name: 'الرف' })).toBeVisible()
    await visible(page, 'رجوع: الرئيسية').click()
    await expect(visible(page, /^احكي/)).toBeVisible()
    await noCrash(page)
    expect(errors).toEqual([])
  })
})

test.describe('4Q: خريطتي and the settings', () => {
  test('My Map: five tabs, the level test entry, no page scroll', async ({ page }) => {
    await page.goto('/')
    await openTab(page, 'خريطتي')
    const tabs = page.getByRole('tab')
    await expect(tabs).toHaveCount(5)
    for (const name of ['جلساتي', 'مهاراتي', 'أقدر نقول', 'أخطائي', 'أصواتي']) {
      await page.getByRole('tab', { name }).click()
      await expect(page.getByRole('tab', { name, selected: true })).toBeVisible()
      await noPageScroll(page)
    }
    await page.getByRole('tab', { name: 'مهاراتي' }).click()
    await visible(page, /اختبر مستواي/).click()
    await expect(page.getByText(/نعرف مستواك/)).toBeVisible()
    await noCrash(page)
  })

  test('Settings opens every panel and comes back', async ({ page }) => {
    await page.goto('/')
    await openTab(page, AR.settings)
    for (const name of ['المساحة', 'صوت القراءة', 'متقدم', AR.backup]) {
      await visible(page, name).click()
      await expect(page.getByRole('heading', { name }).filter({ visible: true }).first()).toBeVisible()
      await noPageScroll(page)
      await visible(page, 'رجوع: الإعدادات').click()
      await expect(page.getByRole('region', { name: 'بياناتك' })).toBeVisible()
    }
    await noPageScroll(page)
    await noCrash(page)
  })
})

test.describe('4Q: FirstRun (R3.10)', () => {
  test.use({ fresh: true })

  test('a brand-new learner gets the 4 steps, then Today, and never again', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('progressbar', { name: 'خطوات البداية' })).toBeVisible()
    await noPageScroll(page)
    await page.getByRole('button', { name: /نحكي مع الناس/ }).click()
    await page.getByRole('button', { name: 'نتوتر شوية' }).click()
    await page.getByRole('button', { name: 'كمّل', exact: true }).click()
    await page.getByRole('button', { name: 'كمّل بلا مايك توا' }).click()
    await page.getByRole('button', { name: 'قلتها بصوت عالي' }).click()
    await page.getByRole('button', { name: 'يلا نبدو' }).click()
    await expect(visible(page, 'ابدأ')).toBeVisible()
    await page.reload()
    await expect(visible(page, 'ابدأ')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'خطوات البداية' })).toHaveCount(0)
  })
})
