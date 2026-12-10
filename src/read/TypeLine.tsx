import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SHEET_EVENT } from '../speak/sheetEvent'
import { resetStreak, sfx } from '../lib/sfx'
import { toWords } from '../lib/text'
import { prefetchSpeech, RATE, speak } from '../lib/voice'
import { openWord } from '../ui'
import { useHiddenField } from './hiddenField'

/** `typed`: what you actually typed for each wrong word (db.recordWords tells a one-letter slip from a forgotten word). */
export type TypeResult = { acc: number; wpm: number; wrongWords: string[]; cleanWords: string[]; typed: Record<string, string> }

const same = (a: string, b: string) => a.toLowerCase().replace(/[’‘]/g, "'") === b.toLowerCase().replace(/[’‘]/g, "'")

/**
 * Type the line letter by letter. Every key reacts at once:
 * right letters turn ink, wrong ones red (the cursor still moves on, like a real typing test),
 * finished words get underlined, the current word shows its Arabic meaning above it.
 * Backslash \ reads the line aloud; stuck for 5 s → help appears.
 * Phones (no key events, no Web Speech): a hidden real <input> brings up the keyboard; tap the line to type.
 */
export default function TypeLine({ text, ar, gloss, showAr, onWord, onDone }: {
  text: string; ar: string; gloss: Record<string, string>; showAr: boolean
  onWord: (word: string, clean: boolean) => void; onDone: (r: TypeResult) => void
}) {
  const [typed, setTyped] = useState<{ ch: string; ok: boolean; help?: boolean; got?: string }[]>([])
  const [keys, setKeys] = useState({ total: 0, right: 0 })
  const [start, setStart] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [idle, setIdle] = useState(false)
  const [paused, setPaused] = useState(false)
  const [combo, setCombo] = useState(0) // clean words in a row
  const finished = useRef(false)
  const pos = typed.length
  const box = useRef<HTMLDivElement>(null)
  const field = useHiddenField((del, add) => edit(del, add))
  const [focused, setFocused] = useState(false)
  const [caret, setCaret] = useState({ x: 0, y: 0, w: 0, h: 0 })

  // One caret that glides from letter to letter (instead of jumping).
  useLayoutEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${Math.min(pos, text.length - 1)}"]`)
    if (!el || !box.current) return
    const b = box.current.getBoundingClientRect(), r = el.getBoundingClientRect()
    const end = pos >= text.length
    setCaret({ x: r.left - b.left + (end ? r.width : 0), y: r.bottom - b.top, w: end ? 4 : Math.max(r.width, 10), h: r.height })
  }, [pos, text])
  useEffect(() => resetStreak(), [text])

  // Words with their character ranges.
  const words = useMemo(() => {
    const out: { s: number; e: number; text: string }[] = []
    const re = /\S+/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) out.push({ s: m.index, e: m.index + m[0].length, text: m[0] })
    return out
  }, [text])
  const wordAt = (p: number) => { const i = words.findIndex(w => p < w.e); return i < 0 ? words.length - 1 : i }
  const cur = wordAt(pos)
  const glossOf = (w: string) => gloss[toWords(w)[0] ?? ''] ?? ''

  useEffect(() => { prefetchSpeech(text) }, [text]) // the line is ready to play the moment you press \

  useEffect(() => {
    const on = (e: Event) => setPaused((e as CustomEvent).detail)
    addEventListener(SHEET_EVENT, on)
    return () => removeEventListener(SHEET_EVENT, on)
  }, [])

  useEffect(() => {
    if (!start) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [start])

  useEffect(() => {
    setIdle(false)
    const t = setTimeout(() => setIdle(true), 5000)
    return () => clearTimeout(t)
  }, [pos])

  /** Type one or more letters (a phone keyboard can hand over several at once). */
  function push(chs: string | string[], help = false, base = typed) {
    if (finished.current) return
    let next = base, total = 0, right = 0
    for (const ch of typeof chs === 'string' ? [chs] : chs) {
      const p = next.length
      if (p >= text.length) break
      const ok = help || same(ch, text[p])
      next = [...next, { ch: text[p], ok, help, got: help ? text[p] : ch }]
      // Every key answers with a sound: a click when right, a thud when wrong.
      sfx(!ok ? 'keyWrong' : text[p] === ' ' ? 'space' : 'key')
      if (!help) { total++; if (ok) right++ }
      // A word just ended: report it (clean = typed without a single mistake or help).
      const wi = wordAt(p)
      if (p + 1 === words[wi].e) {
        const clean = next.slice(words[wi].s, words[wi].e).every(c => c.ok && !c.help)
        if (clean) { setCombo(c => c + 1); setTimeout(() => sfx('word'), 40) } else { setCombo(0); resetStreak() }
        onWord(words[wi].text, clean)
      }
    }
    if (next === base) { if (base !== typed) setTyped(base); return }
    setTyped(next)
    const k = { total: keys.total + total, right: keys.right + right }
    setKeys(k)
    if (!start) setStart(Date.now())
    if (next.length >= text.length) finish(next, k)
  }

  function back() {
    if (pos > 0 && !finished.current) { setTyped(t => t.slice(0, -1)); sfx('space') }
  }

  /** Phones: the hidden field reports letters taken back (Backspace, a keyboard's own correction) and letters added. */
  function edit(del: number, add: string[]) {
    if (paused || finished.current) return
    const base = del > 0 ? typed.slice(0, Math.max(0, typed.length - del)) : typed
    if (base !== typed) sfx('space')
    push(add, false, base)
  }

  function finish(all: typeof typed, k: { total: number; right: number }) {
    finished.current = true
    const mins = Math.max((Date.now() - (start ?? Date.now())) / 60000, 1 / 60)
    const right = k.right
    const total = Math.max(k.total, 1)
    const wrongWords = words.filter(w => all.slice(w.s, w.e).some(c => !c.ok)).map(w => toWords(w.text)[0]).filter(Boolean)
    const cleanWords = words.filter(w => all.slice(w.s, w.e).every(c => c.ok && !c.help)).map(w => toWords(w.text)[0]).filter(Boolean)
    sfx(wrongWords.length ? 'close' : 'ok') // an outcome cue (ADR-009), not the between-steps swoosh
    const typedForms: Record<string, string> = {}
    for (const w of words) {
      const key = toWords(w.text)[0]
      if (key && wrongWords.includes(key)) typedForms[key] = toWords(all.slice(w.s, w.e).map(c => c.got ?? c.ch).join(''))[0] ?? ''
    }
    field.blur() // the phone keyboard goes away with the line
    setTimeout(() => onDone({ acc: right / total, wpm: Math.round(all.length / 5 / mins), wrongWords, cleanWords, typed: typedForms }), 350)
  }

  const focusField = () => { if (!finished.current) field.focus() }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.keyCode === 229) return // 229: a phone keyboard, the field reads it
      if (e.key === '\\') { e.preventDefault(); field.markKey(); speak(text); return }
      if (e.key === 'Tab') { e.preventDefault(); help(); return }
      if (e.key === 'Backspace') { e.preventDefault(); field.markKey(); back(); return }
      if (e.key.length === 1) { e.preventDefault(); field.markKey(); push(e.key) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  // Help: say the current word and type its next letter for you.
  function help() {
    speak(words[cur].text, { rate: RATE.slowWord })
    push(text[pos], true)
  }

  const elapsed = start ? (now - start) / 60000 : 0
  const wpm = elapsed > 0.02 ? Math.round(pos / 5 / elapsed) : 0
  const acc = keys.total ? Math.round((keys.right / keys.total) * 100) : 100

  return (
    <div className="relative flex flex-col items-start pt-11" onClick={focusField}>
      {/* Phones: a real field brings up the keyboard (dir ltr, no auto-capitals); every letter is read from it. */}
      <input {...field.props} aria-label="اكتب السطر"
        className="pointer-events-none absolute start-0 top-0 size-px text-base opacity-0"
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      <div ref={box} className="en en-display relative text-[2.6rem] font-semibold leading-[1.45] md:text-[clamp(2.2rem,6.5vh,3.4rem)]" dir="ltr">
        {/* the gliding caret */}
        {pos < text.length && (
          <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-[3px] rounded-full bg-ink transition-[transform,width] duration-100 ease-out"
            style={{ transform: `translate(${caret.x}px, ${caret.y + 2}px)`, width: caret.w }} />
        )}
        {words.map((w, wi) => {
          const done = pos >= w.e
          const isCur = wi === cur && !done
          const clean = done && typed.slice(w.s, w.e).every(c => c.ok && !c.help)
          const g = glossOf(w.text)
          return (
            <span key={wi} className="relative">
              {isCur && g && (
                <span key={wi} className="chip-in absolute -top-11 left-0 z-10 flex items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-sheet px-2.5 py-1 text-sm font-medium tracking-normal shadow-sm">
                  <span className="font-semibold">{toWords(w.text)[0]}</span><span className="text-muted">·</span>
                  <span dir="rtl" style={{ fontFamily: 'var(--font-ar)' }}>{g}</span>
                </span>
              )}
              <span className="relative inline-block cursor-pointer pb-1" onClick={e => { e.stopPropagation(); field.blur(); openWord(w.text, text, { gloss: g || undefined }) }}>
                {text.slice(w.s, w.e).split('').map((c, ci) => {
                  const i = w.s + ci
                  const t = typed[i]
                  return (
                    <span key={`${ci}-${t ? (t.ok ? 'y' : 'n') : '_'}`} data-i={i}
                      className={`inline-block ${t ? (t.ok ? (t.help ? 'text-listen key-in' : 'text-ink key-in') : 'text-miss key-wrong') : 'text-ink/25'}`}>
                      {c}
                    </span>
                  )
                })}
                {/* underline draws itself when the word is finished; green if it was clean */}
                <span aria-hidden className={`absolute bottom-0 left-0 h-[2px] w-full origin-left rounded-full transition-transform duration-300 ease-out ${done ? 'scale-x-100' : 'scale-x-0'} ${clean ? 'bg-hit/50' : 'bg-line'}`} />
              </span>
              {/* the space after the word */}
              {wi < words.length - 1 && (
                <span data-i={w.e} className={`relative whitespace-pre-wrap ${typed[w.e] && !typed[w.e].ok ? 'key-wrong rounded bg-miss/25' : ''}`}>{' '}</span>
              )}
            </span>
          )
        })}
      </div>

      {showAr && <p className="mt-6 text-xl text-muted" dir="rtl">{ar}</p>}

      <div className="mt-6 flex min-h-12 flex-wrap items-center gap-3">
        {!focused && pos < text.length && (
          <button onClick={e => { e.stopPropagation(); focusField() }}
            className="press flex min-h-11 cursor-pointer items-center rounded-full bg-act px-4 text-sm font-semibold text-on-act md:hidden">
            اضغط هنا وابدأ اكتب
          </button>
        )}
        {idle && pos < text.length && (
          <button onClick={e => { e.stopPropagation(); help(); focusField() }} className="pop press flex cursor-pointer items-center gap-2 rounded-[.875rem] border border-ambush/30 bg-ambush/5 px-3 py-2 text-sm text-ambush">
            عالق؟ <span className="md:hidden">اضغط هنا</span><span className="hidden md:inline">اضغط <kbd className="en rounded border border-ambush/30 px-1.5">Tab</kbd></span> يكتب لك الحرف وينطق الكلمة
          </button>
        )}
        {/* Live stats, like a typing test: in this row on every size. (Fixed to the viewport they sat on the
            screen's own bottom button «السطر الجاي» on the laptop; a row of their own pushed it off the sheet.) */}
        <div className="flex items-center gap-4 rounded-[.875rem] border border-line bg-sheet px-4 py-2 text-sm shadow-[0_4px_20px_rgb(0_0_0/0.06)]">
          <span className="num"><b className="text-ink">{wpm}</b> <span className="text-xs text-muted">WPM</span></span>
          <span className="h-4 w-px bg-line" />
          <span className="num"><b className={acc >= 95 ? 'text-hit' : acc >= 85 ? 'text-ink' : 'text-miss'}>{acc}%</b> <span className="text-xs text-muted">ACC</span></span>
          {combo >= 2 && (<><span className="h-4 w-px bg-line" /><span key={combo} className="num earn text-hit"><b>×{combo}</b> <span className="text-xs">combo</span></span></>)}
        </div>
        <div className="hidden items-center gap-2 rounded-[.875rem] border border-line bg-sheet px-3 py-2 text-xs text-muted md:flex">
          اضغط <kbd className="en rounded border border-line px-1.5 text-ink">\</kbd> للاستماع
        </div>
      </div>
    </div>
  )
}
