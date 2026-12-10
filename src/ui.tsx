import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { contentLevel } from './domain/learner/mastery'
import { currentBand } from './lib/learner'
import { LiveSpeech, speechSupported, type ListenStatus } from './lib/speech'
import { isIOS, listenNotice, liveOff } from './domain/speech/recognition'
import { useMicHealth } from './lib/mic'
import { useCountdown } from './ui/useCountdown'
import { MIC_COPY } from './domain/mic/health'
import MimoBall from './companion/MimoBall'
import { setListening, sfx } from './lib/sfx'
import { align, splitMarked, toWords } from './lib/text'
import { speak, stopSpeaking, ttsSupported } from './lib/voice'
import type { RunLog } from './lib/store'
import { tier, type Tier, type WordSound } from './lib/phonemes'

// ---------- Word bus: any English word on screen can open the word card ----------

export type WordReq = { word: string; context: string; heard?: string; gloss?: string; sounds?: WordSound }
const wordListeners = new Set<(r: WordReq) => void>()
export const onOpenWord = (fn: (r: WordReq) => void) => { wordListeners.add(fn); return () => { wordListeners.delete(fn) } }
/** Open the word card. `heard` = what the judge heard you say instead; `gloss` = a known Arabic meaning. */
export const openWord = (word: string, context: string, extra: { heard?: string; gloss?: string; sounds?: WordSound } = {}) => {
  const w = word.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '')
  if (w) wordListeners.forEach(l => l({ word: w, context, ...extra }))
}

// ---------- Basics ----------

/** Back: a round white button. In RTL "back" points right, to where you came from. */
export const BackLink = ({ onClick, label = 'الرئيسية' }: { onClick: () => void; label?: string }) => (
  <button onClick={onClick} aria-label={`رجوع: ${label}`} title={label}
    className="press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-sheet text-ink shadow-[var(--desk-shadow)] ring-1 ring-line hover:bg-card">
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  </button>
)

/** Top of every task screen: round back button, the title centred, an optional thing on the other side. */
export function ScreenHeader({ title, onBack, backLabel, right, as: H = 'h1' }: { title: ReactNode; onBack: () => void; backLabel?: string; right?: ReactNode; as?: 'h1' | 'div' }) {
  return (
    <header className="mb-6 grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-3">
      <BackLink onClick={onBack} label={backLabel} />
      <H className="fun truncate text-center text-xl">{title}</H>
      <div className="flex justify-end">{right}</div>
    </header>
  )
}

/** A pill: filters, choices, tags. */
export function Chip({ on, onClick, children, className = '', role }: { on?: boolean; onClick?: () => void; children: ReactNode; className?: string; role?: 'radio' | 'tab' }) {
  return (
    <button type="button" onClick={onClick} role={role} aria-checked={role === 'radio' ? !!on : undefined} aria-selected={role === 'tab' ? !!on : undefined}
      className={`press inline-flex cursor-pointer items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? 'bg-act text-on-act ring-[1.5px] ring-act' : 'bg-sheet text-ink ring-[1.5px] ring-line hover:ring-act/40 hover:text-act'} ${className}`}>
      {children}
    </button>
  )
}

/** A small white tile with one figure (on the hero card or in a sheet). */
export function Stat({ icon, label, value, className = '' }: { icon?: ReactNode; label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[1.25rem] bg-sheet px-4 py-3 text-ink shadow-[var(--desk-shadow)] ${className}`}>
      <div className="flex items-center gap-1.5 text-sm text-muted">{icon}{label}</div>
      <div className="fun mt-0.5 text-2xl">{value}</div>
    </div>
  )
}

/** Progress (0–1) as a soft striped tube. */
export const Bar = ({ value, label, className = '' }: { value: number; label: string; className?: string }) => (
  <div className={`bar ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
  </div>
)

/** What Noor says: a white speech bubble with a tail pointing down to her. */
export const Bubble = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`relative w-fit max-w-[16rem] rounded-[1.25rem] bg-sheet px-4 py-2.5 text-[15px] font-semibold leading-snug text-ink shadow-[0_8px_20px_rgb(30_45_140/.12)] ${className}`}>
    {children}
    <span aria-hidden className="absolute -bottom-1.5 start-8 size-3.5 rotate-45 rounded-[3px] bg-sheet" />
  </div>
)

export function Btn({ children, onClick, kind = 'primary', disabled, className = '' }: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'listen'; disabled?: boolean; className?: string
}) {
  const base = 'press inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold disabled:bg-line disabled:text-muted disabled:shadow-none disabled:cursor-not-allowed cursor-pointer'
  const look = {
    primary: 'btn-glow bg-cta text-on-cta hover:brightness-105',
    ghost: 'bg-sheet text-act ring-[1.5px] ring-act/30 hover:bg-act-soft',
    danger: 'bg-sheet text-miss ring-[1.5px] ring-miss/40 hover:bg-miss/5',
    listen: 'bg-listen/10 text-listen hover:bg-listen/15',
  }[kind]
  return <button className={`${base} ${look} ${className}`} onClick={onClick} disabled={disabled}>{children}</button>
}

export const Card = ({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) => (
  <div className={`desk p-5 ${className}`} style={style}>{children}</div>
)

export function MicDot({ live }: { live: boolean }) {
  return <span className={`inline-block size-3 rounded-full transition-colors ${live ? 'bg-miss mic-live' : 'bg-line'}`} />
}

// MicOrb v2 lives in its own file (timer ring, thinking arc, silent-mic ring); re-exported so callers keep `from './ui'`.
export { MicOrb, type MicThink, type MicTimer } from './ui/MicOrb'
// The task frame (08 §2.1): one h-dvh shell, one inner scroll, one action zone.
export { TaskScreen, TaskAction, type TaskVariant } from './ui/TaskScreen'

/**
 * The one mic recovery card (MicHealth, ADR-001): shown on any screen while the shared mic is denied / lost / missing,
 * or when this screen's own recorder failed to start (`failed`). `onBack` = the mic came back, carry on.
 */
export function MicRecovery({ failed = false, onBack, className = '' }: { failed?: boolean; onBack?: () => void; className?: string }) {
  const { state, retry } = useMicHealth()
  const [busy, setBusy] = useState(false)
  if (state === 'ok' && !failed) return null
  const copy = MIC_COPY[state === 'ok' ? 'lost' : state]
  const again = async () => {
    setBusy(true)
    const ok = await retry()
    setBusy(false)
    if (ok) { sfx('ok'); onBack?.() }
  }
  return (
    <div role="alert" className={`enter flex items-center gap-4 rounded-[1.75rem] bg-p-peach p-4 text-ink shadow-[var(--desk-shadow)] ${className}`}>
      <MimoBall face="concerned" size={64} label={null} className="shrink-0" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="fun text-lg">{copy.title}</p>
        <p className="text-sm leading-relaxed text-ink/80">{copy.body}</p>
        <Btn onClick={again} disabled={busy} className="mt-1 min-h-10 px-5 py-2 text-sm">{busy ? 'نحاول…' : copy.action}</Btn>
      </div>
    </div>
  )
}

export const SpeakerIcon = ({ className = 'size-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
)

// ---------- The one level (ADR-006) ----------

/**
 * THE level for any screen: overall(mastery), live from the database (it moves as evidence lands).
 * `band` = null before any evidence; `content` = the story-shelf / prompt level. undefined while it loads.
 */
export function useLevel() {
  const band = useLiveQuery(() => currentBand(), [])
  // Same band → same object: screens key effects on it (the run asks the AI once, not on every render).
  return useMemo(() => (band === undefined ? undefined : { band, content: contentLevel(band) }), [band])
}

// ---------- The one mic line (ADR-001) ----------

/**
 * The ONLY way a screen opens the live recognizer. Owns the mic chimes (which are also sfx's "mic open" signal,
 * so outcome sounds wait while it listens) and closes everything on every stop path: disable, unmount, page change.
 * `phrases` bias the recognizer toward the line (on-device Chrome only) to help the reading cursor; when they are in
 * effect `biased` is true and screens must not colour or score from `text` (see track.ts liveView).
 */
let openListeners = 0
export function useListen({ enabled, phrases }: { enabled: boolean; phrases?: readonly string[] }) {
  const [text, setText] = useState('')
  const [segments, setSegments] = useState<string[]>([])
  const [status, setStatus] = useState<ListenStatus>(() => (speechSupported() ? 'off' : 'unsupported'))
  const [biased, setBiased] = useState(false)
  const ref = useRef<LiveSpeech | null>(null)
  const key = phrases?.join('\u0001') ?? ''
  const { state: micHealth } = useMicHealth()
  const [gen, setGen] = useState(0)
  // The recognizer was refused the mic and the learner fixed it on the recovery card: listen again.
  useEffect(() => { if (enabled && micHealth === 'ok' && status === 'denied') setGen(g => g + 1) }, [micHealth])
  useEffect(() => {
    if (!enabled) return
    setText(''); setSegments([]) // a new session starts empty: nothing from the last one can count
    const ls = new LiveSpeech((t, s) => { setText(t); setSegments(s); setBiased(ls.biased) },
      { phrases: key ? key.split('\u0001') : undefined, onStatus: setStatus })
    ls.start()
    ref.current = ls
    setBiased(ls.biased)
    openListeners++
    sfx('micOn') // the app's own chime: you always hear when it starts listening
    return () => {
      ls.stop()
      if (ref.current === ls) ref.current = null
      openListeners--
      sfx('micOff')
      if (openListeners > 0) setListening(true) // the listener this one covered (lib/speech stack) is live again
      // A failure stays on screen after the stop: it explains why nothing was heard.
      setStatus(s => (!speechSupported() ? 'unsupported' : liveOff(s) || s === 'denied' ? s : 'off'))
    }
  }, [enabled, key, gen])
  return { text, segments, status, biased, liveOff: liveOff(status), reset: () => ref.current?.reset() }
}
export type Listening = ReturnType<typeof useListen>

/** @deprecated Write.tsx only (it is deleted in R3.9). New screens use useListen. */
export function useLive(enabled: boolean) {
  const l = useListen({ enabled })
  return { ...l, error: l.status === 'on' || l.status === 'off' ? null : l.status }
}

/**
 * Under any listening screen: the shared recovery card while the mic is in trouble (a refused recognizer reports it there too),
 * and one calm line when only the live colours are off. Never a generic "use Chrome" banner.
 */
export function ListenNotice({ status, className = '' }: { status: ListenStatus; className?: string }) {
  const line = listenNotice(status, isIOS(navigator.userAgent, navigator.maxTouchPoints))
  return (
    <>
      <MicRecovery className={className} />
      {line && <p role="status" className={`text-sm text-muted ${className}`}>{line}</p>}
    </>
  )
}

// ---------- Results: one look per tier (ADR-008) ----------

/** Colour, words and sound of each outcome. The % stays secondary and neutral on ok and close. */
export const TIER_UI: Record<Tier, { chip: string; line: string }> = {
  ok: { chip: 'bg-hit/10 text-hit', line: 'مضبوطة!' },
  close: { chip: 'bg-ambush/10 text-ambush', line: 'قريبة! مرة ثانية؟' },
  miss: { chip: 'bg-miss/10 text-miss', line: 'مش بعد. اسمعها وعاود.' },
}
/** The outcome sound of a score (the guard in sfx keeps it quiet while a mic is open). */
export const tierSound = (t: Tier) => sfx(t)

/** A finished score: the tier's words in its colour, the % small and neutral beside it. */
export function TierBadge({ score, className = '' }: { score: number; className?: string }) {
  const t = tier(score)
  return (
    <span className={`inline-flex items-center gap-2 rounded-[.875rem] px-3 py-2 text-base font-bold ${TIER_UI[t].chip} ${className}`}>
      {TIER_UI[t].line}
      <span className="num text-sm font-medium text-muted">{Math.round(score * 100)}%</span>
    </span>
  )
}

/** Play a text with the reading model; reports the word being spoken. */
export function useReader() {
  const [at, setAt] = useState(-1)
  const [playing, setPlaying] = useState(false)
  useEffect(() => () => stopSpeaking(), [])
  const play = async (text: string, rate?: number) => {
    setPlaying(true)
    await speak(text, { rate, onWord: setAt })
    setPlaying(false)
    setAt(-1)
  }
  const stop = () => { stopSpeaking(); setPlaying(false); setAt(-1) }
  return { at, playing, play, stop }
}

/** "Listen" control: normal speed, or slow. */
export function Listen({ text, reader, label = 'اسمعها' }: { text: string; reader: ReturnType<typeof useReader>; label?: string }) {
  if (!ttsSupported()) return null
  return (
    <div className="inline-flex items-center gap-2">
      <Btn kind="listen" onClick={() => (reader.playing ? reader.stop() : reader.play(text))}>
        <SpeakerIcon /> {reader.playing ? 'وقّف' : label}
      </Btn>
      {!reader.playing && (
        <button onClick={() => reader.play(text, 0.6)} className="press cursor-pointer rounded-full px-4 py-3 text-sm font-semibold text-listen hover:bg-listen/5">ببطء</button>
      )}
    </div>
  )
}

export function Countdown({ seconds, running, onEnd }: { seconds: number; running: boolean; onEnd: () => void }) {
  const left = useCountdown(seconds, running, onEnd)
  const pct = left / seconds
  return (
    <div className="w-full">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" style={{ direction: 'ltr' }}>
        <div className={`h-full origin-left ${left < 10 ? 'bg-ambush' : 'bg-act'} transition-colors`} style={{ transform: `scaleX(${pct})` }} />
      </div>
      <div className="mt-2 text-sm text-muted"><span className="num">{Math.ceil(left)}</span> ثانية</div>
    </div>
  )
}

/** A tappable word that also works from the keyboard (Tab to it, Enter or Space opens its card). */
export const wordButton = (open: () => void) => ({
  role: 'button' as const,
  tabIndex: 0,
  // A mouse click doesn't leave focus on the word, so the typing screens keep their Space key.
  onClick: (e: React.MouseEvent<HTMLElement>) => { if (e.detail > 0) e.currentTarget.blur(); open() },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } },
})

/** Any English text, with every word tappable for its meaning and pronunciation. */
export function EnText({ text, className = '', reading = -1 }: { text: string; className?: string; reading?: number }) {
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <span className={`en ${className}`} dir="ltr" lang="en">
      {words.map((w, i) => (
        <span key={i} {...wordButton(() => openWord(w, text))} className={`word tappable ${i === reading ? 'reading' : ''}`}>{w}{' '}</span>
      ))}
    </span>
  )
}

/** Words of a marked line, in the exact order the reading model speaks them. */
export function lineWords(line: string) {
  const out: { word: string; display: string; piece: number }[] = []
  splitMarked(line).forEach((p, pi) => p.text.split(/\s+/).filter(Boolean).forEach(d => {
    const w = toWords(d)[0]
    if (w) out.push({ word: w, display: d, piece: pi })
  }))
  return out
}
export const lineSpeech = (line: string) => lineWords(line).map(t => t.display).join(' ')

/**
 * A line of English, coloured word by word as it is heard.
 * Phrase pieces ([[...]]) can be covered: shown as blanks with an English hint until said or revealed.
 * `reading` = index of the word the reading model is speaking now. Tap a word to open its card.
 */
export function ReadLine({ line, spoken, cover, hints, reading = -1 }: {
  line: string; spoken: string; cover?: boolean; hints?: Record<string, string>; reading?: number
}) {
  const pieces = splitMarked(line)
  const target = lineWords(line)
  const hit = align(target.map(t => t.word), toWords(spoken))
  const pieceDone = pieces.map((_, pi) => target.every((t, i) => t.piece !== pi || hit[i]))
  let lastHit = -1
  hit.forEach((h, i) => { if (h) lastHit = i })
  const sentence = target.map(t => t.display).join(' ')

  return (
    <div className="en en-display text-[2.3rem] font-semibold md:text-[3rem]" dir="ltr" lang="en">
      {pieces.map((p, pi) => {
        const covered = cover && p.phrase && !pieceDone[pi]
        if (covered) {
          return (
            <span key={pi} className="mx-2 inline-flex flex-col items-center align-bottom">
              <span className="mb-1 rounded-md border border-ambush/40 bg-ambush/10 px-2 py-0.5 text-sm font-medium tracking-normal text-ambush">
                {hints?.[p.text.toLowerCase()] || 'hint'}
              </span>
              <span className="text-line">{p.text.replace(/\S/g, '_')}</span>
            </span>
          )
        }
        return target.map((t, i) => t.piece !== pi ? null : (
          <span key={`${pi}-${i}`} {...wordButton(() => openWord(t.display, sentence))}
            className={`word tappable ${i === reading ? 'reading' : hit[i] ? (p.phrase ? 'text-hit underline decoration-hit/40 underline-offset-8' : 'text-ink') : i < lastHit ? 'text-miss' : 'text-ink/30'}`}>
            {t.display}{' '}
          </span>
        ))
      })}
    </div>
  )
}

/** Numbers that count up once when a result appears (rare moment → a bit of delight). */
export function CountUp({ value, decimals = 0, suffix = '' }: { value: number; decimals?: number; suffix?: string }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); return }
    const t0 = performance.now(), dur = 700
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur)
      setV(value * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <span className="num">{v.toFixed(decimals)}{suffix}</span>
}

export function Chart({ history }: { history: RunLog[] }) {
  const data = history.slice(-20)
  if (data.length < 2) return <p className="text-sm text-muted">يظهر الرسم بعد جولتين.</p>
  const W = 560, H = 140, P = 12
  const maxM = Math.max(6, ...data.map(d => d.mlr))
  const x = (i: number) => P + (i * (W - 2 * P)) / (data.length - 1)
  const yM = (v: number) => H - P - (v / maxM) * (H - 2 * P)
  const yU = (v: number) => H - P - v * (H - 2 * P)
  const line = (f: (d: RunLog) => number) => data.map((d, i) => `${x(i)},${f(d)}`).join(' ')
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: 'ltr' }}>
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="var(--color-line)" />
        <polyline points={line(d => yM(d.mlr))} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinejoin="round" />
        <polyline points={line(d => yU(d.upgrade))} fill="none" stroke="var(--color-hit)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
        {data.map((d, i) => <circle key={i} cx={x(i)} cy={yM(d.mlr)} r={3} fill="var(--color-ink)" />)}
      </svg>
      <div className="mt-2 flex gap-5 text-sm text-muted">
        <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-5 bg-ink" />كلمات بدون توقف</span>
        <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-hit" />نسبة الرقي</span>
      </div>
    </div>
  )
}
