// FirstRun (R3.10, 04 §3.4, 06 §FirstRun, 08 §FirstRun): a 4-step welcome, under 90 seconds.
// 1 goal (autonomy: the learner says why) → 2 comfort + daily anchor + up to 3 interests (Fogg anchor, low anxiety)
// → 3 friendly mic check (Mimo listens, nothing is scored) → 4 first tiny success: hear one phrase, say it once.
// The progress bar starts with step 1 already filled (goal gradient). Every animation has a reduced-motion fallback
// (index.css global rule + `.deco`). h-dvh, no page scroll; phone = one column, laptop = scene left / card right.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Backdrop, Confetti, Scene, type SceneName } from '../art'
import { Illo, type IlloKind } from '../Illo'
import { addFacts, normFact } from '../lib/facts'
import { micStream, useMicCheck, type MicState } from '../lib/mic'
import { useOnline } from '../lib/offline'
import { setJSON } from '../lib/prefs'
import { LiveSpeech, speechSupported } from '../lib/speech'
import { speak, stopSpeaking } from '../lib/voice'

// The saved profile and its readers live in firstRunProfile.ts, so the app shell can check it without loading this screen.
export * from './firstRunProfile'
import { ANCHOR_LINE, FIRST_RUN_KEY, type Anchor, type Comfort, type FirstRunGoal, type FirstRunProfile } from './firstRunProfile'

const GOALS: { id: FirstRunGoal; ar: string; sub: string; illo: IlloKind; tone: string }[] = [
  { id: 'talk', ar: 'نحكي مع الناس', sub: 'سوالف وصحاب', illo: 'chat', tone: 'var(--color-p-pink)' },
  { id: 'work', ar: 'الخدمة والشغل', sub: 'اجتماعات ومقابلات', illo: 'bag', tone: 'var(--color-p-blue)' },
  { id: 'study', ar: 'القراية', sub: 'جامعة وامتحانات', illo: 'bookOpen', tone: 'var(--color-p-yellow)' },
  { id: 'travel', ar: 'السفر', sub: 'مطار وفندق وطريق', illo: 'plane', tone: 'var(--color-p-mint)' },
]
const COMFORT: { id: Comfort; ar: string }[] = [
  { id: 'shy', ar: 'نتوتر شوية' },
  { id: 'some', ar: 'نفهم بس نتلخبط' },
  { id: 'okay', ar: 'مرتاح نوعاً ما' },
]
const ANCHORS: Anchor[] = ['coffee', 'work', 'night']
const INTERESTS: { en: string; ar: string }[] = [
  { en: 'football', ar: 'كورة' }, { en: 'technology', ar: 'تقنية' }, { en: 'business', ar: 'تجارة' }, { en: 'food', ar: 'أكل' },
  { en: 'movies', ar: 'أفلام' }, { en: 'cars', ar: 'سيارات' }, { en: 'health', ar: 'صحة' }, { en: 'games', ar: 'ألعاب' },
]
/** One short, high-frequency phrase per goal: easy to win (self-efficacy, 05). */
const PHRASE: Record<FirstRunGoal, string> = {
  talk: 'Nice to meet you.', work: "Let's get started.", study: "I'm learning English.", travel: 'Where is my hotel?',
}
const GOAL_FACT: Record<FirstRunGoal, string> = {
  talk: 'wants to speak English with people', work: 'wants English for work', study: 'wants English for studying', travel: 'wants English for travel',
}

/** Lenient match: at least half of the phrase's words were heard (a first try should almost always win). */
export function saidEnough(target: string, heard: string) {
  const t = normFact(target).split(' ').filter(Boolean)
  const h = new Set(normFact(heard).split(' '))
  return t.length > 0 && t.filter(w => h.has(w)).length * 2 >= t.length
}

const STEPS = 4

export default function FirstRun({ onDone }: { onDone: (profile: FirstRunProfile) => void }) {
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState<FirstRunGoal | null>(null)
  const [comfort, setComfort] = useState<Comfort | null>(null)
  const [anchor, setAnchor] = useState<Anchor>('coffee')
  const [interests, setInterests] = useState<string[]>([])
  const [mic, setMic] = useState<MicState | 'skipped'>('skipped')
  const online = useOnline()

  const scene: SceneName = step === 0 ? 'welcome' : step === 1 ? 'talk' : step === 2 ? 'speak' : 'listenTry'

  function finish(phrase: string, heard: boolean) {
    const p: FirstRunProfile = { goal: goal ?? 'talk', comfort: comfort ?? 'some', anchor, interests, mic, phrase, heard, at: Date.now() }
    setJSON(FIRST_RUN_KEY, p)
    void addFacts([{ text: GOAL_FACT[p.goal], category: 'goal' }, ...interests.map(i => ({ text: `likes ${i}`, category: 'like' }))], 'firstrun').catch(() => {})
    onDone(p)
  }

  return (
    <div dir="rtl" data-mic={step >= 2 ? 'open' : undefined} className="relative flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      <Backdrop tone="sky" accent="peach" />
      <header className="relative z-10 flex items-center gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="خطوات البداية" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className="h-2.5 flex-1 rounded-full transition-colors duration-300" style={{ background: i <= step ? 'var(--color-cta)' : 'var(--color-line)' }} />
          ))}
        </div>
        {step > 0 && step < 3 && <button type="button" onClick={() => setStep(s => s - 1)} className="press min-h-11 rounded-full px-3 text-sm text-muted">رجوع</button>}
      </header>
      {!online && <p role="status" className="relative z-10 mx-5 mt-2 rounded-2xl bg-p-peach px-4 py-2 text-sm">مافيش نت توا. تقدر تكمّل، وتقدّمك محفوظ على جهازك.</p>}

      <main className="relative z-10 mx-auto grid min-h-0 w-full max-w-5xl flex-1 grid-rows-[minmax(0,0.8fr)_auto] items-center gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:grid-rows-1 md:gap-10">
        <div key={scene} className="enter flex min-h-0 items-center justify-center md:h-full">
          <div className="w-full max-w-[min(100%,56dvh)]"><Scene name={scene} size="100%" /></div>
        </div>
        <section key={step} className="enter flex min-h-0 max-h-full flex-col gap-3 overflow-y-auto overscroll-contain py-1">
          {step === 0 && <GoalStep value={goal} onPick={g => { setGoal(g); setStep(1) }} />}
          {step === 1 && (
            <ComfortStep comfort={comfort} setComfort={setComfort} anchor={anchor} setAnchor={setAnchor}
              interests={interests} setInterests={setInterests} onNext={() => setStep(2)} />
          )}
          {step === 2 && <MicStep onNext={m => { setMic(m); setStep(3) }} />}
          {step === 3 && <FirstWin phrase={PHRASE[goal ?? 'talk']} micOk={mic === 'ok'} onDone={finish} />}
        </section>
      </main>
    </div>
  )
}

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <h1 className="fun text-2xl leading-snug md:text-3xl">{children}</h1>
      {sub && <p className="mt-1 text-sm text-muted md:text-base">{sub}</p>}
    </div>
  )
}

function Cta({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="press btn-glow min-h-12 w-full cursor-pointer rounded-full bg-cta px-6 text-lg font-semibold text-on-cta disabled:opacity-40">
      {children}
    </button>
  )
}

function Chip({ on, children, onClick }: { on: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`press min-h-11 rounded-full border-2 px-4 text-sm font-medium transition-colors ${on ? 'border-cta bg-cta text-on-cta' : 'border-line bg-card'}`}>
      {children}
    </button>
  )
}

function GoalStep({ value, onPick }: { value: FirstRunGoal | null; onPick: (g: FirstRunGoal) => void }) {
  return (
    <>
      <Title sub="دقيقة وحدة ونبدو. تقدر تبدّل أي حاجة بعدين.">أهلاً بيك! شن تبي من الإنجليزي؟</Title>
      <div className="stagger grid grid-cols-2 gap-3">
        {GOALS.map(g => (
          <button key={g.id} type="button" aria-pressed={value === g.id} onClick={() => onPick(g.id)}
            className="fun-card press min-h-24 cursor-pointer pe-14 md:min-h-28" style={{ background: g.tone }}>
            <span className="block text-base font-bold md:text-lg">{g.ar}</span>
            <span className="block text-xs opacity-75">{g.sub}</span>
            <span className="illo-pop"><Illo kind={g.illo} size={64} tilt={-6} /></span>
          </button>
        ))}
      </div>
    </>
  )
}

function ComfortStep({ comfort, setComfort, anchor, setAnchor, interests, setInterests, onNext }: {
  comfort: Comfort | null; setComfort: (c: Comfort) => void; anchor: Anchor; setAnchor: (a: Anchor) => void
  interests: string[]; setInterests: (i: string[]) => void; onNext: () => void
}) {
  const toggle = (en: string) => setInterests(interests.includes(en) ? interests.filter(i => i !== en) : interests.length < 3 ? [...interests, en] : interests)
  return (
    <>
      <Title sub="عادي تماماً. هنا ما فيش علامات ولا أحد يحكم عليك.">كيف تحس لما تحكي إنجليزي؟</Title>
      <div className="flex flex-wrap gap-2">{COMFORT.map(c => <Chip key={c.id} on={comfort === c.id} onClick={() => setComfort(c.id)}>{c.ar}</Chip>)}</div>
      <p className="mt-1 text-sm font-semibold">وقتك اليومي (دقيقتين بس):</p>
      <div className="flex flex-wrap gap-2">{ANCHORS.map(a => <Chip key={a} on={anchor === a} onClick={() => setAnchor(a)}>{ANCHOR_LINE[a]}</Chip>)}</div>
      <p className="mt-1 text-sm font-semibold">يهمّك <span className="text-muted font-normal">(اختار لين 3، اختياري)</span>:</p>
      <div className="flex flex-wrap gap-2">{INTERESTS.map(i => <Chip key={i.en} on={interests.includes(i.en)} onClick={() => toggle(i.en)}>{i.ar}</Chip>)}</div>
      <Cta onClick={onNext} disabled={!comfort}>كمّل</Cta>
    </>
  )
}

function Pill({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  const bg = ok === null ? 'var(--color-card)' : ok ? 'var(--color-tint-hit)' : 'var(--color-tint-miss)'
  return (
    <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium" style={{ background: bg }}>
      <span aria-hidden>{ok === null ? '…' : ok ? '✓' : '✕'}</span>{children}
    </span>
  )
}

function MicStep({ onNext }: { onNext: (m: MicState | 'skipped') => void }) {
  const [asked, setAsked] = useState(false)
  const [failed, setFailed] = useState(false)
  const check = useMicCheck(asked && !failed)
  const online = useOnline()
  const sr = speechSupported()

  function ask() {
    setAsked(true)
    setFailed(false)
    micStream().catch(() => setFailed(true))
  }
  const bad = failed || (asked && check.state !== 'ok')
  const why = check.state === 'denied' ? 'المتصفح منع المايك. افتح القفل جنب العنوان وخلّي المايك «مسموح».'
    : check.state === 'none' ? 'ما لقيناش مايك. ركّب سمّاعة فيها مايك وعاود.'
    : 'المايك وقف. جرّب مرة ثانية.'

  return (
    <>
      <Title sub="بس نتأكدو إنه يسمعك. ما فيش تقييم هنا.">نجرّبو المايك؟</Title>
      <div className="flex flex-wrap gap-2" aria-label="حالة الجهاز">
        <Pill ok={!asked ? null : !bad}>المايك</Pill>
        <Pill ok={sr}>فهم الكلام</Pill>
        <Pill ok={online}>النت</Pill>
      </div>
      {!asked && <Cta onClick={ask}>افتح المايك</Cta>}
      {asked && !bad && (
        <div data-mic="open" className="fun-card flex flex-col items-center gap-3" style={{ background: 'var(--color-p-lilac)' }}>
          <div className="flex h-16 items-end gap-1.5" aria-hidden>
            {check.bars.map((b, i) => (
              <span key={i} className="w-3 rounded-full bg-cta transition-[height] duration-100" style={{ height: `${12 + b * 52}px` }} />
            ))}
          </div>
          <p role="status" className="text-center font-semibold">{check.heard ? 'سمعتك! المايك يخدم.' : 'قول أي حاجة… حتى «أهلاً».'}</p>
        </div>
      )}
      {asked && bad && (
        <div role="alert" className="fun-card flex flex-col gap-2" style={{ background: 'var(--color-p-peach)' }}>
          <p className="text-sm">{why}</p>
          <button type="button" onClick={() => { setFailed(false); check.retry().then(ok => setFailed(!ok)) }} className="press min-h-11 rounded-full bg-card px-4 text-sm font-semibold">عاود</button>
        </div>
      )}
      {asked && !bad && <Cta onClick={() => onNext('ok')} disabled={!check.heard}>تمام، كمّل</Cta>}
      <button type="button" onClick={() => onNext(bad && check.state !== 'ok' ? check.state : 'skipped')} className="press min-h-11 self-center px-3 text-sm text-muted underline">
        كمّل بلا مايك توا
      </button>
    </>
  )
}

function FirstWin({ phrase, micOk, onDone }: { phrase: string; micOk: boolean; onDone: (phrase: string, heard: boolean) => void }) {
  const [phase, setPhase] = useState<'ready' | 'listening' | 'won'>('ready')
  const [heard, setHeard] = useState(false)
  const [text, setText] = useState('')
  const rec = useRef<LiveSpeech | null>(null)
  const check = useMicCheck(micOk && phase === 'listening')
  const online = useOnline()
  // Browser recognition (Chrome) needs the internet; offline, a held voice is the signal.
  const sr = micOk && online && speechSupported()

  useEffect(() => () => { rec.current?.stop(); stopSpeaking() }, [])

  function win(byVoice: boolean) {
    rec.current?.stop()
    rec.current = null
    setHeard(byVoice)
    setPhase('won')
  }

  // Without a recognizer, a sustained voice for the phrase's length is enough (no score on a first try).
  useEffect(() => { if (phase === 'listening' && !sr && check.heard) win(true) }, [phase, sr, check.heard])

  function listen() {
    stopSpeaking()
    setText('')
    setPhase('listening')
    if (!sr) return
    const r = new LiveSpeech(t => { setText(t); if (saidEnough(phrase, t)) win(true) }, { phrases: [phrase] })
    rec.current = r
    r.start()
  }

  if (phase === 'won') {
    return (
      <div className="relative flex flex-col gap-3">
        <Confetti />
        <div className="flex items-center gap-3">
          <Scene name="finish" size={96} />
          <Title sub={heard ? 'أول جملة بالإنجليزي، وبصوتك. هكي نبدو كل يوم: خطوة صغيرة.' : 'قلتها لنفسك، وهذا يحسب. المايك نصلّحوه بعدين من الإعدادات.'}>قلتها!</Title>
        </div>
        <p dir="ltr" className="en en-display rounded-2xl bg-card px-4 py-3 text-xl">{phrase}</p>
        <p className="text-sm text-muted">نبنيو خطتك على حسب اختياراتك…</p>
        <Cta onClick={() => onDone(phrase, heard)}>يلا نبدو</Cta>
      </div>
    )
  }

  return (
    <>
      <Title sub="اسمعها، وبعدين قولها مرة وحدة. مش لازم تكون كاملة.">أول جملة ليك</Title>
      <div className="fun-card flex items-center gap-3" style={{ background: 'var(--color-p-yellow)' }}>
        <p dir="ltr" className="en en-display flex-1 text-2xl">{phrase}</p>
        <button type="button" onClick={() => void speak(phrase).catch(() => {})} aria-label="اسمع الجملة"
          className="press grid size-12 shrink-0 place-items-center rounded-full bg-card"><Illo kind="ear" size={34} /></button>
      </div>
      {phase === 'listening' && micOk && (
        <div data-mic="open" role="status" className="flex flex-col items-center gap-1 text-center">
          <span className="mic-live grid size-16 place-items-center rounded-full bg-cta"><Illo kind="mic" size={40} /></span>
          <span className="text-sm font-semibold">نسمع فيك…</span>
          {text && <span dir="ltr" className="en text-sm text-muted">{text}</span>}
        </div>
      )}
      {micOk && phase === 'ready' && <Cta onClick={listen}>قولها</Cta>}
      {micOk && phase === 'listening' && (
        <button type="button" onClick={() => win(!!text || check.heard)} className="press min-h-11 self-center px-3 text-sm text-muted underline">قلتها</button>
      )}
      {!micOk && <Cta onClick={() => win(false)}>قلتها بصوت عالي</Cta>}
    </>
  )
}
