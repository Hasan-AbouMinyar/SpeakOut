// Station 2 «اسمع وجرّب» (05 §B): one input source, line by line, at most 3 lines. Each line is heard once first
// (shadowing on first exposure only), then said aloud (SayLine, the one judge) — or typed when there is no Web Speech
// (ADR-001). Today's chunk is marked in the line (noticing); the Arabic meaning is shown up to B1, behind «المعنى» from B2.
// Story lines are evidence like in the library (words + attempts + progress); the mirror is practice only (ADR-005).
import { useEffect, useState } from 'react'
import { STORIES } from '../../content/stories'
import type { Line } from '../../content/types'
import type { Band } from '../../domain/learner/cefr'
import { translation } from '../../domain/session/week'
import { db, getProgress, recordWords, saveProgress } from '../../lib/db'
import type { InputPick } from '../../lib/learner'
import { useMicHealth } from '../../lib/mic'
import { speechSupported } from '../../lib/speech'
import { toWords } from '../../lib/text'
import { RATE, speak, stopSpeaking } from '../../lib/voice'
import SayLine, { type SayResult } from '../../read/SayLine'
import TypeLine, { type TypeResult } from '../../read/TypeLine'
import { TaskAction, TaskScreen } from '../../ui/TaskScreen'
import { markGap } from '../frame'
import { SessionBar } from './StationIntro'

export const INPUT_LINES = 3

type Loaded = { lines: Line[]; gloss: Record<string, string>; storyId: string | null; from: number; total: number }

async function load(pick: InputPick): Promise<Loaded> {
  if (pick.kind === 'mirror') return { lines: pick.lines.slice(0, INPUT_LINES).map(en => ({ en, ar: '' })), gloss: {}, storyId: null, from: 0, total: pick.lines.length }
  const story = STORIES.find(s => s.id === pick.id) ?? (await db.stories.get(pick.id))
  if (!story) return { lines: [], gloss: {}, storyId: null, from: 0, total: 0 }
  const p = await getProgress(story.id)
  const from = p.line >= story.lines.length ? 0 : p.line
  return { lines: story.lines.slice(from, from + INPUT_LINES), gloss: story.gloss, storyId: story.id, from, total: story.lines.length }
}

/** The first target chunk that appears in the line, if any. */
const chunkIn = (line: string, targets: readonly string[]) => targets.find(t => markGap(line, t))

export function InputStep({ pick, targets, band, onDone, onExit }: {
  pick: InputPick
  targets: readonly string[]
  band: Band | null
  onDone: () => void
  onExit: () => void
}) {
  const [data, setData] = useState<Loaded | null>(null)
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState<'hear' | 'say'>('hear')
  const [showAr, setShowAr] = useState(translation(band) === 'shown')
  const mic = useMicHealth().state
  const voice = speechSupported() && mic !== 'denied' && mic !== 'none'
  const pickKey = pick.kind === 'mirror' ? pick.lines.join('|') : pick.id

  useEffect(() => {
    let live = true
    load(pick).then(d => { if (live) setData(d) }, () => { if (live) setData({ lines: [], gloss: {}, storyId: null, from: 0, total: 0 }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickKey])

  const line = data?.lines[i]
  // Hear it once first (first exposure), then say it. Reduced motion is irrelevant here: this is audio.
  useEffect(() => {
    if (!line || phase !== 'hear') return
    let live = true
    speak(line.en).catch(() => {}).finally(() => { if (live) setPhase('say') })
    return () => { live = false; stopSpeaking() }
  }, [line, phase])

  // Nothing to read (an empty mirror, a missing story): the station is simply done.
  useEffect(() => { if (data && !data.lines.length) onDone() }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  async function next(evidence?: () => Promise<unknown>) {
    try { await evidence?.() } catch { /* evidence is best-effort: never block the session */ }
    if (data && i + 1 < data.lines.length) { setI(i + 1); setPhase('hear'); return }
    if (data?.storyId) {
      const p = await getProgress(data.storyId).catch(() => null)
      const end = data.from + data.lines.length
      if (p) await saveProgress({ ...p, line: end >= data.total ? data.total : end }).catch(() => {})
    }
    onDone()
  }

  const said = (r: SayResult) => next(data?.storyId && line ? async () => {
    await recordWords(toWords(line.en), new Set(r.judged ? r.wrong : []), 'say', r.judged ? r.heard : {})
    await db.attempts.add({ storyId: data.storyId!, line: data.from + i, mode: 'read', acc: r.score, wpm: r.wpm, wrong: r.wrong, at: Date.now(), judged: r.judged })
  } : undefined)
  const typed = (r: TypeResult) => next(data?.storyId && line ? async () => {
    await recordWords(toWords(line.en), new Set(r.wrongWords), 'type', r.typed)
    await db.attempts.add({ storyId: data.storyId!, line: data.from + i, mode: 'type', acc: r.acc, wpm: r.wpm, wrong: r.wrongWords, at: Date.now() })
  } : undefined)

  const chunk = line ? chunkIn(line.en, targets) : undefined
  const marked = line && chunk ? markGap(line.en, chunk) : null

  return (
    // SayLine opens its mic by itself on the say phase: decoration holds still from then on.
    <TaskScreen mic={phase === 'say' && voice && !!line} bar={<SessionBar step="input" onExit={() => { stopSpeaking(); onExit() }} />} label="اسمع وجرّب"
      footer={phase === 'hear' && line ? (
        <TaskAction>
          <button type="button" onClick={() => { stopSpeaking(); setPhase('say') }}
            className="press btn-glow min-h-12 w-full cursor-pointer rounded-full bg-cta px-6 text-lg font-bold text-on-cta md:max-w-sm">قولها توا</button>
        </TaskAction>
      ) : undefined}>
      {!line ? <p className="sr-only" role="status">نجهّزو السطر…</p> : (
        <section key={i} className="enter flex min-h-full flex-col justify-center gap-4 py-3">
          <p className="text-center text-sm font-semibold text-muted">سطر <span className="num">{i + 1}</span> من <span className="num">{data!.lines.length}</span></p>
          {chunk && (
            <p className="text-center text-sm text-muted">قطعة اليوم: <span className="en rounded-full bg-p-yellow px-3 py-0.5 font-semibold text-ink" dir="ltr" lang="en">{chunk}</span></p>
          )}
          {phase === 'hear' ? (
            <div className="desk flex flex-col items-center gap-3 p-5 text-center">
              <span className="text-sm font-semibold text-muted">اسمع…</span>
              <p className="en text-2xl leading-relaxed" dir="ltr" lang="en">
                {marked ? <>{marked[0]}<mark className="rounded bg-p-yellow px-1 text-ink">{marked[1]}</mark>{marked[2]}</> : line.en}
              </p>
              <button type="button" onClick={() => { void speak(line.en, { rate: RATE.slow }).catch(() => {}) }}
                className="press min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold text-act ring-[1.5px] ring-line">عاود بشوية</button>
            </div>
          ) : voice ? (
            <SayLine key={`s${i}`} text={line.en} gloss={data!.gloss} focus={chunk ? toWords(chunk)[0] : undefined} onDone={said} />
          ) : (
            <TypeLine key={`t${i}`} text={line.en} ar={line.ar} gloss={data!.gloss} showAr={showAr} onWord={() => {}} onDone={typed} />
          )}
          {line.ar && (voice || phase === 'hear') && (showAr
            ? <p className="text-center text-muted">{line.ar}</p>
            : <button type="button" onClick={() => setShowAr(true)} className="press mx-auto min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold text-act ring-[1.5px] ring-line">المعنى</button>)}
        </section>
      )}
    </TaskScreen>
  )
}
