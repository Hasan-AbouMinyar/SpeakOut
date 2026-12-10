// «خريطتي» (06 §5.3 + STRUCTURE-11, 08 §4 + VISUAL-14, roadmap R4.5): Progress and My Map merged into ONE tab
// with no page scroll. Hero: the four-strand ring of this week beside the fluency pair (words a minute, sentence
// length), each with a sparkline of your Retell days. Then five panes: sessions (this week's days, a ball pile with one
// ball per session in its strand's colour, the week trail), skills, «أقدر نقول» (your phrases as balls, no points),
// mistakes, sounds. Ball piles are one SVG each, happy/neutral faces only. The level test starts here.
// Growth, never guilt (05): no streaks, no locks, no stage names, no points; an empty day is just a pale dot.
// Every picture has a visually hidden table with its numbers.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import MimoBall from '../companion/MimoBall'
import { Scene, type SceneName } from '../art'
import { liveStats } from '../domain/delivery/live'
import type { Turn } from '../domain/delivery/metrics'
import { mistakeMap, type MistakeGroup } from '../domain/learner/mistakes'
import { mastery, overall } from '../domain/learner/mastery'
import { BLOCK_GAP_MS, stampsFrom, STRAND_AR, strandMinutes, STRANDS, TYPICAL_SECONDS, type Strand, type StrandStamp } from '../domain/session/strands'
import { dayStart, weekOf, type WeekRange } from '../domain/session/week'
import { db } from '../lib/db'
import { profile } from '../lib/learner'
import { explainIssue } from '../lib/phonemes'
import { safeGet } from '../lib/prefs'
import { parseState, STATE_KEY, type RunLog } from '../lib/store'
import { Page } from '../shell/Shell'
import { Btn, openWord, ScreenHeader } from '../ui'
import { BALL_TONES, BallPile, type Ball, type BallTone } from '../ui/BallPile'
import { fmtMin, StrandRing } from '../ui/StrandRing'
import { skillRows } from './journey'
import { KIND_AR, SKILL_AR } from './labels'
import { FunSkillBars } from './SkillBars'

const DAY = 86_400_000
const WEEKS = 6
/** Sparkline length: the last few Retell days. */
const SPARK_N = 8

// ---------- Pure helpers (tested in MyMap.test.ts) ----------

export type Point = { at: number; v: number }
export type FluencyPair = { wpm: Point[]; mlr: Point[] }
type CallLite = { at: number; turns: Turn[]; voicedMs?: number }

/**
 * The fluency pair, one point per day you spoke at length (Retell days: a Retell / speaking round, or a call).
 * Sentence length (mean length of run) comes from Retell rounds; words a minute from the time your voice was on.
 * Oldest first, the last `n` days only.
 */
export function fluencyPair(runs: readonly Pick<RunLog, 'date' | 'mlr'>[], calls: readonly CallLite[], n = SPARK_N): FluencyPair {
  const mlrDays = new Map<number, number[]>()
  for (const r of runs) if (r.mlr > 0) mlrDays.set(dayStart(r.date), [...(mlrDays.get(dayStart(r.date)) ?? []), r.mlr])
  const mlr = [...mlrDays].sort((a, b) => a[0] - b[0]).map(([at, xs]) => ({ at, v: Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 }))

  const callDays = new Map<number, { turns: Turn[]; ms: number }>()
  for (const c of calls) {
    if (!c.voicedMs) continue
    const k = dayStart(c.at)
    const d = callDays.get(k) ?? { turns: [], ms: 0 }
    d.turns.push(...c.turns)
    d.ms += c.voicedMs
    callDays.set(k, d)
  }
  const wpm = [...callDays].sort((a, b) => a[0] - b[0])
    .map(([at, d]) => ({ at, v: liveStats(d.turns, d.ms).wpm }))
    .filter((p): p is Point => p.v !== null)
  return { wpm: wpm.slice(-n), mlr: mlr.slice(-n) }
}

/** Growth shown only when it is real (05): last vs first point, ≥ `min` up. A drop shows nothing. */
export function growth(pts: readonly Point[], min: number): number | null {
  if (pts.length < 2) return null
  const d = pts[pts.length - 1].v - pts[0].v
  return d >= min ? Math.round(d * 10) / 10 : null
}

export type WeekNode = { start: number; minutes: number; phrases: number; current: boolean; ago: number }

/** The last `weeks` weeks (Saturday weeks, week.ts), oldest first, the current one last. */
export function weekTrail(stamps: readonly StrandStamp[], phraseTimes: readonly number[], now: number, weeks = WEEKS): WeekNode[] {
  const out: WeekNode[] = []
  let w: WeekRange = weekOf(now)
  for (let ago = 0; ago < weeks; ago++) {
    const m = strandMinutes(stamps, w)
    out.unshift({
      start: w.start,
      minutes: Math.round(STRANDS.reduce((s, k) => s + m[k], 0)),
      phrases: phraseTimes.filter(t => t >= w.start && t < w.end).length,
      current: ago === 0,
      ago,
    })
    w = weekOf(w.start - DAY / 2) // step back by calendar, so a DST week of 167/169 h never drifts
  }
  return out
}

/** Each strand's colour in the session pile (08 §1: the strand colours, خريطتي only). */
const STRAND_TONE: Record<Strand, BallTone> = { input: 'lilac', output: 'pink', language: 'mint', fluency: 'peach' }
/** A session at least this long gets the happy face; shorter ones the neutral one. Never a sad face (08). */
const HAPPY_MIN = 5

export type SessionBall = Ball & { strand: Strand; at: number; minutes: number }

/**
 * One ball per practice session since `since` (08 §4: a MimoBall per session, coloured by its strand). A session is a
 * run of same-strand stamps with gaps ≤ BLOCK_GAP_MS, the same blocks strandMinutes counts. Oldest first.
 */
export function sessionBalls(stamps: readonly StrandStamp[], since: number): SessionBall[] {
  const out: SessionBall[] = []
  for (const strand of STRANDS) {
    const spans = stamps.filter(s => s.strand === strand && s.at >= since)
      .map(s => [s.at, s.at + 1000 * (s.seconds ?? TYPICAL_SECONDS[strand])] as const)
      .sort((a, b) => a[0] - b[0])
    let from = NaN, to = NaN
    const close = () => {
      if (!(to > from)) return
      const minutes = Math.round((to - from) / 6000) / 10
      out.push({ id: `${strand}-${from}`, strand, at: from, minutes, tone: STRAND_TONE[strand], face: minutes >= HAPPY_MIN ? 'happy' : 'neutral' })
    }
    for (const [a, b] of spans) {
      if (a - to <= BLOCK_GAP_MS) { to = Math.max(to, b); continue }
      close()
      from = a
      to = b
    }
    close()
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Which of this week's seven days (Saturday first) had any practice. */
export function practiceDays(stamps: readonly StrandStamp[], week: WeekRange): boolean[] {
  const days = new Set(stamps.filter(s => s.at >= week.start && s.at < week.end).map(s => dayStart(s.at)))
  const out: boolean[] = []
  const d = new Date(week.start)
  for (let i = 0; i < 7; i++) { out.push(days.has(d.getTime())); d.setDate(d.getDate() + 1) }
  return out
}

// ---------- Small pictures ----------

function Trend({ t }: { t: MistakeGroup['trend'] }) {
  const look = { better: ['text-hit', 'تتحسن', 'M4 8l6 6 4-4 6 6'], worse: ['text-muted', 'تحتاج شوية', 'M4 16l6-6 4 4 6-6'], same: ['text-muted', 'نفسها', 'M4 12h16'], new: ['text-muted', 'جديدة', 'M12 5v14M5 12h14'] }[t]
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${look[0]}`}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={look[2]} /></svg>
      {look[1]}
    </span>
  )
}

const dayLabel = (t: number) => new Date(t).toLocaleDateString('ar-LY', { day: 'numeric', month: 'short' })

/** One number of the fluency pair: 48px/800, a sparkline of Retell days, a growth chip only when you grew. */
function FluencyStat({ label, unit, pts, min, color, empty }: { label: string; unit: string; pts: Point[]; min: number; color: string; empty: string }) {
  const last = pts.at(-1)
  const up = growth(pts, min)
  const W = 88, H = 26
  const lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v))
  const xy = pts.map((p, i) => [pts.length === 1 ? W / 2 : 3 + (i * (W - 6)) / (pts.length - 1), hi === lo ? H / 2 : H - 3 - ((p.v - lo) * (H - 6)) / (hi - lo)] as const)
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        {label}
        {up !== null && <span className="num rounded-full bg-p-mint px-1.5 py-px text-[11px] font-bold text-hit" dir="ltr"><span aria-hidden>↑ {up}</span><span className="sr-only">{`زادت ${up}`}</span></span>}
      </div>
      <div className="flex items-end gap-2">
        <span className="num text-[2.25rem] font-extrabold leading-none short:text-[1.75rem] md:text-[3rem]" dir="ltr">{last ? Math.round(last.v * 10) / 10 : '—'}</span>
        <span className="pb-1 text-[11px] text-muted">{unit}</span>
      </div>
      {pts.length > 0 ? (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="mt-1 block overflow-visible" aria-hidden focusable="false">
          {pts.length > 1 && <polyline points={xy.map(p => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}
          {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 3.4 : 1.8} fill={color} />)}
        </svg>
      ) : <p className="mt-1 text-[11px] leading-tight text-muted">{empty}</p>}
      <table className="sr-only">
        <caption>{label} في أيام إعادة الحكي</caption>
        <thead><tr><th scope="col">اليوم</th><th scope="col">{unit}</th></tr></thead>
        <tbody>{pts.map(p => <tr key={p.at}><th scope="row">{dayLabel(p.at)}</th><td>{p.v}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

const weekName = (w: WeekNode) => (w.current ? 'هالأسبوع' : w.ago === 1 ? 'اللي فات' : `قبل ${w.ago}`)

/** Your weeks so far, oldest → now (reading direction). Bigger, fuller dot = more minutes. Nothing ahead, nothing locked. */
function WeekTrail({ weeks }: { weeks: WeekNode[] }) {
  const most = Math.max(1, ...weeks.map(w => w.minutes))
  return (
    <>
      <ol className="relative flex min-w-0 items-end justify-between gap-1 pt-10" aria-hidden>
        <span className="pointer-events-none absolute inset-x-4 bottom-[3.65rem] border-t-2 border-dashed border-line" />
        {weeks.map(w => {
          const d = w.minutes === 0 ? 14 : Math.round(26 + 18 * (w.minutes / most))
          return (
            <li key={w.start} className="relative flex w-0 flex-1 flex-col items-center">
              {w.current && <span className="mimo-float absolute -top-10"><MimoBall face="happy" size={34} label="" ground={false} /></span>}
              <span className="grid h-11 place-items-center">
                <span className={`grid place-items-center rounded-full font-bold ${w.minutes === 0 ? 'bg-line' : w.current ? 'bg-act text-on-act ring-4 ring-act-soft' : 'bg-p-blue text-act'}`}
                  style={{ width: d, height: d }}>
                  {w.minutes > 0 && d >= 30 && <span className="num text-[11px]">{w.minutes}</span>}
                </span>
              </span>
              <span className="mt-1 h-4 text-[11px] font-semibold text-hit">{w.phrases > 0 ? <span className="num">+{w.phrases}</span> : ''}</span>
              <span className={`truncate text-[11px] ${w.current ? 'font-bold text-ink' : 'text-muted'}`}>{weekName(w)}</span>
            </li>
          )
        })}
      </ol>
      <table className="sr-only">
        <caption>أسابيعك</caption>
        <thead><tr><th scope="col">الأسبوع</th><th scope="col">دقائق</th><th scope="col">عبارات جديدة</th></tr></thead>
        <tbody>{weeks.map(w => <tr key={w.start}><th scope="row">{weekName(w)}</th><td>{w.minutes}</td><td>{w.phrases}</td></tr>)}</tbody>
      </table>
    </>
  )
}

const WEEKDAYS = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة']

/** This week, Saturday → Friday: a filled dot for each day you practised. Empty days are pale, never crossed out. */
function WeekDays({ days, today }: { days: boolean[]; today: number }) {
  return (
    <ul className="grid grid-cols-7 gap-1" aria-label="أيامك هالأسبوع">
      {days.map((on, i) => (
        <li key={i} className="flex flex-col items-center gap-1">
          <span className={`grid size-8 place-items-center rounded-full ${on ? 'bg-hit text-on-act' : 'bg-card'} ${i === today ? 'ring-2 ring-act ring-offset-2 ring-offset-sheet' : ''}`} aria-hidden>
            {on && <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
          </span>
          <span className={`text-[11px] ${i === today ? 'font-bold text-ink' : 'text-muted'}`}>{WEEKDAYS[i]}</span>
          <span className="sr-only">{on ? 'تدرّبت' : '—'}</span>
        </li>
      ))}
    </ul>
  )
}

const dayName = (t: number) => new Date(t).toLocaleDateString('ar-LY', { weekday: 'long', day: 'numeric', month: 'short' })

/** Your sessions of the last weeks as one ball pile, each ball in its strand's colour; this week's drop in. */
function SessionPile({ balls, dropFrom }: { balls: SessionBall[]; dropFrom: number }) {
  return (
    <div className="flex min-h-24 flex-1 flex-col">
      <BallPile balls={balls.map(({ id, tone, face }) => ({ id, tone, face }))} dropFrom={dropFrom} label="جلساتك" className="min-h-20 flex-1" />
      <ul className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted" aria-hidden>
        {STRANDS.map(s => <li key={s} className="flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: BALL_TONES[STRAND_TONE[s]][0] }} />{STRAND_AR[s]}</li>)}
      </ul>
      <table className="sr-only">
        <caption>جلساتك</caption>
        <thead><tr><th scope="col">اليوم</th><th scope="col">الخيط</th><th scope="col">دقائق</th></tr></thead>
        <tbody>{balls.map(b => <tr key={b.id}><th scope="row">{dayName(b.at)}</th><td>{STRAND_AR[b.strand]}</td><td>{fmtMin(b.minutes)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

const Empty = ({ scene, children }: { scene: SceneName; children: React.ReactNode }) => (
  <div className="grid flex-1 place-items-center content-center gap-2 p-4 text-center text-muted">
    <Scene name={scene} size="min(220px, 60%)" className="short:hidden" />
    <p className="max-w-xs">{children}</p>
  </div>
)

// ---------- The screen ----------

type Pane = 'sessions' | 'skills' | 'phrases' | 'mistakes' | 'sounds'
const PANES: [Pane, string][] = [['sessions', 'جلساتي'], ['skills', 'مهاراتي'], ['phrases', 'أقدر نقول'], ['mistakes', 'أخطائي'], ['sounds', 'أصواتي']]

type Props = {
  /** Start the level test (a SpeakTask preset): its entry lives here. */
  onDiagnose: () => void
  /** Standalone screen only: back. */
  onExit?: () => void
  /** Inside the خريطتي tab (Progress): the shell's Page header, no back button, no own h-dvh. */
  embedded?: boolean
  /** Retell / speaking rounds (state.history). Read from storage when not given. */
  runs?: readonly RunLog[]
}

export default function MyMap({ onExit, onDiagnose, embedded = false, runs: runsProp }: Props) {
  const [pane, setPane] = useState<Pane>('sessions')
  const now = useMemo(() => Date.now(), [])
  const week = useMemo(() => weekOf(now), [now])
  const since = useMemo(() => { let w = week; for (let i = 1; i < WEEKS; i++) w = weekOf(w.start - DAY / 2); return w.start }, [week])
  const p = useLiveQuery(profile, [])
  const calls = useLiveQuery(() => db.calls.where('at').above(now - 120 * DAY).toArray(), [now])
  const attempts = useLiveQuery(() => db.attempts.where('at').above(since).toArray(), [since])
  const reviews = useLiveQuery(() => db.reviews.where('at').above(since).toArray(), [since])
  const phrases = useLiveQuery(() => db.phrases.toArray(), [])
  const diag = useLiveQuery(() => db.diagnostics.orderBy('at').toArray(), [])

  const data = useMemo(() => {
    if (!p || !calls || !attempts || !reviews || !phrases || !diag) return null
    const allRuns = runsProp ?? parseState(safeGet(STATE_KEY))?.history ?? []
    const stamps = stampsFrom({
      attempts, reviews,
      calls: calls.map(c => ({ at: c.at, seconds: c.seconds, kind: c.kind as string })),
      runs: allRuns.filter(r => r.date >= since).map(r => ({ at: r.date })),
    })
    const minutes = strandMinutes(stamps, week)
    const usable = phrases.filter(x => x.status !== 'passive').sort((a, b) => (a.usedAt ?? a.createdAt) - (b.usedAt ?? b.createdAt))
    const trail = weekTrail(stamps, usable.map(x => x.usedAt ?? x.createdAt), now, WEEKS)
    // Growth: the same model as of four weeks ago, from the evidence you had then. Compare like with like: today from
    // the same kind of evidence (calls + diagnostic only), so a chip means you grew, not that the app has more data.
    const then = now - 28 * DAY
    const oldDiag = [...diag].reverse().find(d => d.at <= then)
    const lite = (t: number, d: typeof oldDiag) => mastery({
      now: t,
      calls: calls.filter(c => c.at <= t).map(c => ({ at: c.at, turns: c.turns, feedback: c.feedback, targetsUsed: c.targetsUsed, voicedMs: c.voicedMs })),
      reads: [], diagnostic: d ? { at: d.at, skills: d.skills } : null, phrasesActive: 0,
    })
    const balls: Ball[] = usable.map(x => ({ id: x.id ?? x.text, label: x.text, face: x.status === 'owned' ? 'happy' : 'neutral' }))
    const sessions = sessionBalls(stamps, since)
    const fresh = usable.filter(x => (x.usedAt ?? x.createdAt) >= week.start).length // only this week's balls drop in
    return {
      minutes, trail, days: practiceDays(stamps, week),
      sessions, sessionsBefore: sessions.filter(x => x.at < week.start).length,
      fluency: fluencyPair(allRuns, calls.map(c => ({ at: c.at, turns: c.turns, voicedMs: c.voicedMs }))),
      rows: skillRows(p.mastery, p.readScore, lite(then, oldDiag), lite(now, diag[diag.length - 1])),
      balls, dropFrom: Math.max(0, balls.length - Math.max(fresh, 6)),
      passive: phrases.length - usable.length, owned: usable.filter(x => x.status === 'owned').length,
      map: mistakeMap(calls),
    }
  }, [p, calls, attempts, reviews, phrases, diag, now, since, week, runsProp])

  const level = p ? overall(p.mastery) : null
  const badge = level ? <span className="rounded-full bg-sheet px-3.5 py-1.5 text-sm font-semibold shadow-[var(--desk-shadow)]" title="مستواك">مستواك <span className="num text-act" dir="ltr">{level}</span></span> : undefined

  const body = !p || !data ? null : (() => {
    const stale = !p.diagnosedAt || now - p.diagnosedAt > 60 * DAY
    const ago = p.diagnosedAt ? (() => { const d = Math.floor((now - p.diagnosedAt!) / DAY); return d < 1 ? 'اليوم' : d === 1 ? 'أمس' : `من ${d} يوم` })() : ''
    const today = Math.min(6, Math.max(0, Math.round((dayStart(now) - week.start) / DAY)))
    const daysOn = data.days.filter(Boolean).length
    // WAI-ARIA tabs: arrows move (RTL: ← is "next"), Home/End jump; focus follows the selection.
    const onTabKey = (e: React.KeyboardEvent, i: number) => {
      const n = PANES.length
      const j = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: n - 1 }[e.key]
      if (j === undefined) return
      e.preventDefault()
      const k = (j + n) % n
      setPane(PANES[k][0])
      document.getElementById(`map-tab-${PANES[k][0]}`)?.focus()
    }
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <section className="desk flex shrink-0 items-center gap-3 p-3 md:gap-6 md:p-5" aria-label="أسبوعك">
          <StrandRing minutes={data.minutes} size={96} nudge className="short:hidden md:hidden" />
          <StrandRing minutes={data.minutes} size={72} className="hidden short:max-md:flex" />
          <StrandRing minutes={data.minutes} size={140} legend nudge className="hidden md:flex" />
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 md:ms-auto md:max-w-sm">
            <FluencyStat label="سرعتك" unit="كلمة/دقيقة" pts={data.fluency.wpm} min={3} color="var(--color-ambush)" empty="أول مكالمة مع إيفا ترسم هنا" />
            <FluencyStat label="طول جملتك" unit="كلمة" pts={data.fluency.mlr} min={0.3} color="var(--color-act)" empty="أول إعادة حكي ترسم هنا" />
          </div>
        </section>

        <div role="tablist" aria-label="خريطتي" className="mt-3 grid shrink-0 grid-cols-5 gap-1 rounded-[1.25rem] bg-sheet p-1 shadow-[var(--desk-shadow)]">
          {PANES.map(([id, label], i) => (
            <button key={id} id={`map-tab-${id}`} role="tab" aria-selected={pane === id} aria-controls="map-pane" tabIndex={pane === id ? 0 : -1}
              onClick={() => setPane(id)} onKeyDown={e => onTabKey(e, i)}
              className={`min-h-10 cursor-pointer truncate rounded-[.875rem] px-0.5 py-2 text-xs font-semibold transition-colors md:text-sm ${pane === id ? 'bg-act text-on-act' : 'text-muted hover:text-ink'}`}>{label}</button>
          ))}
        </div>

        <section id="map-pane" role="tabpanel" tabIndex={0} aria-labelledby={`map-tab-${pane}`} key={pane} className="enter no-bar mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto">
          {pane === 'sessions' && (
            <div className="desk flex min-h-full flex-1 flex-col justify-center gap-4 p-4 md:p-6">
              <div>
                <p className="mb-2 text-sm">{daysOn === 0 ? 'أسبوع جديد، يبدا من السبت.' : <><b className="num">{daysOn}</b> {daysOn === 1 ? 'يوم' : daysOn === 2 ? 'يومين' : 'أيام'} تدرّبت هالأسبوع</>}</p>
                <WeekDays days={data.days} today={today} />
              </div>
              {data.sessions.length > 0 && <SessionPile balls={data.sessions} dropFrom={data.sessionsBefore} />}
              <WeekTrail weeks={data.trail} />
            </div>
          )}

          {pane === 'skills' && (
            <div className="flex min-h-full flex-col">
              <FunSkillBars rows={data.rows} />
              {p.weakest && <p className="mt-3 rounded-[1.25rem] bg-sheet px-4 py-2.5 text-sm shadow-[var(--desk-shadow)]">الخطوة الجاية: <b>{SKILL_AR[p.weakest].name}</b></p>}
              <div className="mt-auto pt-3">
                <Btn kind={stale ? 'primary' : 'ghost'} onClick={onDiagnose} className="w-full">{p.diagnosedAt ? 'اختبر مستواي من جديد' : 'اختبر مستواي (5 دقائق)'}</Btn>
                {ago && <p className="mt-1.5 text-center text-xs text-muted">آخر اختبار {ago}</p>}
              </div>
            </div>
          )}

          {pane === 'phrases' && (
            <div className="desk flex min-h-full flex-1 flex-col p-4 md:p-5">
              {data.balls.length === 0
                ? <Empty scene="talk">كل عبارة تقولها بروحك في مكالمة تنزل هنا كورة.</Empty>
                : <>
                  <div className="flex items-baseline justify-between gap-3">
                    <p><b className="num text-3xl font-extrabold">{data.balls.length}</b> <span className="text-sm text-muted">عبارة تقدر تقولها</span></p>
                    {data.owned > 0 && <span className="text-sm text-hit"><b className="num">{data.owned}</b> صارت متاعك</span>}
                  </div>
                  <BallPile balls={data.balls} dropFrom={data.dropFrom} className="mt-2 min-h-28 flex-1" />
                </>}
              {data.passive > 0 && <p className="mt-2 text-center text-xs text-muted">و<b className="num text-ink">{data.passive}</b> تفهمها، تنزل كورة لما تقولها.</p>}
            </div>
          )}

          {pane === 'mistakes' && (
            <div className="desk flex min-h-full flex-1 flex-col p-4 md:p-5">
              {data.map.length === 0 ? <Empty scene="review">أول مكالمة مع إيفا تبني لك اللوحة هذي.</Empty> : (
                <ul className="divide-y divide-line">
                  {data.map.map(g => (
                    <li key={g.kind} className="py-3 first:pt-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold">{KIND_AR[g.kind]}</span>
                        <Trend t={g.trend} />
                        <span className="ms-auto text-sm text-muted"><b className="num text-ink">{g.total}</b> مرة</span>
                      </div>
                      {g.examples[0] && <p className="en mt-1 text-sm" dir="ltr" lang="en"><span className="text-muted">{g.examples[0].said}</span> → <b className="font-semibold text-hit">{g.examples[0].better}</b></p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {pane === 'sounds' && (
            <div className="desk flex min-h-full flex-1 flex-col p-4 md:p-5">
              {p.soundIssues.length === 0 ? <Empty scene="sounds">اقرا قصة بصوتك، وإيفا تعلّمك الأصوات اللي تحتاجها.</Empty> : (
                <ul className="space-y-4">
                  {p.soundIssues.map(s => {
                    const [expected, heard] = s.key.split('>')
                    return (
                      <li key={s.key} className="text-sm">
                        <div className="flex items-center gap-2"><span className="en text-base font-semibold" dir="ltr" lang="en">/{expected || '∅'}/ → /{heard || '∅'}/</span><span className="num ms-auto text-muted">{s.count}×</span></div>
                        <div className="text-muted">{explainIssue({ expected, heard })}</div>
                        <div className="mt-1.5 flex flex-wrap gap-1" dir="ltr" lang="en">{s.words.slice(0, 4).map(w => <button key={w} onClick={() => openWord(w, '')} className="en min-h-8 cursor-pointer rounded-lg bg-card px-2 py-0.5 hover:bg-line">{w}</button>)}</div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    )
  })()

  if (embedded) return <Page title="خريطتي" right={badge}>{body}</Page>
  return (
    <div className="enter mx-auto flex h-dvh max-w-4xl flex-col overflow-hidden px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(.75rem,env(safe-area-inset-top))] md:px-8 md:py-8">
      <ScreenHeader title="خريطتي" onBack={onExit ?? (() => history.back())}
        right={level ? <span className="rounded-full bg-sheet px-3 py-1.5 text-sm font-semibold text-act shadow-[var(--desk-shadow)]" title="مستواك"><span className="num" dir="ltr">{level}</span></span> : undefined} />
      {body}
    </div>
  )
}
