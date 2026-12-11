// «احكي مع إيفا» (06 §6.4, R3.4–R3.7): an open, learner-led voice call with Ava, then its review (= station 4).
//   menu   → TalkMenu: one big «احكي على أي حاجة», optional topics, and «اختار مشهد» (scenes + pressure) as the quiet
//            second row. «حضّر» (PlanPad) is an optional pre-call panel. With `start` the call opens straight away.
//   call   → TalkStage. The engine is picked by domain/talk/engine: Gemini Live (level A) or, silently, the turn-based
//            «مكالمة خفيفة» (level B) when Live can't start — never switched mid-call. Typed turns when there's no mic.
//            No correction on screen, no score, no sound (ADR-009): Ava recasts; her silent notes wait for the review.
//   review → ≤3 prompt-first fixes (say it better → reveal one GapCard), then a ResultFrame: what you said well, what
//            was saved to your bank, what Ava will remember, and «التالي: …».
import { useEffect, useMemo, useRef, useState } from 'react'
import { geminiLive, TOKEN_FRESH_MS } from '../adapters/gemini-live'
import { chainTalk } from '../adapters/chain-talk'
import { judge } from '../adapters/judge'
import { connectTalk, isLight, type EngineChoice, type EnginePref } from '../domain/talk/engine'
import { composeInstruction, composeTalk, canUpdateContext } from '../domain/talk/instruction'
import { HELP_CHIPS, NEW_TOPIC_CHIP, slowsPace, splitInterests, topicChips as buildTopicChips } from '../domain/talk/chips'
import { addUsed } from '../domain/talk/targets'
import type { HelpChipId, Pace, TalkMode, TalkSlots, TalkTopic, TopicChip } from '../domain/talk/talk.types'
import type { Turn } from '../domain/delivery/metrics'
import { isStuck, liveStats, PREFETCH_MS } from '../domain/delivery/live'
import { callMood, type Beat, type Mood } from '../domain/companion/mood'
import { REST, type MouthFrame } from '../lib/visemes'
import { callPhase, CALL_CAP_SEC, liveLeft } from '../domain/budget/budget'
import { nextPressure, SCENARIOS, type Pressure, type Scenario, type TurnSignal } from '../domain/roleplay/scenarios'
import { countFillers } from '../domain/delivery/metrics'
import { BANDS, type Band } from '../domain/learner/cefr'
import type { ThreadFact } from '../domain/session/thread'
import { themeOf } from '../domain/session/thread'
import { addPhrases, db, pickTargets, recordErrors, topErrors } from '../lib/db'
import { selectFacts } from '../lib/facts'
import { profile } from '../lib/learner'
import { getJSON, setJSON } from '../lib/prefs'
import { finishThought, keepTalking, KEEP_GOING } from '../lib/rescue'
import { setCallActive, sfx } from '../lib/sfx'
import { Recorder } from '../lib/speech'
import { liveBudget, noteLiveCall, usageToday } from '../lib/usage'
import { StructureRange, WordRange } from '../learner/WordRange'
import { SentenceCheck, useSentenceCheck, warmCorrectorIfCached } from '../learner/SentenceCheck'
import { toPractice, toRow, type Accuracy } from '../domain/learner/accuracy'
import { gapOf, mlrOf, pickCorrections, queueTalkReview, drainTalkReviews, repaired, runTalkReview, saveTalkCall, spokeIn, talkShare, wellSaidLocal, type CallReview, type Correction, type ReviewInput } from '../lib/callreview'
import type { Feedback, LiveOptions, LiveSession, TokenCheck } from '../ports/speech'
import { MicRecovery, useListen } from '../ui'
import { ResultFrame } from '../ui/ResultFrame'
import { TaskAction, TaskScreen } from '../ui/TaskScreen'
import { GapCard } from '../session/GapCard'
import { Illo, type IlloKind } from '../Illo'
import { Backdrop, Confetti, Scene, type Pastel } from '../art'
import Companion from '../companion/Companion'
import MimoBall, { type MimoColor } from '../companion/MimoBall'
import { RephraseList } from '../coach/Rephrase'
import { FactsSheet } from '../learner/FactsSheet'
import PlanPad, { TOPICS as PLAN_TOPICS, type Plan } from '../speak/PlanPad'
import { TalkMenu } from './TalkMenu'
import { TalkStage } from './TalkStage'
import { knownArabic, translateLine } from './translate'
import type { TalkCaption, TalkCastMember, TalkMicMode, TalkQuick, TalkScenario, TalkTopic as MenuTopic } from './talkStage.types'
import type { LiveTalkProps, TalkCallRow, TalkOutcome } from './Talk.types'
import type { State } from '../lib/store'

// ---------- prefs (the «⋯» sheet) ----------

const K = { engine: 'run.talk.engine', captions: 'run.talk.captions', calm: 'run.talk.calm', mic: 'run.talk.mic', tip: 'run.talk.tip' }
const enginePref = (): EnginePref => (getJSON<EnginePref>(K.engine, 'auto') === 'light' ? 'light' : 'auto')
/** Captions: on under B2 by default (06 §6.4), the learner's choice is kept. */
const captionsDefault = (band: Band | null) => getJSON<boolean | null>(K.captions, null) ?? !(band && BANDS.indexOf(band) >= BANDS.indexOf('B2'))

const PRESSURE_AR: Record<Pressure, string> = { 1: 'تسخين', 2: 'حقيقي', 3: 'ضغط عالي' }
const SCENE_ART: Record<Scenario['id'], { illo: IlloKind; tone: Pastel; en: string }> = {
  interview: { illo: 'briefcase', tone: 'sky', en: 'Job interview' },
  negotiation: { illo: 'trophy', tone: 'peach', en: 'Negotiation' },
  meeting: { illo: 'chat', tone: 'mint', en: 'Team meeting' },
  debate: { illo: 'flame', tone: 'pink', en: 'Debate' },
  pitch: { illo: 'bulb', tone: 'yellow', en: 'Investor pitch' },
  daily: { illo: 'coffee', tone: 'lilac', en: 'Everyday moment' },
}
const SCENE_COLOR: Record<Scenario['id'], MimoColor> = { interview: 'orange', negotiation: 'pink', meeting: 'mint', debate: 'yellow', pitch: 'lilac', daily: 'pink' }
/** Who you meet on stage in each scene (08 §4 ورقة «⋯»: coloured MimoBall characters; the meeting has three voices). */
const SCENE_CAST: Record<Scenario['id'], TalkCastMember[]> = {
  interview: [{ id: 'hm', nameAr: 'مديرة التوظيف', color: 'orange' }],
  negotiation: [{ id: 'client', nameAr: 'الطرف الثاني', color: 'pink' }],
  meeting: [{ id: 'lead', nameAr: 'مديرة المشروع', color: 'mint' }, { id: 'c1', nameAr: 'زميل', color: 'yellow' }, { id: 'c2', nameAr: 'زميلة', color: 'lilac' }],
  debate: [{ id: 'rival', nameAr: 'الخصم', color: 'yellow' }],
  pitch: [{ id: 'investor', nameAr: 'المستثمر', color: 'lilac' }],
  daily: [{ id: 'local', nameAr: 'واحد من البلاد', color: 'pink' }],
}
const PLAN_ILLO: IlloKind[] = ['coffee', 'briefcase', 'plane', 'pizza', 'house', 'film', 'compass', 'bulb']
const TONES: Pastel[] = ['sky', 'pink', 'mint', 'yellow', 'lilac', 'peach']
const CHIP_ILLO: Record<TopicChip['kind'], IlloKind> = { fact: 'pin', interest: 'heart', phrase: 'chat', new: 'compass' }

/** Everything the call needs to know about you, loaded once per screen (facts are marked used here, once). */
type Ctx = {
  band: Band | null
  interests: string
  targets: string[]
  mistakes: { said: string; better: string }[]
  weakWords: string[]
  knownWords: string[]
  facts: ThreadFact[]
  followUp: ThreadFact | null
}

type CallResult = {
  turns: Turn[]; feedback: Feedback[]; used: string[]; seconds: number; voicedMs: number; endedAt: number
  engine: EngineChoice['engine']; mode: TalkMode; topic: TalkTopic; pressure: Pressure | 0
  rescues: string[]; targets: string[]
}

const slotsFor = (ctx: Ctx, topic: TalkTopic, pace: Pace): TalkSlots => ({
  band: ctx.band, knownWords: ctx.knownWords, interests: ctx.interests, topic, pace,
  facts: ctx.facts, followUp: ctx.followUp, targets: ctx.targets, mistakes: ctx.mistakes, weakWords: ctx.weakWords,
})
const optsFor = (s: TalkSlots): LiveOptions => composeTalk(s)

function topicLabel(t: TalkTopic): { ar: string; illo: IlloKind } {
  if (t.kind === 'scene') return { ar: `${t.scene.titleAr} · ${PRESSURE_AR[t.pressure]}`, illo: SCENE_ART[t.scene.id].illo }
  if (t.kind === 'learner') return { ar: t.topic, illo: 'chat' }
  if (t.kind === 'source') return { ar: t.title ?? 'عن هذا', illo: 'books' }
  return { ar: 'اللي تبيه', illo: 'compass' }
}

// ---------- the screen ----------

type Phase =
  | { k: 'menu' }
  | { k: 'plan' }
  | { k: 'call'; topic: TalkTopic; n: number }
  | { k: 'review'; result: CallResult }

export default function LiveTalk({ state, onExit, start, next, onDone }: LiveTalkProps) {
  const [phase, setPhase] = useState<Phase>(() => (start ? { k: 'call', topic: start, n: 0 } : { k: 'menu' }))
  const [ctx, setCtx] = useState<Ctx | null>(null)
  const [token, setToken] = useState<TokenCheck | null>(null)
  const [scenePick, setScenePick] = useState<Scenario | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)

  // What Ava should know: the one level, bank targets, past mistakes, memory. Then any queued reviews run.
  useEffect(() => {
    let alive = true
    ;(async () => {
      const [p, errs, pick, known] = await Promise.all([
        profile(), topErrors(3), selectFacts().catch(() => ({ facts: [], followUp: null })),
        db.words.where('strength').aboveOrEqual(3).limit(60).toArray().then(ws => ws.map(w => w.word).slice(-20)).catch(() => [] as string[]),
      ])
      const phrases = await pickTargets(p.band, themeOf(null, state.interests)).catch(() => [])
      if (!alive) return
      setCtx({
        band: p.band, interests: state.interests,
        targets: phrases.map(x => x.text),
        mistakes: errs.map(e => ({ said: e.said, better: e.better })),
        weakWords: p.weakWords ?? [],
        knownWords: known,
        facts: pick.facts.map(f => ({ text: f.text, category: f.category })),
        followUp: pick.followUp ? { text: pick.followUp.text, category: pick.followUp.category } : null,
      })
    })()
    void drainTalkReviews()
    const online = () => { void drainTalkReviews() }
    addEventListener('online', online)
    return () => { alive = false; removeEventListener('online', online) }
  }, [state.interests])

  const liveOver = () => liveLeft(usageToday().liveSec, liveBudget()).over

  // The token is minted on mount for the open call and again every 50 s while you are on the menu (06 §6.4).
  const onMenu = phase.k === 'menu' || phase.k === 'plan'
  useEffect(() => {
    if (!ctx || !onMenu || enginePref() === 'light' || liveOver()) return
    let alive = true
    const mint = () => geminiLive.prepare?.(optsFor(slotsFor(ctx, { kind: 'open' }, getJSON(K.calm, false) ? 'slow' : 'natural'))).then(t => { if (alive) setToken(t) })
    void mint()
    const id = setInterval(() => void mint(), TOKEN_FRESH_MS)
    return () => { alive = false; clearInterval(id) }
  }, [ctx, onMenu])

  const call = (topic: TalkTopic) => { setScenePick(null); setPhase(p => ({ k: 'call', topic, n: (p.k === 'call' ? p.n : 0) + 1 })) }

  if (phase.k === 'plan') {
    return (
      <PlanPad level={ctx?.band ?? 'B1'} onBack={() => setPhase({ k: 'menu' })}
        onStart={pl => { setPlan(pl); call(pl.topic.trim() ? { kind: 'learner', topic: pl.topic.trim() } : { kind: 'open' }) }} />
    )
  }

  if (phase.k === 'call') {
    if (!ctx) return <Waiting />
    return (
      <Call key={phase.n} ctx={ctx} topic={phase.topic} token={token} plan={plan}
        onEnd={r => setPhase({ k: 'review', result: r })}
        onBack={() => (start ? onExit() : setPhase({ k: 'menu' }))} />
    )
  }

  if (phase.k === 'review') {
    return (
      <Review state={state} ctx={ctx} result={phase.result} next={next} onDone={onDone}
        onAgain={() => { setPlan(null); setPhase({ k: 'menu' }) }} onExit={onExit} />
    )
  }

  // ----- menu -----
  const topics: MenuTopic[] = [
    ...splitInterests(state.interests).slice(0, 2).map((t, i) => ({ id: `i:${t}`, ar: t, en: t, illo: 'heart' as IlloKind, tone: TONES[i % TONES.length] })),
    ...PLAN_TOPICS.slice(0, 4).map((t, i) => ({ id: `p:${t.en}`, ar: t.ar, en: t.en, illo: PLAN_ILLO[i], tone: TONES[(i + 2) % TONES.length] })),
  ].slice(0, 6)
  const scenarios: TalkScenario[] = SCENARIOS.map(s => ({ id: s.id, ar: s.titleAr, en: SCENE_ART[s.id].en, illo: SCENE_ART[s.id].illo, tone: SCENE_ART[s.id].tone }))
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  return (
    <div className="relative h-dvh overflow-hidden">
      <TalkMenu
        onStartOpen={() => call({ kind: 'open' })}
        topics={topics}
        onTopic={t => call({ kind: 'learner', topic: t.en ?? t.ar })}
        scenarios={scenarios}
        onScenario={s => setScenePick(SCENARIOS.find(x => x.id === s.id) ?? null)}
        onBack={onExit}
        greeting={ctx?.followUp ? 'إيفا تبي تسمع أخبارك' : undefined}
        disabledReason={offline ? 'المكالمة تحتاج إنترنت' : undefined} />
      <button type="button" onClick={() => setPhase({ k: 'plan' })}
        className="press absolute end-4 top-[max(.75rem,env(safe-area-inset-top))] z-20 flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-sheet ps-1.5 pe-4 text-sm font-bold shadow-[var(--desk-shadow)]">
        <Illo kind="pencil" size={28} tilt={-8} />حضّر قبل
      </button>
      {scenePick && <PressureSheet scene={scenePick} onClose={() => setScenePick(null)} onGo={p => call({ kind: 'scene', scene: scenePick, pressure: p })} />}
    </div>
  )
}

function Waiting() {
  return (
    <div className="hero grid h-dvh place-items-center rounded-none">
      <div className="flex flex-col items-center gap-3">
        <Companion mood="thinking" size={160} onBlue />
        <p role="status" className="font-bold">نجهّزوا المكالمة…</p>
      </div>
    </div>
  )
}

/** «اختار مشهد» → pressure lives here only (06 §6.4). */
function PressureSheet({ scene, onClose, onGo }: { scene: Scenario; onClose: () => void; onGo: (p: Pressure) => void }) {
  const [p, setP] = useState<Pressure>(1)
  return (
    <Sheet title={scene.titleAr} onClose={onClose}>
      <div className="flex items-center gap-3">
        {/* The scene's character: a coloured MimoBall (Ava herself stays blue). */}
        <MimoBall face="happy" color={SCENE_COLOR[scene.id]} size={64} label={null} />
        <p className="text-sm text-muted">{scene.descAr}</p>
      </div>
      <div role="radiogroup" aria-label="الضغط" className="flex rounded-full bg-card p-1">
        {([1, 2, 3] as Pressure[]).map(x => (
          <button key={x} type="button" role="radio" aria-checked={p === x} onClick={() => setP(x)}
            className={`press min-h-10 flex-1 cursor-pointer rounded-full text-sm font-semibold ${p === x ? 'bg-sheet text-act shadow-sm' : 'text-muted'}`}>{PRESSURE_AR[x]}</button>
        ))}
      </div>
      <button type="button" onClick={() => onGo(p)} className="press btn-glow min-h-12 w-full cursor-pointer rounded-full bg-cta font-bold text-on-cta">اتصل</button>
    </Sheet>
  )
}

/** A small bottom sheet (centred on a laptop). Esc / backdrop closes it. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-[1.75rem] bg-sheet p-0 text-ink shadow-[var(--float-shadow)] backdrop:bg-ink/40 md:m-auto md:w-[min(28rem,calc(100vw-2rem))] md:rounded-[1.75rem]">
      <div dir="rtl" className="no-bar flex max-h-[85dvh] flex-col gap-3 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-3">
          <h2 className="fun text-xl">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="سكّر" className="press grid size-10 cursor-pointer place-items-center rounded-full bg-card text-xl">×</button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[1.25rem] bg-card px-4 py-3">
      <span className="min-w-0"><span className="block font-semibold">{label}</span>{sub && <span className="block text-xs text-muted">{sub}</span>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-act)]" />
    </label>
  )
}

// ---------- the call ----------

type Status = 'connecting' | 'live' | 'reconnecting' | 'error'

function Call({ ctx, topic, token, plan, onEnd, onBack }: {
  ctx: Ctx; topic: TalkTopic; token: TokenCheck | null; plan: Plan | null
  onEnd: (r: CallResult) => void; onBack: () => void
}) {
  const [status, setStatus] = useState<Status>('connecting')
  const [attempt, setAttempt] = useState(0)
  // The on-device corrector loads during the call (only when already downloaded), ready for the review.
  useEffect(() => { warmCorrectorIfCached() }, [])
  const [choice, setChoice] = useState<EngineChoice | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [used, setUsed] = useState<readonly string[]>([])
  const [mood, setMood] = useState<Mood>('thinking')
  const [secs, setSecs] = useState(0)
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [listening, setListening] = useState(false) // level B: your turn is being recorded
  const [muted, setMuted] = useState(false)
  const [micMode, setMicMode] = useState<TalkMicMode>(() => getJSON<TalkMicMode>(K.mic, 'handsfree'))
  const [hint, setHint] = useState<{ en: string; ar?: string } | null>(() =>
    getJSON(K.tip, false) ? null : { en: 'Stuck? Say it in Arabic.', ar: 'تقدر تحكي بالعربي، وإيفا تعطيك الإنجليزي' })
  const [hintLoading, setHintLoading] = useState(false)
  const [captions, setCaptions] = useState(() => captionsDefault(ctx.band))
  const [calm, setCalm] = useState(() => getJSON(K.calm, false))
  const [light, setLight] = useState(() => enginePref() === 'light')
  const [more, setMore] = useState(false)
  const [factsOpen, setFactsOpen] = useState(false)
  const [pressure, setPressure] = useState<Pressure | 0>(topic.kind === 'scene' ? topic.pressure : 0)
  /** Arabic of Ava's lines, by English text, fetched on a tap (cached in translate.ts). */
  const [arOf, setArOf] = useState<Record<string, string | 'busy'>>({})

  const session = useRef<LiveSession | null>(null)
  const t0 = useRef(Date.now())
  const L = useRef({ turns: [] as Turn[], feedback: [] as Feedback[], used: [] as readonly string[], signals: [] as TurnSignal[], pressure: pressure, pace: (calm ? 'slow' : 'natural') as Pace, rescues: [] as string[] })
  const lastUpdate = useRef<number | null>(null)
  const ended = useRef(false)
  const warned = useRef(false)
  const beat = useRef<Beat | null>(null)
  const moodNow = useRef<Mood>('thinking')
  const levels = useRef<{ agent: number; you: number; mouth?: MouthFrame }>({ agent: 0, you: 0 })
  const [avaTalking, setAvaTalking] = useState(false)
  const talkingNow = useRef(false)
  const V = useRef({ you: 0, agent: 0, frame: 0, voicedMs: 0, turnMs: 0, pausing: false, listenAt: 0 })
  const engine = choice?.engine ?? null
  const mode: TalkMode = topic.kind === 'scene' ? 'scene' : topic.kind === 'source' ? 'qa' : 'open'

  // Your words as you speak (Live only: the turn-based engine owns its own recognizer), for the silent rescue.
  const ears = useListen({ enabled: status === 'live' && engine === 'live' })
  const partial = useRef('')
  const earsRef = useRef(ears)
  useEffect(() => { earsRef.current = ears; partial.current = ears.text })

  // No sound at all while talking (ADR-009). Every exit unmounts this.
  useEffect(() => { setCallActive(true); return () => setCallActive(false) }, [])
  // The «you can say it in Arabic» tip is a first-call thing: once a call has connected, it has been seen.
  useEffect(() => { if (status === 'live') setJSON(K.tip, true) }, [status])

  const slots = (pace: Pace, p: Pressure | 0 = L.current.pressure): TalkSlots =>
    slotsFor(ctx, topic.kind === 'scene' && p ? { ...topic, pressure: p } : topic, pace)

  /** A target was used: count it, and let Ava be proud a moment later (800 ms, so it never interrupts you). */
  const noteUsed = (hit: { said: string } | { reported: string }) => {
    const next = addUsed(L.current.used, ctx.targets, hit)
    if (next === L.current.used) return
    L.current.used = next
    setUsed(next)
    setTimeout(() => { beat.current = { kind: 'target', at: Date.now() } }, 800)
  }
  const lastYou = () => [...L.current.turns].reverse().find(t => t.who === 'you')

  useEffect(() => {
    let alive = true
    const offs: (() => void)[] = []
    setStatus('connecting')
    const state = { pref: (light ? 'light' : 'auto') as EnginePref, liveOver: liveLeft(usageToday().liveSec, liveBudget()).over, token }
    connectTalk({ live: geminiLive, chain: chainTalk }, optsFor(slots(L.current.pace)), state).then(({ session: s, choice: c }) => {
      if (!alive) { s.hangup(); return }
      session.current = s
      t0.current = Date.now()
      setChoice(c)
      setStatus('live')
      const inMode = s.input()
      setTyping(inMode === 'typing')
      if (c.engine === 'live') {
        const m = getJSON<TalkMicMode>(K.mic, 'handsfree')
        setMicMode(m)
        if (m !== 'handsfree') { s.setMuted(true); setMuted(true) }
      } else setMicMode('tap')
      offs.push(
        s.on('transcript', ch => {
          const T = L.current.turns
          const last = T.at(-1)
          if (last && last.who === ch.who) {
            last.text += /^\s/.test(ch.text) || /\s$/.test(last.text) || !/[.!?,]$/.test(last.text) ? ch.text : ` ${ch.text}`
            last.end = ch.at
          } else {
            if (last?.who === 'you') noteUsed({ said: last.text }) // your turn is final now
            T.push({ who: ch.who, text: ch.text, start: ch.at, end: ch.at })
          }
          setTurns([...T])
        }),
        s.on('feedback', f => { L.current.feedback.push(f) }), // silent: the review shows it (no face, no sound)
        s.on('target', p => noteUsed({ reported: p })),
        s.on('turn', () => { setListening(false); adapt() }),
        s.on('input', m => setTyping(m === 'typing')),
        s.on('reconnecting', () => { setStatus('reconnecting'); earsRef.current.reset(); partial.current = '' }),
        s.on('resumed', () => setStatus('live')),
        s.on('error', (msg, fatal) => { if (fatal) finishRef.current(); else console.warn('[talk]', msg) }),
      )
    }).catch(e => {
      if (!alive) return
      console.warn('[talk] could not start', e)
      setStatus('error')
    })
    return () => { alive = false; offs.forEach(f => f()); session.current?.hangup(); session.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one connection per attempt
  }, [attempt])

  // Levels, mood, the silent rescue — every frame through refs; the clock once a second.
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const s = session.current
      const t = Date.now()
      if (s) {
        const l = s.levels()
        levels.current = l
        const v = V.current
        const dt = v.frame ? Math.min(100, t - v.frame) : 0
        v.frame = t
        if (l.agent > 0.04) {
          if (v.agent < v.you || t - v.agent > 1500) { earsRef.current.reset(); partial.current = '' }
          v.agent = t; v.turnMs = 0
        }
        if (l.you > 0.06) v.you = t
        if (t - v.you < 400 && v.you > v.agent) { v.voicedMs += dt; v.turnMs += dt }
        if (s.engine === 'live') {
          const pausing = isStuck({ now: t, lastYouVoice: v.you, lastAgentVoice: v.agent, youVoicedMs: v.turnMs, partial: partial.current }, PREFETCH_MS)
          if (pausing !== v.pausing) { v.pausing = pausing; if (pausing) void rescue(false) }
        }
        const T = L.current.turns, lastTurn = T[T.length - 1]
        const agentLine = lastTurn?.who === 'agent' ? lastTurn.text : undefined
        const m = callMood({ connecting: status !== 'live', agent: l.agent, you: l.you, sinceYouSpokeMs: v.you > v.agent ? t - v.you : 99_999, beat: beat.current, now: t, agentLine })
        const talking = l.agent > 0.04
        if (talking !== talkingNow.current) { talkingNow.current = talking; setAvaTalking(talking) }
        if (m !== moodNow.current) { moodNow.current = m; setMood(m) }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const tick = setInterval(() => {
      if (!session.current) return
      const sec = Math.floor((Date.now() - t0.current) / 1000)
      setSecs(sec)
      const ph = callPhase(sec)
      if (ph === 'warn' && !warned.current) { warned.current = true; setHint({ en: 'One more minute.', ar: 'دقيقة وتخلص المكالمة، اختم كلامك' }) }
      if (ph === 'end') finishRef.current()
    }, 1000)
    return () => { cancelAnimationFrame(raf); clearInterval(tick) }
  }, [status])

  /** «ما لقيتش الكلمة؟» or a silent pause: one way to go on, shown, never spoken. Stats/list first, AI when it answers. */
  async function rescue(asked: boolean) {
    const said = partial.current.trim()
    const agentLast = [...L.current.turns].reverse().find(x => x.who === 'agent')?.text ?? ''
    if (asked) setHintLoading(true)
    const show = (opts: string[]) => {
      const en = opts.find(Boolean)
      if (!en) return
      if (!asked && !V.current.pausing) return
      setHint({ en: said && !/^[A-Z]/.test(en) ? `${said.split(/\s+/).slice(-3).join(' ')} ${en}` : en, ar: 'كمّل بيها' })
      if (!L.current.rescues.includes(en)) L.current.rescues.push(en)
    }
    try {
      const opts = said.split(/\s+/).length >= 2 ? await finishThought(said, agentLast) : await keepTalking(agentLast)
      show(opts)
    } catch { show(KEEP_GOING) } finally { if (asked) setHintLoading(false) }
  }

  /** Scenes only: the pressure dial after each of Ava's turns (instruction swaps stay ≤1 per 30 s). */
  function adapt() {
    if (topic.kind !== 'scene') return
    const C = L.current
    const mine = lastYou()
    if (!mine) return
    const words = mine.text.split(/\s+/).filter(Boolean).length
    const fillers = countFillers(mine.text).reduce((s, f) => s + f.count, 0)
    C.signals.push({ words, fillers, feedbacks: C.feedback.filter(f => f.at >= mine.start).length, seconds: (mine.end - mine.start) / 1000 })
    const p = nextPressure((C.pressure || 2) as Pressure, C.signals)
    if (p === C.pressure || !canUpdateContext(lastUpdate.current, Date.now())) return
    C.pressure = p; C.signals = []
    lastUpdate.current = Date.now()
    setPressure(p)
    session.current?.updateInstruction(composeInstruction(slots(C.pace, p)))
    beat.current = { kind: p > topic.pressure ? 'pressureUp' : 'pressureDown', at: Date.now() }
  }

  /** Pace changes («شوية بشوية», «هادئ») swap the instruction — only on a tap, at most once per 30 s. */
  function setPace(pace: Pace) {
    L.current.pace = pace
    if (!canUpdateContext(lastUpdate.current, Date.now())) return
    lastUpdate.current = Date.now()
    session.current?.updateInstruction(composeInstruction(slots(pace)))
  }

  const quick = (q: TalkQuick) => {
    const id: HelpChipId = q === 'repeat' ? 'again' : q === 'slower' ? 'slow' : 'arabic'
    const chip = HELP_CHIPS.find(c => c.id === id)
    if (!chip) return
    session.current?.sendText(chip.prompt)
    if (slowsPace(id)) setPace('slow')
  }

  // Mic: Live = full duplex (hands-free = mute/unmute; tap/hold = your turn, the second tap is «خلصت» = endTurn()).
  // Level B = turn by turn: tap to talk, tap again = «خلصت» (sends the turn). No mic → the typing bar.
  const micActive = engine === 'live' ? !muted : listening
  const startTurn = () => {
    const s = session.current
    if (!s) return
    if (typing) return
    s.startTurn()
    setMuted(false)
    if (s.engine === 'chain') { setListening(true); V.current.listenAt = Date.now() }
  }
  const endTurn = () => {
    const s = session.current
    if (!s) return
    s.endTurn()
    if (s.engine === 'chain') {
      setListening(false)
      if (V.current.listenAt > 0) V.current.voicedMs += Date.now() - V.current.listenAt
      V.current.listenAt = 0
    } else if (micMode !== 'handsfree') { s.setMuted(true); setMuted(true) }
  }
  const onMicToggle = () => {
    if (typing) return
    if (engine === 'live' && micMode === 'handsfree') { const v = !muted; session.current?.setMuted(v); setMuted(v); return }
    if (micActive) endTurn(); else startTurn()
  }
  const changeMicMode = (m: TalkMicMode) => {
    setMicMode(m); setJSON(K.mic, m)
    const s = session.current
    if (s?.engine === 'live') { const mute = m !== 'handsfree'; s.setMuted(mute); setMuted(mute) }
  }

  const sendTyped = () => {
    const t = draft.trim()
    if (!t || !session.current) return
    session.current.typeTurn(t)
    setDraft('')
  }

  const chips = useMemo(() => buildTopicChips({ facts: ctx.facts, followUp: ctx.followUp, interests: ctx.interests, targets: ctx.targets }), [ctx])
  const chipTap = (id: string) => {
    const c = id === NEW_TOPIC_CHIP.id ? NEW_TOPIC_CHIP : chips.find(x => x.id === id)
    if (c) session.current?.sendText(c.prompt)
  }

  const finishRef = useRef(() => {})
  finishRef.current = finish
  function finish() {
    if (ended.current) return
    ended.current = true
    const C = L.current
    const mine = lastYou()
    if (mine) C.used = addUsed(C.used, ctx.targets, { said: mine.text })
    const s = session.current
    const seconds = Math.round((Date.now() - t0.current) / 1000)
    if (s?.engine === 'live') noteLiveCall(seconds)
    s?.hangup()
    session.current = null
    onEnd({
      turns: C.turns.filter(t => t.text.trim()), feedback: C.feedback, used: [...C.used], seconds, voicedMs: Math.round(V.current.voicedMs),
      endedAt: Date.now(), engine: s?.engine ?? choice?.engine ?? 'chain', mode, topic, pressure: C.pressure, rescues: C.rescues, targets: ctx.targets,
    })
  }

  const caps: TalkCaption[] = turns.map((t, i) => {
    const en = t.text.trim()
    const ar = t.who === 'agent' ? arOf[en] ?? knownArabic(en) ?? undefined : undefined
    return { id: `${i}`, who: t.who === 'you' ? 'you' : 'noor', en, ar: ar === 'busy' ? undefined : ar, arBusy: ar === 'busy' }
  })
  /** Tap Ava's line → Arabic under it (one light call, cached). A failure just lets you tap again. */
  const translate = (c: TalkCaption) => {
    const en = c.en.trim()
    if (!en || arOf[en]) return
    setArOf(m => ({ ...m, [en]: 'busy' }))
    translateLine(en).then(
      ar => setArOf(m => ({ ...m, [en]: ar })),
      () => setArOf(m => { const n = { ...m }; delete n[en]; return n }),
    )
  }
  const label = topicLabel(topic)
  const toggleCaptions = (v: boolean) => { setCaptions(v); setJSON(K.captions, v) }
  const toggleCalm = (v: boolean) => { setCalm(v); setJSON(K.calm, v); setPace(v ? 'slow' : 'natural') }
  const toggleLight = (v: boolean) => { setLight(v); setJSON(K.engine, v ? 'light' : 'auto') } // the next call: never switched mid-call
  const closeHint = () => { setHint(null); setJSON(K.tip, true) }

  return (
    <div className="relative h-dvh overflow-hidden">
      <TalkStage
        status={status === 'error' ? 'error' : status}
        mood={mood}
        noorLevel={() => levels.current.agent}
        micLevel={() => levels.current.you}
        micMode={engine === 'chain' ? 'tap' : micMode}
        micActive={micActive}
        noorSpeaking={avaTalking}
        avaMouth={() => levels.current.mouth ?? REST}
        onMicToggle={onMicToggle}
        onMicDown={startTurn}
        onMicUp={endTurn}
        onMicModeChange={engine === 'live' ? changeMicMode : undefined}
        captions={caps}
        showCaptions={captions}
        hint={hint}
        hintLoading={hintLoading}
        onHintRequest={() => void rescue(true)}
        onHintClose={closeHint}
        elapsedSec={secs}
        capSec={callPhase(secs) === 'warn' ? CALL_CAP_SEC : undefined}
        topicLabel={label.ar}
        topicIllo={label.illo}
        topicChips={mode === 'open' ? chips.map(c => ({ id: c.id, ar: `${c.ar} ${c.topic}`.trim(), illo: CHIP_ILLO[c.kind] })) : undefined}
        onTopicChip={chipTap}
        onQuick={quick}
        lite={!!choice && isLight(choice)}
        onEnd={() => (status === 'error' ? onBack() : finish())}
        onRetry={() => setAttempt(a => a + 1)}
        onMore={() => setMore(true)}
        cast={topic.kind === 'scene' ? SCENE_CAST[topic.scene.id] : undefined}
        onCaptionTap={translate}
        typingSlot={typing && status === 'live' ? (
          // No mic: your turns are typed (same engine, same review), in the mic row's place.
          <form onSubmit={e => { e.preventDefault(); sendTyped() }} className="flex items-center gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} dir="ltr" lang="en" autoFocus enterKeyHint="send"
              aria-label="اكتب كلامك بالإنجليزي" placeholder="Type your answer…"
              className="en min-h-12 min-w-0 flex-1 rounded-full bg-card px-4 text-base outline-none ring-act focus:ring-2" />
            <button type="submit" disabled={!draft.trim()} className="press min-h-12 shrink-0 cursor-pointer rounded-full bg-cta px-5 font-bold text-on-cta disabled:opacity-50">ابعت</button>
          </form>
        ) : undefined} />

      {/* The shared mic dropped (unplugged, a phone call): it re-attaches by itself; this says so. */}
      {status === 'live' && !typing && <MicRecovery className="absolute inset-x-4 top-16 z-30 mx-auto max-w-md" />}

      {more && (
        <Sheet title="خيارات المكالمة" onClose={() => setMore(false)}>
          {mode === 'open' && status === 'live' && (
            <button type="button" onClick={() => { chipTap(NEW_TOPIC_CHIP.id); setMore(false) }}
              className="press flex min-h-12 cursor-pointer items-center gap-2 rounded-[1.25rem] bg-p-sky px-3 font-semibold">
              <Illo kind="compass" size={32} />موضوع جديد
            </button>
          )}
          <Toggle label="الكلام مكتوب" sub="تشوف كلامك وكلام إيفا" on={captions} onChange={toggleCaptions} />
          <Toggle label="هادئ" sub="إيفا تحكي بشوية وبكلمات أسهل" on={calm} onChange={toggleCalm} />
          {engine === 'live' && <Toggle label="اكتم المايك" on={muted} onChange={v => { session.current?.setMuted(v); setMuted(v) }} />}
          <Toggle label="مكالمة خفيفة" sub="دور بدور، أخف على النت. من المكالمة الجاية" on={light} onChange={toggleLight} />
          {plan && (plan.phrases.length > 0 || plan.notes.trim()) && (
            <div className="rounded-[1.25rem] bg-p-yellow p-3">
              <p className="mb-1 text-sm font-semibold">اللي حضّرته</p>
              {plan.notes.trim() && <p className="en mb-1 text-sm" dir="ltr" lang="en">{plan.notes}</p>}
              <ul className="flex flex-wrap gap-1.5" dir="ltr">
                {plan.phrases.map(p => <li key={p} lang="en" className="en rounded-full bg-sheet px-3 py-1 text-sm font-semibold">{p}</li>)}
              </ul>
            </div>
          )}
          <button type="button" onClick={() => { setMore(false); setFactsOpen(true) }}
            className="press flex min-h-12 cursor-pointer items-center gap-2 rounded-[1.25rem] bg-card px-3 font-semibold">
            <Illo kind="pin" size={32} />إيفا تتذكر…
          </button>
        </Sheet>
      )}
      <FactsSheet open={factsOpen} onClose={() => setFactsOpen(false)} />
      {/* Screen-reader only: used targets, quietly (no badge during the call). */}
      <p className="sr-only" aria-live="polite">{used.length ? `استعملت ${used.length} من عباراتك` : ''}{pressure ? ` · ${PRESSURE_AR[pressure as Pressure]}` : ''}</p>
    </div>
  )
}

// ---------- the review (station 4) ----------

function Review({ state, ctx, result: r, next, onDone, onAgain, onExit }: {
  state: State; ctx: Ctx | null; result: CallResult
  next?: LiveTalkProps['next']; onDone?: (o: TalkOutcome) => void
  onAgain: () => void; onExit: () => void
}) {
  const spoke = spokeIn(r.turns)
  const [rev, setRev] = useState<CallReview | null>(null)
  const [stage, setStage] = useState<'busy' | 'fix' | 'done'>(spoke ? 'busy' : 'done')
  const [saved, setSaved] = useState(0)
  const [factsN, setFactsN] = useState(0)
  const [queued, setQueued] = useState(false)
  const [fixes, setFixes] = useState<Correction[]>([])
  const [at, setAt] = useState(0)
  const [uptake, setUptake] = useState(0)
  const [factsOpen, setFactsOpen] = useState(false)
  const [borrowed, setBorrowed] = useState<number | null>(null)
  const outcome: TalkOutcome = { at: r.endedAt, mode: r.mode, engine: r.engine, seconds: r.seconds, spoke, targetsUsed: r.used }
  const label = topicLabel(r.topic)
  const mine = useMemo(() => r.turns.filter(t => t.who === 'you' && !t.typed).map(t => t.text), [r.turns])
  // Every sentence checked on this device: kept on the call row (mistake map, level) and used for the fixes
  // when the online coach can't answer.
  const accRef = useRef<Accuracy | null>(null)
  const accWait = useRef<{ p: Promise<void>; done: () => void } | null>(null)
  if (!accWait.current) { let done = () => {}; const p = new Promise<void>(res => { done = res }); accWait.current = { p, done } }
  const check = useSentenceCheck(mine, spoke, acc => {
    accRef.current = acc
    accWait.current?.done()
    void db.calls.where('at').equals(r.endedAt).modify(c => { (c as TalkCallRow).accuracy = toRow(acc) }).catch(() => {})
    // The most useful mistakes come back in the review as «صلّح جملتك».
    void recordErrors(toPractice(acc, r.feedback.map(f => f.said))).catch(() => {})
  })

  useEffect(() => { if (check.status === 'off' || check.status === 'done') accWait.current?.done() }, [check.status])
  /** The coach failed: give the on-device check a little time to supply the fixes instead. */
  const localFixes = async () => { await Promise.race([accWait.current?.p, new Promise(res => setTimeout(res, 15_000))]) }

  // The fixes are chosen once: a review that lands after «شوف اللي جاهز» fills the result, never the cards in hand.
  const chosen = useRef(false)
  const startFixes = (review: CallReview | null) => {
    if (chosen.current) return
    chosen.current = true
    // Ava's notes, then the coach's rephrasings, then the on-device corrector's (if it finished in time).
    const local = (accRef.current?.items ?? []).map(i => ({ said: i.said, native: i.better, register: 'casual' as const, whyAr: i.main.whyAr }))
    const list = pickCorrections(r.feedback, [...(review?.rephrasings ?? []), ...local])
    setFixes(list)
    setStage(list.length ? 'fix' : 'done')
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      // 1. Local first (works offline): the call row, notes → errors, used targets → Good.
      const row: TalkCallRow = {
        kind: 'talk', mode: r.mode, engine: r.engine, scenario: r.topic.kind === 'scene' ? r.topic.scene.id : r.mode,
        topic: r.topic.kind === 'learner' ? r.topic.topic : r.topic.kind === 'source' ? r.topic.title : undefined,
        at: r.endedAt, seconds: r.seconds, pressure: r.pressure, turns: r.turns, feedback: r.feedback, targets: r.targets, targetsUsed: r.used, voicedMs: r.voicedMs,
      }
      try {
        const owned = () => db.phrases.where('status').equals('owned').count()
        const before = await owned()
        if (await saveTalkCall(row)) {
          onDone?.(outcome)
          sfx((await owned()) > before ? 'earn' : r.used.length ? 'hit' : 'done') // the call's one sound, now
        }
      } catch (e) { console.warn('[review] save failed', e) }
      if (!spoke) return
      // 2. The coach, once. Failure → the queue; the local parts show now.
      const input: ReviewInput = {
        mode: r.mode, band: ctx?.band ?? null, turns: r.turns, corrections: r.feedback,
        scene: r.topic.kind === 'scene' ? r.topic.scene.role : undefined,
        topic: r.topic.kind === 'learner' ? r.topic.topic : r.topic.kind === 'source' ? r.topic.title : undefined,
      }
      const job = { at: r.endedAt, model: state.model, input }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { queueTalkReview(job); if (alive) setQueued(true); await localFixes(); if (alive) startFixes(null); return }
      try {
        const res = await runTalkReview(job)
        if (!alive) return
        setRev(res.review); setSaved(res.saved); setFactsN(res.facts)
        startFixes(res.review)
      } catch {
        queueTalkReview(job)
        if (alive) setQueued(true)
        await localFixes()
        if (alive) startFixes(null)
      }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per call
  }, [])

  const well = rev?.wellSaid?.length ? rev.wellSaid.map(w => ({ en: w.en, whyAr: w.whyAr })) : wellSaidLocal(r.turns, r.feedback, r.used).map(en => ({ en, whyAr: '' }))
  const stats = liveStats(r.turns, r.voicedMs)
  const goNext = next ? { label: next.label, onClick: () => next.onClick(outcome) } : { label: 'التالي: الرئيسية', onClick: onExit }

  if (stage === 'busy') {
    return (
      <TaskScreen label="مراجعة المكالمة"
        footer={<TaskAction><button type="button" onClick={() => startFixes(null)} className="press min-h-12 flex-1 cursor-pointer rounded-full font-semibold text-act ring-[1.5px] ring-line">شوف اللي جاهز</button></TaskAction>}>
        <div className="relative flex min-h-full flex-col items-center justify-center gap-4 text-center">
          <Scene name="talk" size={220} className="pointer-events-none absolute opacity-20" />
          <Companion mood="thinking" size={150} />
          <p role="status" className="fun text-xl">إيفا تراجع مكالمتك…</p>
          {well[0] && <p className="text-sm text-muted">قلت: <span className="en" dir="ltr" lang="en">“{well[0].en}”</span></p>}
        </div>
      </TaskScreen>
    )
  }

  if (stage === 'fix' && fixes.length) {
    return <Fixes fixes={fixes} well={well[0]} onUptake={() => setUptake(u => u + 1)}
      onDone={n => { setAt(0); setStage('done'); if (n) void db.calls.where('at').equals(r.endedAt).modify(c => { (c as { uptake?: number }).uptake = n }).catch(() => {}) }}
      at={at} setAt={setAt} />
  }

  const canSay = rev?.canSayNow?.length ? rev.canSayNow : [...r.used, ...(rev?.helped ?? []).map(h => h.en)]
  const didChunk = r.used[0] ?? rev?.canSayNow?.[0]
  const helped = rev?.helped ?? []
  const celebrate = r.used.length > 0 || uptake > 0
  return (
    <div className="relative">
      {celebrate && <Confetti />}
      <ResultFrame
        title={spoke ? 'مكالمة حلوة!' : 'خلصت المكالمة'}
        mood={spoke ? 'proud' : 'happy'}
        goal={r.topic.kind === 'open' ? 'حكيت مع إيفا على اللي تبيه' : `حكيت عن: ${label.ar}`}
        did={didChunk ? { chunk: didChunk } : { strategy: spoke ? 'حكيت بالإنجليزي من غير خوف' : 'جربت المكالمة' }}
        stats={stats.wpm ? { fluency: { wpm: stats.wpm, mlr: mlrOf(r.turns) } } : undefined}
        canSay={canSay}
        next={goNext}
        onOther={onAgain}
        details={
          <div className="space-y-4 text-start">
            {!spoke && <p className="text-sm text-muted">ما سمعتكش تحكي كفاية. المرة الجاية قول جملة كاملة، حتى لو بسيطة.</p>}
            {rev?.summaryAr && <p className="text-sm">{rev.summaryAr}</p>}
            {well.length > 0 && (
              <section>
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="star" size={24} />قلتها مزبوط</h3>
                <ul className="space-y-1.5">
                  {well.map(w => (
                    <li key={w.en} className="rounded-[1rem] bg-p-mint px-3 py-2">
                      <p className="en font-semibold" dir="ltr" lang="en">{w.en}</p>
                      {w.whyAr && <p className="text-xs text-ink/70">{w.whyAr}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {spoke && <SentenceCheck check={check} />}
            {spoke && <WordRange lines={mine} />}
            {spoke && <StructureRange lines={mine} />}
            <p className="text-sm text-muted">
              حكيت <span className="num font-semibold text-ink">{Math.round(talkShare(r.turns) * 100)}٪</span> من الكلام
              {r.targets.length > 0 && <> · استعملت <span className="num font-semibold text-ink">{r.used.length}</span> من <span className="num">{r.targets.length}</span> عبارات</>}
              {uptake > 0 && <> · صلّحت <span className="num font-semibold text-ink">{uptake}</span></>}
            </p>
            {(rev?.phrases.length || helped.length) ? (
              <section>
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-bold"><Illo kind="books" size={24} />عبارات لبنكك</h3>
                <p className="mb-1.5 text-xs text-muted">{saved ? `انحفظت ${saved} في بنك عباراتك، وبترجعلك في المراجعة.` : 'موجودة عندك من قبل.'}</p>
                <ul className="flex flex-wrap gap-1.5" dir="ltr">
                  {[...helped.map(h => ({ text: h.en, ar: h.ar })), ...(rev?.phrases ?? [])].map(p => (
                    <li key={p.text} title={p.ar} lang="en" className="en rounded-full bg-sheet px-3 py-1 text-sm font-semibold ring-[1.5px] ring-line">{p.text}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            {r.rescues.length > 0 && (
              <section>
                <h3 className="mb-1.5 text-sm font-bold">عبارات استلفتها</h3>
                <ul className="flex flex-wrap gap-1.5" dir="ltr">
                  {r.rescues.slice(0, 4).map(x => <li key={x} lang="en" className="en rounded-full bg-p-yellow px-3 py-1 text-sm">{x}</li>)}
                </ul>
                {borrowed === null ? (
                  <button type="button" className="press mt-1.5 min-h-10 cursor-pointer text-xs font-semibold text-act"
                    onClick={() => { setBorrowed(0); void addPhrases(r.rescues.slice(0, 4).map(x => ({ text: x.replace(/…$/, '').trim(), ar: '', source: 'help' as const }))).then(setBorrowed, () => setBorrowed(0)) }}>
                    زيدهم لبنكي
                  </button>
                ) : <p role="status" className="mt-1.5 text-xs text-muted">{borrowed ? `انحفظو ${borrowed} في بنكك` : 'في بنكك'}</p>}
              </section>
            )}
            {(rev?.facts?.length ?? 0) > 0 && (
              <section>
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="pin" size={24} />إيفا بتتذكر</h3>
                <ul className="space-y-1" dir="ltr">
                  {rev!.facts!.map(f => <li key={f.text} lang="en" className="en text-sm">• {f.text}</li>)}
                </ul>
                {factsN === 0 && <p className="text-xs text-muted">الذاكرة مطفية أو كانت محفوظة من قبل.</p>}
              </section>
            )}
            <button type="button" onClick={() => setFactsOpen(true)} className="press cursor-pointer text-sm font-semibold text-act">إيفا تتذكر… (شوف وامسح)</button>
            {rev?.nextFocusAr && <p className="rounded-[1rem] bg-p-sky px-3 py-2 text-sm"><b>المرة الجاية:</b> {rev.nextFocusAr}</p>}
            {queued && <p className="text-xs text-muted">المراجعة الكاملة بتكمل وحدها لما يرجع النت أو يفضى Gemini.</p>}
            {spoke && (
              <section>
                <h3 className="mb-1.5 text-sm font-bold">أي جملة قلتها، بأربع أساليب</h3>
                <RephraseList model={state.model} max={3}
                  sentences={r.turns.filter(t => t.who === 'you').flatMap(t => t.text.split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(x => x.split(/\s+/).length >= 4)}
                  context={r.topic.kind === 'scene' ? r.topic.scene.role : 'a friendly conversation'} />
              </section>
            )}
          </div>
        } />
      <FactsSheet open={factsOpen} onClose={() => setFactsOpen(false)} />
    </div>
  )
}

/** ≤3 fixes, prompt first: «قلت … جرّب تقولها أحسن» → one try (mic → the judge) → reveal ONE GapCard. «عدّي» reveals now. */
function Fixes({ fixes, well, at, setAt, onUptake, onDone }: {
  fixes: Correction[]; well?: { en: string; whyAr: string }; at: number; setAt: (n: number) => void
  onUptake: () => void; onDone: (uptake: number) => void
}) {
  const c = fixes[at]
  const [rec, setRec] = useState<'idle' | 'rec' | 'judging'>('idle')
  const [shown, setShown] = useState(false)
  const [ok, setOk] = useState<boolean | null>(null)
  const [count, setCount] = useState(0)
  const recorder = useRef<Recorder | null>(null)
  const gap = useMemo(() => gapOf(c.said, c.better), [c])

  useEffect(() => () => { void recorder.current?.stop().catch(() => {}) }, [])

  const reveal = (good: boolean | null) => {
    setOk(good); setShown(true)
    if (good) {
      onUptake(); setCount(n => n + 1); sfx('hit')
      if (gap.to.split(/\s+/).length <= 6) void addPhrases([{ text: gap.to, ar: c.whyAr, context: c.better, source: 'review' }]).catch(() => 0)
    }
  }
  const tryIt = async () => {
    if (rec === 'rec') {
      setRec('judging')
      const blob = await recorder.current?.stop().catch(() => null)
      recorder.current = null
      const heard = blob?.size ? await judge.hear(blob).then(h => h.text, () => '') : ''
      setRec('idle')
      reveal(heard ? repaired(heard, c.better, gap) : null)
      return
    }
    try { const r = new Recorder(); await r.start(); recorder.current = r; setRec('rec') } catch { reveal(null) }
  }
  const nextFix = () => {
    if (at + 1 >= fixes.length) { onDone(count); return }
    setAt(at + 1); setShown(false); setOk(null); setRec('idle')
  }

  return (
    <TaskScreen label="صلّح جملة" mic={rec === 'rec'}
      bar={
        <div className="flex items-center gap-2 py-3" aria-label={`جملة ${at + 1} من ${fixes.length}`}>
          {fixes.map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < at || (i === at && shown) ? 'bg-act' : i === at ? 'bg-act/40' : 'bg-line'}`} />)}
          <button type="button" onClick={() => onDone(count)} className="press ms-2 cursor-pointer text-sm font-semibold text-muted">تخطّى</button>
        </div>
      }
      footer={
        <TaskAction>
          {!shown ? (
            <>
              <button type="button" onClick={() => reveal(null)} disabled={rec !== 'idle'}
                className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line disabled:opacity-50">عدّي</button>
              <button type="button" onClick={() => void tryIt()} disabled={rec === 'judging'}
                className={`press btn-glow min-h-12 flex-1 cursor-pointer rounded-full px-6 font-bold text-on-cta ${rec === 'rec' ? 'bg-miss' : 'bg-cta'} disabled:opacity-60`}>
                {rec === 'rec' ? 'خلصت' : rec === 'judging' ? 'إيفا تسمع…' : 'قولها'}
              </button>
            </>
          ) : (
            <button type="button" autoFocus onClick={nextFix} className="press btn-glow min-h-12 flex-1 cursor-pointer rounded-full bg-cta px-6 font-bold text-on-cta">
              {at + 1 >= fixes.length ? 'كمّل' : 'الجملة الجاية'}
            </button>
          )}
        </TaskAction>
      }>
      <div className="relative flex min-h-full flex-col justify-center gap-4 py-3">
        <Backdrop tone="mint" style={{ opacity: .18 }} />
        {at === 0 && well && !shown && (
          <p className="relative rounded-[1.25rem] bg-p-mint px-4 py-2.5 text-sm">
            <b>قلتها مزبوط:</b> <span className="en" dir="ltr" lang="en">“{well.en}”</span>
          </p>
        )}
        {!shown ? (
          <article className="desk relative space-y-3 p-5">
            <div className="flex items-center gap-3">
              <MimoBall face={rec === 'rec' ? 'listening' : 'idle'} size={56} label={null} />
              <p className="fun text-lg">جرّب تقولها أحسن</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-muted">قلت</p>
              <p className="en text-lg leading-snug" dir="ltr" lang="en">{c.said}</p>
            </div>
            {c.whyAr && <p className="text-sm text-muted">{c.whyAr}</p>}
            <p className="text-xs text-muted">{rec === 'rec' ? 'نسمع فيك… اضغط «خلصت» لما تكمّل' : 'اضغط «قولها» وقول الجملة كاملة بطريقة أحسن.'}</p>
          </article>
        ) : (
          <div className="relative space-y-3">
            {ok === true && <p role="status" className="earn rounded-full bg-hit/10 px-4 py-2 text-center font-bold text-hit">صلّحتها بروحك!</p>}
            {ok === false && <p role="status" className="rounded-full bg-p-yellow px-4 py-2 text-center text-sm font-semibold">قريب! شوف الفرق واسمعها.</p>}
            <GapCard said={c.said} natural={c.better} gap={gap} />
          </div>
        )}
      </div>
    </TaskScreen>
  )
}
