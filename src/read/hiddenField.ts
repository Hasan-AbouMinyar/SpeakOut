import { useEffect, useRef, type CompositionEvent, type FormEvent } from 'react'

/**
 * Phones (no key events, no Web Speech): a hidden real <input> brings up the keyboard and every letter is read from it.
 * The field always starts as one invisible mark. Letters are counted as they arrive, also while a keyboard
 * (Android Gboard) is still composing a word: the field is only cleared between words, never mid-composition,
 * so the keyboard never re-sends what it already sent.
 */
export const PAD = '​'

/** What changed in the field since `sent` (the letters already counted): letters to take back, letters to add. */
export function fieldEdit(sent: string, value: string): { del: number; add: string[]; body: string } {
  const body = value.split(PAD).join('')
  let k = 0
  while (k < sent.length && k < body.length && sent[k] === body[k]) k++
  let del = sent.length - k
  const add = [...body.slice(k)]
  // Backspace on the mark itself (nothing composing): one letter back.
  if (!value.includes(PAD) && del === 0 && add.length === 0) del = 1
  return { del, add, body }
}

/** A key event the window handler already took: the same letter coming through the field is not counted again. */
const SAME_KEY_MS = 60

export function useHiddenField(onEdit: (del: number, add: string[]) => void) {
  const ref = useRef<HTMLInputElement>(null)
  const sent = useRef('')
  const composing = useRef(false)
  const keyAt = useRef(0)
  const cb = useRef(onEdit)
  useEffect(() => { cb.current = onEdit })

  const reset = () => {
    sent.current = ''
    const f = ref.current
    if (!f) return
    f.value = PAD
    try { f.setSelectionRange(PAD.length, PAD.length) } catch { /* not focusable yet */ }
  }

  const onInput = (e: FormEvent<HTMLInputElement>) => {
    const isComposing = composing.current || !!(e.nativeEvent as InputEvent).isComposing
    if (performance.now() - keyAt.current < SAME_KEY_MS) {
      // Already counted by keydown: just resync.
      if (isComposing) sent.current = fieldEdit('', e.currentTarget.value).body; else reset()
      return
    }
    const { del, add, body } = fieldEdit(sent.current, e.currentTarget.value)
    if (del || add.length) cb.current(del, add)
    if (isComposing) sent.current = body; else reset()
  }

  const props = {
    ref,
    defaultValue: PAD,
    dir: 'ltr' as const,
    lang: 'en',
    inputMode: 'text' as const,
    enterKeyHint: 'done' as const,
    autoCapitalize: 'off',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    onInput,
    onCompositionStart: () => { composing.current = true },
    onCompositionEnd: (_e: CompositionEvent<HTMLInputElement>) => {
      composing.current = false
      setTimeout(() => { if (!composing.current) reset() }, 0)
    },
  }

  return {
    ref,
    props,
    reset,
    /** Call from the window keydown handler when it takes a key itself. */
    markKey: () => { keyAt.current = performance.now() },
    focus: () => { const f = ref.current; if (!f) return; f.focus({ preventScroll: true }); if (!composing.current) reset() },
    blur: () => ref.current?.blur(),
  }
}
