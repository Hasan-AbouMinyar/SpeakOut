import { useEffect, useRef, useState } from 'react'
import { BoltIcon, CheckIcon } from '../icons'
import { sfx } from '../lib/sfx'
import { phraseUsed, toWords } from '../lib/text'
import { RATE, speak } from '../lib/voice'
import SpeakTask from '../speak/SpeakTask'
import type { SpeakAnswer, SpeakVerdict } from '../speak/SpeakTask.types'
import { SpeakerIcon } from '../ui'

export type QuickQ = { word: string; options: string[]; answer: number }

const SKIP = new Set(['the', 'and', 'that', 'this', 'with', 'from', 'have', 'were', 'they', 'their', 'there', 'what', 'when', 'into', 'your', 'about', 'would', 'could'])

/** Pick a word from the line worth checking, with its meaning and three others from the same story. */
export function makeQuickQ(line: string, gloss: Record<string, string>, avoid: Set<string> = new Set()): QuickQ | null {
  const meanings = [...new Set(Object.values(gloss))]
  const cands = [...new Set(toWords(line))].filter(w => gloss[w] && w.length >= 4 && !SKIP.has(w) && !avoid.has(w))
  if (!cands.length || meanings.length < 4) return null
  cands.sort((a, b) => b.length - a.length)
  const word = cands[Math.floor(Math.random() * Math.min(3, cands.length))]
  const right = gloss[word]
  const others = meanings.filter(m => m !== right).sort(() => Math.random() - 0.5).slice(0, 3)
  const options = [...others, right].sort(() => Math.random() - 0.5)
  return { word, options, answer: options.indexOf(right) }
}

/** The say-it question: did the learner's sentence use the word? Local, no AI (a fair try, not a grammar test). */
export function usedWord(word: string, a: SpeakAnswer): SpeakVerdict {
  return phraseUsed(word, a.text)
    ? { tier: 'ok', noteAr: 'استعملتها في جملة — هكي تثبت.' }
    : { tier: 'close', noteAr: 'ما سمعتش الكلمة في جملتك. جرّب مرة ثانية.' }
}

/**
 * "اختبار سريع": one word from the line you just wrote, pick its meaning (keys 1–4).
 * `say` (the A2 say-it question): after the right meaning, use the word in a short sentence (a SpeakTask preset).
 */
export default function QuickQuiz({ q, say = false, onDone: done }: { q: QuickQ; say?: boolean; onDone: (right: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  // "متابعة" and the verdict's own timer can both fire: the parent hears one answer.
  const ended = useRef(false)
  const onDone = (right: boolean) => { if (!ended.current) { ended.current = true; done(right) } }
  const [saying, setSaying] = useState(false)
  const ok = picked === q.answer

  useEffect(() => { speak(q.word, { rate: RATE.word }) }, [q.word])

  function pick(k: number) {
    if (picked !== null) return
    setPicked(k)
    const right = k === q.answer
    sfx(right ? 'ok' : 'miss')
    if (right) setTimeout(() => (say ? setSaying(true) : onDone(true)), 1100)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (saying) return
      const n = Number(e.key)
      if (n >= 1 && n <= q.options.length) { e.preventDefault(); pick(n - 1) }
      else if (e.key === 'Enter' && picked !== null && !ok) { e.preventDefault(); onDone(false) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  return (
    <section className="enter mx-auto w-full max-w-2xl">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-act"><BoltIcon className="size-4" /> اختبار سريع</p>
      <div className="mt-4 flex items-center justify-between gap-4">
        <h2 className="en en-display text-5xl font-extrabold md:text-6xl" dir="ltr">{q.word}</h2>
        <button onClick={() => speak(q.word, { rate: RATE.word })} aria-label="اسمع الكلمة"
          className="press grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-sheet text-listen"><SpeakerIcon /></button>
      </div>
      <p className="mt-3 text-sm text-muted">{picked === null ? 'اختر المعنى' : ok ? <span className="text-hit"><CheckIcon className="size-4" /> صح!</span> : <span className="text-miss">مش هذي — الصح بالأخضر</span>}</p>
      <div className="mt-4 grid gap-3">
        {q.options.map((o, k) => {
          if (picked !== null && ok && k !== q.answer) return null
          const st = picked === null ? 'border-line hover:border-act/40 hover:bg-act-soft' : k === q.answer ? 'border-hit bg-hit/10 text-hit' : k === picked ? 'shake border-miss bg-miss/10 text-miss' : 'border-line opacity-50'
          return (
            <button key={k} disabled={picked !== null} onClick={() => pick(k)}
              className={`press flex min-h-16 cursor-pointer items-center gap-3.5 rounded-[1.25rem] border-2 bg-sheet px-4 py-3 text-start text-lg font-semibold transition-colors disabled:cursor-default ${st}`}>
              <span className={`num grid size-8 shrink-0 place-items-center rounded-[10px] border-[1.5px] text-[13px] font-bold ${picked !== null && k === q.answer ? 'border-hit bg-hit text-white' : picked === k ? 'border-miss bg-miss text-white' : 'border-line text-muted'}`}>{k + 1}</span>
              <span className="flex-1">{o}</span>
              {picked !== null && k === q.answer && <CheckIcon className="size-5" />}
            </button>
          )
        })}
      </div>
      {saying && (
        <div className="pop mt-6 rounded-[1.25rem] border border-line bg-card p-4">
          <SpeakTask compact prompt={{ ar: 'قول جملة قصيرة فيها الكلمة.' }} seconds={20} input="both" hints={[q.word]}
            evaluate={async a => usedWord(q.word, a)} onDone={(t, v) => { if (!t) onDone(true); else if (v?.tier === 'ok') setTimeout(() => onDone(true), 1400) }} />
          <button onClick={() => onDone(true)} className="mt-3 cursor-pointer text-sm text-muted underline">متابعة</button>
        </div>
      )}
      {picked !== null && !ok && (
        <button onClick={() => onDone(false)} className="pop press mt-5 cursor-pointer rounded-full btn-glow bg-cta px-6 py-3 font-semibold text-on-cta">متابعة</button>
      )}
    </section>
  )
}
