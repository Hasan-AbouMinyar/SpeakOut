// The shelf card of every built-in story: id, level and titles only (ADR-014).
// The full texts (stories.ts, ~57 KB) stay out of the main chunk: only the reader screen loads them.
// Same order as STORIES (easiest first). storyIndex.test.ts fails if the two ever drift apart.
import type { CEFR } from './types'

export type StoryCard = { id: string; level: CEFR; title: string; titleAr: string }

export const STORY_INDEX: readonly StoryCard[] = [
  { id: 'the-wrong-bus', level: 'A2', title: 'The Wrong Bus', titleAr: 'الحافلة الخطأ' },
  { id: 'the-free-coffee', level: 'A2', title: 'The Free Coffee', titleAr: 'القهوة المجانية' },
  { id: 'the-fake-ticket', level: 'B1', title: 'The Fake Ticket', titleAr: 'التذكرة المزيفة' },
  { id: 'aunt-fatimas-sweets', level: 'B1', title: "Aunt Fatima's Sweets", titleAr: 'حلويات العمة فاطمة' },
  { id: 'the-grandfathers-bicycle', level: 'B1', title: "Grandfather's Bicycle", titleAr: 'دراجة الجد' },
  { id: 'the-honest-mechanic', level: 'B1', title: 'The Honest Mechanic', titleAr: 'الميكانيكي الأمين' },
  { id: 'the-whiteboard-pitch', level: 'B2', title: 'The Whiteboard Pitch', titleAr: 'العرض على السبورة' },
  { id: 'the-family-group-chat', level: 'B2', title: 'The Family Group Chat', titleAr: 'مجموعة العائلة' },
  { id: 'the-delivery-rider', level: 'B2', title: 'The Delivery Rider', titleAr: 'عامل التوصيل' },
  { id: 'the-moon-coin', level: 'B2', title: 'The Moon Coin', titleAr: 'عملة القمر' },
  { id: 'the-honest-interview', level: 'B2', title: 'The Honest Interview', titleAr: 'المقابلة الصادقة' },
  { id: 'two-feeds', level: 'C1', title: 'Two Feeds', titleAr: 'صفحتان رئيسيتان' },
  { id: 'the-bakery-loan', level: 'C1', title: 'The Bakery Loan', titleAr: 'قرض المخبز' },
  { id: 'the-paper-map', level: 'C1', title: 'The Paper Map', titleAr: 'الخريطة الورقية' },
]

/** The next built-in story to read: the one in progress, else the first unread at your level, else any unread. */
export function nextStoryId(level: CEFR, done: ReadonlySet<string>, inProgress?: string | null): string | null {
  if (inProgress) return inProgress
  return STORY_INDEX.find(s => s.level === level && !done.has(s.id))?.id ?? STORY_INDEX.find(s => !done.has(s.id))?.id ?? null
}
