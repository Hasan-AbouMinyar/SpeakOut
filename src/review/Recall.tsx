// The one review screen (ADR-007, 06 §5.6, STRUCTURE-4, 08 §4 the Recall card). Words, phrases and mined sentences come
// one source after another (never mixed, C-4) under ONE bar, min(due, 12) a day. Every item asks you to PRODUCE the
// English — from its meaning in a sentence with a gap, or (mined sentences) from the real recording — by voice
// (the one SpeakTask, the one judge) or by keyboard (the default without Web Speech).
// Graded automatically, never with buttons: good cold · hard with a hint or a second try · again when not produced.
// One exception: a mined sentence without a mic is self-rated with FaceRate. The time is logged, never graded.
// The rules live in rules.ts (pure, tested); the tables behind it in sources.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import MimoBall from '../companion/MimoBall'
import { Illo } from '../Illo'
import { useClip } from '../immerse/MinedReview'
import type { Outcome } from '../lib/feedback'
import type { Grade } from '../lib/memory'
import { useMicHealth } from '../lib/mic'
import { sfx } from '../lib/sfx'
import { sameMeaningAs, warmMeaning } from '../lib/meaning'
import { correctOne } from '../lib/corrector'
import { Marked, Mixed, warmCorrectorIfCached } from '../learner/SentenceCheck'
import { judgeFix, type FixReason } from './fix'
import { speechSupported } from '../lib/speech'
import { RATE, speak, stopSpeaking } from '../lib/voice'
import { LessonBar } from '../session/LessonBar'
import { PromptCard } from '../session/PromptCard'
import SpeakTask from '../speak/SpeakTask'
import type { SpeakTake } from '../speak/SpeakTask.types'
import { AnswerFooter } from '../ui/AnswerFooter'
import { FaceRate } from '../ui/FaceRate'
import { TaskAction, TaskScreen } from '../ui/TaskScreen'
import {
  attemptOutcome, checkAnswer, cloze, current, finishItem, firstSound, HINT_LABEL, HINT_STEPS, isFirstMeeting, itemGrade,
  letterHint, nextHint, progress, REVIEW_CAP, SELF_GRADE, startMode, startSession, type Session, type Verdict,
} from './rules'
import { gradeItem, loadReview } from './sources'
import type { InputMode, ReviewItem, ReviewKind } from './sources.types'

/** What a finished review hands back (the daily session counts it as its first stop). */
export type RecallSummary = { reviewed: number; missed: number }

export default function Recall({ kinds, cap = REVIEW_CAP, onExit, onDone }: {
  /** Which sources (default: all three, in session order). */
  kinds?: readonly ReviewKind[]
  cap?: number
  /** X, or «رجوع» on the last screen. */
  onExit: () => void
  /** The review is over (not called when there was nothing due). */
  onDone?: (s: RecallSummary) => void
}) {
  const [session, setSession] = useState<Session | null>(null)
  const missed = useRef(0)
  const [busy, setBusy] = useState(false) // an answer is in flight: X asks first
  const kindsKey = (kinds ?? []).join()

  useEffect(() => {
    let live = true
    loadReview(Date.now(), cap, kinds).then(q => { if (live) setSession(startSession(q)) }, () => { if (live) setSession(startSession([])) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kindsKey, cap])

  const item = session ? current(session) : null
  const done = !!session && session.queue.length > 0 && !item
  const reviewed = session ? session.graded.length : 0
  useEffect(() => { if (done) onDone?.({ reviewed, missed: missed.current }) }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  const bar = (
    <LessonBar stops={1} at={0} sub={session ? progress(session) : 0} endowed={false} guard={busy} label="تقدّمك في المراجعة"
      count={session && session.queue.length ? [Math.min(session.at + 1, session.queue.length), session.queue.length] : undefined}
      onExit={() => { stopSpeaking(); onExit() }} />
  )

  if (!session) return <TaskScreen bar={bar} label="المراجعة"><p className="sr-only" role="status">نجهّزو المراجعة…</p></TaskScreen>

  if (!item) {
    return (
      <TaskScreen bar={bar} label="المراجعة" footer={<TaskAction><button type="button" autoFocus onClick={onExit}
        className="press btn-glow min-h-12 w-full cursor-pointer rounded-full bg-cta px-8 font-semibold text-on-cta md:w-auto">رجوع</button></TaskAction>}>
        <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
          {done ? <MimoBall face="happy" size={112} /> : <Illo kind="check" size={112} />}
          <p className="fun text-2xl">{done ? 'كملت المراجعة!' : 'ما فيش شي مستحق توا'}</p>
          <p className="max-w-sm text-muted">
            {done
              ? <>راجعت <span className="num">{reviewed}</span>. كل وحدة ترجعلك قبل ما تنساها بالضبط.</>
              : 'اللي تتعلّمه في القصص والمكالمات والفيديوهات يرجعلك هنا في وقته.'}
          </p>
        </div>
      </TaskScreen>
    )
  }

  const first = isFirstMeeting(session, item.id)
  return (
    <RecallItem key={`${item.id}#${session.at}`} item={item} bar={bar} graded={first} onBusy={setBusy}
      onFinished={miss => {
        if (miss && first) missed.current++
        setBusy(false)
        setSession(s => (s ? finishItem(s, miss) : s))
      }} />
  )
}

// ---------- One item ----------


function RecallItem({ item, bar, graded, onBusy, onFinished }: {
  item: ReviewItem
  bar: ReactNode
  /** First meeting this session: the result is an FSRS grade. A retry at the end is practice only. */
  graded: boolean
  onBusy: (b: boolean) => void
  onFinished: (missed: boolean) => void
}) {
  const mic = useMicHealth().state
  const micOk = mic !== 'denied' && mic !== 'none'
  const [mode, setMode] = useState<InputMode>(() => startMode(item.prompt, speechSupported(), micOk))
  const [hints, setHints] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null) // the footer, while it shows
  const [prev, setPrev] = useState<Outcome | null>(null) // the try before this one (its `again`)
  const [attempt, setAttempt] = useState(0)
  const [slip, setSlip] = useState(false)
  const [sameIdea, setSameIdea] = useState(false) // the meaning model says: right meaning, other words
  useEffect(() => warmMeaning(), [])
  const fix = item.prompt === 'fix' ? item.fix : undefined
  const [fixReason, setFixReason] = useState<FixReason | null>(null)
  useEffect(() => { if (fix) warmCorrectorIfCached() }, [fix])
  const [revealed, setRevealed] = useState(false) // the back of the card
  const [grade, setGrade] = useState<Grade | null>(null)
  const [error, setError] = useState('')
  const t0 = useRef(performance.now())
  const ms = useRef<number | null>(null)
  const audio = item.prompt === 'audio'
  const { yt, play, video } = useClip(item.answer, audio ? item.audio : undefined, audio)
  const gap = cloze(item.context, item.answer)

  // The hint ladder: hearing the first sound (an audio prompt replays slower) → first letters → the answer.
  function hint(n = hints) {
    const step = HINT_STEPS[n]
    if (!step) return
    setHints(n + 1)
    // A fix card's hints are written (why it's wrong, then the fix's first letters): nothing to play.
    if (step === 'sound' && !fix) { if (audio) play(true); else speak(firstSound(item.answer), { rate: RATE.slowWord }).catch(() => {}) }
    sfx('open')
  }

  /** The item is over: one FSRS grade (first meeting only), then the back of the card. */
  function settle(g: Grade, m: InputMode, s = false) {
    setGrade(g)
    setRevealed(true)
    if (graded) {
      void gradeItem(item, { grade: g, hints, ms: ms.current ?? performance.now() - t0.current, mode: m, ...(s ? { slip: true } : {}) })
        .catch(() => setError('ما قدرناش نحفظو النتيجة، كمّل عادي.'))
    }
  }

  async function check(given: string, how: 'typed' | 'spoken') {
    ms.current ??= performance.now() - t0.current
    if (fix) return checkFix(given, how)
    let v: Verdict = checkAnswer(item.answer, given, audio ? 'heard' : how)
    // Other words, same meaning? Then it is not a plain miss: say so, and give the try back with a hint.
    // Not for heard sentences (those are about catching the exact words).
    let same = false
    if (!audio && (v === 'wrong' || v === 'near')) {
      // The phrase against your words, on their own: inside the full sentence the shared words inflate the
      // score ("put on make up tonight" passed for "make up my mind tonight"), alone they do not (docs/plan/07 §3.1).
      same = (await sameMeaningAs(item.answer, given)) === true
      if (same) v = 'near'
    }
    setSameIdea(same)
    const o = attemptOutcome(v, prev)
    // A prompt (first miss) brings the next hint with it: that is the "شوف …" of the footer.
    if (o.verdict === 'again' && o.again === 'prompt' && hints < HINT_STEPS.length - 1) hint()
    setSlip(v === 'slip')
    setOutcome(o)
    if (o.final) settle(itemGrade(o, hints), how === 'typed' ? 'type' : 'say', v === 'slip')
  }

  /** A fix card: the expected sentence, the same mistake again, or your own correct sentence (both models agree). */
  async function checkFix(given: string, how: 'typed' | 'spoken') {
    const card = { said: fix!.said, better: item.answer, from: fix!.from, to: fix!.to }
    let r = judgeFix(card, given, null, null)
    if (r.reason !== 'exact' && r.reason !== 'same') {
      const [fixed, same] = await Promise.all([correctOne(given), sameMeaningAs(item.answer, given)])
      r = judgeFix(card, given, fixed, same)
    }
    setFixReason(r.reason)
    const o = attemptOutcome(r.verdict, prev)
    if (o.verdict === 'again' && o.again === 'prompt' && hints < HINT_STEPS.length - 1) hint()
    setOutcome(o)
    if (o.final) settle(itemGrade(o, hints), how === 'typed' ? 'type' : 'say')
  }

  async function onTake(take: SpeakTake | null) {
    if (!take) return
    onBusy(true)
    setError('')
    try {
      const a = await take.answer()
      void take.sounds() // the sound report lands in db.sounds by itself (the one evaluator)
      await check(a.text, a.engine === 'typed' ? 'typed' : 'spoken')
    } catch {
      // Every judge is busy: the browser's live ears are a fallback; nothing heard → try again or type.
      if (take.live.trim()) await check(take.live, 'spoken')
      else setError('ما وصلنيش صوتك. جرّب مرة ثانية، ولا اكتبها.')
    } finally { onBusy(false) }
  }

  const step = nextHint(hints)
  const instruction = fix
    ? (mode === 'type' ? 'اكتب الجملة صح' : 'قول الجملة صح')
    : audio
    ? (mode === 'rate' ? 'اسمع وحاول تلقط الجملة' : mode === 'type' ? 'اسمع واكتب اللي سمعته' : 'اسمع وقول اللي سمعته')
    : mode === 'type' ? 'اكتب الناقص بالإنجليزي' : 'قول الناقص بالإنجليزي'

  // The answer slot: empty, then what the hints have given, then the answer itself on the back.
  const slot = revealed || hints >= 3 ? item.answer : hints === 2 ? letterHint(item.answer) : hints === 1 && !audio ? `${firstSound(item.answer)}…` : null
  const blank = (
    <mark className={`rounded-lg px-1.5 ${revealed ? 'bg-hit/15 text-hit' : 'bg-act-soft text-act'}`}>
      {slot ?? <span aria-label="فراغ" className="inline-block w-[4.5ch] border-b-[3px] border-current align-baseline">&nbsp;</span>}
    </mark>
  )
  const line = audio
    ? (revealed || hints >= 2 ? blank : null)
    : gap ? <>{gap.before}{blank}{gap.after}</> : blank

  // A fix card: your sentence with the wrong words struck on the front, the right sentence on the back.
  const fixLine = fix && (revealed || hints >= 3
    ? <Marked text={item.answer} part={fix.to} as="ins" />
    : <Marked text={fix.said} part={fix.from} as="del" />)
  const fixNote = fixReason === 'own' ? 'صحيحة بطريقتك! جملتك صحيحة وبنفس المعنى، والجملة فوق هي الصيغة اللي توقعناها.'
    : fixReason === 'same' && fix ? `نفس الغلطة${fix.from ? `: قلت ${fix.from} مرة ثانية` : ''}. السبب فوق في البطاقة.` : undefined
  const hintLabel = (st: (typeof HINT_STEPS)[number]) => (fix ? FIX_HINT[st] : HINT_LABEL[st])

  const given = HINT_STEPS[hints - 1]
  const footer = outcome
    ? <AnswerFooter outcome={outcome} answer={item.answer} hint={given ? hintLabel(given) : undefined}
        note={fixNote ?? (sameIdea ? 'المعنى صح، قلتها بكلمات ثانية. العبارة اللي نتعلموا فيها غيرها.' : undefined)}
        onRetry={() => { setPrev(outcome); setOutcome(null); setAttempt(a => a + 1) }}
        onNext={() => onFinished(grade === 'again')} />
    : mode === 'rate' && revealed
      ? null
      : (
        <TaskAction>
          {mode === 'rate'
            ? <button type="button" onClick={() => { ms.current ??= performance.now() - t0.current; setRevealed(true); sfx('open') }}
                className="press btn-glow min-h-12 flex-1 cursor-pointer rounded-full bg-cta px-8 font-semibold text-on-cta md:flex-none">اكشف الجملة</button>
            : step && <HintButton used={hints} label={audio && step === 'sound' ? 'اسمعها أبطأ' : hintLabel(step)} onClick={() => hint()} />}
        </TaskAction>
      )

  return (
    <TaskScreen bar={bar} footer={footer} label="المراجعة">
      <div key={revealed ? 'back' : 'front'} className={revealed ? 'flip-in' : ''}>
        <PromptCard instruction={instruction} band={null} mood={revealed ? (grade === 'again' ? 'thinking' : 'happy') : 'idle'}
          line={fix ? <span className="en" dir="ltr" lang="en">{fixLine}</span> : line ?? undefined}
          meaning={fix ? (fix.typeAr ? `الغلطة في: ${fix.typeAr}` : 'فيها غلطة، لقاها؟') : audio ? (revealed ? item.ar : '') : item.ar || item.hint}
          onListen={audio ? () => play() : revealed ? () => { speak(item.answer).catch(() => {}) } : undefined}>
          {item.from && <p className="mt-2 truncate text-sm text-muted">من: <span className="en" dir="ltr">{item.from}</span></p>}
          {fix && (hints >= 1 || revealed) && fix.whyAr && <p className="mt-2 rounded-[1rem] bg-p-sky px-3 py-2 text-sm"><Mixed text={fix.whyAr} /></p>}
          {fix && hints === 2 && !revealed && fix.to && <p className="mt-2 text-sm text-muted">التصحيح يبدا بـ <span className="en font-semibold text-act" dir="ltr" lang="en">{letterHint(fix.to)}</span></p>}
          {fix && revealed && <p className="mt-2 text-sm text-muted">قلت: <span className="en" dir="ltr" lang="en"><Marked text={fix.said} part={fix.from} as="del" /></span></p>}
          {revealed && !audio && gap && <p className="mt-2 text-sm text-muted">قولها في جملتها: <span className="en" dir="ltr" lang="en">{item.context}</span></p>}
          {revealed && slip && <p className="mt-2 text-sm font-semibold text-on-tint-again">انتبه للإملاء: <span className="en" dir="ltr" lang="en">{item.answer}</span></p>}
        </PromptCard>
      </div>

      {video && <div ref={yt} className={`mt-4 aspect-video max-h-[34dvh] w-full overflow-hidden rounded-[1.25rem] bg-ink/5 ring-1 ring-line ${revealed ? '' : 'short:max-h-[24dvh]'}`} />}

      <div className="mt-5">
        {mode === 'rate'
          ? revealed && <FaceRate className="enter" question="لقطتها؟" onRate={v => {
              const g = SELF_GRADE[v]
              settle(g, 'rate')
              onFinished(g === 'again')
            }} />
          : !outcome && !revealed && (
            <SpeakTask key={`${attempt}-${mode}`} prompt={{}} compact input={mode === 'type' ? 'text' : 'both'} onDone={onTake} />
          )}
        {error && <p role="alert" className="mt-3 text-center text-sm text-miss">{error}</p>}
        {/* Typing is the default without Web Speech; a working mic can still answer (the judge does not need it). */}
        {/* Without a mic a mined sentence self-rates, but writing what you heard is real recall: one tap away. */}
        {mode === 'rate' && !revealed && (
          <button type="button" onClick={() => setMode('type')}
            className="mx-auto mt-3 block min-h-11 cursor-pointer text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
            اكتب اللي سمعته بدل
          </button>
        )}
        {mode === 'type' && micOk && !outcome && !revealed && (
          <button type="button" onClick={() => setMode('say')}
            className="mx-auto mt-3 block min-h-11 cursor-pointer text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
            قولها بصوتك بدل
          </button>
        )}
      </div>
    </TaskScreen>
  )
}

/** A fix card's hint ladder: why it was wrong, then the fix's first letters, then the right sentence. */
const FIX_HINT = { sound: 'ليش غلط؟', letter: 'أول حرف من التصحيح', answer: 'وريني الجملة' } as const

/** The one hint button (08 §4): its label is the next step; three dots inside show what hints have cost so far. */
function HintButton({ used, label, onClick }: { used: number; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`تلميح: ${label}`}
      className="press inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full bg-sheet px-6 font-semibold text-act ring-2 ring-act/25 hover:ring-act/50">
      <Illo kind="bulb" size={26} />
      <span>تلميح · {label}</span>
      <span aria-hidden className="flex gap-1">
        {HINT_STEPS.map((_, i) => <i key={i} className={`size-1.5 rounded-full ${i < used ? 'bg-act' : 'bg-act/25'}`} />)}
      </span>
    </button>
  )
}
