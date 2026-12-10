// Every screen of the app, each with the taps that open it from Today and a marker that says it is up.
// Shared by visual.spec (screenshots at every size), motion.spec and reachability.spec (≤ 2 taps, focus, axe).
import { AR, expect, openTab, type Page } from './fixtures'

export const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first()

export type Screen = {
  id: string
  /** The taps from Today, in order (the reachability budget counts them). */
  taps: ((page: Page) => Promise<void>)[]
  /** Visible once the screen is ready. */
  ready: (page: Page) => ReturnType<Page['getByRole']>
}

const tab = (name: string) => (page: Page) => openTab(page, name)
const door = (name: string | RegExp) => async (page: Page) => { await btn(page, name).click() }

export const SCREENS: Screen[] = [
  { id: 'today', taps: [], ready: p => btn(p, 'ابدأ') },
  { id: 'practice', taps: [tab('تمرّن')], ready: p => btn(p, /^احكي/) },
  { id: 'my-map', taps: [tab('خريطتي')], ready: p => p.getByRole('tab', { name: 'جلساتي' }) },
  { id: 'settings', taps: [tab(AR.settings)], ready: p => p.getByRole('region', { name: 'بياناتك' }) },
  { id: 'session', taps: [door('ابدأ')], ready: p => btn(p, 'اطلع') },
  { id: 'talk-menu', taps: [door(AR.callNoor)], ready: p => p.getByRole('button', { name: AR.dial }) },
  { id: 'library', taps: [tab('تمرّن'), door(/اسمع واقرأ/)], ready: p => p.getByRole('tablist', { name: 'الرف' }) },
  { id: 'recall', taps: [tab('تمرّن'), door(/راجع/)], ready: p => btn(p, 'رجوع') },
  { id: 'sounds', taps: [tab('تمرّن'), door(/الأصوات/)], ready: p => btn(p, /ابدأ بـ/) },
  { id: 'retell', taps: [tab('تمرّن'), door('جولة سريعة ×3')], ready: p => p.getByRole('progressbar', { name: 'الجولات الثلاث' }) },
  { id: 'immerse', taps: [tab('تمرّن'), door('فيديو وبودكاست')], ready: p => p.getByRole('tablist', { name: 'الرف' }) },
]

/** Screens deeper than two taps (a story's player, the level test): reached on purpose, not part of the 2-tap budget. */
export const DEEP: Screen[] = [
  {
    id: 'story-player',
    taps: [tab('تمرّن'), door(/اسمع واقرأ/), async p => { await p.locator('#lr-shelf button').first().click() }],
    ready: p => btn(p, 'اسمع السطر'),
  },
  {
    id: 'level-test',
    taps: [tab('خريطتي'), async p => { await p.getByRole('tab', { name: 'مهاراتي' }).click() }, door(/اختبر مستواي/)],
    ready: p => p.getByText(/نعرف مستواك/),
  },
]

export async function openScreen(page: Page, s: Screen) {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'التنقل' }).filter({ visible: true }).first()).toBeVisible()
  for (const t of s.taps) await t(page)
  await expect(s.ready(page).filter({ visible: true }).first()).toBeVisible()
}

/** How far the document itself scrolls (inner panes may scroll; the page must not). */
export const pageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
