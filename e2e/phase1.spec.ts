// Phase 1 gate (09-roadmap-v2): a phrase from a call comes back as a target in the next session (one phrase bank,
// R1.5/R1.7), and one level shows on every screen (R1.6), on a phone and a laptop viewport.
import { AR, expect, mockJudge, mockLiveSocket, mockLiveToken, openTab, test } from './fixtures'

const PHRASE = 'to be fair'

/** The deep call review (Interactions API) answers with one phrase; every other text call gets a plain line. */
const review = (body: Record<string, unknown>) => (JSON.stringify(body).includes('Transcript:')
  ? JSON.stringify({
      summaryAr: 'مكالمة زينة', coherence: { score: 4, noteAr: '' }, rephrasings: [],
      phrases: [{ text: PHRASE, ar: 'للأمانة', context: 'To be fair, the plan was late for a good reason.' }],
      nextFocusAr: 'استعمل عبارة ربط',
    })
  : 'ok')

test.describe('Phase 1 gate: the call feeds the next session', () => {
  test('a phrase from the call review reaches Noor as a target on the next call', async ({ page }) => {
    await mockJudge(page, review)
    const tokens = await mockLiveToken(page)
    const live = await mockLiveSocket(page)
    await page.goto('/')

    // Before: the bank is empty, so Noor is given no target phrase.
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    await expect(page.getByRole('button', { name: AR.endCall })).toBeVisible()
    expect(tokens.requests.some(r => (r.instruction ?? '').includes(PHRASE))).toBe(false)
    await expect.poll(() => live.sent[0].some(m => JSON.stringify(m).includes('just joined the call'))).toBe(true)
    // The learner says a full sentence (Live's input transcription), the agent answers, the turn ends.
    live.send(0, { serverContent: { inputTranscription: { text: 'I think we should delay the launch by one week.' } } })
    live.send(0, { serverContent: { outputTranscription: { text: 'Why a week?' } } })
    live.send(0, { serverContent: { turnComplete: true } })
    await expect(page.getByText('I think we should delay the launch by one week.')).toBeVisible()

    await page.getByRole('button', { name: AR.endCall }).click()
    // The review saves the call, then the deep review banks its phrases (source: live).
    await expect.poll(() => page.evaluate(async (text) => {
      const url = '/src/lib/db.ts'
      const { db } = await import(/* @vite-ignore */ url)
      const row = await db.phrases.where('text').equalsIgnoreCase(text).first()
      return row ? { source: row.source, status: row.status } : null
    }, PHRASE), { timeout: 20_000 }).toEqual({ source: 'live', status: 'passive' })

    // The next call: the phrase is in what Noor is told (pickTargets, the one bank).
    const before = tokens.requests.length
    await page.goto('/')
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    await expect.poll(() => tokens.requests.slice(before).some(r => (r.instruction ?? '').includes(PHRASE))).toBe(true)
  })
})

test.describe('Phase 1 gate: one level everywhere', () => {
  test('My Map and the story shelf show overall(mastery), not the frozen State.level', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      // The old copy says B1; the mastery evidence (the seed) says C1. Every screen must say C1.
      localStorage.setItem('the-run-v1', JSON.stringify({ level: 'B1', history: [], runsTotal: 0 }))
      localStorage.setItem('run.level-seed', JSON.stringify({ band: 'C1', at: Date.now() }))
    })
    await page.goto('/')
    await openTab(page, 'خريطتي')
    await expect(page.locator('[title="مستواك"]').filter({ visible: true }).first()).toContainText('C1')

    await openTab(page, 'تمرّن')
    await page.getByRole('button', { name: /اسمع واقرأ/ }).filter({ visible: true }).first().click()
    await page.getByRole('tab', { name: 'قصص' }).click()
    await expect(page.getByRole('radiogroup', { name: 'المستوى' }).getByRole('radio', { checked: true })).toHaveText('C1')
  })
})
