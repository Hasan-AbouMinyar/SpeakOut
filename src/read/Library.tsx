// The one shelf of «اسمع واقرأ» (R4.1, 06 §5.5, 08 «الرف»): built-in stories, your own stories, everything you
// imported (YouTube, audio, text, podcast) and the mirror — one grid of covers. Each cover: a pastel card with its
// sticker (imports `film`, yours `heart`, the mirror `loop`), a CEFR badge, a small progress bar, a check when done,
// and «تعرف N%» only when there is enough data to mean it (04 §4.4, R4.2). The grid is the only scroll area.
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Scene } from '../art'
import { STORIES } from '../content/stories'
import type { Story } from '../content/types'
import { coverage } from '../domain/reading/coverage'
import { CheckIcon } from '../icons'
import { Illo, type IlloKind } from '../Illo'
import { db, type ImmersionSource, type StoryProgress } from '../lib/db'
import { profile } from '../lib/learner'
import { safeGet } from '../lib/prefs'
import { coverageOpts, makePersonalStory, personalStories } from '../lib/storymaker'
import type { State } from '../lib/store'
import { reviewDueCount } from '../review/sources'
import { ScreenHeader, useLevel } from '../ui'
import { ImportSheet } from '../immerse/Immerse'

export type Shelf = 'all' | 'stories' | 'mine' | 'imported'
export type Target = { kind: 'story'; id: string } | { kind: 'source'; id: number } | { kind: 'mirror' }

const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const
const BG = ['bg-p-sky', 'bg-p-yellow', 'bg-p-lilac', 'bg-p-peach', 'bg-p-mint', 'bg-p-pink']
const TOPIC: IlloKind[] = ['books', 'coffee', 'globe', 'briefcase', 'music', 'house', 'plane', 'pizza', 'ticket', 'suitcase']
const SHELVES: { id: Shelf; label: string }[] = [{ id: 'all', label: 'الكل' }, { id: 'stories', label: 'قصص' }, { id: 'mine', label: 'قصصك' }, { id: 'imported', label: 'جبتها' }]
const KIND_AR: Record<ImmersionSource['kind'], string> = { youtube: 'يوتيوب', audio: 'صوت', text: 'نص', podcast: 'بودكاست' }

// Stable empties while the queries load, so the covers (and their coverage) are not rebuilt on every render.
const NONE_P: StoryProgress[] = []
const NONE_S: Story[] = []
const NONE_I: ImmersionSource[] = []

type Cover = {
  key: string; target: Target; title: string; sub: string; level?: string; sticker: IlloKind; tag?: string
  pct: number; done: boolean; text: string; remove?: () => void
}

export default function Library({ state, initialShelf = 'all', onShelf, onOpen, onReview, onExit }: {
  state: State; initialShelf?: Shelf; onShelf?: (s: Shelf) => void; onOpen: (t: Target) => void; onReview: () => void; onExit: () => void
}) {
  const lv = useLevel()
  const level = lv?.content ?? 'B1'
  const [shelf, setShelf] = useState<Shelf>(initialShelf)
  const [storyLevel, setStoryLevel] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? NONE_P
  const mine = useLiveQuery(personalStories, []) ?? NONE_S
  const sources = useLiveQuery(() => db.sources.orderBy('openedAt').reverse().toArray(), []) ?? NONE_I
  const due = useLiveQuery(() => reviewDueCount(), []) ?? 0
  const pmap = useMemo(() => Object.fromEntries(progress.map(p => [p.storyId, p])), [progress])
  const mirror = state.mirror?.length ? state.mirror : null

  const storyCover = (s: Story, i: number, personal: boolean): Cover => {
    const p = pmap[s.id]
    return {
      key: `s:${s.id}`, target: { kind: 'story', id: s.id }, title: s.title, sub: s.titleAr, level: s.level,
      sticker: personal ? 'heart' : TOPIC[i % TOPIC.length], tag: personal ? 'قصتك' : undefined,
      pct: p ? (p.done ? 1 : p.line / s.lines.length) : 0, done: !!p?.done, text: s.lines.map(l => l.en).join(' '),
    }
  }
  const srcCover = (s: ImmersionSource): Cover => {
    const at = Number(safeGet(`the-run-pos:src:${s.id}`) ?? 0) || 0
    return {
      key: `i:${s.id}`, target: { kind: 'source', id: s.id! }, title: s.title, sub: `${KIND_AR[s.kind]} · ${s.segments.length} جملة`, level: s.level,
      sticker: 'film', tag: KIND_AR[s.kind], pct: s.segments.length ? at / s.segments.length : 0, done: false,
      text: s.segments.map(x => x.en).join(' '),
      remove: async () => { if (confirm(`نمسح «${s.title}» من المكتبة؟ الجمل والعبارات اللي حفظتها منه تبقى.`)) await db.sources.delete(s.id!) },
    }
  }
  const mirrorCover: Cover | null = mirror && {
    key: 'mirror', target: { kind: 'mirror' }, title: 'Your words, upgraded', sub: 'المرآة: كلامك أمس، أحسن', sticker: 'loop', tag: 'المرآة',
    pct: 0, done: false, text: mirror.join(' '),
  }

  const covers: Cover[] = useMemo(() => {
    const built = (lvl: string | null) => STORIES.map((s, i) => [s, i] as const).filter(([s]) => !lvl || s.level === lvl)
    const mineC = mine.map((s, i) => storyCover(s, i, true))
    const srcC = sources.map(srcCover)
    if (shelf === 'mine') return mineC
    if (shelf === 'imported') return srcC
    if (shelf === 'stories') return built(storyLevel ?? level).map(([s, i]) => storyCover(s, i, false))
    // All: the mirror and your own first, then your imports, then the stories at your level, then the rest.
    const yours = built(level).map(([s, i]) => storyCover(s, i, false))
    const rest = built(null).filter(([s]) => s.level !== level).map(([s, i]) => storyCover(s, i, false))
    return [...(mirrorCover ? [mirrorCover] : []), ...mineC, ...srcC, ...yours, ...rest]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelf, storyLevel, level, mine, sources, pmap, mirror])

  // Known-word coverage per cover (R4.2): computed once per list, shown only when `enough`.
  const [cov, setCov] = useState<Record<string, number>>({})
  useEffect(() => {
    let on = true
    coverageOpts(lv?.band ?? null).then(opts => {
      if (!on) return
      const out: Record<string, number> = {}
      for (const c of covers) { const r = coverage(c.text, opts); if (r.enough) out[c.key] = r.ratio }
      setCov(out)
    }).catch(() => {})
    return () => { on = false }
  }, [covers, lv?.band])

  const next = STORIES.find(s => pmap[s.id] && !pmap[s.id].done) ?? STORIES.find(s => s.level === level && !pmap[s.id]?.done) ?? STORIES.find(s => !pmap[s.id]?.done)

  async function make() {
    setBusy(true); setErr('')
    try { const s = await makePersonalStory(await profile(), state.interests, state.model); onOpen({ kind: 'story', id: s.id }) }
    catch { setErr('إيفا مشغولة شوية، جرّب بعد دقيقة.') } finally { setBusy(false) }
  }

  return (
    <div className="enter mx-auto flex h-dvh max-w-6xl flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] md:px-8 md:py-7">
      <ScreenHeader title="اسمع واقرأ" onBack={onExit}
        right={due ? <button onClick={onReview} className="press h-11 cursor-pointer whitespace-nowrap rounded-full bg-p-mint px-3 text-sm font-semibold shadow-[var(--desk-shadow)]">راجع <span className="num">{Math.min(due, 12)}</span></button> : undefined} />

      <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {next && (
          <section className="hero relative flex min-h-28 min-w-0 items-end justify-between gap-3 overflow-hidden p-4 md:min-h-36 md:p-6">
            <Scene name="listenRead" size={190} className="pointer-events-none absolute -top-3 end-[-28px] opacity-95 max-md:hidden" />
            <div className="relative min-w-0">
              <p className="text-sm opacity-85">{pmap[next.id] ? 'كمّل من وين وقفت' : 'المقترحة لك'}</p>
              <h2 className="en en-display mt-1 truncate text-xl font-extrabold md:text-2xl" dir="ltr" lang="en">{next.title}</h2>
              <p className="mt-0.5 text-sm opacity-85">{next.titleAr} · <span className="num">{next.level}</span></p>
            </div>
            <button onClick={() => onOpen({ kind: 'story', id: next.id })} className="press relative min-h-12 shrink-0 cursor-pointer rounded-full bg-white px-6 font-semibold text-act shadow-[0_10px_24px_rgb(14_18_48/.22)]">{pmap[next.id] ? 'كمّل' : 'ابدأ'}</button>
          </section>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button onClick={make} disabled={busy} className="fun-card flex min-h-20 cursor-pointer flex-col items-start bg-p-pink text-start disabled:opacity-60 md:min-h-28">
            <span className="illo-pop"><Illo kind="heart" size={54} tilt={8} /></span>
            <span className="fun relative max-w-[72%] leading-tight">{busy ? 'نكتبو قصتك…' : 'قصة على مقاسك'}</span>
          </button>
          <button onClick={() => setImporting(true)} className="fun-card flex min-h-20 cursor-pointer flex-col items-start bg-p-lilac text-start md:min-h-28">
            <span className="illo-pop"><Illo kind="film" size={56} tilt={-7} /></span>
            <span className="fun relative max-w-[72%] leading-tight">جيب حاجة تسمعها</span>
          </button>
        </div>
      </div>
      {err && <p role="alert" className="mt-2 shrink-0 text-sm text-miss">{err}</p>}

      <div className="mt-4 flex shrink-0 flex-wrap items-center gap-2">
        <div role="tablist" aria-label="الرف" className="flex flex-1 gap-1 rounded-full bg-card p-1 ring-1 ring-line">
          {SHELVES.filter(s => s.id !== 'mine' || mine.length).map(s => (
            <button key={s.id} role="tab" aria-selected={shelf === s.id} aria-controls="lr-shelf" onClick={() => { setShelf(s.id); onShelf?.(s.id) }}
              className={`h-10 flex-1 cursor-pointer rounded-full px-2 text-sm font-semibold transition-colors ${shelf === s.id ? 'bg-sheet text-act shadow-[var(--desk-shadow)]' : 'text-muted hover:text-ink'}`}>{s.label}</button>
          ))}
        </div>
        {shelf === 'stories' && (
          <div role="radiogroup" aria-label="المستوى" className="flex gap-1">
            {LEVELS.map(l => (
              <button key={l} role="radio" aria-checked={(storyLevel ?? level) === l} onClick={() => setStoryLevel(l)}
                className={`num h-10 cursor-pointer rounded-full px-3 text-sm font-semibold ${(storyLevel ?? level) === l ? 'bg-act text-on-act' : 'bg-sheet text-muted ring-1 ring-line'}`}>{l}</button>
            ))}
          </div>
        )}
      </div>

      <ul id="lr-shelf" aria-label={SHELVES.find(s => s.id === shelf)?.label} className="no-bar mt-3 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto pb-2 md:grid-cols-3 lg:grid-cols-4">
        {covers.length === 0 && (
          <li className="col-span-full grid place-items-center gap-2 py-6 text-center text-muted">
            <Scene name="empty" size={220} />
            {shelf === 'imported' ? 'فاضية. جيب فيديو أو صوت أو نص، يظهر هنا.' : 'ما فيش هنا حاجة بعد.'}
          </li>
        )}
        {covers.map((c, i) => (
          <li key={c.key} className="relative">
            <button onClick={() => onOpen(c.target)}
              className={`fun-card flex h-full min-h-40 w-full min-w-0 cursor-pointer flex-col items-start gap-1 p-4 text-start md:min-h-48 ${c.target.kind === 'mirror' ? 'bg-p-yellow' : BG[i % BG.length]}`}>
              <span className={`flex w-full min-w-0 items-center gap-1.5 ${c.remove ? 'pe-9' : ''}`}>
                {c.level && <span className="num rounded-full bg-white/75 px-2 py-0.5 text-xs font-bold">{c.level}</span>}
                {c.tag && <span className="min-w-0 truncate rounded-full bg-white/55 px-2 py-0.5 text-xs">{c.tag}</span>}
                {c.done && <span className="ms-auto grid size-6 shrink-0 place-items-center rounded-full bg-hit text-white" aria-label="خلصت"><CheckIcon className="size-3.5" /></span>}
              </span>
              <span className="en en-display mt-1 line-clamp-2 w-full max-w-[85%] text-start text-lg font-extrabold leading-snug break-words [overflow-wrap:anywhere] hyphens-auto" dir="ltr" lang="en" title={c.title}>{c.title}</span>
              <span className="line-clamp-1 w-full max-w-[70%] text-sm text-muted [overflow-wrap:anywhere]">{c.sub}</span>
              {cov[c.key] != null && <span className="relative mt-1 rounded-full bg-white/70 px-2 py-0.5 text-xs font-semibold" title="نسبة الكلمات اللي تعرفها">تعرف <span className="num">{Math.round(cov[c.key] * 100)}%</span></span>}
              <span className="illo-pop opacity-95"><Illo kind={c.sticker} size={62} tilt={i % 2 ? 7 : -7} /></span>
              <span className="relative mt-auto w-[58%] pt-3"><span className="bar block bg-white/70" aria-hidden><i style={{ width: `${Math.min(1, c.pct) * 100}%` }} /></span></span>
            </button>
            {c.remove && (
              <button onClick={c.remove} aria-label={`امسح ${c.title}`} className="absolute top-2 end-2 grid size-8 cursor-pointer place-items-center rounded-full bg-white/70 text-muted hover:text-miss">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
              </button>
            )}
          </li>
        ))}
      </ul>

      {importing && <ImportSheet state={state} level={level} onClose={() => setImporting(false)} onDone={id => { setImporting(false); onOpen({ kind: 'source', id }) }} />}
    </div>
  )
}
