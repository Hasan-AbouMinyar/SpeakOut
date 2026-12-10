// Today (R3.2, VISUAL-8, 06 §5.3): zero decisions to start. Noor greets you, ONE button starts today's session.
//   • the path strip: the 4 stations (فكّر ← اسمع وجرّب ← احكي ← خذ معاك), each an icon + words, the current one
//     with «غيّر» (swap the source or the mode: autonomy without a decision to start);
//   • «دقيقتين بس»: the 2-minute day (one Recall item + one free turn) for the days you have no time;
//   • «أيام هذا الأسبوع x/4»: dots that only fill — no streak, nothing to lose;
//   • after 3+ days away Noor is sleepy and the day is calm (stations 1 → 3 → 4); all done → «خلصت اليوم».
// Phone: Noor on the blue stage, the strip and the button on the white sheet under her. Laptop: the stage at the
// start, the four stations as pastel scene cards at the end.
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NODE_SCENE, Scene } from '../art'
import Companion from '../companion/Companion'
import { greeting } from '../domain/companion/mood'
import { WEEK_GOAL } from '../domain/session/week'
import { NextIcon } from '../icons'
import { Illo, type IlloKind } from '../Illo'
import { backupReminder, snoozeBackup } from '../lib/backupNudge'
import { db } from '../lib/db'
import { loadToday, nextStep, nodeOf, NODES, warmPersonalStory, type InputPick, type Node, type TalkMode } from '../lib/learner'
import { doneToday, type State } from '../lib/store'
import { anchorGreeting } from './firstRunProfile'
import { Page } from '../shell/Shell'
import { Bubble } from '../ui'
import { useBoxSize } from './useBoxSize'

/** What «غيّر» on Home picked; the session starts with it. */
export type SessionChoice = { inputAt?: number; talk?: TalkMode }

export const NODE_LOOK: Record<Node, { ar: string; illo: IlloKind; bg: string; scene: (typeof NODE_SCENE)[keyof typeof NODE_SCENE] }> = {
  recall: { ar: 'فكّر', illo: 'bulb', bg: 'bg-p-yellow', scene: NODE_SCENE.think },
  input: { ar: 'اسمع وجرّب', illo: 'ear', bg: 'bg-p-lilac', scene: NODE_SCENE.listen },
  talk: { ar: 'احكي', illo: 'chat', bg: 'bg-p-pink', scene: NODE_SCENE.speak },
  keep: { ar: 'خذ معاك', illo: 'bag', bg: 'bg-p-peach', scene: NODE_SCENE.takeaway },
}
const INPUT_AR: Record<InputPick['kind'], string> = { mirror: 'كلامك أمس', story: 'قصة', personal: 'قصتك' }
const TALK_AR: Record<TalkMode, string> = { open: 'مكالمة', free: 'لوحدك', retell: 'جولة ×3' }

export default function Home({ state, hasKey, notice, onStart }: {
  state: State; hasKey: boolean; notice?: React.ReactNode
  onStart: (short: boolean, choice: SessionChoice) => void
}) {
  const day = useLiveQuery(() => loadToday(state, { hasKey }), [hasKey, (state.mirror ?? []).join('|')])
  const lastCall = useLiveQuery(() => db.calls.orderBy('at').last(), [])
  const [stage, size] = useBoxSize<HTMLDivElement>()
  const [nudgeOff, setNudgeOff] = useState(false)
  const [err, setErr] = useState('')
  const [choice, setChoice] = useState<SessionChoice>({})

  // Tomorrow's personal story is written in the background now, so station 2 never waits for an AI (05 §B).
  const warmKey = day ? `${day.profile.weakWords.length}:${day.inputs.some(i => i.kind === 'personal')}` : ''
  useEffect(() => {
    if (!day || !hasKey) return
    void warmPersonalStory(day.profile, state.interests, state.model, day.inputs.some(i => i.kind === 'personal'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warmKey, hasKey])

  const now = new Date()
  const done = doneToday(state)
  const plan = day?.plan
  const cur = plan ? nextStep(plan, done) : null
  const finished = !!plan && !cur
  const away = day?.week.away ?? null
  const lastSeen = Math.max(state.history.at(-1)?.date ?? 0, lastCall?.at ?? 0)
  const daysAway = away ?? (lastSeen ? Math.floor((Date.now() - lastSeen) / 86_400_000) : null)
  const hello = greeting(now.getHours(), daysAway)
  const anchor = anchorGreeting()
  const days = Math.min(WEEK_GOAL, day?.week.days ?? 0)
  const firstProgress = Math.min(...[state.history[0]?.date ?? 0].filter(t => t > 0))
  const nudge = !notice && !nudgeOff && backupReminder(Number.isFinite(firstProgress) ? firstProgress : 0)
  const curNode = cur ? nodeOf(cur.id) : null
  const minutes = plan?.steps.filter(s => !done.includes(s.id)).reduce((m, s) => m + s.minutes, 0) ?? 0

  // «غيّر» on the current node: the next input source, or the next talk mode.
  const talkModes: TalkMode[] = hasKey ? ['open', 'free', 'retell'] : ['free', 'retell']
  const change = !plan || !cur ? null
    : curNode === 'input' && day!.inputs.length > 1
      ? { label: INPUT_AR[day!.inputs[((choice.inputAt ?? 0) + 1) % day!.inputs.length].kind], on: () => setChoice(c => ({ ...c, inputAt: ((c.inputAt ?? 0) + 1) % day!.inputs.length })) }
      : curNode === 'talk' && plan.kind !== 'consolidate'
        ? (() => { const t = choice.talk ?? plan.talk; const n = talkModes[(Math.max(0, talkModes.indexOf(t)) + 1) % talkModes.length]; return { label: TALK_AR[n], on: () => setChoice(c => ({ ...c, talk: n })) } })()
        : null
  const curLabel = curNode === 'input' && day?.inputs.length ? INPUT_AR[day.inputs[(choice.inputAt ?? 0) % day.inputs.length].kind]
    : curNode === 'talk' && plan ? TALK_AR[choice.talk ?? plan.talk] : null

  const noor = Math.max(80, Math.min(size.w * 0.6, size.h - 76, 240))
  const date = now.toLocaleDateString('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })
  const mood = finished ? 'proud' : hello.mood
  const line = finished ? 'خلصت اليوم! نشوفك بكرة.' : anchor && !(daysAway != null && daysAway >= 3) ? `${hello.line} ${anchor}.` : hello.line

  return (
    <Page title="اليوم" sub={date} right={<WeekDots days={days} />}>
      {notice && <div className="mb-3 shrink-0">{notice}</div>}
      {nudge && <BackupNudge onSave={() => { import('../lib/backup').then(b => b.exportBackup(state, false)).catch(() => setErr('ما قدرناش نصدّر النسخة، جرّب من الإعدادات.')); setNudgeOff(true) }}
        onLater={() => { snoozeBackup(); setNudgeOff(true) }} />}
      <div className="flex min-h-0 flex-1 flex-col gap-3 md:grid md:grid-cols-[1.1fr_1fr] md:grid-rows-[minmax(0,1fr)] md:gap-6">
        <section aria-label="جلسة اليوم" className="hero relative flex min-h-0 flex-1 flex-col overflow-hidden p-4 md:p-7 md:short:p-3">
          <Sparkles />
          <div className="relative flex items-center justify-between gap-3">
            <span className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold">
              {finished ? 'خلصت اليوم' : <>جلسة اليوم · <span className="num">{minutes || '…'}</span> د</>}
            </span>
            {plan?.kind === 'retell' && !finished && <span className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold">يوم الجولة السريعة</span>}
            {plan?.kind === 'comeback' && !finished && <span className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold">رجعة هادية</span>}
          </div>
          <div ref={stage} className="relative flex min-h-0 flex-1 flex-col items-center justify-center md:short:hidden">
            <Bubble className="shrink-0">{line}</Bubble>
            {size.h > 0 && <Companion mood={mood} size={noor} framing="bust" onBlue />}
          </div>
          {/* The white sheet: the path strip and the one button (white text can't sit on the stage's light bottom). */}
          <div className="relative rounded-[1.25rem] bg-sheet p-3 text-ink shadow-[0_10px_24px_rgb(14_18_48/.18)] md:hidden">
            <PathStrip done={done.map(nodeOf)} cur={curNode} nodes={plan ? [...new Set(plan.steps.map(s => nodeOf(s.id)))] : NODES} curLabel={curLabel} change={change} />
            <StartRow finished={finished} ready={!!plan} onStart={short => onStart(short, choice)} />
            {err && <p role="alert" className="mt-2 text-center text-sm font-medium text-miss">{err}</p>}
          </div>
        </section>

        {/* Laptop: the four stations as scene cards, then the button. */}
        <section aria-label="محطات اليوم" className="hidden min-h-0 flex-col gap-4 md:flex">
          <ol className="stagger grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-4 short:gap-2">
            {NODES.map((n, i) => {
              const look = NODE_LOOK[n]
              const isDone = done.some(d => nodeOf(d) === n)
              const inPlan = !plan || plan.steps.some(s => nodeOf(s.id) === n)
              const isCur = curNode === n
              return (
                <li key={n} style={{ '--i': i } as React.CSSProperties}
                  className={`fun-card relative flex min-h-0 flex-col justify-between overflow-hidden ${look.bg} ${isCur ? 'ring-4 ring-act' : ''} ${inPlan ? '' : 'opacity-50'}`}
                  aria-current={isCur ? 'step' : undefined}>
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span>
                      <span className="block text-sm font-semibold text-ink/70"><span className="num">{i + 1}</span> · {isDone ? 'تمّت' : isCur ? 'الجاية' : inPlan ? '' : 'مش اليوم'}</span>
                      <span className="fun block text-xl">{look.ar}</span>
                      {isCur && curLabel && <span className="text-sm text-ink/70">{curLabel}</span>}
                    </span>
                    {isDone && <span className="grid size-8 place-items-center rounded-full bg-sheet text-hit" aria-label="تمّت" role="img">✓</span>}
                  </div>
                  <Scene name={look.scene} size={240} className="short:hidden" style={{ width: '100%', maxHeight: '100%' }} />
                  {isCur && change && (
                    <button type="button" onClick={change.on} title={change.label}
                      className="press relative z-10 mt-1 min-h-10 self-start cursor-pointer rounded-full bg-sheet px-4 text-sm font-semibold text-act">غيّر ← {change.label}</button>
                  )}
                </li>
              )
            })}
          </ol>
          <div className="desk shrink-0 p-4">
            <StartRow finished={finished} ready={!!plan} onStart={short => onStart(short, choice)} />
            {err && <p role="alert" className="mt-2 text-center text-sm font-medium text-miss">{err}</p>}
          </div>
        </section>
      </div>
    </Page>
  )
}

/** The one button, and the quiet 2-minute chip. */
function StartRow({ finished, ready, onStart }: { finished: boolean; ready: boolean; onStart: (short: boolean) => void }) {
  return (
    <div className="mt-3 flex items-center gap-2 md:mt-0">
      {!finished && (
        <button type="button" onClick={() => onStart(true)} disabled={!ready}
          className="press min-h-12 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft disabled:opacity-50">دقيقتين بس</button>
      )}
      <button type="button" onClick={() => onStart(false)} disabled={!ready}
        className="press btn-glow flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-act text-lg font-semibold text-on-act disabled:cursor-not-allowed disabled:opacity-60">
        {!ready ? '…' : finished ? 'نعاودو؟' : <>ابدأ <NextIcon className="size-5" /></>}
      </button>
    </div>
  )
}

/** The path strip (phone): four nodes, icon + words, joined by a line that fills as you go. */
function PathStrip({ done, cur, nodes, curLabel, change }: {
  done: Node[]; cur: Node | null; nodes: readonly Node[]; curLabel: string | null; change: { label: string; on: () => void } | null
}) {
  return (
    <ol aria-label="محطات اليوم" className="flex items-start justify-between gap-1">
      {NODES.map((n, i) => {
        const look = NODE_LOOK[n]
        const isDone = done.includes(n), isCur = cur === n, inPlan = nodes.includes(n)
        return (
          <li key={n} aria-current={isCur ? 'step' : undefined} className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center ${inPlan ? '' : 'opacity-40'}`}>
            {/* The joint runs between the two circles' edges (with room for the current ring), never into them:
                the next item's line is later in the DOM, so a centre-to-centre line was painted over this circle. */}
            {i > 0 && <span aria-hidden className={`absolute top-[1.375rem] h-1 rounded-full ${isDone || isCur ? 'bg-act' : 'bg-line'}`}
              style={{ insetInlineEnd: 'calc(50% + 1.5rem + 3px)', width: 'calc(100% + 0.25rem - 3rem - 6px)' }} />}
            <span className={`relative z-10 grid size-12 place-items-center rounded-full ${look.bg} ${isCur ? 'ring-4 ring-act' : ''}`}>
              <Illo kind={look.illo} size={34} />
              {isDone && <span className="absolute -bottom-1 -end-1 grid size-5 place-items-center rounded-full bg-hit text-xs font-bold text-white" aria-hidden>✓</span>}
            </span>
            <span className={`text-xs leading-tight ${isCur ? 'font-bold' : 'font-semibold text-muted'}`}>{look.ar}{isDone && <span className="sr-only"> (تمّت)</span>}</span>
            {isCur && change
              ? <button type="button" onClick={change.on} title={`غيّر ← ${change.label}`} className="press min-h-8 cursor-pointer rounded-full px-2 text-xs font-semibold text-act ring-[1.5px] ring-line">{curLabel ? `${curLabel} · ` : ''}غيّر</button>
              : isCur && curLabel ? <span className="text-xs text-muted">{curLabel}</span> : null}
          </li>
        )
      })}
    </ol>
  )
}

/** «أيام هذا الأسبوع x/4»: dots that only fill. */
function WeekDots({ days }: { days: number }) {
  return (
    <span className="flex items-center gap-2 rounded-full bg-sheet px-3.5 py-2 text-sm font-semibold text-ink shadow-[var(--desk-shadow)]" title="أيام هذا الأسبوع">
      <span className="flex gap-1" dir="ltr" aria-hidden>
        {Array.from({ length: WEEK_GOAL }, (_, i) => <i key={i} className={`size-2.5 rounded-full ${i < days ? 'bg-act' : 'bg-line'}`} />)}
      </span>
      <span><span className="sr-only sm:not-sr-only">أيام هذا الأسبوع </span><span className="num">{days}/{WEEK_GOAL}</span></span>
    </span>
  )
}

/** Once a month, softly: your progress lives only in this browser, keep a copy. */
function BackupNudge({ onSave, onLater }: { onSave: () => void; onLater: () => void }) {
  return (
    <div role="note" className="enter mb-3 flex shrink-0 items-center gap-3 rounded-[1.25rem] bg-p-mint px-4 py-2.5 text-ink">
      <Illo kind="gift" size={34} tilt={-8} />
      <p className="min-w-0 flex-1 text-sm font-medium leading-snug">صار شهر بلا نسخة. احفظ تقدّمك في ملف باش ما يضيعش.</p>
      <button onClick={onSave} className="press shrink-0 cursor-pointer rounded-full bg-act px-4 py-2 text-sm font-semibold text-on-act btn-glow">احفظ</button>
      <button onClick={onLater} className="min-h-10 shrink-0 cursor-pointer px-2 text-sm text-ink/70 hover:text-ink">بعدين</button>
    </div>
  )
}

/** Soft sparkles on the blue stage (decoration: paused with the mic, still with reduced motion). */
function Sparkles() {
  const star = 'M12 1c.8 6.2 4.8 10.2 11 11-6.2.8-10.2 4.8-11 11-.8-6.2-4.8-10.2-11-11 6.2-.8 10.2-4.8 11-11Z'
  return (
    <svg aria-hidden className="deco pointer-events-none absolute inset-0 size-full text-white">
      <svg x="84%" y="24%" width="20" height="20" viewBox="0 0 24 24" opacity=".85"><path d={star} fill="currentColor" /></svg>
      <svg x="8%" y="30%" width="12" height="12" viewBox="0 0 24 24" opacity=".6"><path d={star} fill="currentColor" /></svg>
      <svg x="70%" y="58%" width="9" height="9" viewBox="0 0 24 24" opacity=".7"><path d={star} fill="currentColor" /></svg>
    </svg>
  )
}
