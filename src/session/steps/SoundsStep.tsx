// «الأصوات» (06 §5.7): the minimal-pair drill. In the session it is station 2's optional mini drill; from Practice it
// is a door with an intro: your sound first (functional load × your slips), the mouth for it, a few others to pick.
// SoundDrill ends by itself (3 «واضح» or 90 s). Its result is shown softly: clarity, never a score to fear.
import { useEffect, useState } from 'react'
import { Scene } from '../../art'
import { drillPair, profile } from '../../lib/learner'
import { CONTRASTS, soundOfWord } from '../../pron/mouthShapes'
import { MouthCard } from '../../pron/MouthGuide'
import SoundDrill, { type DrillResult } from '../../pron/SoundDrill'
import { TaskAction, TaskScreen } from '../../ui/TaskScreen'
import { LessonBar } from '../LessonBar'
import { SessionBar } from './StationIntro'

/** The drill under a bar. SoundDrill is a full-height screen itself, so the wrapper only lends it the space left. */
export function DrillScreen({ pair, session, onDone, onExit }: { pair: [string, string]; session?: boolean; onDone: (r: DrillResult) => void; onExit: () => void }) {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
      <div className="mx-auto w-full max-w-[720px] shrink-0 px-4">
        {session ? <SessionBar step="drill" onExit={onExit} /> : <LessonBar stops={1} at={0} endowed={false} onExit={onExit} label="تمرين الصوت" />}
      </div>
      <div className="mx-auto min-h-0 w-full max-w-[720px] flex-1 [&>div]:h-full!">
        <SoundDrill pair={pair} onDone={onDone} />
      </div>
    </div>
  )
}

const FALLBACK: [string, string] = [...CONTRASTS[0].pairs[0]] as [string, string]

export default function SoundsStep({ onExit }: { onExit: () => void }) {
  const [mine, setMine] = useState<[string, string] | null>(null)
  const [pair, setPair] = useState<[string, string] | null>(null)
  const [phase, setPhase] = useState<'pick' | 'drill' | 'done'>('pick')
  const [result, setResult] = useState<DrillResult | null>(null)
  useEffect(() => {
    let live = true
    profile().then(p => { if (live) setMine(drillPair(p.soundIssues[0]?.key) ?? FALLBACK) }, () => { if (live) setMine(FALLBACK) })
    return () => { live = false }
  }, [])
  const cur = pair ?? mine
  const sound = cur ? soundOfWord(cur[0])?.ipa : undefined

  if (phase === 'drill' && cur) return <DrillScreen pair={cur} onExit={onExit} onDone={r => { setResult(r); setPhase('done') }} />

  if (phase === 'done' && result) {
    const clear = result.said.clear
    return (
      <TaskScreen bar={<LessonBar stops={1} at={1} onExit={onExit} />} label="تمرين الصوت"
        footer={<TaskAction>
          <button type="button" onClick={() => { setResult(null); setPhase('pick') }}
            className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft">صوت آخر</button>
          <button type="button" autoFocus onClick={onExit}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer rounded-full bg-cta px-6 text-lg font-bold text-on-cta md:max-w-sm">رجوع</button>
        </TaskAction>}>
        <section className="enter flex min-h-full flex-col items-center justify-center gap-3 text-center">
          <Scene name="sounds" size={340} style={{ width: 'min(100%, 20rem, 45dvh)' }} />
          <h1 className="fun text-2xl">{clear >= 3 ? 'صوتك صار واضح!' : 'خطوة زينة'}</h1>
          <p className="text-muted">
            سمعت الفرق <span className="num">{result.heard.right}/{result.heard.total}</span>
            {result.said.tries > 0 && <> · قلتها واضحة <span className="num">{clear}</span> مرات</>}
          </p>
        </section>
      </TaskScreen>
    )
  }

  return (
    <TaskScreen bar={<LessonBar stops={1} at={0} endowed={false} onExit={onExit} label="تمرين الصوت" />} label="الأصوات"
      footer={<TaskAction>
        <button type="button" autoFocus disabled={!cur} onClick={() => setPhase('drill')}
          className="press btn-glow min-h-12 w-full cursor-pointer rounded-full bg-cta px-6 text-lg font-bold text-on-cta disabled:opacity-50 md:max-w-sm">يلا</button>
      </TaskAction>}>
      <section className="enter flex min-h-full flex-col items-center justify-center gap-3 py-2 text-center">
        {sound ? <MouthCard sound={sound} size={150} /> : <Scene name="sounds" size={340} style={{ width: 'min(100%, 20rem, 40dvh)' }} />}
        <h1 className="fun text-2xl">اسمع الفرق، وبعدين قوله</h1>
        {cur && <p className="en text-xl font-semibold" dir="ltr" lang="en">{cur[0]} · {cur[1]}</p>}
        <p className="text-sm text-muted">{pair || !mine || mine === FALLBACK ? 'اختار الزوج اللي تبيه' : 'هذا الصوت اللي يلخبطك أكثر'}</p>
        <ul className="flex max-w-md flex-wrap justify-center gap-2" aria-label="أصوات أخرى">
          {CONTRASTS.slice(0, 8).map(c => {
            const p = c.pairs[0] as [string, string]
            const on = cur?.[0] === p[0] && cur?.[1] === p[1]
            return (
              <li key={`${c.a}-${c.b}`}>
                <button type="button" onClick={() => setPair(p)} aria-pressed={on}
                  className={`press min-h-10 cursor-pointer rounded-full px-3 text-sm font-semibold ring-[1.5px] ${on ? 'bg-act-soft text-act ring-act' : 'bg-sheet ring-line'}`}>
                  <span dir="ltr">/{c.a}/ · /{c.b}/</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </TaskScreen>
  )
}
