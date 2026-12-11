// Practice (R3.3, VISUAL-9, 06 §5.3): four doors — احكي، اسمع واقرأ، راجع، الأصوات. One tap opens one surface.
// Learning-app layout: today's pick first, as a feature card with Ava and one «ابدأ»; then the four doors as compact
// rows (activity tile, title, one line, a badge for due reviews, an arrow). «راجع» carries a min(due, 12) badge, and
// its quiet second way in, «صلّح جملك», opens your own mistakes only (review/fix.ts), with their own count.
// Write is not a door (C-1). Three doors hold a quiet second way in (Retell ×3, videos & podcasts, your mistakes): ≤2 taps to anything.
import { useLiveQuery } from 'dexie-react-hooks'
import { IconTile } from '../art/scenes'
import Companion from '../companion/Companion'
import type { IlloKind } from '../Illo'
import { loadToday, nextStep, nodeOf, type Node } from '../lib/learner'
import { REVIEW_CAP } from '../review/rules'
import { fixDueCount, reviewDueCount } from '../review/sources'
import { Page } from '../shell/Shell'
import { doneToday, type State } from '../lib/store'

export type PracticeId = 'talk' | 'retell' | 'listen' | 'immerse' | 'recall' | 'fixes' | 'sounds'
type Door = { id: PracticeId; title: string; line: string; icon: IlloKind; node: Node | 'drill'; extra?: { id: PracticeId; label: string } }

const DOORS: Door[] = [
  { id: 'talk', title: 'احكي', line: 'مع إيفا على اللي تبيه', icon: 'chat', node: 'talk', extra: { id: 'retell', label: 'جولة سريعة ×3' } },
  { id: 'listen', title: 'اسمع واقرأ', line: 'قصص بمستواك، سطر بسطر', icon: 'books', node: 'input', extra: { id: 'immerse', label: 'فيديو وبودكاست' } },
  { id: 'recall', title: 'راجع', line: 'ترجع الكلمات قبل ما تنساها', icon: 'loop', node: 'recall', extra: { id: 'fixes', label: 'صلّح جملك' } },
  { id: 'sounds', title: 'الأصوات', line: 'اسمع الفرق وقوله واضح', icon: 'mouth', node: 'drill' },
]

export default function Practice({ state, hasKey, onOpen, can }: {
  state: State
  hasKey: boolean
  onOpen: (id: PracticeId) => void
  can: (id: PracticeId) => boolean
}) {
  const due = useLiveQuery(() => reviewDueCount(), []) ?? 0
  const fixesDue = useLiveQuery(() => fixDueCount(), []) ?? 0
  const day = useLiveQuery(() => loadToday(state, { hasKey }), [hasKey, (state.mirror ?? []).join('|')])
  const cur = day ? nextStep(day.plan, doneToday(state)) : null
  const pick: Door['node'] | null = cur ? (cur.id === 'drill' ? 'drill' : nodeOf(cur.id)) : null

  const feature = DOORS.find(d => d.node === pick) ?? null

  return (
    <Page title="تمارين">
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-2">
      {/* A small phone cannot fit the pick and all four doors: this list scrolls inside the page, never under the tab bar. */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 md:gap-6">
        <p className="-mt-2 text-muted">اختار كيف تتمرن. كل باب يفتح تمرين واحد.</p>

        {feature && (
          <section aria-labelledby="pick-title" className="relative flex items-center gap-4 overflow-hidden rounded-[1.75rem] bg-card p-4 shadow-sm ring-1 ring-line md:gap-8 md:p-7">
            <div className="shrink-0"><Companion mood="happy" size={132} framing="bust" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-wide text-act">اختيار اليوم</p>
              <h2 id="pick-title" className="fun mt-1 text-2xl md:text-3xl">{feature.title}</h2>
              <p className="mt-1 text-sm text-muted md:text-base">{feature.line}</p>
              <button type="button" onClick={() => onOpen(feature.id)} disabled={!can(feature.id)}
                className="press mt-4 min-h-11 cursor-pointer rounded-full bg-cta px-6 font-semibold text-on-cta disabled:cursor-not-allowed disabled:opacity-50">
                ابدأ
              </button>
            </div>
          </section>
        )}

        <ul className="stagger grid gap-3 md:grid-cols-2 md:gap-4">
          {DOORS.map((d, i) => {
            const badge = d.id === 'recall' ? Math.min(due, REVIEW_CAP) : 0
            return (
              <li key={d.id} style={{ '--i': i } as React.CSSProperties}
                className="rounded-3xl bg-card shadow-sm ring-1 ring-line transition-shadow hover:shadow-md">
                <button type="button" onClick={() => onOpen(d.id)} disabled={!can(d.id)}
                  className="flex w-full cursor-pointer items-center gap-4 p-4 text-start disabled:cursor-not-allowed disabled:opacity-50 md:p-5">
                  <IconTile kind={d.icon} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="fun text-lg md:text-xl">{d.title}</span>
                      {pick === d.node && <span className="rounded-full bg-act-soft px-2 py-0.5 text-[11px] font-bold text-act">اليوم</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted">{d.line}</span>
                  </span>
                  {badge > 0 && <span className="num grid min-w-7 place-items-center rounded-full bg-cta px-2 py-0.5 text-sm font-bold text-on-cta"><span aria-hidden>{badge}</span><span className="sr-only">، {badge} مستحقة للمراجعة</span></span>}
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-muted rtl:-scale-x-100"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                {d.extra && (
                  <div className="border-t border-line px-4 py-2.5 md:px-5">
                    <button type="button" onClick={() => onOpen(d.extra!.id)} disabled={!can(d.extra.id)}
                      className="cursor-pointer text-sm font-semibold text-act hover:underline disabled:cursor-not-allowed disabled:opacity-50">
                      {d.extra.label}
                      {d.extra.id === 'fixes' && fixesDue > 0 && <span className="num ms-1.5 rounded-full bg-act-soft px-1.5 py-px text-xs"><span aria-hidden>{fixesDue}</span><span className="sr-only">، {fixesDue} من أخطائك تستنى</span></span>}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      </div>
    </Page>
  )
}
