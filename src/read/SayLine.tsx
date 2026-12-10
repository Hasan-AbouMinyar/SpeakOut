import { useEffect, useMemo, useRef, useState } from 'react'
import type { CoverMark } from '../speak/cover'
import { SHEET_EVENT } from '../speak/sheetEvent'
import { judge as theJudge } from '../adapters/judge'
import { recordSounds } from '../lib/learner'
import { Recorder } from '../lib/speech'
import { analyseSounds, compareWithNative } from '../lib/pronModel'
import type { ProsodyResult } from '../domain/pronunciation/prosody'
import { MelodyChart } from '../pron/MelodyChart'
import { SOUND_PASS, tier, type WordSound } from '../lib/phonemes'
import { toWords } from '../lib/text'
import { judgeTrack, liveView, mergeTracks, scoreOf, withSounds, type Track } from '../lib/track'
import { prefetchSpeech, RATE, speak } from '../lib/voice'
import { Btn, Listen, ListenNotice, MicOrb, openWord, tierSound, TierBadge, useListen, useReader, wordButton } from '../ui'

/**
 * `wrong` = words misread (the word itself: judge, or live when unjudged) — these are memory evidence when `judged`.
 * `soundWrong` = right word, wrong sounds (the sound model alone): already written to db.sounds by SayLine, never a word mistake (ADR-007).
 * `judged` = the verbatim judge answered; false → the result is live-only and must not record mistakes.
 */
export type SayResult = {
  score: number; wrong: string[]; soundWrong: string[]; heard: Record<string, string>; wpm: number; judged: boolean; sounds?: WordSound[]
}

const STUCK_MS = 2500

/**
 * Read the line aloud. Each word reacts while you say it:
 *  • the word you're on is underlined; words you've said turn ink, words you skipped/swapped turn amber;
 *  • stuck on a word for 2.5 s → it glows and you can tap to hear it;
 *  • when you finish, the judge (verbatim transcript of your audio) turns misread words red.
 * Tap any red word: hear it, see what you said instead, and its reading rule.
 */
export default function SayLine({ text, gloss, autoMic = true, focus, cover, hints, onMic, onDone }: {
  text: string; gloss: Record<string, string>; autoMic?: boolean; focus?: string
  /** Words to say from memory (one mark per word, see speak/cover.ts): hidden until heard or the line is done. */
  cover?: readonly CoverMark[]
  /** Hint (Arabic) shown over each covered phrase, by its lower-case text. */
  hints?: Record<string, string>
  /** @deprecated Ignored: the one judge (adapters/judge) takes its model from Settings. Callers drop it. */
  transcribeModel?: string
  /** The REAL mic state: true only once the recorder or the live recognizer is actually listening; false on pause, finish, refusal and unmount. */
  onMic?: (open: boolean) => void
  onDone: (r: SayResult) => void
}) {
  const tokens = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  const target = useMemo(() => tokens.map(t => toWords(t)[0] ?? ''), [tokens])
  const [mic, setMic] = useState(autoMic)
  const [carry, setCarry] = useState('') // what was heard before the mic was paused
  const [phase, setPhase] = useState<'live' | 'judging' | 'done'>('live')
  const [final, setFinal] = useState<Track | null>(null)
  const [judged, setJudged] = useState(false)
  const [sounds, setSounds] = useState<WordSound[] | null>(null)
  const [melody, setMelody] = useState<ProsodyResult | null>(null)
  const [stuck, setStuck] = useState(-1)
  const [recOn, setRecOn] = useState(false) // the recorder really has the mic
  // The line's words bias the recognizer (on-device Chrome) so the cursor follows you; colours never read that text.
  const live = useListen({ enabled: mic && phase === 'live', phrases: target })
  const reader = useReader()
  const rec = useRef<Recorder | null>(null)
  const sessions = useRef(0)
  const t0 = useRef<number | null>(null)
  const sheetWasOn = useRef(false)
  const attempt = useRef(0) // a late native comparison must not land on a newer attempt

  useEffect(() => { prefetchSpeech(text) }, [text])
  const heardText = `${carry} ${live.text}`.trim()
  const lt = liveView(target, heardText, live.biased)
  const track = final ?? lt

  // Recorder follows the mic: each open = one recording session (the judge needs one clean clip).
  useEffect(() => {
    if (!(mic && phase === 'live')) return
    const r = new Recorder()
    sessions.current++
    let alive = true
    // Paused (or finished) before the mic opened: this clip is let go at once, never left recording in the background.
    r.start().then(() => { if (alive) { rec.current = r; setRecOn(true) } else void r.stop() }).catch(() => { if (alive) { rec.current = null; setRecOn(false) } })
    return () => { alive = false }
  }, [mic])
  useEffect(() => () => { rec.current?.stop() }, []) // leaving the screen releases the mic

  // Report the real mic state to the parent (a recorder that opened, or the live recognizer hearing), never the wish.
  const micOpen = mic && phase === 'live' && (recOn || live.status === 'on')
  const onMicRef = useRef(onMic)
  useEffect(() => { onMicRef.current = onMic })
  useEffect(() => { onMicRef.current?.(micOpen) }, [micOpen])
  useEffect(() => () => { onMicRef.current?.(false) }, [])

  // The word card has its own mic: pause ours while it is open, resume after.
  useEffect(() => {
    const on = (e: Event) => {
      const open = (e as CustomEvent).detail as boolean
      if (open && mic) { sheetWasOn.current = true; pause() }
      if (!open && sheetWasOn.current) { sheetWasOn.current = false; setMic(true) }
    }
    addEventListener(SHEET_EVENT, on)
    return () => removeEventListener(SHEET_EVENT, on)
  })

  function pause() {
    rec.current?.stop()
    rec.current = null
    setRecOn(false)
    setCarry(heardText)
    setMic(false)
  }

  // Stuck detector: cursor hasn't moved for a while while the mic is open.
  useEffect(() => {
    setStuck(-1)
    if (!mic || phase !== 'live' || lt.cursor >= target.length) return
    if (lt.cursor > 0 && !t0.current) t0.current = Date.now()
    const t = setTimeout(() => setStuck(lt.cursor), STUCK_MS)
    return () => clearTimeout(t)
  }, [lt.cursor, mic, phase])

  // Everything heard → finish by itself.
  useEffect(() => {
    if (phase === 'live' && lt.cursor >= target.length && target.length) finish()
  }, [lt.cursor])

  async function finish() {
    if (phase !== 'live') return
    setPhase('judging')
    const elapsed = t0.current ? (Date.now() - t0.current) / 60000 : 0
    const r = rec.current
    rec.current = null
    setRecOn(false)
    setMic(false)
    let judge: Track | null = null
    let line: Awaited<ReturnType<typeof analyseSounds>> = null
    // Only one clean session can be judged (an audio clip can't be stitched).
    if (r && sessions.current === 1) {
      const blob = await r.stop()
      // Two judges on the same clip, in parallel: which WORDS you said (Gemini) and which SOUNDS you made (on-device model).
      ;[judge, line] = await Promise.all([
        theJudge.hear(blob).then(({ text: said }) => (said.trim() ? judgeTrack(target, said) : null)).catch(() => null),
        analyseSounds(blob, target),
      ])
    } else r?.stop()
    const snd = line?.words ?? null
    if (snd) void recordSounds(snd).catch(() => {}) // every attempt feeds db.sounds, here and only here for read lines
    // Then, in the background: your sentence melody vs the native voice (needs the word timings above).
    const my = ++attempt.current
    if (line) compareWithNative(text, target, line).then(m => { if (m && my === attempt.current) { setMelody(m.melody); setSounds(m.words) } })
    const words = mergeTracks(lt, judge)
    // The right word with the wrong sounds is still wrong on screen: "people" said as "beeble".
    const t = snd ? withSounds(words, snd.map(w => w.score), SOUND_PASS) : words
    setSounds(snd)
    setFinal(t)
    setJudged(!!judge)
    setPhase('done')
    const score = scoreOf(t)
    tierSound(tier(score))
    const wrong: string[] = [], soundWrong: string[] = [], heard: Record<string, string> = {}
    t.states.forEach((s, i) => {
      if (!target[i] || s === 'ok' || s === 'said') return
      // Wrong only by its sounds (the word itself was read right): a sound to coach, not a word to re-learn.
      if (words.states[i] === 'ok' || words.states[i] === 'said') soundWrong.push(target[i])
      else { wrong.push(target[i]); if (t.heard[i]) heard[target[i]] = t.heard[i]! }
    })
    onDone({ score, wrong, soundWrong, heard, wpm: elapsed > 0 ? Math.round(target.length / elapsed) : 0, judged: !!judge, sounds: snd ?? undefined })
  }

  function retry() {
    attempt.current++
    setFinal(null); setJudged(false); setSounds(null); setMelody(null); setCarry(''); setStuck(-1)
    sessions.current = 0; t0.current = null
    live.reset()
    setPhase('live'); setMic(true)
  }

  const cls = (i: number) => {
    const s = track.states[i]
    if (phase === 'live' && i === track.cursor) return stuck === i ? 'text-ambush underline decoration-ambush decoration-[3px] underline-offset-[10px]' : 'text-ink/45 underline decoration-ink/40 decoration-[3px] underline-offset-[10px]'
    if (s === 'ok') return phase === 'done' ? 'text-hit' : 'text-ink'
    if (s === 'said') return 'text-ink'
    if (s === 'wrong') return 'text-miss underline decoration-miss/50 decoration-wavy underline-offset-[10px]'
    if (s === 'unsure') return 'text-ambush'
    return 'text-ink/25'
  }

  return (
    <div className="flex flex-col items-start">
      <div className="en en-display text-[2.6rem] font-semibold leading-[1.5] md:text-[3.4rem]" dir="ltr">
        {tokens.map((tok, i) => {
          const c = cover?.[i]
          if (c && phase !== 'done' && track.states[i] !== 'ok' && track.states[i] !== 'said') return (
            <span key={i} className="inline-flex flex-col items-center align-bottom">
              {c.first && <span className="mb-1 rounded-md border border-ambush/40 bg-ambush/10 px-2 py-0.5 text-sm font-medium text-ambush" dir="auto">{hints?.[c.phrase.toLowerCase()] || '…'}</span>}
              <span className="text-line" aria-label="كلمة مخفية">{tok.replace(/\S/g, '_')}{' '}</span>
            </span>
          )
          return <span key={i}
            {...wordButton(() => openWord(tok, text, { heard: track.heard[i] ?? undefined, gloss: gloss[target[i]], sounds: sounds?.[i] }))}
            className={`word tappable ${i === reader.at ? 'reading' : cls(i)} ${focus && target[i] === focus.toLowerCase() && phase === 'live' ? 'bg-listen/5' : ''}`}>
            {tok}{' '}
          </span>
        })}
      </div>

      {stuck >= 0 && phase === 'live' && (
        <button onClick={() => speak(tokens[stuck], { rate: RATE.slow })} className="pop press mt-4 cursor-pointer rounded-[.875rem] border border-ambush/30 bg-ambush/5 px-3 py-2 text-sm text-ambush">
          واقف عند <span className="en font-semibold">{tokens[stuck]}</span>؟ اضغط تسمعها
        </button>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {phase === 'live' && (
          <>
            <MicOrb on={mic} onToggle={() => (mic ? pause() : setMic(true))}
              label={mic ? 'يسمعك… اقرأ السطر' : heardText ? 'كمّل القراءة' : 'افتح المايك واقرأ'} />
            {!cover?.some(Boolean) && <Listen text={text} reader={reader} />}
            {(heardText || live.liveOff) && <Btn kind="ghost" onClick={finish}>خلصت</Btn>}
          </>
        )}
        {phase === 'judging' && <span className="text-muted">إيفا تسمع تسجيلك كلمة كلمة وصوت صوت…</span>}
        {phase === 'done' && (
          <>
            <TierBadge score={scoreOf(track)} />
            <Btn kind="ghost" onClick={retry}>أعد السطر</Btn>
            <Listen text={text} reader={reader} />
          </>
        )}
      </div>
      {phase === 'done' && (
        <p className="mt-3 text-sm text-muted">
          {track.states.some(s => s !== 'ok' && s !== 'said')
            ? 'الكلمات الحمراء والبرتقالية: اضغط عليها تسمعها وتعرف قاعدتها.'
            : 'كل الكلمات مضبوطة.'}
          {!judged && ' (السماع الدقيق مشغول — الألوان من السماع المباشر فقط.)'}
          {sounds && ' تحليل الأصوات شغّال: الكلمة الصح بنطق غلط تطلع حمرا.'}
        </p>
      )}
      {phase === 'done' && sounds && sounds.some(w => w.stress?.ok === false && w.stress.syllables.length > 1) && (
        <p className="mt-2 text-sm">
          <span className="text-ambush">الضغط (stress):</span>{' '}
          {sounds.filter(w => w.stress?.ok === false && w.stress.syllables.length > 1).map(w => (
            <span key={w.word} className="en me-2 font-semibold" dir="ltr">
              {w.stress!.syllables.map((s, k) => <span key={k} className={k === w.stress!.expected ? 'text-listen underline' : ''}>{k === w.stress!.expected ? s.toUpperCase() : s}</span>)}
            </span>
          ))}
          <span className="text-muted">— المقطع الأزرق هو اللي يتضغط.</span>
        </p>
      )}
      {phase === 'done' && melody && <MelodyChart r={melody} words={tokens} />}
      <ListenNotice status={live.status} className="mt-3" />
    </div>
  )
}
