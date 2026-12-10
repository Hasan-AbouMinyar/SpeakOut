// The 5-minute level test: read one line, then answer three spoken prompts (one under time pressure).
// Each answer is transcribed in the background while you move on, so there's no waiting between steps.
import { useMemo, useRef, useState } from 'react'
import { mastery } from '../domain/learner/mastery'
import type { DiagnosticLog } from '../lib/db'
import { makeTest, rateDiagnostic, type Answer, type Task } from '../lib/diagnose'
import { sfx } from '../lib/sfx'
import type { State } from '../lib/store'
import SayLine from '../read/SayLine'
import SpeakTask from '../speak/SpeakTask'
import type { SpeakTake } from '../speak/SpeakTask.types'
import { Bar, Btn, Card, ScreenHeader } from '../ui'
import { SKILL_AR } from './labels'
import { SkillBars } from './SkillBars'

type Stage = { name: 'intro' } | { name: 'read' } | { name: 'task'; i: number } | { name: 'rating' } | { name: 'failed' } | { name: 'done'; log: DiagnosticLog }

export default function Diagnostic({ state, onExit, onMap }: { state: State; onExit: () => void; onMap: () => void }) {
  const test = useMemo(makeTest, [])
  const [stage, setStage] = useState<Stage>({ name: 'intro' })
  const [read, setRead] = useState<{ text: string; acc: number } | null>(null)
  // Each answer is a take: its transcript starts the moment you stop, and is retried at the end if the AI was busy.
  const answers = useRef<{ task: Task; take: SpeakTake | null }[]>([])

  async function rate() {
    setStage({ name: 'rating' })
    try {
      // A failed transcript is retried, never scored as silence: that would judge the AI's busy day, not you.
      const done: Answer[] = []
      for (const { task, take } of answers.current) {
        if (!take) { done.push({ task, text: '', seconds: 0 }); continue }
        const a = await take.answer().catch(() => take.answer())
        done.push({ task, text: a.text, seconds: take.seconds })
      }
      const log = await rateDiagnostic(state.model, read, done)
      sfx('done') // the test is complete (earn is only for owning a phrase)
      setStage({ name: 'done', log })
    } catch { setStage({ name: 'failed' }) } // a busy server is not your miss: no sound
  }

  function answered(task: Task, take: SpeakTake | null, i: number) {
    answers.current[i] = { task, take }
    if (i + 1 < test.tasks.length) setStage({ name: 'task', i: i + 1 })
    else rate()
  }

  const step = stage.name === 'read' ? 1 : stage.name === 'task' ? stage.i + 2 : 0
  return (
    <div className="enter mx-auto flex h-dvh max-w-2xl flex-col px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] md:px-8 md:py-8">
      <ScreenHeader title="اختبار المستوى" onBack={onExit} right={step ? <span className="num text-sm text-muted">{step}/4</span> : undefined} />
      {step > 0 && <Bar className="mb-6 shrink-0" value={step / 4} label="تقدّم الاختبار" />}
      <div className="no-bar flex min-h-0 flex-1 flex-col justify-center overflow-y-auto">

      {stage.name === 'intro' && (
        <div className="flex flex-1 flex-col">
          <div className="hero flex flex-1 flex-col justify-center p-6">
            <h1 className="text-2xl font-bold">نعرف مستواك في <span className="num">5</span> دقائق</h1>
            <p className="mt-1 opacity-90">كلها بصوتك. تكلم عادي.</p>
            <ol className="mt-6 space-y-3">
              {['تقرا سطر', 'توصف حاجة', 'تعيد صياغة بأدب', 'ترد على سؤال مفاجئ'].map((t, i) => (
                <li key={i} className="flex items-center gap-3 font-medium"><span className="num grid size-8 place-items-center rounded-full bg-white/20 text-sm font-bold">{i + 1}</span>{t}</li>
              ))}
            </ol>
          </div>
          <Btn className="mt-4 w-full py-4 text-lg" onClick={() => setStage({ name: 'read' })}>ابدأ</Btn>
        </div>
      )}

      {stage.name === 'read' && (
        <div>
          <p className="mb-4 text-muted">اقرا السطر هذا بصوتك، عادي بدون استعجال.</p>
          <SayLine text={test.read} gloss={{}} autoMic={false}
            onDone={r => setRead({ text: test.read, acc: r.score })} />
          {read
            ? <Btn className="mt-8" onClick={() => setStage({ name: 'task', i: 0 })}>التالي</Btn>
            : <button onClick={() => setStage({ name: 'task', i: 0 })} className="mt-8 block cursor-pointer text-sm text-muted underline">تخطّى القراءة</button>}
        </div>
      )}

      {stage.name === 'task' && (
        <SpeakTask key={stage.i} prompt={{ ar: test.tasks[stage.i].ar, en: test.tasks[stage.i].en }} seconds={test.tasks[stage.i].seconds} skippable
          onDone={take => answered(test.tasks[stage.i], take, stage.i)} />
      )}

      {stage.name === 'rating' && (
        <Card className="p-7 text-center">
          <div className="mx-auto size-10 animate-spin rounded-full border-4 border-card border-t-ink" />
          <p className="mt-4">الممتحن يسمع إجاباتك ويقيّمها…</p>
        </Card>
      )}

      {stage.name === 'failed' && (
        <Card className="p-7">
          <p>إيفا مشغولة شوية. إجاباتك محفوظة، جرّب مرة ثانية.</p>
          <Btn className="mt-4" onClick={rate}>قيّمني</Btn>
        </Card>
      )}

      {stage.name === 'done' && <Result log={stage.log} onMap={onMap} onExit={onExit} />}
      </div>
    </div>
  )
}

function Result({ log, onMap, onExit }: { log: DiagnosticLog; onMap: () => void; onExit: () => void }) {
  const m = mastery({ now: log.at, calls: [], reads: [], diagnostic: { at: log.at, skills: log.skills }, phrasesActive: 0 })
  return (
    <div className="space-y-6">
      <Card className="p-7">
        <h1 className="text-2xl font-bold">مستواك الآن</h1>
        <p className="mt-2">{log.summaryAr}</p>
        <div className="mt-6"><SkillBars m={m} detail={false} /></div>
      </Card>
      <Card className="border border-listen/30 bg-listen/5 p-6">
        <div className="text-sm text-listen">ركّز على</div>
        <p className="mt-1 text-lg font-semibold">{log.focusAr}</p>
      </Card>
      <Card className="p-6">
        <ul className="space-y-3">
          {log.notes.map(n => (
            <li key={n.skill}>
              <b>{SKILL_AR[n.skill as keyof typeof SKILL_AR]?.name ?? n.skill}:</b> {n.why_ar}
              {n.said && n.better && (
                <div className="en mt-1 text-sm" dir="ltr"><span className="text-miss line-through decoration-miss/40">{n.said}</span> → <span className="text-hit">{n.better}</span></div>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Btn onClick={onMap}>شوف خريطتك</Btn>
        <Btn kind="ghost" onClick={onExit}>الرئيسية</Btn>
      </div>
    </div>
  )
}
