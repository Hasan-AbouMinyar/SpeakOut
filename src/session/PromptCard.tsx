// The prompt of a task (08 §2.3, the kit's "Mobile Lesson"): a still Mimo (56px, 88px on a laptop), a white bubble with
// ONE line of Arabic instruction (20/700) and a violet speaker, then the English line in its fixed slot (EnSlot).
// The top row has a fixed height, so EnSlot starts at the same y on every kind of step (≤8px drift, 08 §7.3).
// Mimo here is the static MimoBall: no moving companion inside an active step (08 §7.10).
import type { ReactNode } from 'react'
import MimoBall from '../companion/MimoBall'
import type { Mood } from '../domain/companion/mood'
import type { Band } from '../domain/learner/cefr'
import { SpeakerIcon } from '../ui'
import { EnSlot } from './EnSlot'

export function PromptCard({ instruction, en, line, meaning, band, onListen, playing = false, mood = 'idle', children, className = '' }: {
  /** One line of Arabic: what to do now. */
  instruction: string
  /** The English line (tappable words). */
  en?: string
  /** Or the English line drawn by the step (e.g. a ReadLine that colours as you speak). */
  line?: ReactNode
  meaning?: string
  band?: Band | null
  /** The violet speaker: hear the line. Left out when there is nothing to hear. */
  onListen?: () => void
  playing?: boolean
  mood?: Mood
  /** The step's own content under the English line. */
  children?: ReactNode
  className?: string
}) {
  return (
    <section className={`flex min-h-0 flex-col ${className}`}>
      <div className="flex h-14 shrink-0 items-center gap-3 md:h-[88px]">
        <MimoBall face={mood} size={56} className="shrink-0 md:hidden" />
        <MimoBall face={mood} size={88} className="hidden shrink-0 md:block" />
        <div className="relative flex min-w-0 flex-1 items-center gap-2 rounded-[1.25rem] bg-sheet py-2 ps-4 pe-2 shadow-[0_8px_20px_rgb(30_45_140/.12)]">
          {/* the tail points back at Mimo */}
          <span aria-hidden className="absolute -start-1.5 top-1/2 size-3.5 -translate-y-1/2 rotate-45 rounded-[3px] bg-sheet" />
          <p className="relative min-w-0 flex-1 line-clamp-2 text-lg sm:text-xl font-bold leading-snug" title={instruction}>{instruction}</p>
          {onListen && (
            <button type="button" onClick={onListen} aria-pressed={playing} aria-label={playing ? 'وقّف' : 'اسمعها'}
              className="press relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-listen text-on-act hover:brightness-110">
              <SpeakerIcon className="size-5" />
            </button>
          )}
        </div>
      </div>
      {(en || line) && <EnSlot text={en} meaning={meaning} band={band} className="mt-5 shrink-0">{line}</EnSlot>}
      {children}
    </section>
  )
}
