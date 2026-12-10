// The English line of a task (08 §2.3): LTR, clamp(24px, 4.2vw, 34px)/700, always at the same height at the top of
// the prompt area, so the eye finds it in the same place on every step. The Arabic meaning sits right under it
// (05 §3): shown up to B1; from B2 it waits behind a «المعنى» chip. EnSlot never shrinks on short screens.
import { useState, type ReactNode } from 'react'
import type { Band } from '../domain/learner/cefr'
import { EnText, useLevel } from '../ui'
import { meaningHidden } from './frame'

export function EnSlot({ text, children, meaning, band, className = '' }: {
  /** The line; every word is tappable for its card. Or pass `children` for a line the step draws itself (ReadLine…). */
  text?: string
  children?: ReactNode
  /** The Arabic meaning. */
  meaning?: string
  /** The learner's level; defaults to the one live level (ADR-006). */
  band?: Band | null
  className?: string
}) {
  const level = useLevel()
  const hide = meaningHidden(band !== undefined ? band : level?.band)
  const [shown, setShown] = useState(false)
  const [line, setLine] = useState(text)
  if (line !== text) { setLine(text); setShown(false) } // a new line starts with its meaning folded again

  return (
    <div className={`en-slot min-w-0 ${className}`}>
      <div className="en text-[clamp(24px,4.2vw,34px)] font-bold leading-tight" dir="ltr" lang="en">
        {children ?? (text ? <EnText text={text} /> : null)}
      </div>
      {meaning && (hide && !shown
        ? <button type="button" onClick={() => setShown(true)}
            className="press mt-1.5 inline-flex min-h-8 cursor-pointer items-center rounded-full bg-card px-3 text-sm font-semibold text-muted ring-1 ring-line hover:text-ink">
            المعنى
          </button>
        : <p className="mt-1 text-base leading-snug text-muted" dir="rtl">{meaning}</p>)}
    </div>
  )
}
