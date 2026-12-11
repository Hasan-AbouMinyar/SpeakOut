// The verdict of an attempt (08 §2.4, the kit's feedback overlays): three states only, sliding up over the action zone.
//   hit   — a check disc, «ممتاز!» (or «صلّحتها بروحك!» after a retry), a small happy Mimo, a green «التالي»;
//   again — a bulb, «قريب، مرة كمان» (near) or «جرّب مرة كمان — شوف …» (prompt first), a thinking Mimo, «عاود»;
//   miss  — an X disc, the right answer in bold LTR, «فهمت».
// Always an icon + words, never colour alone. Visual only: it calls feedback() once per outcome, which plays the sound
// and makes the ONE announcement (final verdicts only, C-6). Reduced motion: no slide, the colour just appears.
import { useEffect, useId } from 'react'
import MimoBall from '../companion/MimoBall'
import { Illo } from '../Illo'
import { CheckIcon, CrossIcon } from '../icons'
import { feedback, feedbackCopy, type Outcome, type Verdict } from '../lib/feedback'

/** Outcomes already sounded and announced. */
const told = new WeakSet<Outcome>()

const LOOK: Record<Verdict, { panel: string; title: string; btn: string; face: 'happy' | 'thinking' | 'idle' }> = {
  hit: { panel: 'bg-tint-hit', title: 'text-on-tint-hit', btn: 'bg-on-tint-hit text-tint-hit', face: 'happy' },
  again: { panel: 'bg-tint-again', title: 'text-on-tint-again', btn: 'bg-on-tint-again text-tint-again', face: 'thinking' },
  miss: { panel: 'bg-tint-miss', title: 'text-on-tint-miss', btn: 'bg-on-tint-miss text-tint-miss', face: 'idle' },
}

export function AnswerFooter({ outcome, hint, note, answer, onNext, onRetry, className = '' }: {
  outcome: Outcome
  /** What to look at, for a prompt («الفعل», «أول صوت»…). */
  hint?: string
  /** One more line under the title (e.g. «المعنى صح…»). */
  note?: string
  /** The right answer, shown (and announced) on a miss. */
  answer?: string
  /** hit / miss → move on. */
  onNext: () => void
  /** again → one more try. */
  onRetry: () => void
  className?: string
}) {
  const v = outcome.verdict
  const look = LOOK[v]
  const copy = feedbackCopy(outcome, hint)
  const titleId = useId()
  // One sound + (when final) one announcement per outcome object, even if the effect runs twice (StrictMode, remounts).
  useEffect(() => {
    if (told.has(outcome)) return
    told.add(outcome)
    feedback(outcome, { answer })
  }, [outcome, answer])

  return (
    <section aria-label="النتيجة" className={`answer-in rounded-t-[1.75rem] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:rounded-[1.75rem] ${look.panel} ${className}`}>
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-full ${v === 'again' ? 'bg-sheet/70' : 'bg-sheet'} ${look.title}`}>
            {v === 'hit' ? <CheckIcon className="size-7" /> : v === 'miss' ? <CrossIcon className="size-7" /> : <Illo kind="bulb" size={38} />}
          </span>
          <div className="min-w-0 flex-1">
            <p id={titleId} className={`fun text-xl leading-snug ${look.title}`}>{copy.title}</p>
            {note && <p className="mt-0.5 text-sm text-ink/80">{note}</p>}
            {v === 'miss' && answer && <p className="en mt-0.5 text-lg font-bold text-ink" dir="ltr" lang="en">{answer}</p>}
          </div>
          <MimoBall face={look.face} size={44} label={null} className="deco shrink-0 short:hidden" />
        </div>
        {/* A retry is never announced (C-6), but focus lands here: the button carries the words so they are still heard. */}
        <button type="button" autoFocus onClick={v === 'again' ? onRetry : onNext} aria-describedby={outcome.final ? undefined : titleId}
          className={`press min-h-12 w-full cursor-pointer rounded-full px-8 text-base font-bold md:w-auto ${look.btn}`}>
          {copy.action}
        </button>
      </div>
    </section>
  )
}
