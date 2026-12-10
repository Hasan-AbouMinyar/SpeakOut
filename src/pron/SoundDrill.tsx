// Minimal-pair drill: hear first, then say (perceptual training before production).
// 1) "Which one did you hear?" — the two words are the answer tiles; voices and speed change every round
//    (high-variability input), instant feedback, and you can hear both again.
// 2) "Now say it" — the live recognizer (useListen) checks which word came out: واضح / قريب / مرة كمان.
// Ends after 3 "واضح" or 90 s of saying, then «التالي». Standalone: uses only lib APIs, writes nothing.
import { useEffect, useRef, useState } from 'react'
import { RATE, speak, stopSpeaking } from '../lib/voice'
import { norm, toWords } from '../lib/text'
import { sfx } from '../lib/sfx'
import { ListenNotice, useListen } from '../ui'
import { MouthGuide } from './MouthGuide'
import { MOUTH_SHAPES, soundOfWord } from './mouthShapes'

export type DrillResult = { heard: { right: number; total: number }; said: { clear: number; tries: number }; ms: number }

// Several free Edge voices (the same ones Settings offers): different speakers = better sound categories.
const VOICES = ['en-US-AvaNeural', 'en-GB-RyanNeural', 'en-US-AndrewNeural', 'en-GB-SoniaNeural', 'en-US-EmmaNeural', 'en-US-BrianNeural']
const RATES = [RATE.normal, RATE.slowWord, 1] // talker + rate variability (HVPT)
const HEAR_ROUNDS = 6
const CLEAR_GOAL = 3
const SAY_SECONDS = 90

type Grade = 'clear' | 'close' | 'again'
const GRADE_AR: Record<Grade, string> = { clear: 'واضح', close: 'قريب', again: 'مرة كمان' }

/** Pure: grade what the recognizer heard against the target and the other word of the pair. */
export function gradeSaid(heard: string, target: string, other: string): Grade | null {
  const words = toWords(heard)
  if (!words.length) return null
  const t = norm(target), o = norm(other)
  if (words.includes(t)) return 'clear'
  if (words.includes(o)) return 'again'
  return 'close'
}

const pick = <T,>(xs: readonly T[], k: number) => xs[k % xs.length]

export default function SoundDrill({ pair, onDone, className = '' }: {
  pair: [string, string]
  onDone: (r: DrillResult) => void
  className?: string
}) {
  const t0 = useRef(Date.now())
  const [phase, setPhase] = useState<'hear' | 'say' | 'end'>('hear')
  // hear
  const [round, setRound] = useState(0)
  const [target, setTarget] = useState(() => (Math.random() < 0.5 ? 0 : 1))
  const [chosen, setChosen] = useState<number | null>(null)
  const [right, setRight] = useState(0)
  const [playing, setPlaying] = useState(false)
  // say
  const [sayIdx, setSayIdx] = useState(0)
  const [listening, setListening] = useState(false)
  const [grade, setGrade] = useState<Grade | null>(null)
  const [clear, setClear] = useState(0)
  const [tries, setTries] = useState(0)
  const [sayStart, setSayStart] = useState(0)
  const [timeUp, setTimeUp] = useState(false)
  const [showMouth, setShowMouth] = useState(false)

  const hearWord = pair[target]
  const sayWord = pair[sayIdx % 2]
  const l = useListen({ enabled: listening, phrases: pair })
  const heardRef = useRef('')
  heardRef.current = l.text

  const play = (text: string, k = round) => {
    setPlaying(true)
    speak(text, { voice: pick(VOICES, k), rate: pick(RATES, k) }).catch(() => {}).finally(() => setPlaying(false))
  }

  // Each hearing round plays its word once by itself.
  useEffect(() => {
    if (phase !== 'hear') return
    const id = setTimeout(() => play(hearWord), 350)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round])
  useEffect(() => () => stopSpeaking(), [])

  const answer = (k: number) => {
    if (chosen !== null) return
    setChosen(k)
    if (k === target) { setRight(r => r + 1); sfx('ok') } else sfx('miss')
  }
  const nextRound = () => {
    if (round + 1 >= HEAR_ROUNDS) { setPhase('say'); setSayStart(Date.now()); return }
    setRound(r => r + 1); setChosen(null); setTarget(Math.random() < 0.5 ? 0 : 1)
  }

  // Saying: grade as soon as the recognizer hears one of the pair words; give up quietly after 5 s.
  useEffect(() => {
    if (!listening) return
    const g = gradeSaid(l.text, sayWord, pair[(sayIdx + 1) % 2])
    if (g && g !== 'close') finishTry(g)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l.text, listening])
  useEffect(() => {
    if (!listening) return
    const id = setTimeout(() => finishTry(gradeSaid(heardRef.current, sayWord, pair[(sayIdx + 1) % 2])), 5000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening])
  useEffect(() => {
    if (phase !== 'say' || !sayStart) return
    const id = setTimeout(() => setTimeUp(true), SAY_SECONDS * 1000)
    return () => clearTimeout(id)
  }, [phase, sayStart])

  function finishTry(g: Grade | null) {
    setListening(false)
    setGrade(g)
    if (!g) return
    setTries(n => n + 1)
    sfx(g === 'clear' ? 'ok' : g === 'close' ? 'close' : 'miss')
    if (g === 'clear') setClear(c => c + 1)
  }
  const nextSay = () => { setGrade(null); setSayIdx(i => i + 1) }
  const done = clear >= CLEAR_GOAL || timeUp || l.status === 'unsupported' || l.status === 'denied'
  const finish = () => {
    stopSpeaking(); setListening(false); setPhase('end'); sfx('done')
    onDone({ heard: { right, total: HEAR_ROUNDS }, said: { clear, tries }, ms: Date.now() - t0.current })
  }

  const ipaOf = (w: string) => soundOfWord(w)?.ipa
  const tileTone = (k: number) =>
    chosen === null ? 'bg-p-lilac' : k === target ? 'bg-p-mint ring-4 ring-hit' : k === chosen ? 'bg-p-pink ring-4 ring-miss' : 'bg-p-lilac opacity-60'

  return (
    <div className={`flex h-dvh min-h-0 flex-col gap-4 overflow-hidden p-4 ${className}`} data-mic={listening ? 'open' : undefined}>
      {phase === 'hear' && (
        <>
          <header className="text-center">
            <p className="text-sm text-muted">اسمع وبعدين اختار · {round + 1} من {HEAR_ROUNDS}</p>
            <h2 className="mt-1 text-2xl font-bold">أي وحدة سمعت؟</h2>
          </header>
          <button type="button" onClick={() => play(hearWord)} disabled={playing}
            className="press btn-glow mx-auto flex min-h-16 min-w-16 items-center justify-center rounded-full bg-listen px-6 text-lg font-bold text-white disabled:opacity-70"
            aria-label="اسمع مرة ثانية">
            {playing ? '…' : '▶'} اسمع
          </button>
          <div className="grid flex-1 grid-cols-2 content-center gap-3" dir="ltr">
            {pair.map((w, k) => (
              <button key={w} type="button" onClick={() => answer(k)} disabled={chosen !== null}
                className={`fun-card press flex min-h-32 flex-col items-center justify-center text-center ${tileTone(k)}`}>
                <span className="en text-4xl font-extrabold">{w}</span>
                {ipaOf(w) && <span className="en mt-1 text-base text-listen">/{ipaOf(w)}/</span>}
              </button>
            ))}
          </div>
          <div role="status" aria-live="polite" className="min-h-24 text-center">
            {chosen !== null && (
              <>
                <p className={`text-lg font-bold ${chosen === target ? 'text-hit' : 'text-miss'}`}>
                  {chosen === target ? 'صح! ودنك ممتازة' : <>كانت <span dir="ltr" className="en">{hearWord}</span></>}
                </p>
                <div className="mt-2 flex justify-center gap-2">
                  {chosen !== target && (
                    <button type="button" className="press min-h-12 rounded-full bg-card px-4 font-semibold"
                      onClick={async () => { await speak(pair[0], { rate: RATE.slowWord }).catch(() => {}); await speak(pair[1], { rate: RATE.slowWord }).catch(() => {}) }}>
                      اسمع الثنين
                    </button>
                  )}
                  <button type="button" onClick={nextRound} className="press btn-glow min-h-12 rounded-full bg-act px-6 font-bold text-white">التالي</button>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {phase === 'say' && (
        <>
          <header className="text-center">
            <p className="text-sm text-muted">توا قولها انت</p>
            <div className="mt-1 flex justify-center gap-2" aria-label={`واضح ${clear} من ${CLEAR_GOAL}`}>
              {Array.from({ length: CLEAR_GOAL }, (_, k) => (
                <span key={k} className={`h-3.5 w-3.5 rounded-full ${k < clear ? 'bg-hit' : 'bg-line'}`} />
              ))}
            </div>
          </header>
          <div className="fun-card flex flex-1 flex-col items-center justify-center bg-p-mint text-center">
            <span dir="ltr" className="en text-5xl font-extrabold">{sayWord}</span>
            {ipaOf(sayWord) && <span dir="ltr" className="en mt-1 text-lg text-listen">/{ipaOf(sayWord)}/</span>}
            <button type="button" onClick={() => play(sayWord, sayIdx)} className="press mt-3 min-h-12 rounded-full bg-card px-4 font-semibold">▶ اسمعها</button>
            {showMouth && ipaOf(sayWord) && (
              <div className="mt-2">
                <MouthGuide sound={ipaOf(sayWord)!} />
                <p className="mt-1 max-w-xs text-sm">{MOUTH_SHAPES[ipaOf(sayWord)!]?.tip}</p>
              </div>
            )}
            {!showMouth && ipaOf(sayWord) && MOUTH_SHAPES[ipaOf(sayWord)!] && (
              <button type="button" onClick={() => setShowMouth(true)} className="mt-2 min-h-11 text-sm font-semibold text-act underline">كيف نطلّعها؟</button>
            )}
          </div>
          <div role="status" aria-live="polite" className="min-h-10 text-center text-lg font-bold">
            {grade && <span className={grade === 'clear' ? 'text-hit' : grade === 'close' ? 'text-ambush' : 'text-miss'}>{GRADE_AR[grade]}</span>}
            {grade === 'again' && <span className="block text-sm font-normal text-muted">طلعت قريبة من <span dir="ltr" className="en">{pair[(sayIdx + 1) % 2]}</span></span>}
            {!grade && !listening && tries > 0 && <span className="text-sm font-normal text-muted">ما سمعتش كويس، عاود</span>}
            {listening && <span className="text-listen">نسمع فيك…</span>}
          </div>
          <ListenNotice status={l.status} className="text-center" />
          <div className="flex justify-center gap-3">
            {done ? (
              <button type="button" onClick={finish} className="press btn-glow min-h-14 rounded-full bg-act px-8 text-lg font-bold text-white">التالي</button>
            ) : grade ? (
              <button type="button" onClick={nextSay} className="press btn-glow min-h-14 rounded-full bg-act px-8 text-lg font-bold text-white">الكلمة الجاية</button>
            ) : (
              <button type="button" onClick={() => { stopSpeaking(); setGrade(null); setListening(true) }} disabled={listening}
                className="press btn-glow min-h-16 min-w-16 rounded-full bg-p-pink px-8 text-lg font-bold text-ink disabled:opacity-60">
                قولها
              </button>
            )}
          </div>
        </>
      )}

      {phase === 'end' && (
        <div className="fun-card m-auto bg-p-mint text-center">
          <p className="text-2xl font-bold">برافو!</p>
          <p className="mt-1">سمعت صح {right} من {HEAR_ROUNDS} · قلتها واضحة {clear} مرات</p>
        </div>
      )}
    </div>
  )
}
