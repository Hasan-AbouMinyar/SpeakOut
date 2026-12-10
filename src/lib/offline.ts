// Used only when every AI engine is busy, so a run can always start and continue.
import type { Analysis, Word } from './gemini'
import { CRUTCHES, FILLERS, toWords } from './text'
import { useSyncExternalStore } from 'react'

const SPARKS = [
  'Most meetings could be an email, and people who love meetings are usually hiding from real work.',
  'Social media did more damage to young people than any drug in the last twenty years.',
  'University degrees are becoming useless; a good portfolio beats a diploma every time.',
  'AI will replace most junior programmers within five years, and that is a good thing.',
  'Working from home makes people lazy, no matter what they claim.',
  'Saving money is pointless when prices rise faster than salaries.',
  'Football clubs care more about selling shirts than winning trophies.',
  'Learning a language from apps is a waste of time; only real conversations work.',
  'Smartphones should be banned in schools completely.',
  'Influencers are the new advertisers, and they are far less honest than the old ones.',
  'Remote work is killing team culture, and companies are too scared to admit it.',
  'Most startups fail because the founders are in love with their idea, not their customers.',
  'Cities should ban private cars from their centers.',
  'Video games teach more useful skills than most school subjects.',
  'Being busy all the time is a sign of bad planning, not success.',
]

const COUNTERS = [
  'Nice theory, but what happens to the people this hurts the most? Who pays the price?',
  'You are ignoring the strongest argument on the other side. What would you say to someone who lived it?',
  'That sounds good in theory. Can you give me one real example from your own life?',
  'If you are right, why do so many smart people believe the opposite?',
  'Fine, but what would you change tomorrow if you were in charge?',
]

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]

export const offlineSpark = (recent: string[]) => pick(SPARKS.filter(s => !recent.includes(s))) ?? pick(SPARKS)
export const offlineCounter = () => pick(COUNTERS)

// ---------- Quick review from this device, when no AI answers ----------

type Said = { text: string; words: Word[]; segments: string[] }

/**
 * Finds the two weakest moments without any AI:
 * crutch words first (the replay bans them), then the longest pauses / filler sounds.
 * No native rewrite here: that, the new phrases and the mirror arrive later from the AI.
 */
export function localAnalyse(waves: Said[]): Analysis {
  const missed: Analysis['missed'] = []
  const seen = new Set<string>()
  const add = (quote: string, kind: 'pause' | 'crutch', banned = '') => {
    const q = quote.trim()
    if (!q || seen.has(q) || missed.length >= 2) return
    seen.add(q)
    missed.push({ quote: q, kind, banned, better: '' })
  }
  const around = (ws: string[], i: number) => ws.slice(Math.max(0, i - 3), i + 4).join(' ')

  // 1) Crutch words, the most frequent first.
  const all = waves.flatMap(w => w.text.split(/\s+/).filter(Boolean))
  const counts = new Map<string, number>()
  all.forEach(w => { const n = toWords(w)[0]; if (n && CRUTCHES.includes(n)) counts.set(n, (counts.get(n) || 0) + 1) })
  const taken: number[] = [] // word positions already quoted: two moments never overlap
  for (const [word] of [...counts].sort((a, b) => b[1] - a[1])) {
    const i = all.findIndex((w, k) => toWords(w)[0] === word && taken.every(t => Math.abs(t - k) > 7))
    if (i < 0) continue
    taken.push(i)
    add(around(all, i), 'crutch', word)
  }

  // 2) Longest silences (needs word timestamps) or filler sounds.
  const gaps: { gap: number; quote: string }[] = []
  for (const w of waves) {
    const ws = w.words
    for (let i = 1; i < ws.length; i++) gaps.push({ gap: ws[i].s - ws[i - 1].e, quote: ws.slice(Math.max(0, i - 6), i + 2).map(x => x.w).join(' ') })
    const text = w.text.split(/\s+/)
    text.forEach((t, i) => { if (FILLERS.has(toWords(t)[0] ?? '')) gaps.push({ gap: 0.5, quote: around(text, i) }) })
  }
  gaps.sort((a, b) => b.gap - a.gap).forEach(g => g.gap >= 0.5 && add(g.quote, 'pause'))

  // 3) Still short: the shortest bursts of speech (where you stopped).
  const segs = waves.flatMap(w => w.segments).filter(s => toWords(s).length >= 2).sort((a, b) => a.length - b.length)
  segs.forEach(s => add(s.split(/\s+/).slice(0, 12).join(' '), 'pause'))
  waves.forEach(w => add(w.text.split(/\s+/).slice(0, 10).join(' '), 'pause'))

  return { missed, strongCount: 0, newPhrases: [], mirror: [] }
}

// ---------- Online / offline (R3.10) ----------
// One hook for every screen; the list says honestly what keeps working without internet.

export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false
function subscribe(fn: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('online', fn)
  window.addEventListener('offline', fn)
  return () => { window.removeEventListener('online', fn); window.removeEventListener('offline', fn) }
}
/** true while the device says it is online (re-renders on change). */
export const useOnline = () => useSyncExternalStore(subscribe, isOnline, () => true)

export type OfflineFeature = 'review' | 'stories' | 'sounds' | 'dictionary' | 'progress' | 'call' | 'retell' | 'personalStory' | 'proVoice' | 'aiReview'
/** yes = fully on this device · partial = works with less (browser voice, local review) · no = needs internet. */
export type OfflineSupport = 'yes' | 'partial' | 'no'

export const OFFLINE_FEATURES: Record<OfflineFeature, { ar: string; offline: OfflineSupport; note?: string }> = {
  review: { ar: 'المراجعة', offline: 'yes' },
  stories: { ar: 'القصص المحفوظة', offline: 'yes' },
  progress: { ar: 'خريطتي والتقدّم', offline: 'yes' },
  dictionary: { ar: 'القاموس', offline: 'partial', note: 'الكلمات اللي فتحتها قبل' },
  sounds: { ar: 'الأصوات', offline: 'partial', note: 'بصوت المتصفح' },
  retell: { ar: 'جولة سريعة', offline: 'partial', note: 'مراجعة سريعة من جهازك' },
  proVoice: { ar: 'الصوت الواضح', offline: 'no' },
  call: { ar: 'المكالمة مع إيفا', offline: 'no' },
  personalStory: { ar: 'قصة خاصة بيك', offline: 'no' },
  aiReview: { ar: 'مراجعة إيفا الكاملة', offline: 'no' },
}

export const worksOffline = (f: OfflineFeature) => OFFLINE_FEATURES[f].offline !== 'no'
export const offlineReady = () => (Object.keys(OFFLINE_FEATURES) as OfflineFeature[]).filter(worksOffline)
export const needsInternet = () => (Object.keys(OFFLINE_FEATURES) as OfflineFeature[]).filter(f => !worksOffline(f))
