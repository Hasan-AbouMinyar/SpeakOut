// The one "speak on a prompt" engine (06 §4 cluster 2, STRUCTURE-3): prompt → optional plan / 3-2-1 → record (or type)
// → the one judge → optional verdict. One recorder for the level test, "about this" questions, the A2 say-it question
// and the run's waves; Retell and the prep panel are presets of it later (R3.x). Contract: SpeakTask.types.ts.
import { useEffect, useRef, useState } from 'react'
import { sfx } from '../lib/sfx'
import { Recorder } from '../lib/speech'
import { speak } from '../lib/voice'
import { Btn, EnText, ListenNotice, MicOrb, MicRecovery, SpeakerIcon, TIER_UI, tierSound, useListen } from '../ui'
import { takeOf } from './deps'
import type { SpeakMode, SpeakTake, SpeakTaskProps, SpeakVerdict } from './SpeakTask.types'

export type { SpeakAnswer, SpeakMode, SpeakPrompt, SpeakTake, SpeakTaskProps, SpeakVerdict } from './SpeakTask.types'

type Stage = 'plan' | 'count' | 'idle' | 'rec' | 'mic' | 'judging' | 'failed' | 'verdict' | 'done'

/** A clip this small holds no speech (a tap-tap on the orb). */
const EMPTY_CLIP = 2000

/** One open answer at a time: opening a mic on another task (three podcast questions on one card) closes the first. */
let closeOpen: (() => void) | null = null

const firstStage = (p: SpeakTaskProps): Stage => (p.planSeconds ? 'plan' : p.countdown ? 'count' : 'idle')

export default function SpeakTask(props: SpeakTaskProps) {
  const { prompt, seconds, minSeconds = 0, planSeconds, input = 'voice', hints, ears = false, skippable, children, evaluate, onDone, compact } = props
  const again = props.again ?? !!evaluate
  const [stage, setStage] = useState<Stage>(() => firstStage(props))
  const [mode, setMode] = useState<SpeakMode>(input === 'text' ? 'text' : 'voice')
  const [count, setCount] = useState(3)
  const [elapsed, setElapsed] = useState(0)
  const [typed, setTyped] = useState('')
  const [said, setSaid] = useState('')
  const [note, setNote] = useState('')
  const [verdict, setVerdict] = useState<SpeakVerdict | null>(null)
  const rec = useRef<Recorder | null>(null)
  const t0 = useRef(0)
  const busy = useRef(false) // a double tap opens one mic, not two; a timer end and a tap stop once
  const gone = useRef(false)
  const take = useRef<SpeakTake | null>(null)
  const mine = useRef(() => void stopRef.current(true))
  const stopRef = useRef<(force?: boolean) => Promise<void>>(async () => {})
  const live = useListen({ enabled: stage === 'rec' && ears })
  const liveRef = useRef(live)
  useEffect(() => { liveRef.current = live })

  // Leaving mid-answer (or while the permission prompt is up) lets go of the mic and tells the sound guard it closed.
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      const r = rec.current
      rec.current = null
      if (closeOpen === mine.current) closeOpen = null
      if (r) { void r.stop().catch(() => {}); if (!ears) sfx('micOff') }
    }
  }, [])

  async function open() {
    if (busy.current || rec.current) return
    busy.current = true
    setNote('')
    const r = new Recorder()
    try { await r.start() } catch { busy.current = false; if (!gone.current) setStage('mic'); return }
    busy.current = false
    if (gone.current) { void r.stop().catch(() => {}); return }
    closeOpen?.()
    closeOpen = mine.current
    rec.current = r
    t0.current = Date.now()
    setElapsed(0)
    if (!ears) sfx('micOn') // with live ears, useListen plays the chimes
    setStage('rec')
    props.onStart?.()
  }

  // The answer timer runs on MicOrb's ring; this only counts the spoken seconds for "خلصت".
  useEffect(() => {
    if (stage !== 'rec') return
    const id = setInterval(() => setElapsed((Date.now() - t0.current) / 1000), 250)
    return () => clearInterval(id)
  }, [stage])

  // 3-2-1, then the mic opens by itself.
  useEffect(() => {
    if (stage !== 'count') return
    if (count === 0) { sfx('go'); void open(); return }
    sfx('tick')
    const t = setTimeout(() => setCount(c => c - 1), 800)
    return () => clearTimeout(t)
  }, [stage, count])

  useEffect(() => { if (props.autoStart && stage === 'idle' && !planSeconds && !props.countdown && mode === 'voice') void open() }, [])

  async function stop(force = false) {
    const r = rec.current
    if (!r || busy.current) return
    const secs = (Date.now() - t0.current) / 1000
    if (!force && secs < minSeconds) return
    busy.current = true
    rec.current = null
    if (closeOpen === mine.current) closeOpen = null
    if (!ears) sfx('micOff')
    const blob = await r.stop()
    busy.current = false
    if (gone.current) return
    if (evaluate && blob.size < EMPTY_CLIP) { setNote('ما سمعتش شي. اضغط وجاوب.'); setStage('idle'); return }
    const l = liveRef.current
    finish(takeOf({ mode: 'voice', blob, seconds: secs, text: l.text, segments: l.segments, hints }))
  }

  useEffect(() => { stopRef.current = stop })

  function submitTyped() {
    if (!typed.trim()) return
    finish(takeOf({ mode: 'text', text: typed }))
  }

  function finish(t: SpeakTake) {
    take.current = t
    void t.sounds() // every voice attempt feeds db.sounds (07 MODELS-4); nobody waits for it
    if (!evaluate) { setStage('done'); onDone(t); return }
    void judgeIt(t)
  }

  async function judgeIt(t: SpeakTake) {
    setStage('judging')
    try {
      const a = await t.answer()
      if (gone.current) return
      setSaid(a.text)
      if (!a.text) { setNote('ما سمعتش كلام واضح. جرّب مرة ثانية.'); setStage('idle'); return }
      const v = await evaluate!(a, t)
      if (gone.current) return
      setVerdict(v)
      setStage('verdict')
      tierSound(v.tier)
      onDone(t, v)
    } catch { if (!gone.current) setStage('failed') } // a busy server is not your miss: no sound
  }

  function retry() {
    take.current = null
    setVerdict(null); setSaid(''); setNote(''); setTyped(''); setCount(3)
    setStage(firstStage(props) === 'count' ? 'count' : 'idle')
  }

  const skip = () => { if (rec.current) return; setStage('done'); onDone(null) }
  const canSkip = skippable && (stage === 'idle' || stage === 'plan' || stage === 'count' || stage === 'mic')
  const asking = stage === 'idle' || stage === 'plan' || stage === 'rec'
  const orbSize = compact ? 52 : 88

  return (
    <div className={compact ? '' : 'pop'}>
      {prompt.ar && <p className={`text-muted ${compact ? 'text-sm' : ''}`}>{prompt.ar}</p>}
      {prompt.en && (
        <div className="mt-2 flex items-start gap-3">
          <EnText text={prompt.en} className={`flex-1 font-semibold leading-snug ${compact ? 'text-base' : 'text-2xl'}`} />
          {prompt.listen && (
            <button type="button" onClick={() => speak(prompt.en!, { voice: prompt.voice })} aria-label="اسمع السؤال"
              className="press grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-listen/25 text-listen hover:bg-listen/5">
              <SpeakerIcon className="size-4" />
            </button>
          )}
        </div>
      )}
      {children}

      <div className={compact ? 'mt-3' : 'mt-8'}>
        {stage === 'count' && <div key={count} className="num earn text-6xl font-bold text-ink/70" aria-live="polite">{count || '…'}</div>}
        {stage === 'mic' && <MicRecovery failed onBack={() => setStage('idle')} />}

        {asking && mode === 'voice' && (
          <div className="flex flex-wrap items-center gap-4">
            <MicOrb on={stage === 'rec'} size={orbSize} onToggle={() => (stage === 'rec' ? void stop() : void open())}
              think={stage === 'plan' ? { seconds: planSeconds!, onDone: () => setStage(props.countdown ? 'count' : 'idle') } : undefined}
              timer={seconds && stage === 'rec' ? { seconds: [seconds], round: 0, running: true, onEnd: () => void stop(true) } : undefined}
              label={stage === 'rec' ? (seconds ? 'تكلم… يقفل وحده لما يكمل الوقت' : 'يسجّل… اضغط لما تكمل') : stage === 'plan' ? undefined : 'اضغط وتكلم'} />
            {stage === 'rec' && minSeconds > 0 && <Btn kind="ghost" onClick={() => void stop()} disabled={elapsed < minSeconds}>خلصت</Btn>}
          </div>
        )}
        {stage === 'rec' && ears && <p className="en mt-4 min-h-12 text-lg text-muted/80" dir="ltr">{live.text}</p>}
        {stage === 'rec' && ears && <ListenNotice status={live.status} className="mt-3" />}

        {(stage === 'idle' || stage === 'plan') && mode === 'text' && (
          <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); submitTyped() }}>
            <textarea dir="ltr" lang="en" rows={compact ? 2 : 3} value={typed} onChange={e => setTyped(e.target.value)} aria-label="اكتب جوابك بالإنجليزي"
              className="en w-full resize-none rounded-[1rem] border-2 border-line bg-sheet px-4 py-3 text-lg focus:border-act focus:outline-none" />
            <Btn className="self-start" disabled={!typed.trim()}>خلصت</Btn>
          </form>
        )}

        {input === 'both' && (stage === 'idle' || stage === 'plan') && (
          <button type="button" onClick={() => setMode(m => (m === 'voice' ? 'text' : 'voice'))} className="mt-3 block cursor-pointer text-sm text-act underline">
            {mode === 'voice' ? 'اكتب بدل ما تتكلم' : 'تكلم بدل ما تكتب'}
          </button>
        )}
        {canSkip && <button type="button" onClick={skip} className="mt-4 block cursor-pointer text-sm text-muted underline">تخطّى السؤال هذا</button>}
        {note && <p role="status" className="mt-3 text-sm text-ambush">{note}</p>}

        {stage === 'judging' && <p role="status" className="text-sm text-muted">يسمع جوابك…</p>}
        {stage === 'failed' && (
          <p role="alert" className="text-sm text-miss">
            الذكاء الاصطناعي مشغول توا. <button type="button" className="cursor-pointer underline" onClick={() => take.current && void judgeIt(take.current)}>جرّب مرة ثانية</button>
          </p>
        )}
        {stage === 'done' && !compact && <p role="status" className="text-sm text-muted">تم</p>}

        {said && (stage === 'verdict' || stage === 'failed') && (
          <p className="mt-3 text-sm"><span className="text-muted">قلت: </span><span className="en" dir="ltr">{said}</span></p>
        )}
        {stage === 'verdict' && verdict && <Verdict v={verdict} onAgain={again ? retry : undefined} />}
      </div>
    </div>
  )
}

function Verdict({ v, onAgain }: { v: SpeakVerdict; onAgain?: () => void }) {
  return (
    <div role="status" className={`pop mt-3 rounded-[1rem] p-3 text-sm ${TIER_UI[v.tier].chip}`}>
      <p className="font-semibold">{v.noteAr ?? TIER_UI[v.tier].line}</p>
      {v.better && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-ink">
          <span className="text-muted">ناطق أصلي يقول:</span>
          <EnText text={v.better} />
          <Btn kind="listen" className="px-3 py-1 text-sm" onClick={() => speak(v.better!, { voice: v.voice })}>اسمعها</Btn>
        </div>
      )}
      {onAgain && <button type="button" onClick={onAgain} className="mt-2 cursor-pointer text-sm text-act underline">جاوب مرة ثانية</button>}
    </div>
  )
}
