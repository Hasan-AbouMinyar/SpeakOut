import { useEffect, useMemo, useRef, useState } from 'react'
import { SHEET_EVENT } from '../speak/sheetEvent'
import { BulbIcon, CheckIcon, FlagIcon, RateStar } from '../icons'
import { resetStreak, sfx } from '../lib/sfx'
import { toWords } from '../lib/text'
import { prefetchSpeech, RATE, stopSpeaking, useSpeak } from '../lib/voice'
import { SpeakerIcon } from '../ui'
import MimoBall from '../companion/MimoBall'
import { safeGet, safeSet } from '../lib/prefs'
import { useHiddenField } from './hiddenField'

/** `typed`: for a wrong word, the form you typed when it was one wrong key (a slip, db.recordWords); absent otherwise. */
export type DictResult = { acc: number; wpm: number; wrongWords: string[]; cleanWords: string[]; wrongLetters: number; stars: number; gaveUp: boolean; typed: Record<string, string> }

const SPEEDS = [1, 0.75, 0.5] as const
const SPEED_KEY = 'the-run-dict-speed'
const isSlot = (c: string) => /[a-z0-9]/i.test(c)
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
/** Mistakes and help cost stars: a clean line keeps all three. */
export const starsFor = (wrong: number, helped: number, revealed: number) => {
  const cost = wrong + helped + revealed * 4
  return cost <= 2 ? 3 : cost <= 12 ? 2 : 1
}

/**
 * Dictation: the line is only heard, never shown. Every letter is a blank; type what you hear.
 * A right letter fills its blank, a wrong one flashes red and is not kept. Tap any word's blanks to hear that word.
 * Help costs stars: "أظهر الكلمة" fills the current word, Tab fills one letter, "استسلم" shows the whole line.
 */
export default function DictationLine({ text, ar, gloss, showAr, onDone }: {
  text: string; ar: string; gloss: Record<string, string>; showAr: boolean; onDone: (r: DictResult) => void
}) {
  const slots = useMemo(() => [...text].flatMap((c, i) => (isSlot(c) ? [i] : [])), [text])
  const words = useMemo(() => {
    const out: { s: number; e: number; text: string }[] = []
    const re = /\S+/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) out.push({ s: m.index, e: m.index + m[0].length, text: m[0] })
    return out
  }, [text])

  const [pos, setPos] = useState(0) // index into slots
  const [helped, setHelped] = useState<Set<number>>(new Set()) // char indexes filled for you (Tab or a revealed word)
  const [hints, setHints] = useState(0) // letters given by Tab
  const [wrong, setWrong] = useState(0)
  const [wrongWords, setWrongWords] = useState<Set<number>>(new Set())
  // Wrong keys per word: how many, and the first one (where, what). One wrong key = a slip candidate.
  const misses = useRef(new Map<number, { n: number; at: number; ch: string }>())
  const [revealed, setRevealed] = useState(0)
  const [flash, setFlash] = useState<{ ch: string; n: number } | null>(null)
  const [gaveUp, setGaveUp] = useState(false)
  const [start, setStart] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const voice = useSpeak() // the play button shows «يشغّل» only while THIS line is playing
  const playing = voice.playing
  const [speed, setSpeed] = useState<number>(() => { const s = Number(safeGet(SPEED_KEY)); return SPEEDS.includes(s as never) ? s : 1 })
  const [idle, setIdle] = useState(false)
  const [result, setResult] = useState<DictResult | null>(null)
  // Phones: letters arrive through a hidden field. Taking a letter back means nothing here (a wrong letter is never kept).
  const input = useHiddenField((_del, add) => { if (!paused) typeAll(add) })

  const done = pos >= slots.length
  const charAt = slots[Math.min(pos, slots.length - 1)]
  const cur = words.findIndex(w => charAt < w.e)
  const stars = gaveUp ? 0 : starsFor(wrong, hints, revealed)

  /** `rate` is a multiplier of the normal reading speed (the 1x / 0.75x / 0.5x button). */
  const play = (t = text, rate = speed) => { void voice.play(t, { rate: RATE.normal * rate }).catch(() => {}) }

  // Hear the line as soon as it opens.
  useEffect(() => {
    prefetchSpeech(text)
    resetStreak()
    const t = setTimeout(() => play(), 350)
    return () => { clearTimeout(t); stopSpeaking() }
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { safeSet(SPEED_KEY, String(speed)) }, [speed])
  useEffect(() => {
    const on = (e: Event) => setPaused((e as CustomEvent).detail)
    addEventListener(SHEET_EVENT, on)
    return () => removeEventListener(SHEET_EVENT, on)
  }, [])
  useEffect(() => {
    setIdle(false)
    if (done) return
    const t = setTimeout(() => setIdle(true), 6000)
    return () => clearTimeout(t)
  }, [pos, done])
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 450); return () => clearTimeout(t) }, [flash])

  function finish(final: { wrong: number; helped: Set<number>; hints: number; revealed: number; gaveUp: boolean; wrongWords: Set<number> }) {
    stopSpeaking()
    const mins = Math.max((Date.now() - (start ?? Date.now())) / 60000, 1 / 60)
    const bad = new Set(final.wrongWords)
    words.forEach((w, wi) => { for (let i = w.s; i < w.e; i++) if (final.helped.has(i)) bad.add(wi) })
    const r: DictResult = {
      acc: slots.length / Math.max(slots.length + final.wrong, 1),
      wpm: Math.round(text.length / 5 / mins),
      wrongWords: words.filter((_, wi) => bad.has(wi)).map(w => toWords(w.text)[0]).filter(Boolean),
      cleanWords: words.filter((_, wi) => !bad.has(wi)).map(w => toWords(w.text)[0]).filter(Boolean),
      wrongLetters: final.wrong,
      stars: final.gaveUp ? 0 : starsFor(final.wrong, final.hints, final.revealed),
      gaveUp: final.gaveUp,
      typed: {},
    }
    // One wrong key and no help in a word: the form you typed is the word with that one letter swapped (a slip).
    words.forEach((w, wi) => {
      const m = misses.current.get(wi), key = toWords(w.text)[0]
      if (!key || !bad.has(wi) || !m || m.n !== 1 || [...final.helped].some(i => i >= w.s && i < w.e)) return
      const form = toWords(text.slice(w.s, m.at) + m.ch + text.slice(m.at + 1, w.e))[0]
      if (form) r.typed[key] = form
    })
    // Outcome cues mean the same everywhere (ADR-009): earn is only for owning a phrase.
    sfx(r.stars === 3 ? 'ok' : r.stars > 0 ? 'close' : 'miss')
    setTimeout(() => setResult(r), 250)
  }

  function advance(to: number, h = helped, hn = hints, rv = revealed, ww = wrongWords) {
    setPos(to)
    // A word just got completed.
    const prevWord = words.findIndex(w => slots[to - 1] < w.e)
    const nextChar = slots[to]
    if (to >= slots.length || nextChar >= words[prevWord].e) {
      const w = words[prevWord]
      const clean = !ww.has(prevWord) && ![...h].some(i => i >= w.s && i < w.e)
      setTimeout(() => sfx(clean ? 'word' : 'space'), 40)
    }
    if (to >= slots.length) finish({ wrong, helped: h, hints: hn, revealed: rv, gaveUp: false, wrongWords: ww })
  }

  /** One letter at `at` (defaults to the current blank); returns where the next letter goes. */
  function push(ch: string, at = pos): number {
    if (at >= slots.length || result || !isSlot(ch)) return at
    if (!start) setStart(Date.now())
    if (same(ch, text[slots[at]])) { sfx('key'); advance(at + 1); return at + 1 }
    else {
      sfx('keyWrong')
      resetStreak()
      setWrong(n => n + 1)
      const wi = words.findIndex(w => slots[at] < w.e)
      setWrongWords(s => new Set(s).add(wi))
      const m = misses.current.get(wi)
      misses.current.set(wi, m ? { ...m, n: m.n + 1 } : { n: 1, at: slots[at], ch })
      setFlash(f => ({ ch, n: (f?.n ?? 0) + 1 }))
      return at
    }
  }

  /** A phone keyboard can hand over several letters at once: each is checked against the blank it lands on. */
  function typeAll(chs: string[]) {
    let at = pos
    for (const ch of chs) at = push(ch, at)
  }

  /** Tab: fill one letter and say the word slowly. */
  function hint() {
    if (done || result) return
    if (!start) setStart(Date.now())
    play(words[cur].text, 0.75)
    const h = new Set(helped).add(slots[pos])
    setHelped(h); setHints(hints + 1)
    advance(pos + 1, h, hints + 1)
  }

  function revealWord() {
    if (done || result) return
    if (!start) setStart(Date.now())
    const w = words[cur]
    let to = pos
    const h = new Set(helped)
    while (to < slots.length && slots[to] < w.e) { h.add(slots[to]); to++ }
    const ww = new Set(wrongWords).add(cur)
    setHelped(h); setRevealed(revealed + 1); setWrongWords(ww)
    play(w.text.replace(/[^\w'’-]/g, ''), 0.8)
    advance(to, h, hints, revealed + 1, ww)
  }

  function giveUp() {
    if (done || result) return
    setGaveUp(true)
    const all = new Set(wrongWords)
    for (let wi = cur; wi < words.length; wi++) all.add(wi)
    setWrongWords(all)
    setPos(slots.length)
    finish({ wrong, helped, hints, revealed, gaveUp: true, wrongWords: all })
  }

  function again() {
    setPos(0); setHelped(new Set()); setHints(0); setWrong(0); setWrongWords(new Set()); setRevealed(0)
    setGaveUp(false); setStart(null); setResult(null); setFlash(null); misses.current.clear()
    sfx('step')
    play()
    input.focus()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.keyCode === 229) return // 229: a phone keyboard, the field reads it
      if (result && e.key === 'Enter') { e.preventDefault(); onDone(result); return }
      if (e.key === '\\') { e.preventDefault(); input.markKey(); play(); return }
      if (e.key === 'Tab') { e.preventDefault(); hint(); return }
      if (e.key.length === 1) { e.preventDefault(); input.markKey(); push(e.key) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const filled = new Set(slots.slice(0, pos))
  const showTools = !result && (wrong > 0 || idle || revealed > 0 || hints > 0)

  return (
    <div className="flex w-full flex-col items-start">
      {/* Phones: a hidden field brings up the keyboard; every letter typed is read from it. */}
      <input {...input.props} aria-label="اكتب ما تسمعه" className="pointer-events-none absolute size-px text-base opacity-0" />

      <div className="mb-6 flex w-full items-center justify-end gap-2" dir="ltr">
        <button onClick={() => play()} aria-label="اسمع الجملة" title="اسمع الجملة ( \ )"
          className={`press grid size-12 cursor-pointer place-items-center rounded-full bg-listen text-white shadow-[0_6px_18px_color-mix(in_srgb,var(--color-listen)_35%,transparent)] ${playing ? 'animate-pulse' : ''}`}>
          <SpeakerIcon className="size-5" />
        </button>
        <button onClick={() => { const n = SPEEDS[(SPEEDS.indexOf(speed as never) + 1) % SPEEDS.length]; setSpeed(n); play(text, n) }}
          aria-label="سرعة الصوت" className="press num h-12 min-w-14 cursor-pointer rounded-full border border-line bg-sheet px-3 text-sm font-semibold text-listen">
          {speed}x
        </button>
      </div>

      <div className="en en-display w-full text-[2.4rem] font-semibold leading-[1.6] md:text-[3.2rem]" dir="ltr" onClick={() => input.focus()}>
        {words.map((w, wi) => {
          const allIn = [...Array(w.e - w.s)].every((_, k) => !isSlot(text[w.s + k]) || filled.has(w.s + k))
          return (
            <span key={wi}>
              <span role="button" tabIndex={-1} title="اسمع الكلمة"
                onClick={e => { e.stopPropagation(); play(w.text.replace(/[^\w'’-]/g, ''), Math.min(speed, 0.85)); input.focus() }}
                className={`inline-block cursor-pointer whitespace-nowrap rounded-lg transition-colors hover:bg-listen/5 ${result && wrongWords.has(wi) ? 'text-miss' : ''}`}>
                {[...text.slice(w.s, w.e)].map((c, k) => {
                  const i = w.s + k
                  if (!isSlot(c)) return <span key={k} className={allIn || result ? '' : 'text-ink/40'}>{c}</span>
                  if (filled.has(i) || result) {
                    return <span key={k} className={`inline-block ${result ? '' : 'key-in'} ${helped.has(i) && !result ? 'text-listen' : ''}`}>{c}</span>
                  }
                  const here = i === charAt && !done
                  return (
                    <span key={k} className="relative inline-block">
                      <span className={here && flash ? 'key-wrong text-miss' : 'invisible'} key={here && flash ? flash.n : 'b'}>{here && flash ? flash.ch : c}</span>
                      <span aria-hidden className={`absolute inset-x-[0.06em] bottom-[0.18em] h-[3px] rounded-full transition-colors ${here ? (flash ? 'bg-miss' : 'bg-act') : 'bg-ink/25'}`} />
                    </span>
                  )
                })}
              </span>
              {wi < words.length - 1 && ' '}
            </span>
          )
        })}
      </div>

      {!result ? (
        <>
          <div className="mt-6 flex items-end gap-2">
            <MimoBall face={wrong > 0 && stars < 3 ? 'thinking' : 'idle'} size={60} className="shrink-0" />
            <div className="relative mb-3 rounded-[1.25rem] bg-sheet px-4 py-2.5 shadow-[0_8px_20px_rgb(30_45_140/.12)]">
              <p className="font-semibold">استمع ثم اكتب الجملة كاملة</p>
              <p className="text-sm text-muted">اضغط على أي فراغ لتسمع كلمته</p>
              <span aria-hidden className="absolute -start-1.5 bottom-3 size-3.5 rotate-45 rounded-[3px] bg-sheet" />
            </div>
          </div>
          <div className="mt-6 flex min-h-12 flex-wrap items-center gap-2">
            {showTools && (
              <>
                <button onClick={giveUp} className="pop press flex cursor-pointer items-center gap-1.5 rounded-[.875rem] px-3 py-2 text-sm text-muted hover:text-ink">
                  <FlagIcon className="size-4" /> استسلم
                </button>
                <button onClick={revealWord} className="pop press btn-glow flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-act px-4 py-2 text-sm font-semibold text-on-act">
                  <BulbIcon className="size-4" /> أظهر الكلمة
                  <span className="flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-xs">−<RateStar on className="size-3" /></span>
                </button>
                <span className="pop flex items-center gap-0.5 px-2 text-ambush" aria-label={`${stars} نجوم`} dir="ltr">
                  {[0, 1, 2].map(k => <RateStar key={k} on={k < stars} className="size-4" />)}
                </span>
                <button onClick={hint} className="pop press flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-sheet px-3.5 py-2 text-sm font-medium text-muted ring-[1.5px] ring-line hover:text-ink">
                  هل تعثّرت عند هذا الحرف؟ <kbd className="en rounded-md border border-b-2 border-line bg-sheet px-1.5 text-xs font-semibold">Tab</kbd>
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <div className={`enter mt-6 w-full rounded-[1.75rem] p-4 md:p-5 ${result.stars === 3 ? 'bg-p-mint' : result.stars > 0 ? 'bg-p-yellow' : 'bg-p-pink'}`}>
          <div className="flex flex-wrap items-center gap-3">
            <MimoBall face={result.stars === 3 ? 'proud' : result.stars > 0 ? 'happy' : 'nodding'} size={56} className="shrink-0" />
            <span className={`earn rounded-full px-3 py-1 text-sm font-semibold text-white ${result.stars === 3 ? 'bg-hit' : result.stars > 0 ? 'bg-ambush' : 'bg-muted'}`}>
              {result.stars === 3 ? 'ممتاز' : result.stars > 0 ? 'أحسنت' : 'المرة الجاية أحسن'}
            </span>
            <span className="flex items-center gap-0.5 text-ambush" dir="ltr">{[0, 1, 2].map(k => <RateStar key={k} on={k < result.stars} className="size-5" />)}</span>
            <span className="text-sm text-muted">الحروف الخاطئة: <span className="num font-semibold text-ink">{result.wrongLetters}</span></span>
          </div>
          {showAr && <p className="mt-4 text-xl text-muted" dir="rtl">{ar}</p>}
          {result.wrongWords.length > 0 && (
            <p className="mt-2 text-sm text-muted">كلمات دخلت المراجعة: <span className="en text-miss" dir="ltr">{result.wrongWords.slice(0, 5).map(w => gloss[w] ? `${w} (${gloss[w]})` : w).join(' · ')}{result.wrongWords.length > 5 ? ` · +${result.wrongWords.length - 5}` : ''}</span></p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={() => onDone(result)} className="press flex cursor-pointer items-center gap-2 rounded-full btn-glow bg-cta px-6 py-3 font-semibold text-on-cta">
              <CheckIcon className="size-4" /> متابعة
            </button>
            <button onClick={again} className="press cursor-pointer rounded-[1.25rem] px-4 py-3 text-sm text-muted hover:text-ink">أعد الجملة</button>
            <span className="hidden text-xs text-muted md:inline">اضغط <kbd className="en rounded border border-line px-1.5 text-ink">Enter</kbd> للمتابعة</span>
          </div>
        </div>
      )}
    </div>
  )
}
