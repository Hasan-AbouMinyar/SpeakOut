import { SOUND_PASS, explainIssue, type WordSound } from './lib/phonemes'
import type { CefrLevel } from './lib/cefrWords'
import { BulbIcon } from './icons'
import { ARTICULATION } from './pron/articulation'
import { SoundGuide } from './pron/MouthGuide'
import { Collocations } from './coach/Collocations'
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { sfx } from './lib/sfx'
import { cachedWord, explainWord, splitSyllables, type WordInfo } from './lib/tutor'
import { DICT_ATTRIBUTION, lookupWord, type DictEntry } from './lib/dictionary'
import { TATOEBA_ATTRIBUTION, examplesFor, tatoebaUrl, type Example } from './lib/examples'
import { addPhrases, db } from './lib/db'
import { norm, toWords } from './lib/text'
import { RATE, speak, stopSpeaking } from './lib/voice'
import { rulesFor } from './content/phonics'
import { SHEET_EVENT } from './speak/sheetEvent'
import type { SpeakAnswer, SpeakTake, SpeakVerdict } from './speak/SpeakTask.types'
import { BANDS } from './domain/learner/cefr'
import { Btn, onOpenWord, SpeakerIcon, useLevel, type WordReq } from './ui'

// The recorder only loads when the learner chooses to say the word: the card itself stays small (ADR-014).
const SpeakTask = lazy(() => import('./speak/SpeakTask'))

/**
 * Tap any English word → this card slides up (R4.4).
 * Free data first, all of it instant or cached: the dictionary (Wiktionary: IPA, a plain definition, a HUMAN recording,
 * played before any synthetic voice, failing silently), up to two real Tatoeba sentences at your level with the
 * Arabic under each, the local syllable split and the offline reading rules. The AI is asked only when you tap
 * «اشرحلي» (meaning in THIS sentence + reading tricks), so opening a word costs no AI call at all.
 * Two actions: «قولها من المعنى» (the main one: recall + say, through the one SpeakTask) and «زيدها للمراجعة».
 */
export default function WordSheet() {
  const level = useLevel()
  const content = level?.content ?? 'B1' // the one level (ADR-006)
  const [req, setReq] = useState<WordReq | null>(null)
  const [dict, setDict] = useState<DictEntry | null | undefined>(undefined) // undefined = still looking
  const [examples, setExamples] = useState<Example[]>([])
  const [examplesDone, setExamplesDone] = useState(false)
  const [info, setInfo] = useState<WordInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(-1) // syllable being spoken
  const [saying, setSaying] = useState(false)
  const [revealed, setRevealed] = useState(false) // the recall try is judged: the word may show again
  const [bank, setBank] = useState<'idle' | 'saved' | 'had' | 'no'>('idle')
  const [cefr, setCefr] = useState<CefrLevel | null>(null) // the word's CEFR-J level, when it is listed
  const audio = useRef<HTMLAudioElement | null>(null)
  const reqRef = useRef<WordReq | null>(null)
  reqRef.current = req

  useEffect(() => onOpenWord(r => { setReq(r); sfx('open'); dispatchEvent(new CustomEvent(SHEET_EVENT, { detail: true })) }), [])

  // A new word: everything free loads at once; the AI waits for a tap.
  const word = req?.word
  const context = req?.context
  useEffect(() => {
    if (!word) return
    let on = true
    setSaying(false); setRevealed(false); setBank('idle'); setFailed(false); setActive(-1); setDict(undefined); setExamples([]); setExamplesDone(false)
    setInfo(cachedWord(word, context ?? '')) // a card the AI already explained once: no new call
    const looked = lookupWord(word)
    looked.then(d => { if (on) setDict(d) })
    setCefr(null)
    import('./lib/cefrWords').then(c => c.loadCefr().then(t => { const l = c.levelOf(word, t); if (on && l !== null) setCefr(c.levelName(l)) })).catch(() => {})
    // Hear it the moment you ask: the human recording if the dictionary answers quickly, else the app voice.
    const quick = new Promise<null>(r => setTimeout(() => r(null), 900))
    Promise.race([looked, quick]).then(d => { if (on) hear(d?.audio) })
    // Up to two real sentences at YOUR level; when none uses the word there, the word's own level.
    const lv = level?.band ? BANDS.indexOf(level.band) + 1 : 0
    ;(lv ? examplesFor(word, { band: lv, max: 2 }) : Promise.resolve([]))
      .then(xs => (xs.length ? xs : examplesFor(word, { max: 2 })))
      .catch(() => [])
      .then(xs => { if (on) { setExamples(xs.slice(0, 2)); setExamplesDone(true) } })
    void db.phrases.where('text').equalsIgnoreCase(word).count().then(n => { if (on && n) setBank('had') }).catch(() => {})
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', esc)
    return () => { on = false; removeEventListener('keydown', esc) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, context])

  /** The human recording first (Wiktionary), the app voice when there is none or it fails — silently. */
  function hear(url?: string, rate: number = RATE.word) {
    const w = reqRef.current?.word
    if (!w) return
    stopSpeaking()
    audio.current?.pause()
    let fell = false // a broken file fires BOTH onerror and the play() rejection: speak once
    // …and never after the card closed or a newer play started (audio.current moved on).
    const fallback = () => { if (fell || audio.current !== a) return; fell = true; void speak(w, { rate }).catch(() => {}) }
    const a = url && typeof Audio !== 'undefined' ? new Audio(url) : null
    if (!a) { audio.current = null; void speak(w, { rate }).catch(() => {}); return }
    audio.current = a
    a.onerror = fallback
    a.play().catch(fallback)
  }

  const explain = () => {
    if (!req) return
    setFailed(false)
    setBusy(true)
    explainWord(req.word, req.context, content)
      .then(i => { if (reqRef.current?.word === req.word) setInfo(i) })
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }

  function close() {
    stopSpeaking(); audio.current?.pause(); audio.current = null
    setSaying(false); setReq(null); setInfo(null); setDict(undefined); setExamples([]); setActive(-1)
    dispatchEvent(new CustomEvent(SHEET_EVENT, { detail: false }))
  }
  if (!req) return null

  const syl = info?.syllables ?? splitSyllables(req.word)
  const stress = info ? info.stress : -1
  const sayParts = info?.sayAs?.split('-') ?? []
  const rules = rulesFor(req.word)
  const ipa = (dict?.ipa || info?.ipa || '').replace(/^\/|\/$/g, '')
  const sense = dict?.senses[0]
  const meaningAr = req.gloss || info?.meaningAr || ''
  // The recall cue: the Arabic meaning, else the plain English definition — never one that gives the word away.
  const hidesWord = (s: string) => !toWords(s).includes(norm(req.word))
  const cue = meaningAr || (sense && hidesWord(sense.def) ? sense.def : '')
  const ownExample = !examples.length ? dict?.senses.find(s => s.example)?.example : undefined
  // «قولها من المعنى» is recall: while the try is open, everything that shows or spells the word is hidden.
  const recall = saying && !!cue && !revealed
  const credits = [dict && DICT_ATTRIBUTION, examples.length > 0 && TATOEBA_ATTRIBUTION].filter(Boolean).join(' · ')

  // Syllable by syllable, then the whole word: chunk → blend (how good readers decode long words).
  async function bySyllable() {
    for (let i = 0; i < syl.length; i++) {
      setActive(i)
      await speak(sayParts.length === syl.length ? sayParts[i].toLowerCase() : syl[i], { rate: RATE.syllable }).catch(() => {})
      await new Promise(r => setTimeout(r, 180))
    }
    setActive(-1)
    hear(dict?.audio, RATE.slowWord)
  }

  async function addToBank() {
    if (!req) return
    const hint = sense && hidesWord(sense.def) ? sense.def.slice(0, 120) : ''
    const n = await addPhrases([{ text: req.word.toLowerCase(), ar: meaningAr, hint, context: req.context, source: 'help', kind: 'word' }]).catch(() => 0)
    if (n) { setBank('saved'); sfx('ok') } else setBank(b => (b === 'had' ? 'had' : 'no'))
  }

  /** Did the learner say THE word, and how clear were its sounds? Same rule as the read-aloud check. */
  async function judge(a: SpeakAnswer, take: SpeakTake): Promise<SpeakVerdict> {
    const w = norm(req!.word)
    if (!toWords(a.text).includes(w)) {
      return { tier: 'miss', noteAr: a.text.trim() ? `سمعت «${a.text.trim().slice(0, 40)}». الكلمة كانت ${req!.word}.` : 'ما سمعتش كلمة. عاود.', better: req!.word }
    }
    const s = (await take.sounds())?.find(x => norm(x.word) === w)
    if (s) setReq(q => (q ? { ...q, sounds: s } : q))
    if (s && s.score !== null && s.score < SOUND_PASS) {
      return { tier: 'close', noteAr: `جبتها! ${s.issues.length ? explainIssue(s.issues[0]) : 'نطقها مازال يحتاج شوية.'}`, better: req!.word }
    }
    return { tier: 'ok', noteAr: 'جبتها من المعنى، وواضحة.' }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="backdrop absolute inset-0 bg-ink/25" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label={recall ? 'قول الكلمة من معناها' : req.word}
        className="sheet relative max-h-[85dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-sheet px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_40px_rgb(0_0_0/0.12)] sm:px-6">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0" dir="ltr" lang="en">
            {recall ? <div className="en en-display text-5xl font-bold text-line" aria-hidden>? ? ?</div>
              : <div className="en en-display truncate text-5xl font-bold">{req.word}</div>}
            <div className="en mt-1 flex h-6 items-center gap-2 text-lg text-muted">
              {ipa && !recall ? <span>/{ipa}/</span> : null}
              {cefr && !recall && <span title="مستوى الكلمة (CEFR-J)" className="num rounded-full bg-act-soft px-2 py-px text-xs font-bold text-act">{cefr}</span>}
            </div>
          </div>
          <button onClick={close} className="press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-card hover:text-ink" aria-label="إغلاق">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        {!recall && req.heard && (
          <div className="mt-4 rounded-[.875rem] border border-miss/25 bg-miss/5 px-4 py-2 text-sm">
            إيفا سمعتك تقول <span dir="ltr" lang="en" className="en font-semibold text-miss">{req.heard}</span> بدل <span dir="ltr" lang="en" className="en font-semibold">{req.word}</span>
          </div>
        )}
        {!recall && req.sounds && req.sounds.score !== null && <SoundReport s={req.sounds} />}
        {!recall && meaningAr && <div className="mt-3 text-xl font-semibold">{meaningAr}</div>}

        {!recall && <>
        {/* Syllables: tap one to hear it; the stressed one is bold and blue. */}
        <div className="mt-5 flex flex-wrap items-end gap-2" dir="ltr">
          {syl.map((s, i) => (
            <button key={i} onClick={() => speak(sayParts.length === syl.length ? sayParts[i].toLowerCase() : s, { rate: RATE.syllable }).catch(() => {})}
              className={`press en flex min-h-12 cursor-pointer flex-col items-center rounded-[.875rem] border px-4 py-2 transition-colors ${
                i === active ? 'border-listen bg-listen/10' : i === stress ? 'border-listen/40 bg-listen/5' : 'border-line bg-card'}`}>
              <span className={`text-2xl ${i === stress ? 'font-bold text-listen' : 'font-medium'}`}>{s}</span>
              <span className="h-4 text-xs text-muted">{sayParts.length === syl.length ? sayParts[i] : ''}</span>
            </button>
          ))}
        </div>
        {stress >= 0 && syl.length > 1 && <p className="mt-2 text-sm text-muted">الضغط على المقطع الأزرق: قوله أعلى وأطول شوية.</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          <Btn kind="listen" onClick={() => hear(dict?.audio)}><SpeakerIcon /> اسمعها</Btn>
          <Btn kind="ghost" onClick={() => { audio.current?.pause(); void speak(req.word, { rate: RATE.crawl }).catch(() => {}) }}>ببطء</Btn>
          {syl.length > 1 && <Btn kind="ghost" onClick={bySyllable}>مقطع مقطع</Btn>}
        </div>
        </>}

        {/* The two things to DO with a word: say it from its meaning (main), keep it for review. */}
        {saying ? (
          <div className="pop mt-4 rounded-[1.25rem] border border-line bg-card px-4 py-3">
            <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-line/60" aria-label="يحمّل" />}>
              <SpeakTask key={req.word} compact hints={[req.word]} evaluate={judge}
                prompt={cue ? { ar: 'قول الكلمة اللي معناها:' } : { ar: 'اقرأ الكلمة بصوتك:', en: req.word }}
                onDone={() => setRevealed(true)}>
                {cue && <p className={`text-lg font-semibold ${meaningAr ? '' : 'en'}`} {...(meaningAr ? {} : { dir: 'ltr', lang: 'en' })}>{cue}</p>}
              </SpeakTask>
            </Suspense>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn onClick={() => { stopSpeaking(); audio.current?.pause(); setSaying(true) }} className="flex-1 sm:flex-none">{cue ? 'قولها من المعنى' : 'قولها'}</Btn>
            <BankButton state={bank} onAdd={addToBank} />
          </div>
        )}
        {saying && !recall && <div className="mt-2"><BankButton state={bank} onAdd={addToBank} /></div>}

        {!recall && <>

        {/* Dictionary: a plain definition (English, simple), free and cached forever. */}
        {sense && (
          <div className="mt-6">
            <div className="text-sm text-muted">المعنى في القاموس</div>
            <p dir="ltr" lang="en" className="en mt-1 text-lg leading-snug">
              {sense.pos && <span className="me-2 text-sm text-muted italic">{sense.pos}</span>}{sense.def}
            </p>
          </div>
        )}
        {dict === undefined && !sense && <div className="mt-6 h-4 w-2/3 animate-pulse rounded bg-line/70" aria-label="يحمّل" />}

        {/* Real sentences at your level, the Arabic under each (Tatoeba, text only). */}
        {examplesDone && !examples.length && !ownExample && dict !== undefined && (
          <p className="mt-5 text-sm text-muted">ما لقيناش جملة فيها الكلمة هادي بعد.</p>
        )}
        {(examples.length > 0 || ownExample) && (
          <div className="mt-5">
            <div className="mb-1 text-sm text-muted">في جملة</div>
            <ul className="space-y-2">
              {examples.length ? examples.map(x => <ExampleRow key={x.enId} en={x.en} ar={x.ar} href={tatoebaUrl(x.enId)} />)
                : <ExampleRow en={ownExample!} />}
            </ul>
          </div>
        )}

        {/* Reading rules: instant and offline, from the built-in phonics table. */}
        {rules.length > 0 && (
          <div className="mt-5 space-y-2">
            {rules.map(r => (
              <div key={r.id} className="rounded-[1.25rem] border border-listen/20 bg-listen/5 p-4">
                <div className="mb-1 flex flex-wrap items-baseline gap-2">
                  <span className="font-semibold text-listen">{r.titleAr}</span>
                  <span dir="ltr" className="en text-xs text-muted">{r.sound}</span>
                </div>
                <p className="leading-relaxed">{r.ruleAr}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted"><BulbIcon className="me-1 size-4 text-ambush" />{r.trickAr}</p>
              </div>
            ))}
          </div>
        )}

        {/* The AI, only on demand: meaning in THIS sentence + reading tricks (one cached call per word and sentence). */}
        {info?.meaningAr || info?.tricks.length ? (
          <div className="stagger mt-5 space-y-3">
            {info.meaningAr && !req.gloss && (
              <div style={{ '--i': 0 } as CSSProperties}>
                <div className="text-sm text-muted">معناها هنا</div>
                <div className="text-2xl font-semibold">{info.meaningAr}</div>
              </div>
            )}
            {info.tricks.length > 0 && (
              <div style={{ '--i': 1 } as CSSProperties} className="rounded-[1.25rem] border border-ambush/25 bg-ambush/5 p-4">
                <div className="mb-2 text-sm font-semibold text-ambush">حيل القراءة</div>
                <ul className="space-y-1.5">{info.tricks.map((t, i) => <li key={i} className="leading-relaxed">{t}</li>)}</ul>
              </div>
            )}
          </div>
        ) : busy ? (
          <div className="mt-5 space-y-3" aria-label="يحمّل">
            {[60, 85].map((w, i) => <div key={i} className="h-4 animate-pulse rounded bg-line/70" style={{ width: `${w}%` }} />)}
          </div>
        ) : (
          <div className="mt-5">
            {failed && <p className="mb-2 text-sm text-muted">الذكاء الاصطناعي مزدحم توا. القاموس والصوت شغالين.</p>}
            <Btn kind="ghost" onClick={explain}><BulbIcon className="size-4" /> {failed ? 'جرّب مرة ثانية' : 'اشرحلي معناها هنا وكيف نقراها'}</Btn>
          </div>
        )}

        <Collocations word={req.word} />

        {credits && <p className="mt-6 text-xs text-muted" dir="ltr" lang="en">{credits}</p>}
        </>}
      </div>
    </div>
  )
}

function BankButton({ state, onAdd }: { state: 'idle' | 'saved' | 'had' | 'no'; onAdd: () => void }) {
  if (state === 'saved') return <span role="status" className="inline-flex min-h-12 items-center px-2 font-semibold text-hit">تزادت للمراجعة ✓</span>
  if (state === 'had') return <span className="inline-flex min-h-12 items-center px-2 text-muted">موجودة في مراجعتك ✓</span>
  if (state === 'no') return <span role="status" className="inline-flex min-h-12 items-center px-2 text-sm text-muted">كلمة صغيرة، ما تحتاجش مراجعة.</span>
  return <Btn kind="ghost" onClick={onAdd}>زيدها للمراجعة</Btn>
}

function ExampleRow({ en, ar, href }: { en: string; ar?: string; href?: string }) {
  return (
    <li className="flex items-start gap-3">
      <button onClick={() => speak(en).catch(() => {})} className="press mt-0.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-listen/10 text-listen" aria-label="اسمع الجملة">
        <SpeakerIcon className="size-4" />
      </button>
      <div className="min-w-0">
        <p dir="ltr" lang="en" className="en text-lg leading-snug">
          {en}
          {href && <a href={href} target="_blank" rel="noreferrer noopener" className="ms-1 inline-grid size-6 place-items-center rounded-full align-middle text-xs text-muted no-underline hover:bg-card" aria-label="مصدر الجملة">↗</a>}
        </p>
        {ar && <p className="text-base text-muted">{ar}</p>}
      </div>
    </li>
  )
}

/** The per-sound report of the last attempt (from the judge or the read-aloud check). */
function SoundReport({ s }: { s: WordSound }) {
  if (s.score === null) return null
  const pass = s.score >= SOUND_PASS
  const x = s.issues.find(i => i.expected && ARTICULATION[i.expected])
  return (
    <div className={`mt-3 rounded-[.875rem] border px-4 py-3 text-sm ${pass ? 'border-hit/25 bg-hit/5' : 'border-miss/25 bg-miss/5'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>نطقك صوت صوت:</span>
        <span className="en font-semibold" dir="ltr">/{s.heard.join('')}/</span>
        <span className="text-muted">الصح</span>
        <span className="en font-semibold" dir="ltr">/{s.expected.join('')}/</span>
        <span className={`num ms-auto font-bold ${pass ? 'text-hit' : 'text-miss'}`}>{Math.round(s.score * 100)}%</span>
      </div>
      {s.phones && (
        <div className="mt-2 flex flex-wrap gap-1" dir="ltr">
          {s.phones.map((p, i) => (
            <span key={i} title={`${Math.round(p.score * 100)}%`}
              className={`en rounded-lg px-2 py-0.5 font-semibold ${p.verdict === 'good' ? 'bg-hit/10 text-hit' : p.verdict === 'close' ? 'bg-ambush/10 text-ambush' : 'bg-miss/15 text-miss'}`}>
              {p.unit}
            </span>
          ))}
        </div>
      )}
      {s.stress && s.stress.ok !== null && s.stress.syllables.length > 1 && (
        <div className="mt-2">
          الضغط:{' '}
          <span className="en font-semibold" dir="ltr">
            {s.stress.syllables.map((y, k) => (
              <span key={k} className={k === s.stress!.expected ? 'text-listen' : 'text-muted'}>{k > 0 && '·'}{k === s.stress!.expected ? y.toUpperCase() : y}</span>
            ))}
          </span>{' '}
          {s.stress.ok ? <span className="text-hit">مضبوط</span>
            : <span className="text-miss">ضغطت على <span dir="ltr" className="en font-semibold">{s.stress.syllables[s.stress.heard]}</span> — اضغط على المقطع الأزرق (أعلى وأطول).</span>}
        </div>
      )}
      {s.issues.length > 0 && (
        <ul className="mt-2 space-y-1">
          {[...new Set(s.issues.map(explainIssue))].slice(0, 3).map(t => <li key={t}>• {t}</li>)}
        </ul>
      )}
      {x && <div className="mt-3"><SoundGuide expected={x.expected} heard={x.heard && ARTICULATION[x.heard] ? x.heard : undefined} /></div>}
    </div>
  )
}
