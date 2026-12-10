// The top of every task (08 §2.2): an X at the start (right in RTL), one segment per stop (4 stops = the day's session),
// a counter in Western digits. The first segment is full from the moment you enter (a 400ms fill: goal gradient);
// the current stop fills from inside. No icons in the segments.
// X leaves at once (the stop is saved by the caller's onExit) — except while recording, during a live call or with an
// unsaved attempt (`guard`): then a small sheet asks first, «كمّل» is the main button and «اطلع» is red text.
import { useEffect, useId, useRef } from 'react'
import MimoBall from '../companion/MimoBall'
import { barPercent, segmentFills } from './frame'

export function LessonBar({ stops = 4, at, sub = 0, count, onExit, guard = false, guardNote = 'المحاولة هذي مازالت ما تحفظتش.', endowed = true, label = 'تقدّمك في الجلسة' }: {
  /** Number of segments (4 for the session; the number of items in a quiz). */
  stops?: number
  /** The current stop, 0-based. */
  at: number
  /** Progress inside the current stop, 0–1. */
  sub?: number
  /** The counter at the end, e.g. [3, 12] → 3/12. */
  count?: readonly [number, number]
  onExit: () => void
  /** Recording, a live call, or an attempt not yet saved: ask before leaving. */
  guard?: boolean
  /** One line on the leave sheet (e.g. the call: «المكالمة توقف وتمشي للمراجعة.»). */
  guardNote?: string
  endowed?: boolean
  label?: string
}) {
  const fills = segmentFills(stops, at, sub, endowed)
  const ask = useRef<HTMLDialogElement>(null)
  const q = useId()
  const exit = () => (guard ? ask.current?.showModal() : onExit())
  // The guard lifted while the sheet was open (the recording ended): nothing left to protect, close it.
  useEffect(() => { if (!guard) ask.current?.close() }, [guard])

  return (
    <header className="flex h-16 shrink-0 items-center gap-3">
      <button type="button" onClick={exit} aria-label="اطلع"
        className="press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
      </button>
      <div className="flex min-w-0 flex-1 gap-1.5" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={barPercent(fills)}>
        {fills.map((f, i) => (
          <span key={i} className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
            <i className={`seg block h-full rounded-full ${endowed && i === 0 ? 'seg-in' : ''}`} style={{ width: `${f * 100}%` }} />
          </span>
        ))}
      </div>
      {count && (
        <span className="shrink-0 text-sm font-semibold tabular-nums text-muted [font-family:var(--font-en)]" dir="ltr">
          {count[0]}/{count[1]}
        </span>
      )}

      <dialog ref={ask} aria-labelledby={q}
        className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-[1.75rem] bg-sheet p-6 text-ink shadow-[var(--float-shadow)] backdrop:bg-ink/40">
        <div className="flex flex-col items-center gap-3 text-center">
          <MimoBall face="concerned" size={72} />
          <p id={q} className="fun text-xl">تبي تطلع توا؟</p>
          <p className="text-sm text-muted">{guardNote}</p>
          {/* autofocus: Esc or Enter keeps you in the task */}
          <button type="button" autoFocus onClick={() => ask.current?.close()}
            className="press btn-glow mt-2 min-h-12 w-full cursor-pointer rounded-full bg-cta px-6 font-semibold text-on-cta">كمّل</button>
          <button type="button" onClick={() => { ask.current?.close(); onExit() }}
            className="press min-h-11 w-full cursor-pointer rounded-full font-semibold text-miss hover:bg-miss/5">اطلع</button>
        </div>
      </dialog>
    </header>
  )
}
