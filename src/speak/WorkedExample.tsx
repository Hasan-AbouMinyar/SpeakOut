// Ava's model turn (a worked example, 05 §A.19): the shape of a good answer at your task style, shown before you speak
// until you have 3 successes in that mode (R4.9), then it fades (expertise reversal). Used by TalkStep and Retell round 1.
import { speak } from '../lib/voice'
import { SpeakerIcon } from '../ui'

export const WORKED: Record<'narrate' | 'opinion', string> = {
  narrate: 'Yesterday I went to my cousin\'s house. We had dinner, and then we talked about work. It was a really nice evening.',
  opinion: 'I think working from home is great, because I save a lot of time. But sometimes I miss my friends at work, so I prefer two days at the office.',
}

export default function WorkedExample({ text, className = 'mt-3' }: { text: string; className?: string }) {
  return (
    <div className={`${className} rounded-[1.25rem] bg-sheet p-3 text-start ring-[1.5px] ring-line`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted">مثال من إيفا</span>
        {/* A full line: no rate, so the learner's saved speed applies (5B). */}
        <button type="button" onClick={() => { void speak(text).catch(() => {}) }} aria-label="اسمع مثال إيفا"
          className="press grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-listen/25 text-listen hover:bg-listen/5">
          <SpeakerIcon className="size-4" />
        </button>
      </div>
      <p className="en mt-1 leading-relaxed" dir="ltr" lang="en">{text}</p>
    </div>
  )
}
