// The daily session (R3.1, STRUCTURE-5, ADR-012): ONE runner, four stations — فكّر ← اسمع وجرّب ← احكي ← خذ معاك.
//   • The plan is fixed when the session starts (learner.loadToday): the week decides its shape (theme, Retell day,
//     comeback 1→3→4, consolidation), your evidence fills it. The input source needs no AI call.
//   • Every station starts at its doorway (StationIntro: the node's Scene, WHY, one button, «غيّر»).
//   • Every station writes its done-mark the moment it ends (markDone), so leaving after station 3 counts the day.
//     All marks use the session's START time: a session that crosses midnight stays one session on one day.
//   • Station 4 is the finish: the take-away, the week x/4, the `finish` scene + confetti.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Scene } from '../art'
import type { Station } from '../domain/session/thread'
import { db } from '../lib/db'
import { retellCompare } from '../domain/session/week'
import {
  dayCounts, lastRetell, loadToday, logRetell, logSession, noteWorkedSuccess, nextStep, setWeekTheme, today as todayOf, weekTheme, type InputPick, type TalkMode, type Today,
} from '../lib/learner'
import { doneToday, markDone, type State } from '../lib/store'
import { buildThread, type SessionThread } from '../lib/thread'
import Recall from '../review/Recall'
import { TaskScreen } from '../ui/TaskScreen'
import { InputStep } from './steps/InputStep'
import { KeepStep } from './steps/KeepStep'
import { DrillScreen } from './steps/SoundsStep'
import { StationIntro } from './steps/StationIntro'
import { TalkStep, type TalkStats } from './steps/TalkStep'
import { ThemeStep } from './steps/ThemeStep'

const LiveTalk = lazy(() => import('../live/LiveTalk'))
const Retell = lazy(() => import('../speak/Retell'))

const TALK_AR: Record<TalkMode, string> = { open: 'مكالمة مع إيفا', free: 'دور كلام لوحدك', retell: 'جولة سريعة ×3' }
const INPUT_AR: Record<InputPick['kind'], string> = { mirror: 'كلامك أمس', story: 'قصة بمستواك', personal: 'قصتك الخاصة' }
/** Station 1 asks 3–5 items; the 2-minute day asks one. */
const RECALL_CAP = 5

export default function SessionRunner({ state, onSave, hasKey, short = false, initial, onExit, onCalibrate }: {
  state: State
  onSave: (s: State) => void
  hasKey: boolean
  /** «دقيقتين بس». */
  short?: boolean
  /** What «غيّر» picked on Home (input source index, talk mode). */
  initial?: { inputAt?: number; talk?: TalkMode }
  onExit: () => void
  /** The level test, offered at the end when it's worth it. */
  onCalibrate: () => void
}) {
  const startedAt = useRef(Date.now()).current
  const latest = useRef(state)
  useEffect(() => { latest.current = state })
  const [day, setDay] = useState<Today | null>(null)
  const [thread, setThread] = useState<SessionThread | null>(null)
  const [needTheme, setNeedTheme] = useState(false)
  const [done, setDone] = useState<Station[]>(() => doneToday(state, startedAt))
  const [phase, setPhase] = useState<'intro' | 'run'>('intro')
  const [inputAt, setInputAt] = useState(initial?.inputAt ?? 0)
  const [talk, setTalk] = useState<TalkMode | null>(initial?.talk && (hasKey || initial.talk !== 'open') ? initial.talk : null)
  const [stats, setStats] = useState<TalkStats | null>(null)
  const stationAt = useRef(startedAt)

  useEffect(() => {
    let live = true
    loadToday(state, { hasKey, short, now: startedAt }).then(t => {
      if (!live) return
      setDay(t)
      // «نعاودو؟» after a finished day: a fresh round of the stations, not straight to the finish (marks are idempotent).
      if (!nextStep(t.plan, doneToday(state, startedAt))) setDone([])
      const theme = weekTheme(startedAt)
      if (t.plan.askTheme && theme === undefined) { setNeedTheme(true); return }
      void buildThread({ interests: state.interests, theme: theme ?? null }).then(th => { if (live) setThread(th) }, () => {})
    }, () => { if (live) onExit() })
    return () => { live = false }
    // The plan is fixed for the whole session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pickTheme(theme: string | null) {
    setWeekTheme(theme, startedAt)
    setNeedTheme(false)
    void buildThread({ interests: state.interests, theme }).then(setThread, () => {})
  }

  function complete(id: Station, s?: TalkStats | null) {
    if (s !== undefined) setStats(s)
    const next = done.includes(id) ? done : [...done, id]
    setDone(next)
    // Kept in the ref at once: station 4 marks itself in a child effect that runs before the parent's sync effect,
    // and must not save over the station-3 mark with a stale state.
    const saved = markDone(latest.current, id, startedAt)
    latest.current = saved
    onSave(saved)
    if (dayCounts(next)) logSession(startedAt)
    setPhase('intro') // the next station starts at its doorway
  }

  if (!day) return <Loading />
  if (needTheme) return <ThemeStep interests={state.interests} onPick={pickTheme} onExit={onExit} />

  const plan = day.plan
  const step = nextStep(plan, done) ?? plan.steps[plan.steps.length - 1]
  const targets = (thread?.targets ?? []).map(t => t.text)
  const calm = plan.kind === 'comeback'
  const input = day.inputs[inputAt % Math.max(1, day.inputs.length)] ?? plan.input
  const talkModes: TalkMode[] = hasKey ? ['open', 'free', 'retell'] : ['free', 'retell']
  const talkMode = talk ?? plan.talk
  const go = () => { stationAt.current = Date.now(); setPhase('run') }

  // ---------- Station 4: straight to the finish ----------
  if (step.id === 'keep') {
    return (
      <KeepStepOnce onMount={() => { if (!done.includes('keep')) complete('keep') }}>
        <KeepStep since={startedAt} goal={thread?.success.ar ?? ''} targets={targets} days={todayOf(startedAt).days || 1}
          talk={stats} calibrate={plan.calibrate} onHome={onExit} onCalibrate={onCalibrate} />
      </KeepStepOnce>
    )
  }

  // ---------- The doorway of each station ----------
  if (phase === 'intro') {
    const change = step.id === 'input' && day.inputs.length > 1
      ? { label: INPUT_AR[day.inputs[(inputAt + 1) % day.inputs.length].kind], onClick: () => setInputAt(i => (i + 1) % day.inputs.length) }
      : step.id === 'talk' && !plan.short && plan.kind !== 'consolidate'
        ? (() => { const n = talkModes[(Math.max(0, talkModes.indexOf(talkMode)) + 1) % talkModes.length]; return { label: TALK_AR[n], onClick: () => setTalk(n) } })()
        : null
    const shown = step.id === 'talk' ? { ...step, why: talkMode === plan.talk ? step.why : TALK_AR[talkMode] } : step
    return <StationIntro step={shown} onGo={go} onExit={onExit} change={change} calm={calm} />
  }

  // ---------- The station itself ----------
  switch (step.id) {
    case 'recall':
    case 'calibrate':
      return <Recall cap={plan.short ? 1 : RECALL_CAP} onExit={onExit} onDone={() => complete('recall')} />
    case 'input':
      return input
        ? <InputStep pick={input} targets={targets} band={thread?.band ?? day.profile.band} onDone={() => complete('input')} onExit={onExit} />
        : <Skip onSkip={() => complete('input')} />
    case 'drill':
      return plan.drill ? <DrillScreen session pair={plan.drill} onExit={onExit} onDone={() => complete('drill')} /> : <Skip onSkip={() => complete('drill')} />
    case 'talk':
      if (talkMode === 'open') {
        return (
          <Suspense fallback={<Loading />}>
            <LiveTalk state={state} onExit={() => {
              // The call writes its own row: a call that happened finishes the station; leaving before it back to the door.
              void db.calls.where('at').aboveOrEqual(stationAt.current).count().then(n => {
                if (n > 0) complete('talk', null)
                else { setTalk('free'); setPhase('intro') }
              }, () => setPhase('intro'))
            }} />
          </Suspense>
        )
      }
      if (talkMode === 'retell') {
        // The one Retell ×3 (R3.8): saves its own 'retell' row (fluency evidence, My Map's speed line).
        return (
          <Suspense fallback={<Loading />}>
            <Retell topic={thread?.theme ?? undefined} interests={state.interests} onExit={onExit} nextLabel="التالي: خذ معاك"
              onDone={r => {
                const s = { wpm: r.wpm, mlr: r.mlr }
                const compare = retellCompare(s, lastRetell())
                logRetell({ at: Date.now(), ...s })
                noteWorkedSuccess('retell')
                complete('talk', { ...s, compare })
              }} />
          </Suspense>
        )
      }
      return <TalkStep mode="free" theme={thread?.theme ?? null} band={thread?.band ?? day.profile.band}
        targets={targets} short={plan.short} onExit={onExit} onDone={s => complete('talk', s)} />
  }
}

function Loading() {
  return (
    <TaskScreen label="الجلسة">
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <Scene name="today" size={320} style={{ width: 'min(100%, 20rem, 45dvh)' }} />
        <p className="text-muted" role="status">نجهّزو جلستك…</p>
      </div>
    </TaskScreen>
  )
}

/** An empty station (no source today) is simply done: no screen, no decision. */
function Skip({ onSkip }: { onSkip: () => void }) {
  useEffect(() => { onSkip() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <Loading />
}

/** Marks station 4 done once, as the finish appears (the reward is the end of the session). */
function KeepStepOnce({ onMount, children }: { onMount: () => void; children: React.ReactNode }) {
  useEffect(() => { onMount() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{children}</>
}
