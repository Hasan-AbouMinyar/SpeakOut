// One gap between what you said and a natural way to say it (08 §2.6). «قلت» (muted) over «طريقة طبيعية» (ink);
// exactly ONE difference is marked, by design: the API takes a single {from, to} (one focus per correction, 05 §A.8).
// The speaker plays the natural line; «قولها» opens SayLine on it, in place.
// Used for a note in the session, the review queue, and the end of a call.
import { useState, type ReactNode } from 'react'
import { speak, stopSpeaking, ttsSupported } from '../lib/voice'
import { SpeakerIcon } from '../ui'
import { markGap, type Gap } from './frame'

export type { Gap } from './frame'

function Marked({ text, piece, className }: { text: string; piece: string; className: string }) {
  const m = markGap(text, piece)
  return (
    <p className="en text-lg leading-snug" dir="ltr" lang="en">
      {m ? <>{m[0]}<mark className={className}>{m[1]}</mark>{m[2]}</> : text}
    </p>
  )
}

export function GapCard({ said, natural, gap, say, className = '' }: {
  said: string
  natural: string
  /** The one difference: the piece you said → the natural piece. */
  gap: Gap
  /** Renders SayLine for the natural line; `done` closes it. Left out: no «قولها» button. */
  say?: (line: string, done: () => void) => ReactNode
  className?: string
}) {
  const [saying, setSaying] = useState(false)
  const [playing, setPlaying] = useState(false)
  const listen = async () => {
    if (playing) { stopSpeaking(); setPlaying(false); return }
    setPlaying(true)
    try { await speak(natural) } finally { setPlaying(false) }
  }

  return (
    <article className={`desk space-y-3 p-4 ${className}`}>
      <div>
        <p className="text-sm font-semibold text-muted">قلت</p>
        <div className="text-muted">
          <Marked text={said} piece={gap.from} className="bg-transparent text-muted underline decoration-muted/50 decoration-2 underline-offset-4" />
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-muted">طريقة طبيعية</p>
        <Marked text={natural} piece={gap.to}
          className="rounded-md bg-p-mint px-1 font-semibold text-ink underline decoration-hit decoration-2 underline-offset-4 ring-2 ring-hit/60" />
      </div>
      {saying && say ? say(natural, () => setSaying(false)) : (
        <div className="flex items-center gap-2">
          {ttsSupported() && (
            <button type="button" onClick={listen} aria-pressed={playing} aria-label={playing ? 'وقّف' : 'اسمعها'}
              className="press grid size-11 cursor-pointer place-items-center rounded-full bg-listen/10 text-listen hover:bg-listen/15">
              <SpeakerIcon />
            </button>
          )}
          {say && (
            <button type="button" onClick={() => { stopSpeaking(); setSaying(true) }}
              className="press inline-flex min-h-11 cursor-pointer items-center rounded-full bg-act-soft px-5 font-semibold text-act hover:brightness-95">
              قولها
            </button>
          )}
        </div>
      )}
    </article>
  )
}
