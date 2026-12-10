// MicOrb v2 (08 §2.5): the app's microphone button. A white disc; a halo that grows with your voice and turns violet
// while it listens; a red dashed ring + «المايك ساكت» when nothing comes in (MicHealth, or 4 s of silence).
// Optional, only when the caller asks: a peach timer ring with up to 3 round dots (Retell ×3, times per level come from
// the caller; no text during a round), and a lilac thinking arc (10–20 s, skippable: tap the orb) before a Talk task or
// the first Retell round. Exercises and reviews record at once and use neither.
// Nothing here is `.deco`: the halo and rings are the signal that may still move while the mic is open.
import { useEffect, useRef, useState } from 'react'
import { useMicHealth, useMicLevel } from '../lib/mic'
import { useCountdown } from './useCountdown'

export type MicTimer = {
  /** Seconds of each round, in order (≤3 rounds), e.g. [60, 45, 30]. */
  seconds: readonly number[]
  /** The current round, 0-based. */
  round: number
  running: boolean
  onEnd?: () => void
}
export type MicThink = { seconds: number; onDone: () => void }

/** Input above this level counts as voice. */
const VOICE = 0.06
const SILENT_MS = 4000

/** True once the open mic has heard nothing for `ms`. */
function useSilence(on: boolean, level: number, ms = SILENT_MS) {
  const last = useRef(0)
  const [silent, setSilent] = useState(false)
  useEffect(() => { if (level > VOICE) last.current = Date.now() }, [level])
  useEffect(() => {
    if (!on) return
    last.current = Date.now()
    const id = setInterval(() => setSilent(Date.now() - last.current > ms), 500)
    return () => { clearInterval(id); setSilent(false) }
  }, [on, ms])
  return on && silent
}

/** A circle drawn as a ring, filled to `frac` (0–1) clockwise from the top. */
function Ring({ r, frac, className, dashed }: { r: number; frac: number; className: string; dashed?: boolean }) {
  const c = 2 * Math.PI * r
  return (
    <circle cx="50" cy="50" r={r} fill="none" strokeWidth={dashed ? 3 : 5} strokeLinecap="round" className={className}
      strokeDasharray={dashed ? '6 6' : `${c} ${c}`} strokeDashoffset={dashed ? 0 : c * (1 - Math.max(0, Math.min(1, frac)))}
      style={{ transition: 'stroke-dashoffset .1s linear' }} transform="rotate(-90 50 50)" />
  )
}

export function MicOrb({ on, onToggle, label, size = 88, timer, think, layout = 'row' }: {
  on: boolean; onToggle: () => void; label?: string; size?: number
  timer?: MicTimer; think?: MicThink; layout?: 'row' | 'stack'
}) {
  const { level } = useMicLevel(on, 1)
  const { state } = useMicHealth()
  const quiet = useSilence(on, level)
  const silent = state !== 'ok' || quiet
  const roundSec = timer ? timer.seconds[Math.min(timer.round, timer.seconds.length - 1)] ?? 0 : 0
  const timeLeft = useCountdown(roundSec, !!timer?.running, timer?.onEnd)
  const thinkLeft = useCountdown(think?.seconds ?? 0, !!think, think?.onDone)
  const thinking = !!think

  const press = () => (thinking ? think.onDone() : onToggle())
  const name = thinking ? 'جاهز، ابدأ' : on ? 'سكّر المايك' : 'افتح المايك'
  const caption = silent && on ? 'المايك ساكت' : label ?? (thinking ? 'فكّر شوية… واضغط لما تجهز' : undefined)

  return (
    <div className={layout === 'row' ? 'inline-flex items-center gap-4' : 'inline-flex flex-col items-center gap-2'}>
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        {/* the halo: grows with the input, violet while listening */}
        <span aria-hidden className={`absolute inset-0 rounded-full ${on ? 'bg-listen/25' : 'bg-act/10'}`}
          style={{ transform: `scale(${1 + (on ? level : 0) * 0.7})`, transition: 'transform 75ms linear, background-color .2s' }} />
        <button type="button" onClick={press} aria-pressed={thinking ? undefined : on} aria-label={name}
          className={`press relative grid size-full cursor-pointer place-items-center rounded-full bg-sheet shadow-[var(--float-shadow)] ${on ? 'text-listen' : 'text-act'}`}>
          <svg viewBox="0 0 24 24" className="relative" style={{ width: size * 0.36, height: size * 0.36 }} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {on ? <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none" />
              : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
          </svg>
        </button>
        {(timer || thinking || (silent && on)) && (
          <svg viewBox="0 0 100 100" aria-hidden className="pointer-events-none absolute -inset-[7px]" style={{ width: size + 14, height: size + 14 }}>
            {timer && <Ring r={47} frac={roundSec ? timeLeft / roundSec : 0} className="stroke-timer" />}
            {thinking && <Ring r={47} frac={think.seconds ? thinkLeft / think.seconds : 0} className="stroke-think" />}
            {silent && on && <Ring r={47} frac={1} dashed className="stroke-miss" />}
          </svg>
        )}
      </div>
      {(caption || timer) && (
        <div className={`flex flex-col gap-1.5 ${layout === 'stack' ? 'items-center' : ''}`}>
          {caption && <span className={`text-sm font-semibold ${silent && on ? 'text-miss' : on ? 'text-listen' : 'text-muted'}`}>{caption}</span>}
          {timer && timer.seconds.length > 1 && (
            // Round order is never mirrored (08 §6).
            <span className="flex gap-1.5" dir="ltr" role="img" aria-label={`الجولة ${timer.round + 1} من ${timer.seconds.length}`}>
              {timer.seconds.slice(0, 3).map((_, i) => (
                <i key={i} className={`size-2.5 rounded-full ${i < timer.round ? 'bg-timer' : i === timer.round ? 'bg-timer/40 ring-2 ring-timer' : 'bg-line'}`} />
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
