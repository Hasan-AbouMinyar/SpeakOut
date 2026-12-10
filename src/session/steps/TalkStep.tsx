// Station 3 «احكي» when it is not the live call (05 §B, 06 §5.4). The session and the door now run the one Retell
// (speak/Retell.tsx) for retell; the retell mode below is kept for a standalone fallback only.
//   free   — one spoken turn on the week's theme (the 2-minute day, or no key). Targets are shown, never demanded.
//   retell — Retell ×3 (4/3/2): the same story three times, shorter each round (60/45/30 s under B2, 90/60/45 from B2),
//            20 s planning first, no correction between rounds. Speed and run length are compared with the last Retell.
// Both run on the one SpeakTask engine. The mic state reaches TaskScreen, so decoration holds still while you speak.
import { useRef, useState } from 'react'
import type { Band } from '../../domain/learner/cefr'
import { RETELL_PLAN_SECONDS, retellCompare, retellRounds, showWorkedExample, taskStyle } from '../../domain/session/week'
import { lastRetell, logRetell, noteWorkedSuccess, workedSuccesses } from '../../lib/learner'
import { logTypedTalk } from '../../live/soloTalk'
import { toWords } from '../../lib/text'
import { stopSpeaking } from '../../lib/voice'
import SpeakTask from '../../speak/SpeakTask'
import type { SpeakTake } from '../../speak/SpeakTask.types'
import WorkedExample, { WORKED } from '../../speak/WorkedExample'
import { TaskScreen } from '../../ui/TaskScreen'
import { LessonBar } from '../LessonBar'
import { SessionBar } from './StationIntro'

export type TalkStats = { wpm: number; mlr: number; compare?: { wpm: 'up' | 'flat'; mlr: 'up' | 'flat' } | null }

/** Speed and mean length of run from one take: the live ears' words, or the judge's when it answers within 4 s. */
export async function statsOf(take: SpeakTake): Promise<{ wpm: number; mlr: number } | null> {
  let text = take.live
  if (!toWords(text).length) {
    text = await Promise.race([take.answer().then(a => a.text), new Promise<string>(r => setTimeout(() => r(''), 4000))]).catch(() => '')
  }
  const n = toWords(text).length
  if (!n || take.seconds < 3) return null
  const runs = take.segments.filter(s => toWords(s).length).length || Math.max(1, text.split(/[.!?,;]+/).filter(s => toWords(s).length).length)
  return { wpm: Math.round(n / (take.seconds / 60)), mlr: Math.round((n / runs) * 10) / 10 }
}

function promptFor(theme: string | null, band: Band | null) {
  const t = theme?.trim()
  if (taskStyle(band) === 'opinion') return t ? `قول رأيك في «${t}»: شن يعجبك وشن لا، وليش.` : 'قول رأيك في حاجة صارت معاك هالأسبوع، وليش.'
  return t ? `احكيلي على «${t}»: حاجة صارت أو تبي تصير.` : 'احكيلي على يومك: شن درت وشن ناوي.'
}

export function TalkStep({ mode, theme, band, targets, short = false, standalone = false, onDone, onExit }: {
  mode: 'free' | 'retell'
  theme: string | null
  band: Band | null
  targets: readonly string[]
  short?: boolean
  /** Opened from a Practice door, not inside the session: its own one-segment bar. */
  standalone?: boolean
  onDone: (stats: TalkStats | null) => void
  onExit: () => void
}) {
  const [mic, setMic] = useState(false)
  const [round, setRound] = useState(0)
  const rounds = mode === 'retell' ? retellRounds(band) : [short ? 45 : 60]
  const results = useRef<({ wpm: number; mlr: number } | null)[]>([])
  const ar = promptFor(theme, band)
  // Read once per screen: the counter only changes when this screen ends.
  const [worked] = useState(() => showWorkedExample(workedSuccesses(), mode))

  async function took(take: SpeakTake | null) {
    setMic(false)
    if (!take) { finish(); return }
    // A typed turn still counts in «حكيت» (one solo db.calls row, kept out of fluency/grammar evidence).
    if (take.mode === 'text') void take.answer().then(a => logTypedTalk({ text: a.text, theme, targets }), () => {})
    const s = statsOf(take)
    if (round + 1 < rounds.length) { void s.then(x => { results.current[round] = x }); setRound(round + 1); return }
    results.current[round] = await s
    finish()
  }

  function finish() {
    const last = results.current.filter(Boolean).at(-1) ?? null
    if (mode === 'retell' && last) {
      const compare = retellCompare(last, lastRetell())
      logRetell({ at: Date.now(), ...last })
      noteWorkedSuccess('retell')
      onDone({ ...last, compare })
      return
    }
    if (last) noteWorkedSuccess('free')
    onDone(last)
  }

  return (
    <TaskScreen mic={mic} bar={standalone
      ? <LessonBar stops={1} at={0} endowed={false} onExit={onExit} guard={mic} label={mode === 'retell' ? 'الجولة السريعة' : 'احكي'} />
      : <SessionBar step="talk" onExit={onExit} guard={mic} />} label={mode === 'retell' ? 'جولة سريعة' : 'احكي'}>
      <section className="flex min-h-full flex-col justify-center gap-3 py-3">
        {mode === 'retell' && (
          <div role="group" className="flex items-center justify-center gap-2" aria-label={`الجولة ${round + 1} من ${rounds.length}`}>
            {rounds.map((sec, k) => (
              <span key={k} className={`rounded-full px-3 py-1 text-sm font-semibold ${k === round ? 'bg-cta text-on-cta' : k < round ? 'bg-p-mint text-ink' : 'bg-sheet text-muted ring-[1.5px] ring-line'}`}>
                <span className="num">{sec}</span> ث
              </span>
            ))}
          </div>
        )}
        {mode === 'retell' && round > 0 && <p className="text-center text-muted">نفس الحكاية، أقصر وأسرع. بلا تصحيح، كمّل بس.</p>}
        {/* Keyed by round: a fresh engine (and a fresh timer) each time. */}
        <SpeakTask key={`${mode}-${round}`} prompt={{ ar }} seconds={rounds[round]} minSeconds={mode === 'retell' ? Math.min(10, rounds[round] / 3) : 8}
          planSeconds={mode === 'retell' && round === 0 ? RETELL_PLAN_SECONDS : undefined} countdown={mode === 'retell' && round > 0}
          input={mode === 'retell' ? 'voice' : 'both'} hints={targets} ears skippable={mode === 'free'}
          onStart={() => { stopSpeaking(); setMic(true) }} onDone={took}>
          {worked && round === 0 && <WorkedExample text={WORKED[taskStyle(band)]} />}
          {targets.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <span className="text-sm text-muted">لو تقدر:</span>
              {targets.map(t => <span key={t} className="en rounded-full bg-p-yellow px-3 py-0.5 text-sm font-semibold text-ink" dir="ltr" lang="en">{t}</span>)}
            </div>
          )}
        </SpeakTask>
      </section>
    </TaskScreen>
  )
}
