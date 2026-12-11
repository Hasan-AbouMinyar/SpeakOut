// «احكيها 3 مرات» — Retell ×3 (4/3/2; 05 §5.4, 06 §4 cluster 2, 08 «Retell ×3»), the one speaking run left after the old
// run was taken apart (R3.8). A preset of the one speak engine (SpeakTask): the same story or opinion three times,
// 60/45/30 s below B2 and 90/60/45 s from B2, 20 s of quiet planning before round 1 only, NO correction between rounds.
// Not a Live session: Ava stays silent, so it costs no Live minutes.
//   pick a topic (or get one from the caller) → round 1 (plan, 3-2-1, speak) → round 2 → round 3 → Ava listens →
//   ResultFrame with the fluency pair (words/minute + run length) against the last retells, per-round bars in details.
// Saved as ONE db.calls row of kind 'retell' (turns = the rounds) so it feeds fluency; due phrases are offered as
// «لو تبي جرّبها» and, used unasked, graded on their cards. Every take feeds db.sounds through SpeakTask.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Scene } from '../art'
import MimoBall from '../companion/MimoBall'
import { showWorkedExample, taskStyle } from '../domain/session/week'
import { db, markPhrasesUsed, pickTargets, type CallLog } from '../lib/db'
import { noteWorkedSuccess, workedSuccesses } from '../lib/learner'
import { phraseUsed, toWords } from '../lib/text'
import { speak } from '../lib/voice'
import { LessonBar } from '../session/LessonBar'
import { PromptCard } from '../session/PromptCard'
import { ResultFrame } from '../ui/ResultFrame'
import { StructureRange, WordRange } from '../learner/WordRange'
import { SentenceCheckFor } from '../learner/SentenceCheck'
import { TaskAction, TaskScreen } from '../ui/TaskScreen'
import { useLevel } from '../ui'
import SpeakTask from './SpeakTask'
import type { SpeakTake } from './SpeakTask.types'
import WorkedExample, { WORKED } from './WorkedExample'
import {
  PLAN_SECONDS, ROUNDS, asPrompt, minSecondsOf, pastFluency, retellSummary, retellTimes, retellTurns, roundStat, topicsFor,
  type RetellReview, type RoundStat,
} from './retellCore'

export type RetellResult = {
  topic: string
  rounds: RoundStat[]
  wpm: number
  mlr: number
  /** Today's phrases the learner used unasked. */
  used: string[]
}

type Phase = 'pick' | 'round' | 'listening' | 'failed' | 'result'

const DAY = 86_400_000
const ROUND_AR = [
  'احكيها بكلامك. فكّر شوية أول.',
  'نفس الحكاية مرة ثانية، في وقت أقل.',
  'آخر مرة: نفس الحكاية، أسرع.',
] as const

export default function Retell({ topic: given, interests = '', onExit, onDone, nextLabel = 'كمّل' }: {
  /** A topic from the caller (the week's theme, «عن هذا» source): skips the picker. */
  topic?: string
  /** The learner's interests (English ones become the first suggestion). */
  interests?: string
  onExit: () => void
  /** After the result; defaults to onExit. */
  onDone?: (r: RetellResult) => void
  /** The result's main button. */
  nextLabel?: string
}) {
  const level = useLevel()
  // The round times are fixed once the level is read: a band arriving mid-round must not stretch a running timer.
  const fixed = useRef<readonly [number, number, number] | null>(null)
  if (!fixed.current && level !== undefined) fixed.current = retellTimes(level.band)
  const times = fixed.current ?? retellTimes(null)
  const [topic, setTopic] = useState(asPrompt(given ?? ''))
  const [phase, setPhase] = useState<Phase>(given?.trim() ? 'round' : 'pick')
  const [round, setRound] = useState(0)
  const [collapsing, setCollapsing] = useState(false)
  const [recording, setRecording] = useState(false)
  const [targets, setTargets] = useState<string[]>([])
  const targetsNow = useRef<string[]>([]) // the take's callbacks may come from an earlier render
  targetsNow.current = targets
  const [result, setResult] = useState<(RetellResult & { recentWpm: number[]; recentMlr: number[]; said: string }) | null>(null)
  const takes = useRef<SpeakTake[]>([])
  const saved = useRef(false)
  const gone = useRef(false)
  const [runId, setRunId] = useState(0)
  // Ava's model turn on round 1 until 3 successful retells (R4.9, shared counter with TalkStep's retell); read once
  // per screen so it cannot vanish mid-task.
  const [worked] = useState(() => showWorkedExample(workedSuccesses(), 'retell'))

  useEffect(() => { gone.current = false; return () => { gone.current = true } }, [])

  // Today's due phrases (the one bank, ADR-005), once the level is known: offered, never demanded.
  const asked = useRef(false)
  useEffect(() => {
    if (level === undefined || asked.current) return
    asked.current = true
    pickTargets(level.band, null).then(rows => { if (!gone.current) setTargets(rows.map(r => r.text).slice(0, 3)) }).catch(() => {})
  }, [level])

  // A round ended: no feedback, just the ring collapsing into the next, shorter one.
  function endRound(take: SpeakTake | null) {
    setRecording(false)
    if (!take) return
    takes.current[round] = take
    if (round + 1 < ROUNDS) {
      setCollapsing(true)
      setTimeout(() => { if (gone.current) return; setCollapsing(false); setRound(r => r + 1) }, 900)
    } else void listen()
  }

  async function listen() {
    setPhase('listening')
    const heard = await Promise.all(takes.current.map(t => t.answer().then(a => a, () => null)))
    if (gone.current) return
    if (heard.every(a => !a || !a.text.trim())) { setPhase('failed'); return } // every engine busy: your speech is kept, try again
    const rounds = takes.current.map((t, i) => roundStat({ text: heard[i]?.text ?? '', words: heard[i]?.words ?? [], segments: t.segments, seconds: t.seconds }))
    const sum = retellSummary(rounds)
    const all = heard.map(a => a?.text ?? '').join(' \n ')
    const offered = targetsNow.current
    const used = offered.filter(p => phraseUsed(p, all))
    const before = await db.calls.where('kind').equals('retell').toArray().catch(() => [] as CallLog[])
    const past = pastFluency(before)
    if (!saved.current) {
      saved.current = true
      const at = Date.now()
      const review: RetellReview = { kind: 'retell', topic, rounds, wpm: sum.wpm, mlr: sum.mlr }
      const turns = retellTurns(takes.current.map((t, i) => ({ text: heard[i]?.text ?? '', seconds: t.seconds })))
      const row: CallLog = { kind: 'retell', scenario: 'retell', at, seconds: Math.round(rounds.reduce((s, r) => s + r.seconds, 0)), pressure: 0, turns, feedback: [], targets: offered, targetsUsed: used, review }
      await db.calls.add(row).catch(() => {})
      if (used.length) await markPhrasesUsed(used).catch(() => {})
      if (rounds.some(r => r.wpm > 0)) noteWorkedSuccess('retell')
    }
    if (gone.current) return
    // The words profile reads your fullest round: the same story 3 times would look repetitive by design.
    const said = heard.map(a => a?.text ?? '').reduce((a, b) => (toWords(b).length > toWords(a).length ? b : a), '')
    setResult({ topic, rounds, wpm: sum.wpm, mlr: sum.mlr, used, recentWpm: past.wpm, recentMlr: past.mlr, said })
    setPhase('result')
  }

  // Every engine busy and the learner leaves: the speaking time still counts toward the week's fluency minutes
  // (strands.ts reads kind 'retell'), with no turns, so nothing reaches the level.
  function leaveFailed() {
    if (!saved.current && takes.current.length) {
      saved.current = true
      const rounds = takes.current.map(t => roundStat({ text: '', words: [], segments: [], seconds: t.seconds }))
      const review: RetellReview = { kind: 'retell', topic, rounds, wpm: 0, mlr: 0 }
      const row: CallLog = { kind: 'retell', scenario: 'retell', at: Date.now(), seconds: Math.round(rounds.reduce((s, r) => s + r.seconds, 0)), pressure: 0, turns: [], feedback: [], targets: targetsNow.current, targetsUsed: [], review }
      void db.calls.add(row).catch(() => {})
    }
    onExit()
  }

  function again() {
    takes.current = []
    saved.current = false
    setResult(null); setRound(0); setCollapsing(false); setRecording(false)
    setRunId(n => n + 1)
    setPhase(given?.trim() ? 'round' : 'pick')
    if (!given?.trim()) setTopic('')
  }

  const guard = recording || (phase === 'round' && round > 0) || phase === 'listening'
  const bar = <LessonBar stops={ROUNDS} at={phase === 'pick' ? 0 : round} count={phase === 'pick' ? undefined : [round + 1, ROUNDS]}
    onExit={phase === 'failed' ? leaveFailed : onExit} guard={guard} guardNote="الجولات اللي قلتها ما تتحفظش." label="الجولات الثلاث" />

  if (phase === 'pick') {
    return <Pick bar={bar} times={times} interests={interests} topic={topic} setTopic={setTopic} onStart={() => { if (topic.trim()) { setTopic(asPrompt(topic)); setPhase('round') } }} />
  }

  if (phase === 'listening' || phase === 'failed') {
    return (
      <TaskScreen bar={bar} label="إيفا تسمع"
        footer={phase === 'failed' ? (
          <TaskAction>
            <button type="button" onClick={leaveFailed} className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-muted ring-[1.5px] ring-line">اطلع</button>
            <button type="button" autoFocus onClick={() => void listen()} className="press btn-glow min-h-12 flex-1 cursor-pointer rounded-full bg-cta px-6 font-bold text-on-cta md:max-w-sm">جرّب مرة ثانية</button>
          </TaskAction>
        ) : undefined}>
        <div className="enter flex min-h-full flex-col items-center justify-center gap-5 py-4 text-center">
          <Scene name={phase === 'failed' ? 'error' : 'listenTry'} size={280} className="short:hidden" />
          {phase === 'listening'
            ? <p role="status" className="text-xl font-semibold text-muted">إيفا تسمع الجولات الثلاث…</p>
            : <p role="alert" className="max-w-sm text-lg font-semibold">الذكاء الاصطناعي مشغول توا. كلامك محفوظ هنا، جرّب بعد شوية.</p>}
        </div>
      </TaskScreen>
    )
  }

  if (phase === 'result' && result) {
    const sum = retellSummary(result.rounds)
    const didStrategy = sum.gain && sum.gain > 0 ? `زدت ${sum.gain} كلمة/دقيقة من الأولى للأخيرة` : 'قلتها 3 مرات بلا تصحيح'
    return (
      <ResultFrame title="خلصت الثلاث!" goal="نفس الحكاية، 3 مرات، كل مرة أسرع"
        did={result.used[0] ? { chunk: result.used[0] } : { strategy: didStrategy }}
        stats={{ fluency: { wpm: result.wpm, mlr: result.mlr, recentWpm: result.recentWpm, recentMlr: result.recentMlr } }}
        canSay={result.used}
        details={<div className="space-y-4"><RoundChart rounds={result.rounds} /><SentenceCheckFor lines={[result.said]} /><WordRange lines={[result.said]} /><StructureRange lines={[result.said]} /></div>}
        next={{ label: nextLabel, onClick: () => (onDone ? onDone(result) : onExit()) }}
        onOther={again} mood="proud" />
    )
  }

  const secs = times[round]
  if (level === undefined) return <TaskScreen bar={bar} label="احكيها 3 مرات"><div /></TaskScreen> // a blink: the level decides the times
  return (
    <TaskScreen bar={bar} mic={recording} label="احكيها 3 مرات">
      <div className="flex min-h-full flex-col gap-4 py-2">
        <PromptCard instruction={ROUND_AR[round]} en={topic} onListen={() => void speak(topic)} mood={recording ? 'listening' : 'idle'} band={level?.band} />
        <RoundTrack times={times} round={round} collapsing={collapsing} />
        {targets.length > 0 && <TryChips targets={targets} />}
        <div className="flex flex-1 flex-col items-center justify-center pb-2">
          {collapsing
            ? <p role="status" className="pop text-lg font-semibold text-muted">تمام. نفس الحكاية… في وقت أقل.</p>
            : <SpeakTask key={`${runId}-${round}`} prompt={{}} seconds={secs} minSeconds={minSecondsOf(secs)}
                planSeconds={round === 0 ? PLAN_SECONDS : undefined} countdown input="voice" hints={targets}
                onStart={() => setRecording(true)} onDone={t => endRound(t)}>
                {worked && round === 0 && !recording && <WorkedExample text={WORKED[taskStyle(level?.band)]} />}
              </SpeakTask>}
        </div>
      </div>
    </TaskScreen>
  )
}

// ---------- pick: what will you tell three times? ----------

function Pick({ bar, times, interests, topic, setTopic, onStart }: {
  bar: React.ReactNode; times: readonly number[]; interests: string; topic: string; setTopic: (t: string) => void; onStart: () => void
}) {
  const ideas = useMemo(() => topicsFor(Math.floor(Date.now() / DAY), interests), [interests])
  const [own, setOwn] = useState('')
  return (
    <TaskScreen bar={bar} label="احكيها 3 مرات"
      footer={
        <TaskAction>
          <button type="button" onClick={onStart} disabled={!topic.trim()}
            className="press btn-glow min-h-12 flex-1 cursor-pointer rounded-full bg-cta px-6 text-base font-bold text-on-cta disabled:cursor-not-allowed disabled:opacity-50 md:max-w-sm">
            يلا نبدو
          </button>
        </TaskAction>
      }>
      <div className="enter flex min-h-full flex-col gap-4 py-2">
        <div className="relative mx-auto w-full max-w-sm short:hidden"><Scene name="speak" size="100%" /></div>
        <div className="flex items-center gap-3">
          <MimoBall face="happy" size={48} className="shrink-0 md:hidden" />
          <div className="min-w-0">
            <h1 className="fun text-2xl">احكيها 3 مرات</h1>
            <p className="text-sm text-muted">
              نفس الحكاية ثلاث مرات: <span className="num" dir="ltr">{times.join(' → ')}</span> ثانية. ما فيش تصحيح بين الجولات، الهدف إنك تنطلق.
            </p>
          </div>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">عن شنو تحكي؟</legend>
          {ideas.map(t => (
            <label key={t} className={`press flex min-h-12 cursor-pointer items-center gap-3 rounded-[1rem] bg-sheet px-4 py-2 ring-[1.5px] ${topic === t ? 'ring-act' : 'ring-line'}`}>
              <input type="radio" name="retell-topic" className="accent-[var(--color-act)]" checked={topic === t} onChange={() => { setOwn(''); setTopic(t) }} />
              <span className="en min-w-0 flex-1 font-semibold" dir="ltr" lang="en">{t}</span>
            </label>
          ))}
          <input dir="ltr" lang="en" value={own} placeholder="Or your own topic…" aria-label="موضوعك أنت بالإنجليزي"
            onChange={e => { setOwn(e.target.value); setTopic(e.target.value) }}
            className="en min-h-12 rounded-[1rem] border-2 border-line bg-sheet px-4 text-lg focus:border-act focus:outline-none" />
        </fieldset>
      </div>
    </TaskScreen>
  )
}

// ---------- the three rings: each round shorter; order never mirrored (08 §6) ----------

function RoundTrack({ times, round, collapsing }: { times: readonly number[]; round: number; collapsing: boolean }) {
  const max = Math.max(...times)
  const xs = [50, 150, 250]
  return (
    <svg viewBox="0 0 300 92" className="mx-auto block w-full max-w-xs shrink-0" style={{ direction: 'ltr' }} role="img"
      aria-label={`الجولة ${round + 1} من ${times.length}: ${times[round]} ثانية`}>
      {xs.slice(1).map((x, i) => (
        <line key={x} x1={xs[i] + 30} x2={x - 30} y1={42} y2={42} strokeWidth={3} strokeLinecap="round" strokeDasharray="2 7"
          className={i < round ? 'stroke-timer' : 'stroke-line'} />
      ))}
      {times.slice(0, 3).map((s, i) => {
        const r = 16 + (s / max) * 22
        const done = i < round || (collapsing && i === round)
        const now = i === round && !collapsing
        return (
          <g key={i} style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: collapsing && i === round ? 'scale(.82)' : 'none', transition: 'transform 320ms cubic-bezier(.2,.8,.2,1)' }}
            className="motion-reduce:transition-none">
            <circle cx={xs[i]} cy={42} r={r} strokeWidth={now ? 5 : 3}
              className={done ? 'fill-timer stroke-timer' : now ? 'fill-sheet stroke-timer' : 'fill-sheet stroke-line'}
              strokeDasharray={!done && !now ? '5 5' : undefined} />
            {done
              ? <path d={`M${xs[i] - 8},42 l6,6 l11,-12`} fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" className="stroke-sheet" />
              : <text x={xs[i]} y={47} textAnchor="middle" className={`num ${now ? 'fill-ink' : 'fill-muted'}`} style={{ font: '700 15px var(--font-sans, system-ui)' }}>{s}</text>}
            <text x={xs[i]} y={88} textAnchor="middle" className="fill-muted" style={{ font: '600 11px var(--font-sans, system-ui)' }}>ث</text>
          </g>
        )
      })}
    </svg>
  )
}

/** «لو تبي جرّبها»: today's due phrases, offered quietly. Never checked during the rounds. */
function TryChips({ targets }: { targets: readonly string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-muted">لو تبي جرّبها:</span>
      {targets.map(t => (
        <span key={t} dir="ltr" lang="en" className="en chip-in rounded-full bg-p-mint px-3 py-1 text-sm font-semibold text-ink">{t}</span>
      ))}
    </div>
  )
}

/** Details: words/minute per round as three bars, rounds left to right. */
function RoundChart({ rounds }: { rounds: readonly RoundStat[] }) {
  const max = Math.max(1, ...rounds.map(r => r.wpm))
  return (
    <div className="desk p-3">
      <p className="mb-2 text-sm font-semibold text-muted">سرعتك في كل جولة (كلمة/دقيقة)</p>
      <div className="flex h-28 items-end justify-around gap-3" dir="ltr">
        {rounds.map((r, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="num text-sm font-bold">{r.wpm || '–'}</span>
            <span className="chip-in w-full max-w-12 rounded-t-[.6rem] bg-timer" style={{ height: `${Math.max(4, (r.wpm / max) * 72)}%`, opacity: 0.55 + (i / 4) }} />
            <span className="text-xs text-muted"><span className="num">{r.seconds}</span> ث · <span className="num">{r.mlr}</span> طول</span>
          </div>
        ))}
      </div>
    </div>
  )
}
