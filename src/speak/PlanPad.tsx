// «حضّر» — the planning pad before a speaking task in احكي (06, 09 lane 3C, R3.9). Task-based learning: 30–60 s of
// pre-task planning raises fluency and complexity (05). Pick a topic (chip or your own words) → get 3–5 useful phrases
// and key words (Gemini, light models; an offline list when the AI is busy) → plan quietly with a timer → start.
// No correction here: what you type is checked once AFTER the task (lib/grammar.checkTyped).
import { useEffect, useRef, useState } from 'react'
import { Scene } from '../art'
import { quickJSON } from '../lib/gemini'

export type PlanKit = { phrases: string[]; words: string[]; source: 'ai' | 'offline' }
export type Plan = { topic: string; phrases: string[]; words: string[]; /** Phrases the learner marked «I'll use it». */ chosen: string[]; notes: string; seconds: number; source: PlanKit['source'] }

export type PlanPadProps = {
  /** Planning time, clamped to 30–60 s. Default 45. */
  seconds?: number
  level?: string
  /** Recent topics (store.planTopics) shown first. */
  recent?: string[]
  onStart: (plan: Plan) => void
  onBack?: () => void
  /** Injected for tests / previews. Default asks Gemini with an offline fallback. */
  makeKit?: (topic: string, level: string) => Promise<PlanKit>
}

export const TOPICS: { ar: string; en: string }[] = [
  { ar: 'يومي', en: 'My day' },
  { ar: 'شغلي أو قرايتي', en: 'My work or studies' },
  { ar: 'سفرة', en: 'A trip I took' },
  { ar: 'أكل نحبه', en: 'Food I love' },
  { ar: 'عيلتي', en: 'My family' },
  { ar: 'فيلم أو مسلسل', en: 'A show I watched' },
  { ar: 'خطة للمستقبل', en: 'A plan for the future' },
  { ar: 'مشكلة حليتها', en: 'A problem I solved' },
]

const GENERAL = {
  phrases: ['The thing is, …', 'What I really like about it is …', 'For example, …', 'To be honest, …', 'In the end, …'],
  words: ['actually', 'usually', 'because', 'although', 'especially'],
}

const OFFLINE: Record<string, { phrases: string[]; words: string[] }> = {
  'my day': { phrases: ['I usually start my day by …', 'After that, I …', 'The best part of my day is …', 'By the evening, I feel …'], words: ['routine', 'commute', 'break', 'tired', 'relax'] },
  'my work or studies': { phrases: ['I work as … / I study …', 'My main job is to …', 'The hardest part is …', 'What I enjoy most is …'], words: ['colleague', 'deadline', 'task', 'skill', 'improve'] },
  'a trip i took': { phrases: ['Last year, I went to …', 'The first thing I noticed was …', 'I will never forget …', 'If I go back, I would …'], words: ['journey', 'view', 'local', 'explore', 'memorable'] },
  'food i love': { phrases: ['My favourite dish is …', 'It is made with …', 'It reminds me of …', 'You have to try it with …'], words: ['spicy', 'recipe', 'flavour', 'homemade', 'delicious'] },
  'my family': { phrases: ['There are … of us at home.', 'I am closest to …', 'We always … together.', 'What I love about them is …'], words: ['relative', 'gathering', 'support', 'raise', 'close'] },
  'a show i watched': { phrases: ['It is about …', 'The main character is …', 'What surprised me was …', 'I would recommend it because …'], words: ['plot', 'episode', 'character', 'ending', 'recommend'] },
  'a plan for the future': { phrases: ['In a few years, I hope to …', 'My first step is …', 'The biggest challenge will be …', 'I am planning to …'], words: ['goal', 'save', 'achieve', 'eventually', 'opportunity'] },
  'a problem i solved': { phrases: ['The problem was that …', 'At first, I tried …', 'In the end, I decided to …', 'Now I know that …'], words: ['solution', 'fix', 'figure out', 'patient', 'lesson'] },
}

export const clampSeconds = (s?: number) => Math.min(60, Math.max(30, Math.round(s ?? 45)))

/** The offline kit: the topic's own list when we have one, the general phrases otherwise. Always 3–5 of each. */
export function offlineKit(topic: string): PlanKit {
  const k = OFFLINE[topic.trim().toLowerCase()] ?? TOPICS.map(t => t.ar === topic.trim() ? OFFLINE[t.en.toLowerCase()] : null).find(Boolean)
  const phrases = [...(k?.phrases ?? []), ...GENERAL.phrases]
  const words = [...(k?.words ?? []), ...GENERAL.words]
  return { phrases: [...new Set(phrases)].slice(0, 5), words: [...new Set(words)].slice(0, 5), source: 'offline' }
}

/** Clean an AI answer: trimmed, unique, short, 3–5 of each; too few → topped up from the offline kit. */
export function cleanKit(raw: unknown, topic: string): PlanKit {
  const pick = (v: unknown, max: number) => Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === 'string').map(x => x.trim()).filter(x => x && x.length <= max))]
    : []
  const r = (raw ?? {}) as { phrases?: unknown; words?: unknown }
  const phrases = pick(r.phrases, 80)
  const words = pick(r.words, 30)
  if (!phrases.length && !words.length) return offlineKit(topic)
  const off = offlineKit(topic)
  const fill = (a: string[], b: string[]) => [...new Set([...a, ...b])].slice(0, Math.max(3, Math.min(5, a.length)))
  return { phrases: fill(phrases, off.phrases), words: fill(words, off.words), source: 'ai' }
}

const SCHEMA = {
  type: 'object',
  properties: { phrases: { type: 'array', items: { type: 'string' } }, words: { type: 'array', items: { type: 'string' } } },
  required: ['phrases', 'words'],
}

export async function aiKit(topic: string, level: string): Promise<PlanKit> {
  try {
    const raw = await quickJSON<unknown>(
      'You help an Arabic-speaking adult (Libya) plan a short spoken answer in English. Be concrete and natural, everyday spoken English.',
      `Level: ${level}. Topic: "${topic.slice(0, 120)}".
Give 4 useful sentence starters (phrases) he can use to talk about this for one minute, each ending with "…" where he fills in, and 5 key words for the topic. Level-appropriate, no explanations.`,
      SCHEMA, 4000,
    )
    return cleanKit(raw, topic)
  } catch {
    return offlineKit(topic)
  }
}

/**
 * SpeakTask/judge hints from a plan (3C hand-off): the phrases the learner chose first, then the rest of the kit, then
 * the key words; trailing «…» and slash alternatives trimmed, de-duplicated (case-insensitive), at most `max`.
 */
export function planHints(plan: Pick<Plan, 'chosen' | 'phrases'> & Partial<Pick<Plan, 'words'>> | null | undefined, max = 8): string[] {
  if (!plan) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of [...plan.chosen, ...plan.phrases, ...(plan.words ?? [])]) {
    const t = raw.split(' / ')[0].replace(/\s*(…|\.\.\.)\s*/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.,]$/, '')
    const k = t.toLowerCase()
    if (!t || seen.has(k)) continue
    seen.add(k); out.push(t)
    if (out.length >= max) break
  }
  return out
}

export default function PlanPad({ seconds, level = 'B1', recent = [], onStart, onBack, makeKit = aiKit }: PlanPadProps) {
  const total = clampSeconds(seconds)
  const [topic, setTopic] = useState('')
  const [draft, setDraft] = useState('')
  const [kit, setKit] = useState<PlanKit | null>(null)
  const [left, setLeft] = useState(total)
  const [notes, setNotes] = useState('')
  const [used, setUsed] = useState<Set<string>>(new Set())
  const started = useRef(0)

  // Load the kit once a topic is chosen.
  useEffect(() => {
    if (!topic) return
    let live = true
    makeKit(topic, level).then(k => { if (live) setKit(k) }, () => { if (live) setKit(offlineKit(topic)) })
    return () => { live = false }
  }, [topic, level, makeKit])

  // The planning clock runs from the moment the kit shows.
  useEffect(() => {
    if (!kit) return
    started.current = Date.now()
    const id = setInterval(() => {
      const l = Math.max(0, total - Math.floor((Date.now() - started.current) / 1000))
      setLeft(l)
      if (l === 0) clearInterval(id)
    }, 250)
    return () => clearInterval(id)
  }, [kit, total])

  const choose = (t: string) => { const v = t.trim(); if (v) { setKit(null); setLeft(total); setTopic(v) } }
  const start = () => onStart({ topic, phrases: kit?.phrases ?? [], words: kit?.words ?? [], chosen: (kit?.phrases ?? []).filter(p => used.has(p)), notes: notes.trim(), seconds: total - left, source: kit?.source ?? 'offline' })
  const toggle = (p: string) => setUsed(u => { const n = new Set(u); if (n.has(p)) n.delete(p); else n.add(p); return n })

  const chips = [...recent.filter(r => !TOPICS.some(t => t.en === r)).slice(0, 3).map(r => ({ ar: r, en: r })), ...TOPICS]
  const done = left === 0
  const pct = kit ? left / total : 1

  return (
    <section dir="rtl" className="flex h-dvh flex-col overflow-hidden px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:mx-auto md:max-w-3xl md:px-8">
      <header className="flex items-center justify-between gap-2">
        {onBack ? <button type="button" onClick={onBack} className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-[var(--color-p-blue)]">→ رجوع</button> : <span />}
        <h1 className="text-lg font-bold">حضّر قبل ما تحكي</h1>
        <span className="w-14" />
      </header>

      {!topic ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 pt-2">
          <Scene name="think" size="min(100%, 300px)" className="mx-auto shrink-0 max-h-[26dvh] [@media(max-height:640px)]:hidden" />
          <p className="text-center text-base font-semibold">شن تبي تحكي عليه؟</p>
          <p className="-mt-2 text-center text-sm text-muted">اختار موضوع، أو اكتب موضوعك بكلامك.</p>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="flex flex-wrap justify-center gap-2 py-1">
              {chips.map(c => (
                <button key={c.en} type="button" onClick={() => choose(c.en)}
                  className="plan-chip rounded-full border border-line bg-sheet px-3.5 py-2 text-sm font-medium hover:bg-[var(--color-p-yellow)]">
                  <span>{c.ar}</span>{c.ar !== c.en && <span dir="ltr" className="ms-1.5 text-xs text-muted">{c.en}</span>}
                </button>
              ))}
            </div>
          </div>
          <form className="flex shrink-0 gap-2" onSubmit={e => { e.preventDefault(); choose(draft) }}>
            <input dir="auto" value={draft} onChange={e => setDraft(e.target.value)} maxLength={120} aria-label="موضوعك"
              placeholder="مثلاً: my first job" className="min-w-0 flex-1 rounded-2xl border border-line bg-sheet px-4 py-3 text-base" />
            <button type="submit" disabled={!draft.trim()} className="btn-glow rounded-2xl bg-cta px-5 font-bold text-on-cta disabled:opacity-40">يلا</button>
          </form>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 pt-2">
          <div className="flex shrink-0 items-center gap-3">
            <Clock pct={pct} left={left} ready={!!kit} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted" aria-live="polite">{done ? 'الوقت خلص، وقت ما تبي ابدأ.' : 'فكّر بهدوء. شن حتقول أول، وشن بعده؟'}</p>
              <p dir="ltr" className="truncate text-start text-lg font-bold">{topic}</p>
            </div>
            <button type="button" onClick={() => { setTopic(''); setKit(null); setLeft(total); setNotes(''); setUsed(new Set()) }} className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-[var(--color-p-lilac)]">غيّر</button>
          </div>

          <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto overscroll-contain md:grid-cols-[1.4fr_1fr]">
            <div className="fun-card bg-[var(--color-p-blue)]">
              <p className="mb-2 text-sm font-bold">عبارات تفيدك</p>
              {!kit ? <Skeleton /> : (
                <ul dir="ltr" className="flex flex-col gap-1.5">
                  {kit.phrases.map((p, i) => (
                    <li key={p} className="plan-in" style={{ animationDelay: `${i * 70}ms` }}>
                      <button type="button" onClick={() => toggle(p)} aria-pressed={used.has(p)}
                        className={`w-full rounded-xl px-3 py-2 text-start text-base transition-colors ${used.has(p) ? 'bg-[var(--color-p-mint)] font-semibold' : 'bg-[var(--color-card)]'}`}>
                        {used.has(p) ? '✓ ' : ''}{p}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {kit?.source === 'offline' && <p className="mt-2 text-xs text-muted">قائمة جاهزة (الذكاء مشغول الآن).</p>}
            </div>
            <div className="flex flex-col gap-3">
              <div className="fun-card bg-[var(--color-p-yellow)]">
                <p className="mb-2 text-sm font-bold">كلمات مهمة</p>
                {!kit ? <Skeleton rows={2} /> : (
                  <div dir="ltr" className="flex flex-wrap gap-1.5">
                    {kit.words.map((w, i) => <span key={w} className="plan-in rounded-full bg-[var(--color-card)] px-3 py-1 text-sm font-semibold" style={{ animationDelay: `${200 + i * 60}ms` }}>{w}</span>)}
                  </div>
                )}
              </div>
              <label className="fun-card flex min-h-28 flex-1 flex-col bg-[var(--color-p-lilac)]">
                <span className="mb-1 text-sm font-bold">ملاحظاتك (اختياري)</span>
                <span className="mb-2 text-xs text-muted">كلمات قليلة بس، مش جمل كاملة.</span>
                <textarea dir="ltr" value={notes} onChange={e => setNotes(e.target.value)} maxLength={600} spellCheck={false}
                  placeholder="first… then… because…" className="min-h-16 flex-1 resize-none rounded-xl bg-[var(--color-card)] p-2.5 text-base" />
              </label>
            </div>
          </div>

          <button type="button" onClick={start} disabled={!kit}
            className={`btn-glow shrink-0 rounded-2xl bg-cta py-3.5 text-lg font-bold text-on-cta disabled:opacity-40 ${done ? 'plan-ready' : ''}`}>
            {done ? 'جاهز، نبدأ نحكي' : 'جاهز قبل الوقت؟ ابدأ'}
          </button>
        </div>
      )}
      <style>{CSS}</style>
    </section>
  )
}

function Clock({ pct, left, ready }: { pct: number; left: number; ready: boolean }) {
  const r = 22, c = 2 * Math.PI * r
  return (
    <div className="relative size-14 shrink-0" role="timer" aria-label={`باقي ${left} ثانية`}>
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="var(--color-p-sky)" stroke="color-mix(in srgb, var(--color-ink) 10%, transparent)" strokeWidth="5" />
        <circle cx="28" cy="28" r={r} fill="none" stroke={left <= 10 ? 'var(--color-accent)' : 'var(--color-act)'} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="plan-ring" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold tabular-nums">{ready ? left : '…'}</span>
    </div>
  )
}

const Skeleton = ({ rows = 4 }: { rows?: number }) => (
  <div className="flex flex-col gap-1.5" aria-label="نجهّز العبارات" role="status">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="plan-skel h-9 rounded-xl bg-[var(--color-card)] opacity-60" />)}
  </div>
)

const CSS = `
@keyframes plan-in { from { opacity: 0; transform: translateY(6px) scale(.98) } to { opacity: 1; transform: none } }
@keyframes plan-pulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.03) } }
@keyframes plan-skel { 0%,100% { opacity: .35 } 50% { opacity: .7 } }
.plan-in { animation: plan-in .32s cubic-bezier(.2,.9,.3,1.2) both }
.plan-ready { animation: plan-pulse 1.4s ease-in-out infinite }
.plan-skel { animation: plan-skel 1.2s ease-in-out infinite }
.plan-ring { transition: stroke-dashoffset .25s linear }
.plan-chip { transition: transform .2s, background-color .2s } .plan-chip:active { transform: scale(.96) }
@media (prefers-reduced-motion: reduce) {
  .plan-in, .plan-ready, .plan-skel { animation: none } .plan-ring, .plan-chip { transition: none }
  .plan-ready { outline: 3px solid var(--color-p-yellow); outline-offset: 2px }
}`
