// The router. Four tabs live inside the Shell (phone tab bar / laptop rail). Every surface opens full screen, with no nav:
//   session (the daily 4 stations) · talk (احكي مع إيفا) · retell (جولة سريعة) · listen (اسمع واقرأ) · immerse ·
//   recall (راجع) · sounds (الأصوات) · map (خريطتي) · diagnose (اختبر مستواي). A brand-new learner meets FirstRun first.
// Write and Run are gone as routes (R3.8, R3.9): Retell and the prep panel replace them. خريطتي is the progress tab
// itself (R4.5); the level test returns to it.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { catchGlobalErrors, ERR_SAVED } from './lib/errlog'
import { analyse, serverStatus } from './lib/gemini'
import { onStorageFull } from './lib/prefs'
import { bankAnalysisPhrases } from './lib/runbank'
import { db } from './lib/db'
import { weekTheme } from './lib/learner'
import { applyLateAnalysis, lastRecovery, load, save, type State } from './lib/store'
import Home, { type SessionChoice } from './screens/Home'
import type { PracticeId } from './screens/Practice'
import { readFirstRun, shouldShowFirstRun, type FirstRunProfile } from './screens/firstRunProfile'
import { Boundary } from './shell/Boundary'
import { Shell, type Tab } from './shell/Shell'
import { onOpenWord, openWord, type WordReq } from './ui'
const Practice = lazy(() => import('./screens/Practice'))
const FirstRun = lazy(() => import('./screens/FirstRun'))
const Progress = lazy(() => import('./screens/Progress'))
const Settings = lazy(() => import('./screens/Settings'))
const SessionRunner = lazy(() => import('./session/SessionRunner'))
const LiveTalk = lazy(() => import('./live/LiveTalk'))
const Diagnostic = lazy(() => import('./learner/Diagnostic'))
const Immerse = lazy(() => import('./immerse/Immerse'))
const Stories = lazy(() => import('./read/Stories'))
const Recall = lazy(() => import('./review/Recall'))
const SoundsScreen = lazy(() => import('./pron/SoundsScreen'))
const Retell = lazy(() => import('./speak/Retell'))
const loadWordSheet = () => import('./WordSheet')
const WordSheet = lazy(loadWordSheet)
// Dev-only component gallery (/?gallery): tree-shaken out of production builds.
const Gallery = import.meta.env.DEV && new URLSearchParams(location.search).has('gallery') ? lazy(() => import('./dev/Gallery')) : null

type Task = 'session' | 'talk' | 'retell' | 'listen' | 'immerse' | 'recall' | 'fixes' | 'sounds' | 'diagnose'

export default function App() {
  return Gallery ? <Suspense fallback={null}><Gallery /></Suspense> : <Main />
}

/** Anything saved on this device already? (An old learner never sees FirstRun.) */
async function hasAnyData() {
  const counts = await Promise.all([db.calls.count(), db.attempts.count(), db.phrases.count(), db.progress.count(), db.diagnostics.count()])
  return counts.some(n => n > 0)
}

function Main() {
  const [state, setState] = useState<State>(load)
  const [tab, setTab] = useState<Tab>('home')
  const [task, setTask] = useState<Task | null>(null)
  const [session, setSession] = useState<{ short: boolean; choice: SessionChoice; key: number }>({ short: false, choice: {}, key: 0 })
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [toast, setToast] = useState('')
  const [welcomed, setWelcomed] = useState(() => !!readFirstRun())
  const dbData = useLiveQuery(hasAnyData, [])
  // The phoneme analyser (and its dictionary code) loads only when the learner turned it on.
  useEffect(() => { void import('./lib/pronModel').then(m => { if (m.soundsOn()) m.warmSounds() }).catch(() => {}) }, [])
  // A promise nobody caught: log it and say so softly, instead of failing silently.
  useEffect(() => catchGlobalErrors(() => setToast(ERR_SAVED)), [])
  // Storage safety (ADR-004): a full disk never crashes a screen, and a recovered copy is said out loud.
  useEffect(() => onStorageFull(() => setToast('الذاكرة مليانة وما تحفظش. صدّر نسخة من الإعدادات')), [])
  useEffect(() => {
    const r = lastRecovery()
    if (r !== 'none') setToast(r === 'last-good' ? 'رجّعنا آخر نسخة سليمة من تقدّمك' : 'ما قدرناش نقرا تقدّمك، حفظناه على جنب')
  }, [])
  useEffect(() => { serverStatus().then(j => setHasKey(!!j.hasKey)) }, [])
  // Call reviews queued while the AI was busy arrive without opening a call: on start and when the network is back.
  useEffect(() => {
    const drain = () => { void import('./lib/callreview').then(m => m.drainTalkReviews()).catch(() => {}) }
    drain()
    addEventListener('online', drain)
    return () => removeEventListener('online', drain)
  }, [])
  useEffect(() => { if (!toast || task === 'session') return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t) }, [toast, task])

  const update = (s: State) => { setState(s); save(s) }

  // Runs saved while the AI was busy (before Run became Retell) get analysed quietly in the background.
  useEffect(() => {
    if (task || !hasKey || !state.pendingAnalyses.length) return
    let cancelled = false
    ;(async () => {
      let s = state
      for (const p of state.pendingAnalyses) {
        try {
          const a = await analyse(s.model, p.level, p.ctx)
          if (cancelled) return
          await bankAnalysisPhrases(a.newPhrases ?? []) // phrases go to the one bank (ADR-005), not to the frozen State
          s = applyLateAnalysis(s, p.id, { ...a, newPhrases: [] })
          update(s)
          setToast('جولتك المحفوظة تحلّلت')
        } catch { break /* still busy: try again later */ }
      }
    })()
    return () => { cancelled = true }
  }, [task, hasKey])

  const open = (t: Task) => setTask(t)
  const exit = () => setTask(null)
  const start = (short: boolean, choice: SessionChoice) => { setSession(s => ({ short, choice, key: s.key + 1 })); setTask('session') }
  // No Web Speech (Firefox) is not a blocker: screens fall back to typing + the judge (ADR-001). The call needs the key.
  const can = (id: PracticeId) => (id === 'talk' || id === 'immerse' ? !!hasKey : true)

  // FirstRun (R3.10): only a brand-new learner — no saved FirstRun profile and nothing on this device yet.
  const firstRun = !welcomed && dbData === false && shouldShowFirstRun(state.history.length > 0)
  const welcome = (p: FirstRunProfile) => {
    if (!state.interests.trim() && p.interests.length) update({ ...state, interests: p.interests.join(', ') })
    setWelcomed(true)
    setTab('home')
  }

  const notice = hasKey === false
    ? <button onClick={() => { setTab('settings') }} className="rounded-[1.25rem] bg-ambush/10 px-4 py-2.5 text-start text-sm font-medium text-ambush">يلزم مفتاح Gemini المجاني قبل المكالمة. شوف <span className="en">.env.example</span></button>
    : null

  if (firstRun) {
    return (
      <Boundary where="firstrun" onBack={() => setWelcomed(true)}>
        <Suspense fallback={null}><FirstRun onDone={welcome} /></Suspense>
      </Boundary>
    )
  }

  return (
    <>
      {task ? (
        // Keyed by task: opening another surface starts with a fresh boundary. It sits outside Suspense to catch failed chunks.
        <Boundary key={task} where={task} onBack={exit}>
          <Suspense fallback={null}>
            <main className="h-dvh overflow-hidden">
              {task === 'session' ? <SessionRunner key={session.key} state={state} onSave={update} hasKey={!!hasKey} short={session.short} initial={session.choice}
                  onExit={exit} onCalibrate={() => setTask('diagnose')} />
                : task === 'talk' ? <LiveTalk state={state} onExit={exit} />
                : task === 'retell' ? <Retell topic={weekTheme() ?? undefined} interests={state.interests} onExit={exit} />
                : task === 'listen' ? <Stories state={state} onExit={exit} />
                : task === 'immerse' ? <Immerse state={state} onExit={exit} />
                : task === 'recall' ? <Recall onExit={exit} />
                : task === 'fixes' ? <Recall kinds={['fixes']} onExit={exit} />
                : task === 'sounds' ? <SoundsScreen onExit={exit} />
                : <Diagnostic state={state} onExit={exit} onMap={() => { exit(); setTab('progress') }} />}
            </main>
          </Suspense>
        </Boundary>
      ) : (
        <Shell tab={tab} onTab={setTab} onCall={() => open('talk')} canCall={!!hasKey}>
          <Boundary key={tab} where={tab} panel onBack={() => setTab('home')}>
            <Suspense fallback={null}>
              {tab === 'home' && <Home state={state} hasKey={!!hasKey} notice={notice} onStart={start} />}
              {tab === 'practice' && <Practice state={state} hasKey={!!hasKey} onOpen={open} can={can} />}
              {tab === 'progress' && <Progress state={state} onDiagnose={() => open('diagnose')} />}
              {tab === 'settings' && <Settings state={state} onSave={update} />}
            </Suspense>
          </Boundary>
        </Shell>
      )}
      {/* No toast over the daily session (R3.1): a message waits for the session to end. */}
      {toast && task !== 'session' && <div role="status" className="enter fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto w-fit rounded-full btn-glow bg-cta px-5 py-2.5 text-sm font-medium text-on-cta shadow-lg">{toast}</div>}
      <WordSheetHost />
    </>
  )
}

/**
 * The word card is lazy (ADR-014): it loads on the first tapped word, or when the browser is idle.
 * The tap that triggers the load is queued and replayed once the card listens, so the first tap is never lost.
 */
function WordSheetHost() {
  const [wanted, setWanted] = useState(false)
  const queued = useRef<WordReq | null>(null)
  const live = useRef(false)
  useEffect(() => onOpenWord(r => { if (live.current) return; queued.current = r; setWanted(true) }), [])
  useEffect(() => {
    const warm = () => { loadWordSheet().catch(() => { /* offline: the tap will retry */ }) }
    if (typeof requestIdleCallback !== 'function') { const t = setTimeout(warm, 3000); return () => clearTimeout(t) }
    const id = requestIdleCallback(warm, { timeout: 8000 })
    return () => cancelIdleCallback(id)
  }, [])
  if (!wanted) return null
  const ready = () => {
    live.current = true
    const r = queued.current
    queued.current = null
    if (r) openWord(r.word, r.context, { heard: r.heard, gloss: r.gloss, sounds: r.sounds })
  }
  const close = () => { live.current = false; setWanted(false) }
  // An overlay layer: the card is fixed anyway, and a failed chunk shows the crash card over the screen, not below it.
  return (
    <div className="pointer-events-none fixed inset-0 z-50 empty:hidden *:pointer-events-auto">
      <Boundary where="word" onBack={close}>
        <Suspense fallback={null}>
          <WordSheet />
          <Replay onReady={ready} />
        </Suspense>
      </Boundary>
    </div>
  )
}

/** Mounts right after WordSheet (sibling effects run in order), so the card is already subscribed when this fires. */
function Replay({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [])
  return null
}
