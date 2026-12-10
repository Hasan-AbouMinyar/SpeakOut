// Station 4 «خذ معاك» and the finish (05 §B, 08 §2.7 + §5): what you can say now (≤2 chunks), the week x/4 (growth,
// never a loss), your speed when it was measured, ONE tap «كيف حسّيتها؟» (stored, never drawn), then home.
// The corrections of the call already happened in the call's own review (R3.5); this is the take-away and the reward:
// the `finish` scene + a confetti burst. Reduced motion: the burst is hidden and the still scene carries the moment.
import { useEffect, useState } from 'react'
import { Confetti, Scene } from '../../art'
import { db } from '../../lib/db'
import { noteFeel, type Feel } from '../../lib/learner'
import { canSayChips, resultStats } from '../../ui/result'
import { TaskAction, TaskScreen } from '../../ui/TaskScreen'
import { SessionBar } from './StationIntro'
import type { TalkStats } from './TalkStep'

const FEELS: { id: Feel; ar: string; face: string }[] = [
  { id: 'easy', ar: 'سهلة', face: 'M8 14c1.2 1.6 2.4 2.4 4 2.4s2.8-.8 4-2.4' },
  { id: 'ok', ar: 'عادي', face: 'M8.5 15h7' },
  { id: 'hard', ar: 'صعيبة', face: 'M8 16.4c1.2-1.6 2.4-2.4 4-2.4s2.8.8 4 2.4' },
]

/** Chunks you touched since the session started: used first (they count most), then new ones. */
async function touchedSince(t: number, fallback: readonly string[]) {
  const rows = await db.phrases.toArray()
  const used = rows.filter(r => (r.usedAt ?? 0) >= t).map(r => r.text)
  const fresh = rows.filter(r => r.createdAt >= t).map(r => r.text)
  return canSayChips([...used, ...fresh, ...fallback])
}

export function KeepStep({ since, goal, targets, days, talk, calibrate, onHome, onCalibrate }: {
  /** When the session started (the chunks touched after it are today's). */
  since: number
  goal: string
  targets: readonly string[]
  /** Session days this week, today included. */
  days: number
  talk: TalkStats | null
  calibrate: boolean
  onHome: () => void
  onCalibrate: () => void
}) {
  const [chips, setChips] = useState<string[]>([])
  const [feel, setFeel] = useState<Feel | null>(null)
  useEffect(() => {
    let live = true
    touchedSince(since, targets).then(c => { if (live) setChips(c) }, () => { if (live) setChips(canSayChips(targets)) })
    return () => { live = false }
    // The targets come as a fresh array each render: their text is the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [since, targets.join('|')])

  const stats = resultStats({ days, fluency: talk ? { wpm: talk.wpm, mlr: talk.mlr } : undefined })
  const pick = (f: Feel) => { if (feel) return; setFeel(f); noteFeel(f) }

  return (
    <TaskScreen bar={<SessionBar step="keep" onExit={onHome} />} label="خلصت اليوم"
      footer={
        <TaskAction>
          {calibrate && (
            <button type="button" onClick={onCalibrate}
              className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft">اختبر مستواي</button>
          )}
          <button type="button" autoFocus onClick={onHome}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer rounded-full bg-cta px-6 text-lg font-bold text-on-cta md:max-w-sm">الرئيسية</button>
        </TaskAction>
      }>
      <section className="relative flex min-h-full flex-col items-center justify-center gap-3 py-2 text-center short:gap-2">
        <Confetti />
        <Scene name="finish" size={360} style={{ width: 'min(100%, 22rem, 42dvh)' }} />
        <h1 className="fun text-3xl short:text-2xl">خلصت اليوم!</h1>
        {goal && <p className="max-w-sm text-muted">{goal}</p>}

        {stats.length > 0 && (
          <ul aria-label="أرقام اليوم" className="flex w-full max-w-md gap-2">
            {stats.map(s => (
              <li key={s.kind} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[1.25rem] bg-sheet px-2 py-2 shadow-[var(--desk-shadow)]">
                {s.kind === 'days'
                  ? <span className="flex gap-1" dir="ltr" aria-hidden>{Array.from({ length: s.of }, (_, k) => <i key={k} className={`size-2.5 rounded-full ${k < s.value ? 'bg-act' : 'bg-line'}`} />)}</span>
                  : null}
                <span className="num text-lg font-bold">
                  {s.kind === 'days' ? `${s.value}/${s.of}` : s.value}
                  {'trend' in s && (s.trend === 'up' || talk?.compare?.[s.kind as 'wpm' | 'mlr'] === 'up') && <span className="ms-1 text-sm text-hit" role="img" aria-label="أحسن من قبل">↑</span>}
                </span>
                <span className="text-xs font-semibold text-muted">{s.label}{'unit' in s && s.kind !== 'clarity' ? ` · ${s.unit}` : ''}</span>
              </li>
            ))}
          </ul>
        )}

        {chips.length > 0 && (
          <div className="w-full max-w-md">
            <p className="mb-1.5 text-sm font-semibold text-muted">تقدر تقول توا…</p>
            <ul className="flex flex-wrap justify-center gap-2">
              {chips.map(c => <li key={c} title={c} className="en chip-in max-w-full truncate rounded-full bg-p-mint px-3.5 py-1.5 font-semibold text-ink" dir="ltr" lang="en">{c}</li>)}
            </ul>
          </div>
        )}

        <div className="w-full max-w-md">
          <p className="mb-1.5 text-sm font-semibold text-muted">كيف حسّيتها؟</p>
          <div role="group" aria-label="كيف حسّيتها؟" className="flex justify-center gap-2">
            {FEELS.map(f => (
              <button key={f.id} type="button" onClick={() => pick(f.id)} aria-pressed={feel === f.id} disabled={!!feel && feel !== f.id}
                className={`press flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-[1.5px] disabled:opacity-40 ${feel === f.id ? 'bg-act-soft text-act ring-act' : 'bg-sheet ring-line'}`}>
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                  <circle cx="12" cy="12" r="9.5" /><circle cx="9" cy="10" r=".9" fill="currentColor" /><circle cx="15" cy="10" r=".9" fill="currentColor" /><path d={f.face} />
                </svg>
                {f.ar}
              </button>
            ))}
          </div>
          {feel && <p className="mt-1 text-xs text-muted" role="status">تسجّلت، شكراً.</p>}
        </div>
      </section>
    </TaskScreen>
  )
}
