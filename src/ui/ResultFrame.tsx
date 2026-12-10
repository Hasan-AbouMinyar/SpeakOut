// The end of a stop or a session (08 §2.7, the kit's "Lesson Complete", ADR-010). Fits 360×640 with no scroll.
//   Mimo (140px, 96px on short screens), mood from mood.ts — never sad;
//   three lines: the GOAL → WHAT YOU DID (one LTR chunk, or a strategy name) → the NEXT STEP, which IS the main button;
//   a stats row (1–3), only what this session measured (ui/result.ts): days this week x/4, fluency vs the median of the
//   last 4 sessions (↑ or ≈, never red), clarity (sounds only);
//   «تقدر تقول توا…» (≤2 chips), a ghost «أخرى», the details behind a disclosure;
//   a reward sheet with a popping sticker only when the level went up.
// Visual only: no aria-live here (the one announcement is feedback()'s, C-6); focus lands on the next step.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import MimoBall from '../companion/MimoBall'
import type { Mood } from '../domain/companion/mood'
import type { Band } from '../domain/learner/cefr'
import { Illo } from '../Illo'
import { canSayChips, resultStats, type ResultStat, type StatIn } from './result'
import { TaskAction, TaskScreen } from './TaskScreen'

export type ResultDid = { chunk: string; strategy?: never } | { strategy: string; chunk?: never }

function StatTile({ s }: { s: ResultStat }) {
  const base = 'flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[1.25rem] bg-sheet px-2 py-2.5 text-center shadow-[var(--desk-shadow)]'
  if (s.kind === 'days') {
    return (
      <li className={base}>
        <span className="flex items-center gap-1.5">
          <Illo kind="moon" size={24} className="short:hidden" />
          <span className="flex gap-1" dir="ltr" aria-hidden>
            {Array.from({ length: s.of }, (_, i) => <i key={i} className={`size-2.5 rounded-full ${i < s.value ? 'bg-act' : 'bg-line'}`} />)}
          </span>
        </span>
        <span className="num text-lg font-bold">{s.value}/{s.of}</span>
        <span className="text-xs font-semibold text-muted">{s.label}</span>
      </li>
    )
  }
  const trend = 'trend' in s ? s.trend : null
  return (
    <li className={base}>
      <span className="flex items-baseline gap-1">
        <span className="num text-lg font-bold">{s.value}{s.kind === 'clarity' ? '%' : ''}</span>
        {trend && (
          <span className={`text-sm font-bold ${trend === 'up' ? 'text-hit' : 'text-muted'}`}
            aria-label={trend === 'up' ? 'أحسن من آخر مرات' : 'قريب من آخر مرات'} role="img">
            {trend === 'up' ? '↑' : '≈'}
          </span>
        )}
      </span>
      <span className="text-xs font-semibold text-muted">{s.label}{s.kind !== 'clarity' ? ` · ${s.unit}` : ''}</span>
    </li>
  )
}

function LevelUp({ band, onClose }: { band: Band; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const t = useId()
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} aria-labelledby={t} onClose={onClose}
      className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-[1.75rem] bg-sheet p-6 text-ink shadow-[var(--float-shadow)] backdrop:bg-ink/40">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="reward-pop sticker"><Illo kind="trophy" size={96} /></span>
        <p id={t} className="fun text-2xl">طلعت مستوى!</p>
        <p className="text-muted">توا مستواك <span className="num font-bold text-ink">{band}</span>. الكلام الجاي يمشي معاك.</p>
        <button type="button" autoFocus onClick={() => ref.current?.close()}
          className="press btn-glow mt-2 min-h-12 w-full cursor-pointer rounded-full bg-cta px-6 font-semibold text-on-cta">يلا</button>
      </div>
    </dialog>
  )
}

export function ResultFrame({ title = 'خلصت!', goal, did, next, stats, canSay, onOther, details, mood = 'proud', levelUp, onLevelSeen, bar }: {
  /** The heading over the three lines. */
  title?: string
  /** Line 1: what today was for (e.g. the thread's goal). */
  goal: string
  /** Line 2: one chunk you used (LTR) or the strategy you practised. */
  did?: ResultDid
  /** Line 3 = the main button: «التالي: …» or «الرئيسية». */
  next: { label: string; onClick: () => void }
  stats?: StatIn
  /** Pieces you can say now (only the first two are shown). */
  canSay?: readonly string[]
  /** The ghost «أخرى»: one more of the same. */
  onOther?: () => void
  /** Charts, per-item notes… behind «التفاصيل». */
  details?: ReactNode
  mood?: Mood
  /** Only when the level just went up: the new band (shows the reward sheet once). */
  levelUp?: Band | null
  onLevelSeen?: () => void
  /** The top row (a LessonBar), if the result sits inside a session. */
  bar?: ReactNode
}) {
  const head = useId()
  const rows = stats ? resultStats(stats) : []
  const chips = canSayChips(canSay)
  const didText = did ? (did.chunk ?? did.strategy ?? '').trim() : ''

  return (
    <TaskScreen bar={bar} label={title}
      footer={
        <TaskAction>
          {onOther && (
            <button type="button" onClick={onOther}
              className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft">
              أخرى
            </button>
          )}
          <button type="button" autoFocus onClick={next.onClick} title={next.label}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer truncate rounded-full bg-cta px-6 text-base font-bold text-on-cta md:max-w-sm">
            {next.label}
          </button>
        </TaskAction>
      }>
      <section aria-labelledby={head} className="enter flex min-h-full flex-col items-center justify-center gap-4 py-3 short:gap-2.5">
        <MimoBall face={mood} size={140} className="shrink-0 short:size-24!" />
        <h1 id={head} className="fun text-center text-2xl short:text-xl">{title}</h1>

        {(goal.trim() || didText) && <ol className="desk w-full max-w-md space-y-2 p-4 short:p-3">
          {goal.trim() && (
            <li className="flex items-baseline gap-2">
              <span className="shrink-0 text-sm font-semibold text-muted">الهدف</span>
              <span className="line-clamp-2 min-w-0 font-semibold">{goal}</span>
            </li>
          )}
          {did && didText && (
            <li className="flex items-center gap-2">
              <span className="shrink-0 text-sm font-semibold text-muted">اللي درته</span>
              {did.chunk?.trim()
                ? <span className="en min-w-0 truncate rounded-full bg-p-mint px-3 py-0.5 font-semibold text-ink" dir="ltr" lang="en" title={didText}>{didText}</span>
                : <span className="min-w-0 truncate font-semibold">{didText}</span>}
            </li>
          )}
        </ol>}

        {rows.length > 0 && (
          <ul aria-label="أرقام الجلسة" className="flex w-full max-w-md gap-2">
            {rows.map(s => <StatTile key={s.kind} s={s} />)}
          </ul>
        )}

        {chips.length > 0 && (
          <div className="w-full max-w-md">
            <p className="mb-1.5 text-sm font-semibold text-muted">تقدر تقول توا…</p>
            <ul className="flex flex-wrap gap-2">
              {chips.map(c => (
                <li key={c} title={c} className="en chip-in max-w-full truncate rounded-full bg-sheet px-3.5 py-1.5 font-semibold ring-[1.5px] ring-line" dir="ltr" lang="en">{c}</li>
              ))}
            </ul>
          </div>
        )}

        {details && (
          <details className="w-full max-w-md">
            <summary className="press min-h-11 cursor-pointer content-center rounded-full px-3 text-sm font-semibold text-act">التفاصيل</summary>
            <div className="pt-2">{details}</div>
          </details>
        )}
      </section>
      {levelUp && <LevelUp band={levelUp} onClose={() => onLevelSeen?.()} />}
    </TaskScreen>
  )
}
