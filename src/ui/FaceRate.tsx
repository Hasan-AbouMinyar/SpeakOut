// FaceRate (08 §2.8): three still Mimo faces (thinking / neutral / happy, 72px), each with its words — never a face
// alone. Used ONLY for the reflection question «كيف حسّيتها؟» (stored, never charted) and as the self-rating of a mined
// sentence when there is no mic. Recall never shows it (ADR-007: reviews are graded automatically).
// Keys 1–3 pick a face (08 §7.7). No sad face exists here or anywhere (08 §0).
import { useEffect, useRef } from 'react'
import MimoBall from '../companion/MimoBall'
import type { Mood } from '../domain/companion/mood'

/** Same three values as the review self-rating (review/rules.ts SelfRate). */
export type FaceValue = 'lost' | 'unsure' | 'got'

export const FACES: readonly { value: FaceValue; face: Mood }[] = [
  { value: 'lost', face: 'thinking' },
  { value: 'unsure', face: 'idle' },
  { value: 'got', face: 'happy' },
]

/** The words under each face: a mined sentence (did you get it?) or the reflection (how did it feel?). */
export const FACE_WORDS: Record<'recall' | 'feel', Record<FaceValue, string>> = {
  recall: { lost: 'ما عرفتهاش', unsure: 'نص نص', got: 'عرفتها' },
  feel: { lost: 'صعبة', unsure: 'عادي', got: 'مريحة' },
}

/** A digit key (1–3, Western or Arabic-Indic) → the face it picks; null for any other key. */
export function faceForKey(key: string): FaceValue | null {
  const i = '123'.indexOf(key) >= 0 ? '123'.indexOf(key) : '١٢٣'.indexOf(key)
  return i >= 0 ? FACES[i].value : null
}

export function FaceRate({ onRate, question, words = 'recall', value, keys = true, className = '' }: {
  onRate: (v: FaceValue) => void
  /** The question above the faces, e.g. «كيف حسّيتها؟». */
  question?: string
  words?: keyof typeof FACE_WORDS
  /** The chosen face, if any (shown pressed). */
  value?: FaceValue | null
  /** Listen for 1–3 on the keyboard (turn off when two FaceRates share a screen). */
  keys?: boolean
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!keys) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return
      // A modal sheet (the LessonBar leave sheet, a reward) is on top: the digits are not for the faces behind it.
      const modal = document.querySelector('dialog[open]')
      if (modal && !modal.contains(box.current)) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const v = faceForKey(e.key)
      if (v) { e.preventDefault(); onRate(v) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [keys, onRate])

  return (
    <div ref={box} role="group" aria-label={question ?? 'قيّم روحك'} className={`flex flex-col items-center gap-3 ${className}`}>
      {question && <p className="fun text-lg">{question}</p>}
      <div className="flex w-full justify-center gap-2 sm:gap-3">
        {FACES.map(({ value: v, face }, i) => (
          <button key={v} type="button" onClick={() => onRate(v)} aria-pressed={value === v}
            aria-keyshortcuts={keys ? String(i + 1) : undefined}
            className={`press flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-[1.25rem] px-2 py-3 ring-2 transition-colors sm:max-w-36 ${value === v ? 'bg-act-soft ring-act' : 'bg-sheet ring-line hover:ring-act/40'}`}>
            <MimoBall face={face} size={72} label={null} className="short:size-14!" />
            <span className="text-sm font-semibold">{FACE_WORDS[words][v]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
