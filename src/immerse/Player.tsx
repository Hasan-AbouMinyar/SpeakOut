// THE player of «اسمع واقرأ» (R4.1, 06 §5.5, 08 «اسمع واقرأ»): one frame for every source in the library —
// a built-in story, your own story, an import (YouTube, audio, text, podcast) or the mirror.
//  • Line by line, say first: the line is said aloud (SayLine, the one scorer); the Arabic shows only after the try
//    (04 §4.3), and stays shown at A2. Above A2 it waits behind «المعنى».
//  • Shadowing is a MODE of the line, three dots with no gates (C-5, 05 §10): listen & mumble → with text → without
//    text. All three only on a first exposure; later visits start on "with text".
//  • Writing (copy-type / dictation) lives behind the pencil, never the default; dictation is its default from B2.
//  • Comprehension: QuickQuiz + the story's multiple choice only at A2; from B1 «قل السطر من معناه».
//  • Save a chunk → db.phrases (it flies to the books badge); save a media sentence with its real audio → db.mined.
//  • Tap any word in the text: its meaning, real Tatoeba examples (CC BY 2.0 FR, credited and linked), save it.
//  • Phone: no page scroll, the action area scrolls; laptop: media 60% on the start side, the text on the end side
//    is the only scroll area. Keys: space = hear the line, ← → = next / previous line, R = again.
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Question, Story } from '../content/types'
import { Confetti, Scene } from '../art'
import { BookIcon, BulbIcon, CheckIcon, PenIcon } from '../icons'
import { Illo } from '../Illo'
import { addPhrases, db, getProgress, recordWords, saveProgress, type ImmersionSource } from '../lib/db'
import { examplesFor, TATOEBA_ATTRIBUTION, tatoebaUrl, type Example } from '../lib/examples'
import {
  arShown, checkStyle, coverAll, lineChunks, meaningLines, mineSentence, pencilDefault, PODCAST_VOICES, shadowStart,
  type ContentLevel, type PlayItem, type PlayLine,
} from '../lib/immersion'
import { safeGet, safeSet } from '../lib/prefs'
import { sfx } from '../lib/sfx'
import type { State } from '../lib/store'
import { toWords } from '../lib/text'
import { RATE, speak, stopSpeaking, useSpeak } from '../lib/voice'
import { sentenceKey } from '../domain/immersion/segments'
import SayLine, { type SayResult } from '../read/SayLine'
import TypeLine, { type TypeResult } from '../read/TypeLine'
import DictationLine, { type DictResult } from '../read/DictationLine'
import QuickQuiz, { makeQuickQ, type QuickQ } from '../read/QuickQuiz'
import { BackLink, Btn, CountUp, openWord, SpeakerIcon } from '../ui'
import { VoiceQuestions } from './VoiceQuestions'
import { audioClip, mountYouTube, type Clip } from './youtube'

type Mode = 'say' | 'shadow' | 'type' | 'dict'
type Stage = 'line' | 'word' | 'check' | 'summary'
const NAMES = { A: 'Andrew', B: 'Emma' } as const
const posKey = (key: string) => `the-run-pos:${key}`
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const FLY_CSS = `@keyframes lr-fly{0%{transform:translate(0,0) scale(1);opacity:1}80%{opacity:1}100%{transform:translate(var(--fx),var(--fy)) scale(.35);opacity:0}}
.lr-fly{position:fixed;z-index:60;pointer-events:none;animation:lr-fly .7s cubic-bezier(.5,0,.75,0) both}
@keyframes lr-wave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
.lr-wave i{display:block;width:6px;border-radius:99px;background:currentColor;transform-origin:center;animation:lr-wave 1s ease-in-out infinite;animation-delay:var(--d,0s)}
@keyframes lr-fade{0%,60%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.lr-fly{animation:lr-fade .7s both;transform:none}.lr-wave i{animation:none;transform:scaleY(.6)}}`

export default function Player({ item, src, story, state, level, onBack, onNext }: {
  item: PlayItem; src?: ImmersionSource; story?: Story; state: State; level: ContentLevel
  onBack: () => void; onNext?: () => void
}) {
  const lines = item.lines
  const media = src?.kind === 'youtube' || src?.kind === 'audio'
  const [line, setLine] = useState<number | null>(null)
  const [first, setFirst] = useState(false)
  const [stage, setStage] = useState<Stage>('line')
  const [mode, setMode] = useState<Mode>('say')
  const [pencil, setPencil] = useState<'type' | 'dict'>(() => pencilDefault(level))
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [tried, setTried] = useState(false)
  // The line's own box (laptop: it scrolls when the line is taller than the room). Once the result panel opens
  // under it, show the end of the line and its stats instead of leaving them below the fold.
  const lineBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!tried) return
    const t = setTimeout(() => lineBox.current?.scrollTo({ top: lineBox.current.scrollHeight, behavior: 'smooth' }), 60)
    return () => clearTimeout(t)
  }, [tried])
  const [askedAr, setAskedAr] = useState(false)
  const [say, setSay] = useState<SayResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [quick, setQuick] = useState<QuickQ | null>(null)
  const [asked, setAsked] = useState<Set<string>>(new Set())
  const [missed, setMissed] = useState<Set<string>>(new Set())
  const [scores, setScores] = useState<number[]>([])
  const [learned, setLearned] = useState(0)
  const [savedN, setSavedN] = useState(0)
  const [quizScore, setQuizScore] = useState<number | null>(null)
  const [peek, setPeek] = useState<{ word: string; context: string } | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [textOpen, setTextOpen] = useState(false) // phone: the transcript sheet
  const [playing, setPlaying] = useState(false)
  const [word, setWord] = useState(-1)
  const [slow, setSlow] = useState(false)
  const [ready, setReady] = useState(!media)
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useState('')
  const [fly, setFly] = useState<{ id: number; text: string; x: number; y: number; fx: number; fy: number } | null>(null)
  const badge = useRef<HTMLSpanElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const audioEl = useRef<HTMLAudioElement>(null)
  const clip = useRef<Clip | null>(null)
  const stopAt = useRef<number | null>(null)
  const tts = useRef(0)
  const rows = useRef<(HTMLLIElement | null)[]>([])
  const mined = useLiveQuery(() => (item.sourceId == null ? Promise.resolve(new Set<string>()) : db.mined.where('sourceId').equals(item.sourceId).toArray().then(l => new Set(l.map(m => m.key)))), [item.sourceId])

  // Where you stopped, and whether this is your first time with this source (shadowing's three steps).
  useEffect(() => {
    let gone = false
    ;(async () => {
      let at: number, fresh: boolean
      if (item.storyId) {
        const p = await getProgress(item.storyId)
        fresh = !p.done && p.line === 0 && !p.bestAcc
        at = p.done ? 0 : Math.min(p.line, lines.length - 1)
      } else {
        const raw = safeGet(posKey(item.key))
        fresh = raw == null
        at = Math.min(Math.max(0, Number(raw) || 0), Math.max(0, lines.length - 1))
      }
      if (gone) return
      setFirst(fresh); setStep(shadowStart(fresh)); setLine(at)
    })()
    if (item.sourceId != null) db.sources.update(item.sourceId, { openedAt: Date.now() })
    return () => { gone = true }
  }, [item.key, item.storyId, item.sourceId, lines.length])

  // Media: mount once (the YouTube box and the audio element stay mounted through every mode).
  useEffect(() => {
    if (!src || !media) return
    let gone = false, url = ''
    if (src.kind === 'youtube' && box.current) {
      const host = document.createElement('div')
      box.current.append(host)
      mountYouTube(host, src.ref!, src.segments[0]?.start ?? 0).then(c => { if (gone) c.destroy(); else { clip.current = c; setReady(true) } }).catch(() => setFailed(true))
    } else if (src.kind === 'audio' && src.audio && audioEl.current) {
      url = URL.createObjectURL(src.audio)
      audioEl.current.src = url
      clip.current = audioClip(audioEl.current)
      setReady(true)
    }
    return () => { gone = true; clip.current?.destroy(); clip.current = null; if (url) URL.revokeObjectURL(url) }
    // Mount once per source: the row object changes when `openedAt` is touched, the media must not remount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src?.id, media])
  useEffect(() => () => { tts.current++; stopSpeaking() }, [])

  // Media clock: stop at the end of the line being heard.
  useEffect(() => {
    if (!media || !ready) return
    const id = setInterval(() => {
      const c = clip.current
      if (!c) return
      const on = c.playing()
      setPlaying(on)
      if (on && stopAt.current != null && c.now() >= stopAt.current - 0.05) { c.pause(); stopAt.current = null }
    }, 80)
    return () => clearInterval(id)
  }, [media, ready])
  useEffect(() => { clip.current?.speed(slow ? 0.75 : 1) }, [slow, ready])
  useEffect(() => { if (line != null) rows.current[line]?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }) }, [line])

  const l: PlayLine | undefined = line == null ? undefined : lines[line]

  async function hear(i = line ?? 0) {
    const s = lines[i]
    if (!s) return
    if (media) {
      const c = clip.current
      if (!c) return
      stopAt.current = s.end ?? null
      c.seek(s.start ?? 0); c.play()
      return
    }
    const my = ++tts.current
    setPlaying(true)
    await speak(s.en, { rate: slow ? RATE.slow : undefined, voice: s.speaker ? PODCAST_VOICES[s.speaker] : undefined, onWord: w => { if (my === tts.current) setWord(w) } })
    if (my === tts.current) { setPlaying(false); setWord(-1) }
  }
  function hush() {
    if (media) clip.current?.pause()
    else { tts.current++; stopSpeaking(); setPlaying(false); setWord(-1) }
  }

  function freshLine() { setTried(false); setAskedAr(false); setSay(null); setSaveOpen(false); setPeek(null); setStep(shadowStart(first)); setAttempt(a => a + 1) }
  function go(i: number) {
    if (i < 0 || i >= lines.length) return
    hush(); setStage('line'); setQuick(null); setLine(i); freshLine()
  }

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(x => (x === t ? '' : x)), 2400) }

  async function onWord(w0: string, clean: boolean) {
    const w = toWords(w0)[0]
    if (!w || !clean) return
    if (!(await db.words.get(w))) setLearned(n => n + 1)
  }

  // ---------- one line's outcome ----------
  async function said(r: SayResult) {
    setSay(r); setTried(true)
    setScores(s => [...s, r.score])
    // Memory evidence only from the judge (ADR-007); wrong sounds are coached by SayLine itself (db.sounds).
    await recordWords(toWords(l!.en), new Set(r.judged ? r.wrong : []), 'say', r.judged ? r.heard : {})
    if (item.storyId) await db.attempts.add({ storyId: item.storyId, line: line!, mode: 'read', acc: r.score, wpm: r.wpm, wrong: r.wrong, at: Date.now(), judged: r.judged })
    setMissed(m => new Set([...m, ...(r.judged ? r.wrong : [])]))
  }
  async function wrote(r: TypeResult | DictResult) {
    await recordWords(toWords(l!.en), new Set(r.wrongWords), 'type', r.typed)
    if (item.storyId) await db.attempts.add({ storyId: item.storyId, line: line!, mode: 'type', acc: r.acc, wpm: r.wpm, wrong: r.wrongWords, at: Date.now() })
    setMissed(m => new Set([...m, ...r.wrongWords]))
    if ('stars' in r) r.cleanWords.forEach(w => onWord(w, true))
    setTried(true)
  }

  async function next() {
    hush()
    // A2: every other line, one of its words comes back as a quick meaning check (MCQ is A2's only).
    if (stage === 'line' && checkStyle(level) === 'mcq' && line! % 2 === 1) {
      const q = makeQuickQ(l!.en, item.gloss, asked)
      if (q) { setQuick(q); setAsked(a => new Set(a).add(q.word)); setStage('word'); return }
    }
    const n = line! + 1
    const done = n >= lines.length
    if (item.storyId) {
      const p = await getProgress(item.storyId)
      await saveProgress({ ...p, line: done ? lines.length : n, readScore: say?.score ?? p.readScore })
    } else safeSet(posKey(item.key), String(done ? 0 : n))
    if (done) { setStage(hasCheck ? 'check' : 'summary'); if (!hasCheck) finish(null) }
    else { setLine(n); setStage('line'); freshLine() }
  }
  async function quickDone(right: boolean) {
    if (quick) await recordWords([quick.word], right ? new Set() : new Set([quick.word]), 'type')
    if (quick && !right) setMissed(m => new Set(m).add(quick.word))
    setQuick(null); setStage('line')
    const n = line! + 1
    if (item.storyId) { const p = await getProgress(item.storyId); await saveProgress({ ...p, line: Math.min(n, lines.length) }) }
    if (n >= lines.length) { setStage(hasCheck ? 'check' : 'summary'); if (!hasCheck) finish(null) }
    else { setLine(n); freshLine() }
  }
  async function finish(score: number | null) {
    setQuizScore(score)
    if (item.storyId) { const p = await getProgress(item.storyId); await saveProgress({ ...p, done: true, quiz: score ?? p.quiz }) }
    sfx('done')
    setStage('summary')
  }

  // ---------- saving ----------
  function flyFrom(el: HTMLElement | null, text: string) {
    const to = badge.current?.getBoundingClientRect()
    const from = el?.getBoundingClientRect()
    if (!to || !from) return
    setFly({ id: Date.now(), text, x: from.left, y: from.top, fx: to.left - from.left, fy: to.top - from.top })
    setTimeout(() => setFly(null), 750)
  }
  async function bank(c: { text: string; ar: string }, el: HTMLElement | null) {
    const n = await addPhrases([{ text: c.text, ar: c.ar, context: l?.en ?? c.text, source: item.kind === 'story' || item.kind === 'mine' ? 'story' : 'immersion' }])
    if (n) { sfx('ok'); setSavedN(k => k + 1); flyFrom(el, c.text) }
    flash(n ? `«${c.text}» انضافت لعباراتك` : 'هذي عندك من قبل')
  }
  async function mine() {
    if (!src || !l) return
    const seg = src.segments[line!]
    const ok = seg ? await mineSentence(src, seg) : false
    if (ok) sfx('ok')
    flash(ok ? 'الجملة انحفظت بصوتها: ترجعلك في المراجعة' : 'محفوظة من قبل')
  }

  // ---------- keys ----------
  const live = useRef({ hear, go, line, stage })
  live.current = { hear, go, line, stage }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || el.closest('input, textarea, select, button, [role=button], [role=dialog], [contenteditable]')) return
      const k = live.current
      if (k.line == null || k.stage !== 'line') return // the quiz and the summary keep their own keys
      if (e.key === ' ') { e.preventDefault(); k.hear() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); k.go(k.line + 1) } // RTL page: left = forward
      else if (e.key === 'ArrowRight') { e.preventDefault(); k.go(k.line - 1) }
      else if (e.key.toLowerCase() === 'r') k.hear()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const mcqQs = useMemo(() => (story?.questions ?? []).filter(q => q.kind !== 'say'), [story])
  const meaningAt = useMemo(() => meaningLines(lines), [lines])
  const style = checkStyle(level)
  const hasCheck = (style === 'mcq' && mcqQs.length > 0) || (style === 'meaning' && meaningAt.length > 0) || !!src?.questions?.length

  if (line == null) return null
  const showAr = !!l?.ar && arShown(level, tried, askedAr)
  const saved = l ? mined?.has(sentenceKey(l.en)) : false
  const chunks = l && item.kind !== 'mirror' ? lineChunks(l) : [] // the mirror stays out of the bank (ADR-005)

  const transcript = (
    <ol className="space-y-1.5" aria-label="النص">
      {lines.map((x, i) => {
        const on = i === line && stage !== 'summary'
        const past = i < line || stage === 'summary'
        return (
          <li key={i} ref={el => { rows.current[i] = el }}
            className={`rounded-[1.25rem] p-3 transition-colors ${on ? 'bg-listen/8 ring-[1.5px] ring-listen/40' : past ? 'opacity-80' : 'opacity-60'}`}>
            <div className="flex items-start gap-2">
              <button onClick={() => { go(i); setTextOpen(false) }} aria-label={`السطر ${i + 1}`}
                className="num mt-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-card text-xs text-muted hover:text-ink">
                {past && i !== line ? <CheckIcon className="size-3.5 text-hit" /> : i + 1}
              </button>
              <p className="en min-w-0 flex-1 text-start leading-relaxed" dir="ltr" lang="en">
                {x.speaker && <span className="me-1.5 rounded-full bg-p-lilac px-2 py-0.5 text-xs font-semibold">{NAMES[x.speaker]}</span>}
                <Words text={x.en} reading={on && !media ? word : -1} onWord={w => { setTextOpen(false); setPeek({ word: w, context: x.en }) }} />
              </p>
            </div>
            {past && x.ar && (i !== line || showAr) && <p className="ms-9 mt-0.5 text-sm text-muted">{x.ar}</p>}
          </li>
        )
      })}
    </ol>
  )

  return (
    <div className="enter relative mx-auto flex h-dvh max-w-6xl flex-col px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-[max(.75rem,env(safe-area-inset-top))] md:px-8 md:py-6">
      <style>{FLY_CSS}</style>
      <header className="mb-3 flex shrink-0 items-center gap-3">
        <BackLink onClick={() => { hush(); onBack() }} label="المكتبة" />
        <div className="min-w-0 flex-1">
          <p className="en truncate font-bold" dir="ltr" lang="en">{item.title}</p>
          <div className="mt-1 flex gap-0.5" style={{ direction: 'ltr' }} role="progressbar" aria-label="السطر" aria-valuemin={1} aria-valuemax={lines.length} aria-valuenow={Math.min(line + 1, lines.length)}>
            {lines.length <= 40
              ? lines.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i < line || stage === 'check' || stage === 'summary' ? 'bg-hit' : i === line ? 'bg-act' : 'bg-line'}`} />)
              : <span className="bar block w-full"><i style={{ width: `${((line + 1) / lines.length) * 100}%` }} /></span>}
          </div>
        </div>
        <button onClick={() => setTextOpen(o => !o)} aria-expanded={textOpen} className="press h-11 shrink-0 cursor-pointer rounded-full bg-sheet px-3.5 text-sm font-semibold text-muted shadow-[var(--desk-shadow)] md:hidden">النص</button>
        <span ref={badge} key={savedN} title="عبارات حفظتها هنا" className={`flex h-11 shrink-0 items-center gap-1 rounded-full bg-sheet px-3 text-sm font-semibold shadow-[var(--desk-shadow)] ${savedN ? 'earn' : ''}`}>
          <Illo kind="books" size={26} /><span className="num">{savedN}</span>
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-6">
        {/* Start side: media + the line's action. */}
        <div className="flex min-h-0 flex-1 flex-col">
          <MediaPane item={item} src={src} boxRef={box} audioRef={audioEl} failed={failed} playing={playing} />
          {stage === 'line' && l && (
            <ModeBar mode={mode} setMode={m => { hush(); setMode(m); freshLine() }} pencil={pencil}
              setPencil={p => { setPencil(p); setMode(p); freshLine() }}
              playing={playing} ready={ready} onHear={() => (playing ? hush() : hear())} slow={slow} setSlow={setSlow} />
          )}

          <section key={`${line}-${stage}-${mode}-${attempt}`} className="enter relative mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto md:overflow-hidden">
            {/* Phone: the line's wrappers grow with their content (no min-h-0), so a long line pushes the buttons down
                and the section scrolls, instead of the line spilling over them. my-auto centres only when there is room. */}
            {stage === 'line' && l && (
              <div className="flex flex-1 flex-col md:min-h-0">
                {/* Laptop: a line taller than the room left scrolls inside its own box, so the bottom panel
                    («المعنى» · «السطر الجاي») never lies on top of it. */}
                {mode === 'say' && (
                  <div ref={lineBox} className="flex flex-1 flex-col md:min-h-0 md:overflow-y-auto">
                    <div className="my-auto pt-1"><SayLine text={l.en} gloss={item.gloss} cover={l.cover ?? undefined} onDone={said} /></div>
                  </div>
                )}
                {mode === 'shadow' && (
                  <Shadow line={l} step={step} setStep={s => { hush(); setStep(s) }} gloss={item.gloss} word={word}
                    onHear={() => hear()} onTried={r => { setTried(true); setScores(s => [...s, r.score]) }} onPeek={w => setPeek({ word: w, context: l.en })} />
                )}
                {mode === 'type' && <div ref={lineBox} className="flex flex-1 flex-col md:min-h-0 md:overflow-y-auto"><div className="my-auto pt-1"><TypeLine text={l.en} ar={l.ar} gloss={item.gloss} showAr={false} onWord={onWord} onDone={wrote} /></div></div>}
                {mode === 'dict' && <div ref={lineBox} className="flex flex-1 flex-col md:min-h-0 md:overflow-y-auto"><div className="my-auto pt-1"><DictationLine text={l.en} ar={l.ar} gloss={item.gloss} showAr={false} onDone={wrote} /></div></div>}

                {tried && (
                  <div className="pop shrink-0 space-y-2 pt-3">
                    {showAr && <p className="rounded-[1rem] bg-card px-4 py-2.5 text-lg">{l.ar}</p>}
                    {l.note && <p className="flex items-start gap-1.5 text-sm text-muted"><BulbIcon className="mt-0.5 size-4 shrink-0 text-ambush" />{l.note}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      {!!l.ar && !showAr && <Pill onClick={() => setAskedAr(true)}>المعنى</Pill>}
                      {(chunks.length > 0 || media) && <Pill on={saveOpen} onClick={() => setSaveOpen(o => !o)}>احفظ</Pill>}
                    </div>
                    {saveOpen && (
                      <div className="pop flex flex-wrap gap-2" dir="ltr">
                        {chunks.map(c => (
                          <button key={c.text} onClick={e => bank(c, e.currentTarget)} title={c.ar}
                            className="press en cursor-pointer rounded-full bg-listen/8 px-3 py-1.5 text-sm font-semibold text-listen ring-1 ring-listen/25 hover:bg-listen/15">+ {c.text}</button>
                        ))}
                        {media && <button onClick={mine} disabled={saved} className="press cursor-pointer rounded-full bg-sheet px-3 py-1.5 text-sm ring-1 ring-line disabled:opacity-60" dir="rtl">{saved ? 'الجملة محفوظة بصوتها' : 'الجملة كاملة بصوتها'}</button>}
                      </div>
                    )}
                    <Btn onClick={next} disabled={!tried} className="w-full py-3.5 text-lg">{line + 1 >= lines.length ? (hasCheck ? 'للفهم' : 'خلّصت') : 'السطر الجاي'}</Btn>
                  </div>
                )}
                {!tried && (
                  <button onClick={next} className="mt-2 shrink-0 cursor-pointer self-center text-sm text-muted underline-offset-4 hover:underline">تخطّى السطر</button>
                )}
              </div>
            )}

            {stage === 'word' && quick && <QuickQuiz q={quick} say={level === 'A2'} onDone={quickDone} />}

            {stage === 'check' && (
              style === 'mcq' && mcqQs.length ? <Quiz qs={mcqQs} storyId={item.storyId!} onDone={finish} />
                : style === 'meaning' && meaningAt.length ? <MeaningCheck lines={meaningAt.map(i => lines[i])} gloss={item.gloss} after={src?.questions?.length ? <VoiceQuestions src={src} state={state} /> : null} onDone={finish} />
                : src?.questions?.length ? <div className="min-h-0 flex-1 overflow-y-auto"><VoiceQuestions src={src} state={state} /><Btn onClick={() => finish(null)} className="mt-4 w-full">خلّصت</Btn></div>
                : null
            )}

            {stage === 'summary' && (
              <Summary scores={scores} quiz={quizScore} learned={learned} saved={savedN} missed={[...missed]}
                onWord={w => openWord(w, lines.find(x => toWords(x.en).includes(w))?.en ?? w, { gloss: item.gloss[w] })}
                onNext={onNext} onBack={onBack} onAgain={() => go(0)} />
            )}

            {peek && <WordPeek word={peek.word} context={peek.context} gloss={item.gloss[toWords(peek.word)[0] ?? '']} onBank={bank} onClose={() => setPeek(null)} />}
          </section>
        </div>

        {/* End side (laptop): the text, the only scroll area. Phone: a sheet behind «النص». */}
        <aside aria-label="النص" className="desk no-bar hidden min-h-0 overflow-y-auto p-3 md:block">{transcript}</aside>
      </div>

      {textOpen && (
        <div className="fixed inset-0 z-40 flex flex-col bg-ink/30 md:hidden" onClick={() => setTextOpen(false)}>
          <div className="enter mt-auto flex max-h-[78dvh] flex-col rounded-t-[1.75rem] bg-sheet p-3 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between px-2"><span className="fun">النص</span><button onClick={() => setTextOpen(false)} className="cursor-pointer p-2 text-muted" aria-label="سكّر">✕</button></div>
            <div className="min-h-0 flex-1 overflow-y-auto">{transcript}</div>
          </div>
        </div>
      )}

      {fly && <span key={fly.id} aria-hidden className="lr-fly en rounded-full bg-listen px-3 py-1 text-sm font-semibold text-white" dir="ltr"
        style={{ left: fly.x, top: fly.y, ['--fx' as string]: `${fly.fx}px`, ['--fy' as string]: `${fly.fy}px` } as CSSProperties}>{fly.text}</span>}
      {toast && <div role="status" className="pop fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-ink px-5 py-2.5 text-sm text-paper shadow-lg">{toast}</div>}
    </div>
  )
}

// ---------- pieces ----------

function Pill({ on = false, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on}
      className={`press min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${on ? 'bg-act text-on-act' : 'bg-sheet text-ink ring-1 ring-line hover:bg-card'}`}>{children}</button>
  )
}

/** English words, each one tappable (opens the peek with Tatoeba examples). */
function Words({ text, reading = -1, onWord }: { text: string; reading?: number; onWord: (w: string) => void }) {
  return (
    <>{text.split(/\s+/).filter(Boolean).map((w, i) => (
      <span key={i}><span role="button" tabIndex={0} onClick={() => onWord(w)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onWord(w) } }}
        className={`word tappable cursor-pointer rounded-sm ${i === reading ? 'reading bg-listen/15 text-listen' : ''}`}>{w}</span>{' '}</span>
    ))}</>
  )
}

function MediaPane({ item, src, boxRef, audioRef, failed, playing }: {
  item: PlayItem; src?: ImmersionSource; boxRef: React.RefObject<HTMLDivElement | null>; audioRef: React.RefObject<HTMLAudioElement | null>; failed: boolean; playing: boolean
}) {
  if (src?.kind === 'youtube') return (
    <div ref={boxRef} className="relative aspect-video max-h-[34dvh] w-full shrink-0 self-center overflow-hidden rounded-[20px] bg-ink/5 ring-1 ring-line md:max-h-[42dvh] [&_iframe]:size-full [&>div]:size-full">
      {failed && <p className="p-6 text-miss">المشغّل ما تحمّلش. تأكد من الإنترنت، أو إن الفيديو مسموح يتشغّل برّا يوتيوب.</p>}
    </div>
  )
  const audio = src?.kind === 'audio' || src?.kind === 'podcast'
  return (
    <div className="relative flex h-24 shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-p-lilac md:h-44 [@media(max-height:760px)]:max-h-24">
      {audio ? (
        <span className={`lr-wave flex h-14 items-center gap-1.5 text-listen ${playing ? '' : '[&_i]:[animation-play-state:paused]'}`} aria-hidden>
          {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ height: `${30 + ((i * 37) % 70)}%`, ['--d' as string]: `${(i % 6) * -0.15}s` } as CSSProperties} />)}
        </span>
      ) : (
        <Scene name="listenRead" size="100%" className="absolute inset-0" style={{ height: '100%', width: '100%' }} />
      )}
      {src?.kind === 'audio' && <audio ref={audioRef} className="hidden" preload="auto" />}
      {item.titleAr && <span className="absolute bottom-2 start-3 rounded-full bg-sheet/85 px-2.5 py-0.5 text-xs font-semibold">{item.titleAr}</span>}
    </div>
  )
}

function ModeBar({ mode, setMode, pencil, setPencil, playing, ready, onHear, slow, setSlow }: {
  mode: Mode; setMode: (m: Mode) => void; pencil: 'type' | 'dict'; setPencil: (p: 'type' | 'dict') => void
  playing: boolean; ready: boolean; onHear: () => void; slow: boolean; setSlow: (f: (s: boolean) => boolean) => void
}) {
  const writing = mode === 'type' || mode === 'dict'
  const seg = (m: Mode, label: string) => (
    <button role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
      className={`h-10 flex-1 cursor-pointer rounded-full px-3 text-sm font-semibold transition-colors ${mode === m ? 'bg-sheet text-act shadow-[var(--desk-shadow)]' : 'text-muted hover:text-ink'}`}>{label}</button>
  )
  return (
    <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
      <button onClick={onHear} disabled={!ready} aria-label={playing ? 'وقّف' : 'اسمع السطر'}
        className="press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-listen text-white disabled:opacity-50">
        {playing ? <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1.5" /><rect x="14" y="5" width="4" height="14" rx="1.5" /></svg> : <SpeakerIcon />}
      </button>
      <button onClick={() => setSlow(s => !s)} aria-pressed={slow} className={`press h-11 shrink-0 cursor-pointer rounded-full px-3 text-sm font-semibold ${slow ? 'bg-listen/15 text-listen' : 'bg-sheet text-muted ring-1 ring-line'}`}>أبطأ</button>
      <div role="radiogroup" aria-label="الطريقة" className="flex min-w-0 flex-1 gap-1 rounded-full bg-card p-1 ring-1 ring-line">
        {seg('say', 'قول')}
        {seg('shadow', 'ردّد')}
      </div>
      <button onClick={() => setMode(writing ? 'say' : pencil)} aria-pressed={writing} aria-label="اكتب السطر" title="الكتابة والإملاء"
        className={`press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full ${writing ? 'bg-act text-on-act' : 'bg-sheet text-muted ring-1 ring-line hover:text-ink'}`}>
        <PenIcon className="size-5" />
      </button>
      {writing && (
        <div role="radiogroup" aria-label="نوع الكتابة" className="pop flex w-full gap-1 rounded-full bg-card p-1 ring-1 ring-line">
          {(['type', 'dict'] as const).map(p => (
            <button key={p} role="radio" aria-checked={mode === p} onClick={() => setPencil(p)}
              className={`h-9 flex-1 cursor-pointer rounded-full text-sm font-semibold ${mode === p ? 'bg-sheet text-act shadow-[var(--desk-shadow)]' : 'text-muted'}`}>{p === 'type' ? 'انسخ وأنت تشوف' : 'إملاء: اسمع واكتب'}</button>
          ))}
        </div>
      )}
    </div>
  )
}

const STEPS = ['اسمع وتمتم', 'ردّد مع النص', 'ردّد بلا نص'] as const

/** Shadowing: three dots, every one open at any time (no gates, C-5). Step 1 is not scored. */
function Shadow({ line, step, setStep, gloss, word, onHear, onTried, onPeek }: {
  line: PlayLine; step: 0 | 1 | 2; setStep: (s: 0 | 1 | 2) => void; gloss: Record<string, string>; word: number
  onHear: () => void; onTried: (r: SayResult) => void; onPeek: (w: string) => void
}) {
  const cover = useMemo(() => coverAll(line.en), [line.en])
  return (
    <div className="flex flex-1 flex-col md:min-h-0">
      <ol className="flex shrink-0 items-center justify-center gap-2" aria-label="خطوات الترديد">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            {i > 0 && <span className={`h-0.5 w-5 rounded-full ${i <= step ? 'bg-listen' : 'bg-line'}`} aria-hidden />}
            <button onClick={() => setStep(i as 0 | 1 | 2)} aria-current={step === i ? 'step' : undefined}
              className={`press flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold ${step === i ? 'bg-listen text-white' : i < step ? 'bg-listen/12 text-listen' : 'bg-card text-muted'}`}>
              <span className="num grid size-5 place-items-center rounded-full bg-white/25">{i + 1}</span>{s}
            </button>
          </li>
        ))}
      </ol>
      <div key={step} className="pop flex flex-1 flex-col md:min-h-0">
        {step === 0 ? (
          <div className="my-auto pt-1 text-center">
            <p className="en text-2xl font-semibold leading-relaxed md:text-3xl" dir="ltr" lang="en"><Words text={line.en} reading={word} onWord={onPeek} /></p>
            <p className="mt-3 text-sm text-muted">اسمعه، وتمتم معاه بصوت واطي. ما فيش تقييم هنا.</p>
            <div className="mt-4 flex justify-center gap-2">
              <Btn kind="listen" onClick={onHear}><SpeakerIcon /> اسمع</Btn>
              <Btn kind="ghost" onClick={() => setStep(1)}>جاهز</Btn>
            </div>
          </div>
        ) : (
          <div className="my-auto pt-1"><SayLine key={step} text={line.en} gloss={gloss} autoMic={false} cover={step === 2 ? cover : undefined} onDone={onTried} /></div>
        )}
      </div>
    </div>
  )
}

/** A tapped word: its meaning, up to 2 real examples at its level (Tatoeba, credited), save it, or the full sheet. */
function WordPeek({ word, context, gloss, onBank, onClose }: {
  word: string; context: string; gloss?: string; onBank: (c: { text: string; ar: string }, el: HTMLElement | null) => void; onClose: () => void
}) {
  const w = toWords(word)[0] ?? word
  const [ex, setEx] = useState<Example[] | null>(null)
  useEffect(() => { let on = true; examplesFor(w, { max: 2 }).then(e => { if (on) setEx(e) }).catch(() => { if (on) setEx([]) }); return () => { on = false } }, [w])
  const voice = useSpeak()
  const { play } = voice
  useEffect(() => { void play(w, { rate: RATE.word }).catch(() => {}) }, [w, play])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div role="dialog" aria-label={`الكلمة ${w}`} className="pop z-20 rounded-[1.5rem] max-md:sticky max-md:bottom-0 max-md:mt-3 max-md:shrink-0 md:absolute md:inset-x-0 md:bottom-0 bg-sheet p-4 shadow-[0_16px_40px_rgb(20_27_52/.2)] ring-1 ring-line">
      <div className="flex items-center gap-3">
        <button onClick={() => voice.toggle(w, { rate: RATE.word })} aria-label={voice.playing ? 'وقّف' : 'اسمع الكلمة'} aria-pressed={voice.playing}
          className={`press grid size-10 shrink-0 cursor-pointer place-items-center rounded-full ${voice.playing ? 'bg-listen text-white' : 'bg-listen/10 text-listen'}`}><SpeakerIcon /></button>
        <span className="en en-display min-w-0 break-words text-2xl font-extrabold" dir="ltr" lang="en">{w}</span>
        {gloss && <span className="min-w-0 text-muted">{gloss}</span>}
        <button onClick={onClose} aria-label="سكّر" className="ms-auto cursor-pointer rounded-full p-2 text-muted hover:bg-card">✕</button>
      </div>
      {ex === null ? <p className="mt-3 text-sm text-muted">نجيبو أمثلة…</p> : ex.length === 0 ? (
        <p className="mt-3 rounded-[1rem] bg-card px-3 py-2 text-sm text-muted">ما لقيناش أمثلة للكلمة هذي بعد. افتح «كل شي عن الكلمة» تلقى معناها واستعمالها.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {ex.map(e => (
            <li key={e.enId} className="rounded-[1rem] bg-card px-3 py-2">
              <p className="en" dir="ltr" lang="en">{e.en}</p>
              <p className="text-sm text-muted">{e.ar}</p>
            </li>
          ))}
          <li className="text-xs text-muted" dir="ltr"><a href={tatoebaUrl(ex[0].enId)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{TATOEBA_ATTRIBUTION}</a></li>
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Pill onClick={() => onBank({ text: w, ar: gloss ?? '' }, null)}>+ لعباراتي</Pill>
        <Pill onClick={() => { onClose(); openWord(w, context, { gloss }) }}>كل شي عن الكلمة</Pill>
      </div>
    </div>
  )
}

/** From B1: «قل السطر من معناه» — the Arabic, the line covered; say it in English. */
function MeaningCheck({ lines, gloss, after, onDone }: { lines: PlayLine[]; gloss: Record<string, string>; after: ReactNode; onDone: (score: number | null) => void }) {
  const [i, setI] = useState(0)
  const [res, setRes] = useState<number[]>([])
  const [said, setSaid] = useState(false)
  const l = lines[i]
  if (!l) return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {after}
      <Btn onClick={() => onDone(res.length ? res.reduce((a, b) => a + b, 0) / res.length : null)} className="mt-4 w-full">النتيجة</Btn>
    </div>
  )
  return (
    <div key={i} className="enter flex flex-1 flex-col md:min-h-0">
      <p className="shrink-0 text-sm font-semibold text-act">قل السطر من معناه <span className="num font-normal text-muted">{i + 1}/{lines.length}</span></p>
      <p className="mt-2 shrink-0 rounded-[1rem] bg-card px-4 py-3 text-xl">{l.ar}</p>
      <div className="flex flex-1 flex-col md:min-h-0">
        <div className="my-auto pt-1"><SayLine text={l.en} gloss={gloss} autoMic={false} cover={coverAll(l.en)} onDone={r => { setRes(x => [...x, r.score]); setSaid(true) }} /></div>
      </div>
      <div className="flex shrink-0 gap-2 pt-2">
        <Btn onClick={() => { setSaid(false); setI(i + 1) }} disabled={!said} className="flex-1">{i + 1 >= lines.length ? 'كمّل' : 'التالي'}</Btn>
        {!said && <Btn kind="ghost" onClick={() => setI(i + 1)}>تخطّى</Btn>}
      </div>
    </div>
  )
}

/** A2 only: the story's multiple-choice questions (big cards, number keys). */
function Quiz({ qs, storyId, onDone }: { qs: Question[]; storyId: string; onDone: (score: number) => void }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [right, setRight] = useState(0)
  const q = qs[i]
  async function pick(k: number) {
    if (picked !== null || q.kind === 'say') return
    setPicked(k)
    const ok = k === q.answer
    sfx(ok ? 'ok' : 'miss')
    if (ok) setRight(r => r + 1)
    await db.answers.add({ storyId, q: i, right: ok, at: Date.now() })
  }
  function nextQ() { setPicked(null); if (i + 1 >= qs.length) onDone(right / qs.length); else setI(i + 1) }
  const live = useRef({ pick, nextQ, picked })
  live.current = { pick, nextQ, picked }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 4) { e.preventDefault(); live.current.pick(n - 1) }
      else if (e.key === 'Enter' && live.current.picked !== null) { e.preventDefault(); live.current.nextQ() }
    }
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey)
  }, [])
  if (!q || q.kind === 'say') return null
  return (
    <div key={i} className="enter min-h-0 flex-1 overflow-y-auto">
      <p className="flex justify-between text-sm text-muted"><span>أسئلة القصة</span><span className="num">{i + 1}/{qs.length}</span></p>
      {q.kind === 'choice'
        ? <div className="mt-2"><h2 className="en text-xl font-semibold" dir="ltr">{q.q}</h2>{q.qAr && <p className="text-muted">{q.qAr}</p>}</div>
        : <h2 className="mt-2 text-xl font-semibold">شن معنى <button onClick={() => speak(q.word, { rate: RATE.word })} className="en cursor-pointer text-listen underline decoration-listen/30 underline-offset-4">{q.word}</button>؟</h2>}
      <div className="mt-3 grid gap-2.5">
        {q.options.map((o, k) => {
          const st = picked === null ? 'border-line hover:border-act/40' : k === q.answer ? 'border-hit bg-hit/10 text-hit' : k === picked ? 'shake border-miss bg-miss/10 text-miss' : 'border-line opacity-50'
          return (
            <button key={k} disabled={picked !== null} onClick={() => pick(k)}
              className={`press flex min-h-14 cursor-pointer items-center gap-3 rounded-[1.25rem] border-2 bg-sheet px-4 py-2.5 text-start text-lg font-semibold disabled:cursor-default ${q.kind === 'choice' ? 'en' : ''} ${st}`}>
              <span className="num grid size-8 shrink-0 place-items-center rounded-[10px] border-[1.5px] border-current text-[13px]">{k + 1}</span>
              <span className="flex-1">{o}</span>
              {picked !== null && k === q.answer && <CheckIcon className="size-5" />}
              {picked === k && k !== q.answer && <span aria-hidden>✕</span>}
            </button>
          )
        })}
      </div>
      {picked !== null && <><p className="pop mt-3 text-muted">{q.whyAr}</p><Btn onClick={nextQ} className="mt-3 w-full">{i + 1 >= qs.length ? 'النتيجة' : 'التالي'}</Btn></>}
    </div>
  )
}

function Summary({ scores, quiz, learned, saved, missed, onWord, onNext, onBack, onAgain }: {
  scores: number[]; quiz: number | null; learned: number; saved: number; missed: string[]
  onWord: (w: string) => void; onNext?: () => void; onBack: () => void; onAgain: () => void
}) {
  const avg = Math.round((scores.reduce((a, b) => a + b, 0) / Math.max(scores.length, 1)) * 100)
  const tiles: [string, number, string][] = [['قلتها بصوتك', avg, '%'], ...(quiz != null ? [['الفهم', Math.round(quiz * 100), '%'] as [string, number, string]] : []), ['كلمات جديدة', learned, ''], ['عبارات حفظتها', saved, '']]
  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <Confetti />
      <Scene name="finish" size="100%" className="mx-auto max-h-40 w-auto" style={{ maxHeight: '10rem', width: 'auto' }} />
      <h2 className="fun text-center text-2xl">خلّصتها!</h2>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, v, suf], i) => (
          <div key={label} className="desk p-3 text-center" style={{ '--i': i } as CSSProperties}>
            <div className="text-xs text-muted">{label}</div>
            <div className="mt-1 text-3xl font-bold"><CountUp value={v} suffix={suf} /></div>
          </div>
        ))}
      </div>
      {missed.length > 0 && (
        <div className="desk p-4">
          <p className="mb-2 text-sm text-muted">كلمات تعثّرت فيها، دخلت المراجعة:</p>
          <div className="flex flex-wrap gap-2" dir="ltr">
            {missed.map(w => <button key={w} onClick={() => onWord(w)} className="press en cursor-pointer rounded-lg bg-miss/5 px-3 py-1 text-miss ring-1 ring-miss/30">{w}</button>)}
          </div>
        </div>
      )}
      <div className="mt-auto flex gap-2">
        {onNext ? <Btn onClick={onNext} className="flex-1">الجاي</Btn> : <Btn onClick={onBack} className="flex-1">للمكتبة</Btn>}
        <Btn kind="ghost" onClick={onAgain}>من الأول</Btn>
        {onNext && <Btn kind="ghost" onClick={onBack}><BookIcon className="size-4" /><span className="sr-only">للمكتبة</span></Btn>}
      </div>
    </div>
  )
}
