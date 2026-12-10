// Practice (R3.3, VISUAL-9, 06 §5.3): four doors — احكي، اسمع واقرأ، راجع، الأصوات. One tap opens one surface.
// Phone 2×2, laptop four in a row. «راجع» carries a min(due, 12) badge. Today's pick (the session's next station)
// wears a ring and a «اختيار اليوم» tag. Write is not a door (C-1). Each door is a pastel card with its hero scene;
// two doors hold a quiet second way in (Retell ×3, videos & podcasts) so every surface is ≤2 taps away.
import { useLiveQuery } from 'dexie-react-hooks'
import { Scene, type SceneName } from '../art'
import { loadToday, nextStep, nodeOf, type Node } from '../lib/learner'
import { REVIEW_CAP } from '../review/rules'
import { reviewDueCount } from '../review/sources'
import { Page } from '../shell/Shell'
import { doneToday, type State } from '../lib/store'

export type PracticeId = 'talk' | 'retell' | 'listen' | 'immerse' | 'recall' | 'sounds'
type Door = { id: PracticeId; title: string; line: string; scene: SceneName; bg: string; node: Node | 'drill'; extra?: { id: PracticeId; label: string } }

const DOORS: Door[] = [
  { id: 'talk', title: 'احكي', line: 'مع إيفا على اللي تبيه', scene: 'talk', bg: 'bg-p-sky', node: 'talk', extra: { id: 'retell', label: 'جولة سريعة ×3' } },
  { id: 'listen', title: 'اسمع واقرأ', line: 'قصص بمستواك، سطر بسطر', scene: 'listenRead', bg: 'bg-p-lilac', node: 'input', extra: { id: 'immerse', label: 'فيديو وبودكاست' } },
  { id: 'recall', title: 'راجع', line: 'ترجع الكلمات قبل ما تنساها', scene: 'review', bg: 'bg-p-mint', node: 'recall' },
  { id: 'sounds', title: 'الأصوات', line: 'اسمع الفرق وقوله واضح', scene: 'sounds', bg: 'bg-p-peach', node: 'drill' },
]

export default function Practice({ state, hasKey, onOpen, can }: {
  state: State
  hasKey: boolean
  onOpen: (id: PracticeId) => void
  can: (id: PracticeId) => boolean
}) {
  const due = useLiveQuery(() => reviewDueCount(), []) ?? 0
  const day = useLiveQuery(() => loadToday(state, { hasKey }), [hasKey, (state.mirror ?? []).join('|')])
  const cur = day ? nextStep(day.plan, doneToday(state)) : null
  const pick: Door['node'] | null = cur ? (cur.id === 'drill' ? 'drill' : nodeOf(cur.id)) : null

  return (
    <Page title="تمارين">
      <ul className="stagger grid h-full grid-cols-2 grid-rows-2 gap-3 md:grid-cols-4 md:grid-rows-1 md:gap-5">
        {DOORS.map((d, i) => {
          const today = pick === d.node
          const badge = d.id === 'recall' ? Math.min(due, REVIEW_CAP) : 0
          return (
            <li key={d.id} style={{ '--i': i } as React.CSSProperties}
              className={`fun-card relative flex min-h-0 flex-col p-0! ${d.bg} ${today ? 'ring-4 ring-act ring-offset-2 ring-offset-paper' : ''}`}>
              <button type="button" onClick={() => onOpen(d.id)} disabled={!can(d.id)} aria-describedby={today ? `today-${d.id}` : undefined}
                className="flex min-h-0 flex-1 cursor-pointer flex-col p-3 text-start disabled:cursor-not-allowed disabled:opacity-50 md:p-5">
                <span className="flex items-start justify-between gap-2">
                  <span className="fun block text-xl md:text-2xl">{d.title}</span>
                  {badge > 0 && <span className="num grid min-w-7 place-items-center rounded-full bg-cta px-2 py-0.5 text-sm font-bold text-on-cta"><span aria-hidden>{badge}</span><span className="sr-only">، {badge} مستحقة للمراجعة</span></span>}
                </span>
                <span className="mt-0.5 line-clamp-2 text-sm text-ink/70">{d.line}</span>
                {today && <span id={`today-${d.id}`} className="mt-1 self-start rounded-full bg-sheet px-2.5 py-0.5 text-xs font-bold text-act">اختيار اليوم</span>}
                <span className="mt-auto flex min-h-0 justify-center pt-1">
                  <Scene name={d.scene} size={260} style={{ width: '100%', maxWidth: '16rem', maxHeight: '100%' }} />
                </span>
              </button>
              {d.extra && (
                <button type="button" onClick={() => onOpen(d.extra!.id)} disabled={!can(d.extra.id)}
                  className="press mx-3 mb-3 min-h-10 shrink-0 cursor-pointer truncate rounded-full bg-sheet/80 px-3 text-sm font-semibold text-act disabled:cursor-not-allowed disabled:opacity-50 md:mx-5 md:mb-5">
                  {d.extra.label}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </Page>
  )
}
