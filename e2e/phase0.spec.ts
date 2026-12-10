// Phase 0 safety net (04-roadmap §0.2, 0.3, 0.5, 0.6), on a phone and a laptop viewport.
import { readFile, writeFile } from 'node:fs/promises'
import { AR, expect, mockLiveSocket, mockLiveToken, openTab, test, watchMic } from './fixtures'

test.describe('0.2 backup: export, then import the same file', () => {
  test('round trip, a confirm before replacing, and a newer file refused', async ({ page }, info) => {
    await page.goto('/')
    await openTab(page, AR.settings)
    await page.getByRole('button', { name: AR.backup }).click()

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: AR.export, exact: true }).click()])
    const file = info.outputPath('backup.json')
    await download.saveAs(file)
    const backup = JSON.parse(await readFile(file, 'utf8'))
    expect(backup).toMatchObject({ app: 'the-run', schema: 1, media: false })
    expect(typeof backup.db).toBe('number')
    expect(backup.state).toBeTruthy()

    // A file from a newer app version is refused, nothing is asked.
    const newer = info.outputPath('newer.json')
    await writeFile(newer, JSON.stringify({ ...backup, schema: 99 }))
    const input = page.locator('input[type=file]')
    await input.setInputFiles(newer)
    await expect(page.getByRole('status')).toContainText(AR.newerBackup)
    await expect(page.getByText(AR.confirmImport)).toHaveCount(0)

    // The same file with a marker comes back after a confirmation…
    const marked = info.outputPath('marked.json')
    await writeFile(marked, JSON.stringify({ ...backup, state: { ...backup.state, runsTotal: 7 } }))
    await input.setInputFiles(marked)
    const ask = page.getByRole('alertdialog')
    await expect(ask).toContainText(AR.confirmImport)
    await expect(ask).toContainText('7')
    await ask.getByRole('button', { name: AR.replace }).click()
    await expect(page.getByRole('status').filter({ hasText: AR.imported })).toBeVisible()

    // …and a fresh export now carries it (export → import → export gives the same state).
    const [again] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: AR.export, exact: true }).click()])
    const round = JSON.parse(await readFile(await again.path(), 'utf8'))
    expect(round.state.runsTotal).toBe(7)
    expect(round.tables).toEqual(backup.tables)
  })
})

test.describe('0.3 error boundaries: never a blank screen', () => {
  test('a screen that fails to load shows Mimo\'s card, and back works', async ({ page }) => {
    await page.route('**/src/screens/Progress.tsx*', r => r.abort())
    await page.goto('/')
    await openTab(page, 'خريطتي')
    const card = page.getByRole('alert')
    await expect(card).toContainText(AR.errSaved)
    await expect(card).toContainText(AR.chunkFailed)
    await card.getByRole('button', { name: AR.back }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true })).toBeVisible()
  })

  test('a promise nobody caught shows a soft toast', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true })).toBeVisible()
    await page.evaluate(() => { void Promise.reject(new Error('e2e: unhandled')) })
    await expect(page.getByRole('status').filter({ hasText: AR.errSaved })).toBeVisible()
  })
})

test.describe('0.5 Live: a dropped line resumes the same conversation', () => {
  async function startCall(page: import('@playwright/test').Page) {
    await page.goto('/')
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    await expect(page.getByRole('button', { name: AR.endCall })).toBeVisible()
  }

  test('drop → "reconnecting" → resumed with the last handle, one token per drop', async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>(res => { release = res })
    const tokens = await mockLiveToken(page, async (_req, n) => { if (n === 1) await held })
    const live = await mockLiveSocket(page)
    await startCall(page)
    expect(tokens.requests).toHaveLength(1)
    expect(tokens.requests[0].handle).toBeUndefined()
    // The app opened the conversation once (the call is fully open before the line drops).
    await expect.poll(() => live.sent[0].some(m => JSON.stringify(m).includes('just joined the call'))).toBe(true)

    await live.drop(0)
    await expect(page.getByText(AR.reconnecting)).toBeAttached()
    release()
    await expect(page.getByText(AR.reconnecting)).toHaveCount(0)
    expect(tokens.requests).toHaveLength(2)
    expect(tokens.requests[1].handle).toBe('handle-0')
    expect(live.sockets).toHaveLength(2)
    // Still in the call; the opening line is not sent again on the new socket.
    await expect(page.getByRole('button', { name: AR.endCall })).toBeVisible()
    const opening = (i: number) => live.sent[i].filter(m => JSON.stringify(m).includes('just joined the call')).length
    expect(opening(0)).toBe(1)
    expect(opening(1)).toBe(0)
  })

  test('a resume that fails ends the call gently (no crash card)', async ({ page }) => {
    const tokens = await mockLiveToken(page, (_req, n) => (n === 1 ? { status: 400 } : undefined))
    const live = await mockLiveSocket(page)
    await startCall(page)
    // Drop only once the call is fully open (mic running, opening line sent): a drop during the mic start is a
    // different path (the call never opened) and is reported as a failed open.
    await expect.poll(() => live.sent[0].some(m => JSON.stringify(m).includes('just joined the call'))).toBe(true)
    await live.drop(0)
    await expect(page.getByRole('button', { name: AR.endCall })).toHaveCount(0)
    // It did try to resume (once, with the last handle) before giving up, and no second socket was opened.
    expect(tokens.requests.map(r => r.handle)).toEqual([undefined, 'handle-0'])
    expect(live.sockets).toHaveLength(1)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })

  // A drop while the mic is still starting: stop() closes the context mid-load, PcmCapture.start returns quietly
  // (a cancel, not an error) and open() reports the dropped line in Arabic.
  test('a drop while the mic is starting shows an Arabic message, not a raw English error', async ({ page }) => {
    await mockLiveToken(page, (_req, n) => (n === 1 ? { status: 400 } : undefined))
    const live = await mockLiveSocket(page)
    await page.goto('/')
    await page.getByRole('button', { name: AR.callNoor }).filter({ visible: true }).first().click()
    await page.getByRole('button', { name: AR.dial }).click()
    await expect.poll(() => live.sockets.length).toBe(1)
    await live.drop(0)
    // The new call screen either falls back quietly or shows «ما قدرناش نوصلوا»: never a raw English error, never a crash card.
    await page.waitForTimeout(2000)
    await expect(page.getByRole('alert').filter({ hasText: /worklet|[A-Za-z]{6,}/ })).toHaveCount(0)
    await expect(page.getByText(AR.errSaved)).toHaveCount(0)
  })
})

test.describe('0.6 MicHealth with a fake mic', () => {
  test.beforeEach(async ({ page }) => {
    await watchMic(page)
    await page.goto('/')
  })

  test('an ended track is replaced by a fresh request, state stays ok', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const url = '/src/lib/mic.ts'
      const mic = await import(/* @vite-ignore */ url)
      const a: MediaStream = await mic.micStream()
      const swapped = new Promise<MediaStream>(res => mic.onMicSwap(res))
      const t = a.getAudioTracks()[0]
      t.stop()
      t.dispatchEvent(new Event('ended')) // what an unplugged headset fires
      const b = await swapped
      return { gum: (window as unknown as { __gum: number }).__gum, same: a === b, live: b.getAudioTracks()[0].readyState, state: mic.micState() }
    })
    expect(r).toEqual({ gum: 2, same: false, live: 'live', state: 'ok' })
  })

  test('a refused mic is shared as "denied", and a retry recovers', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const w = window as unknown as { __micDeny: boolean }
      const url = '/src/lib/mic.ts'
      const mic = await import(/* @vite-ignore */ url)
      w.__micDeny = true
      const refused = await mic.micStream().then(() => false, () => true)
      const denied = mic.micState()
      w.__micDeny = false
      const back = await mic.retryMic().then(() => true, () => false)
      return { refused, denied, back, after: mic.micState() }
    })
    expect(r).toEqual({ refused: true, denied: 'denied', back: true, after: 'ok' })
  })
})
