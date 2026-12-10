// Phase 2 gate (09-roadmap-v2): the shared engines work end to end, and the bundle diet holds (R2.14, ADR-014).
// The shared-engine scenarios run on e2e/fixtures-phase2.ts: seeded due FSRS rows (Recall), a judge that answers by
// request shape (examiner / chain-talk / transcript), and a Live token that answers 429 (chain-talk takes over).
import { AR, expect, mockJudge, openTab, test, watchMic, type Page } from './fixtures'
import { DUE_ITEMS, mockLiveBusy, mockSmartJudge, readTable, seedDuePhrases, setMicDenied, type DueItem } from './fixtures-phase2'

test.describe('Phase 2 gate: bundle diet (R2.14)', () => {
  test('Home never loads the full story texts', async ({ page }) => {
    const loaded: string[] = []
    page.on('request', r => loaded.push(new URL(r.url()).pathname))
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true }).first()).toBeVisible()
    expect(loaded.filter(p => p.endsWith('/src/content/stories.ts'))).toEqual([])
  })

  test('the first tapped word is not lost while the word card loads', async ({ page }) => {
    // Hold the WordSheet module so the tap lands before the card listens (the queued path of App.tsx).
    let release!: () => void
    const held = new Promise<void>(r => { release = r })
    await page.route('**/src/WordSheet.tsx*', async r => { await held; await r.continue() })
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true }).first()).toBeVisible()
    await page.evaluate(async () => {
      const url = '/src/ui.tsx'
      const { openWord } = await import(/* @vite-ignore */ url)
      openWord('harbour', 'The boat came back to the harbour.')
    })
    release()
    await expect(page.getByRole('dialog', { name: 'harbour' })).toBeVisible()
  })
})

const visible = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first()

/** Answer the Recall item on screen: find which seeded item it is by its Arabic meaning, set the judge's transcript, answer. */
async function answerRecall(page: Page, items: readonly DueItem[], say: (text: string) => void, how: 'voice' | 'type') {
  let item: DueItem | undefined
  await expect.poll(async () => {
    for (const it of items) if (await page.getByText(it.ar!, { exact: true }).filter({ visible: true }).count()) { item = it; return true }
    return false
  }).toBe(true)
  say(item!.text)
  if (how === 'voice') {
    await page.getByRole('button', { name: 'افتح المايك' }).filter({ visible: true }).first().click()
    const stop = page.getByRole('button', { name: 'سكّر المايك' }).filter({ visible: true }).first()
    await expect(stop).toBeVisible()
    await page.waitForTimeout(600) // a real clip, not a tap-tap
    await stop.click()
  } else {
    const toggle = page.getByRole('button', { name: 'اكتب بدل ما تتكلم' })
    if (await toggle.count()) await toggle.click()
    await page.getByRole('textbox', { name: 'اكتب جوابك بالإنجليزي' }).fill(item!.text)
    await page.getByRole('button', { name: 'خلصت' }).filter({ visible: true }).first().click()
  }
  const result = page.getByRole('region', { name: 'النتيجة' })
  await expect(result).toBeVisible()
  await result.getByRole('button').click()
}

test.describe('Phase 2 gate: shared engines', () => {
  test('Recall runs to the end with a fake mic, and again by typing', async ({ page }) => {
    // R2.9: three due items answered by voice (fake mic + a transcript that matches the item), then three more with the
    // mic refused, answered by typing. Each run ends on the result frame and moves the FSRS rows into the future.
    let heard = ''
    await watchMic(page)
    await mockJudge(page, () => heard)
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true }).first()).toBeVisible()
    const ids = await seedDuePhrases(page)

    await openTab(page, 'تمرّن')
    await visible(page, /راجع/).click()
    for (let i = 0; i < DUE_ITEMS.length; i++) await answerRecall(page, DUE_ITEMS, t => { heard = t }, 'voice')
    await expect(page.getByText('كملت المراجعة!')).toBeVisible()
    let rows = await readTable<{ id: number; due: number }>(page, 'phrases')
    await expect.poll(async () => {
      rows = await readTable<{ id: number; due: number }>(page, 'phrases')
      return rows.filter(r => ids.includes(r.id) && r.due > Date.now()).length
    }).toBe(DUE_ITEMS.length)
    await visible(page, 'رجوع').click()

    // Again, by typing, with the mic refused.
    const typedItems: DueItem[] = [
      { text: 'by the way', ar: 'على فكرة', context: 'By the way, I called her.' },
      { text: 'right away', ar: 'على طول', context: 'Please come right away.' },
      { text: 'in a hurry', ar: 'مستعجل', context: 'I am in a hurry today.' },
    ]
    const ids2 = await seedDuePhrases(page, typedItems)
    await setMicDenied(page, true)
    await visible(page, /راجع/).click()
    for (let i = 0; i < typedItems.length; i++) await answerRecall(page, typedItems, () => {}, 'type')
    await expect(page.getByText('كملت المراجعة!')).toBeVisible()
    await expect.poll(async () => {
      rows = await readTable<{ id: number; due: number }>(page, 'phrases')
      return rows.filter(r => ids2.includes(r.id) && r.due > Date.now()).length
    }).toBe(typedItems.length)
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })

  test('the level test runs through SpeakTask', async ({ page }) => {
    // R2.7: «اختبر مستواي» → skip the read → three spoken answers through SpeakTask (one recorder each, one transcript
    // call each) → one examiner call → the result. (The db.sounds write needs the on-device model, which e2e refuses.)
    const judge = await mockSmartJudge(page)
    await page.goto('/')
    await openTab(page, 'خريطتي')
    await page.getByRole('tab', { name: 'مهاراتي' }).click()
    await visible(page, /اختبر مستواي/).click()
    await visible(page, 'ابدأ').click()
    await page.getByRole('button', { name: 'تخطّى القراءة' }).click()
    for (let i = 0; i < 3; i++) {
      await expect(page.getByText(`${i + 2}/4`)).toBeVisible()
      await page.getByRole('button', { name: 'افتح المايك' }).filter({ visible: true }).first().click()
      const stop = page.getByRole('button', { name: 'سكّر المايك' }).filter({ visible: true }).first()
      await expect(stop).toBeVisible()
      await page.waitForTimeout(600)
      await stop.click()
    }
    await expect(page.getByRole('heading', { name: 'مستواك الآن' })).toBeVisible({ timeout: 30_000 })
    expect(judge.calls.filter(c => c.kind === 'examiner').length).toBe(1)
    expect(judge.calls.filter(c => c.kind === 'transcript').length).toBeGreaterThanOrEqual(3)
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })

  test('chain-talk takes over when Live answers 429', async ({ page }) => {
    // R2.12: the Live token answers 429 → pickEngine chooses chain-talk («مكالمة خفيفة»); with the mic refused the turn
    // is typed; Noor's reply comes from the chain judge; ending the call opens the same review as a Live call.
    const review = JSON.stringify({ summaryAr: 'مكالمة زينة', rephrasings: [], phrases: [], nextFocusAr: 'كمّل هكي' })
    await watchMic(page)
    const busy = await mockLiveBusy(page)
    const judge = await mockSmartJudge(page, { fallback: review })
    await page.goto('/')
    await setMicDenied(page, true)
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    const box = page.getByRole('textbox', { name: 'اكتب كلامك بالإنجليزي' })
    await expect(box).toBeVisible({ timeout: 20_000 })
    expect(busy.requests.length).toBeGreaterThanOrEqual(1)
    await box.fill('I go yesterday to the market with my brother.')
    await page.getByRole('button', { name: 'ابعت' }).click()
    await expect(page.getByText('I go yesterday to the market with my brother.')).toBeVisible()
    await expect(page.getByText('Nice! What did you eat there?')).toBeVisible({ timeout: 20_000 })
    expect(judge.calls.some(c => c.kind === 'chain')).toBe(true)
    await page.getByRole('button', { name: AR.endCall }).click()
    await expect(page.getByRole('button', { name: AR.endCall })).toHaveCount(0)
    // The review opens on the chain judge's recast (the same «صلّح جملة» step a Live call's review starts with).
    const fix = page.getByRole('region', { name: 'صلّح جملة' })
    await expect(fix).toBeVisible({ timeout: 20_000 })
    await expect(fix.getByText('I go yesterday', { exact: true })).toBeVisible()
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })
})
