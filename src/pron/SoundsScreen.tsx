// The Sounds door (R4.3 = 04 §3.3 + STRUCTURE-10 + VISUAL-13): one list of sound pairs, most useful first
// (functional load × your own slips, soundsRank.ts), each opening the same three steps:
//   1. SEE IT  — MouthCard for both sounds + the pair's melody in a choice question ("Is it pin or bin?");
//   2. HEAR, THEN SAY — SoundDrill (perception before production; ends after 3 «واضح» or 90 s, then «التالي»);
//   3. ResultFrame — clarity of this drill only, the next pair is the main button.
// Clarity, never "accent". Writes only a small practice log (which pair, how many visits) to prefs.
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Scene } from '../art'
import { db } from '../lib/db'
import { getJSON, setJSON } from '../lib/prefs'
import { RATE, speak, stopSpeaking } from '../lib/voice'
import { LessonBar } from '../session/LessonBar'
import { ResultFrame } from '../ui/ResultFrame'
import { TaskAction, TaskScreen } from '../ui/TaskScreen'
import { SyllableMelody } from './MelodyChart'
import { MouthCard } from './MouthGuide'
import { CONTRASTS, contrastsFor, type Contrast } from './mouthShapes'
import SoundDrill, { type DrillResult } from './SoundDrill'
import { choiceLine, contrastKey, normIpa, pairFor, rankContrasts, type Ranked } from './soundsRank'

type Log = Record<string, { n: number; at: number; clarity?: number }>
const LOG_KEY = 'the-run-sounds-log'

type View =
  | { at: 'list' }
  | { at: 'learn'; c: Contrast }
  | { at: 'drill'; c: Contrast; pair: [string, string] }
  | { at: 'done'; c: Contrast; pair: [string, string]; r: DrillResult }

const nameOf = (c: Pick<Contrast, 'a' | 'b'>) => (
  <span dir="ltr" className="en inline-block">/{c.a}/ <span className="text-muted">·</span> /{c.b}/</span>
)
// Each IPA name is bidi-isolated (LRI … PDI) so the slashes stay put inside an Arabic sentence.
const nameText = (c: Pick<Contrast, 'a' | 'b'>) => `\u2066/${c.a}/\u2069 و \u2066/${c.b}/\u2069`

/**
 * `focus` = an IPA sound to open straight on (e.g. from the word card: "you said b for p"); its highest-load pair opens.
 */
export default function SoundsScreen({ onExit, focus }: { onExit: () => void; focus?: string }) {
  const rows = useLiveQuery(() => db.sounds.toArray().catch(() => []), [])
  const [log, setLog] = useState<Log>(() => getJSON<Log>(LOG_KEY, {}))
  const ranked = useMemo(() => rankContrasts(CONTRASTS, rows ?? []), [rows])
  const [view, setView] = useState<View>(() => {
    const c = focus ? contrastsFor(normIpa(focus))[0] : undefined
    return c ? { at: 'learn', c } : { at: 'list' }
  })
  useEffect(() => () => stopSpeaking(), [])

  const visits = (c: Contrast) => log[contrastKey(c)]?.n ?? 0
  const startDrill = (c: Contrast) => { stopSpeaking(); setView({ at: 'drill', c, pair: pairFor(c, visits(c)) }) }
  const finished = (c: Contrast, pair: [string, string], r: DrillResult) => {
    const clarity = r.said.tries ? r.said.clear / r.said.tries : undefined
    const next = { ...log, [contrastKey(c)]: { n: visits(c) + 1, at: Date.now(), ...(clarity != null ? { clarity } : {}) } }
    setLog(next)
    setJSON(LOG_KEY, next)
    setView({ at: 'done', c, pair, r })
  }
  /** The next pair down the ranked list (wraps), skipping the one just done. */
  const after = (c: Contrast) => {
    const i = ranked.findIndex(x => x.contrast === c)
    return ranked[(i + 1) % ranked.length]?.contrast ?? c
  }

  if (view.at === 'drill') {
    const { c, pair } = view
    return (
      <div className="relative">
        <button type="button" onClick={() => { stopSpeaking(); setView({ at: 'learn', c }) }} aria-label="ارجع"
          className="press absolute top-[max(.75rem,env(safe-area-inset-top))] start-3 z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-card/80 text-muted hover:text-ink">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
        </button>
        <SoundDrill key={pair.join('|')} pair={pair} onDone={r => finished(c, pair, r)} className="mx-auto max-w-[720px] pt-16" />
      </div>
    )
  }

  if (view.at === 'done') {
    const { c, pair, r } = view
    const nx = after(c)
    const clarity = r.said.tries ? r.said.clear / r.said.tries : undefined
    return (
      <ResultFrame title="برافو!" goal={`تفرّق بين ${nameText(c)}`} did={{ chunk: `${pair[0]} · ${pair[1]}` }}
        stats={clarity != null ? { clarity } : undefined} canSay={pair} mood={clarity != null && clarity >= 0.5 ? 'proud' : 'happy'}
        bar={<LessonBar stops={3} at={2} sub={1} onExit={() => setView({ at: 'list' })} label="تقدّمك في الصوت" />}
        next={{ label: `التالي: ${nameText(nx)}`, onClick: () => setView({ at: 'learn', c: nx }) }}
        onOther={() => startDrill(c)}
        details={<p className="text-sm">سمعت صح <span className="num font-bold">{r.heard.right}</span> من <span className="num">{r.heard.total}</span> · قلتها واضحة <span className="num font-bold">{r.said.clear}</span> من <span className="num">{r.said.tries}</span> محاولات</p>} />
    )
  }

  if (view.at === 'learn') return <Learn c={view.c} visit={visits(view.c)} onBack={() => { stopSpeaking(); setView({ at: 'list' }) }} onGo={() => startDrill(view.c)} />

  return <List ranked={ranked} log={log} hasHistory={!!rows?.length} onExit={onExit} onPick={c => setView({ at: 'learn', c })} />
}

function List({ ranked, log, hasHistory, onExit, onPick }: {
  ranked: Ranked[]; log: Log; hasHistory: boolean; onExit: () => void; onPick: (c: Contrast) => void
}) {
  const top = ranked[0]?.contrast
  return (
    <TaskScreen label="الأصوات"
      bar={
        <header className="flex h-16 items-center gap-3">
          <button type="button" onClick={onExit} aria-label="ارجع"
            className="press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          </button>
          <h1 className="fun text-2xl">الأصوات</h1>
        </header>
      }
      footer={top && (
        <TaskAction>
          <button type="button" onClick={() => onPick(top)}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer truncate rounded-full bg-cta px-6 text-base font-bold text-on-cta md:max-w-sm">
            ابدأ بـ {nameText(top)}
          </button>
        </TaskAction>
      )}>
      <div className="enter flex flex-col gap-3 pb-2">
        <div className="mx-auto w-full max-w-[22rem] short:max-w-[14rem]"><Scene name="sounds" size="100%" /></div>
        <p className="text-center text-sm text-muted">
          {hasHistory ? 'مرتبة بالأهم: الأصوات اللي تفرّق بين كلمات أكثر، واللي تلخبط فيها انت.' : 'مرتبة بالأهم: الأصوات اللي تفرّق بين كلمات أكثر أوّلاً.'}
        </p>
        <ul className="stagger grid gap-2 md:grid-cols-2" aria-label="أزواج الأصوات">
          {ranked.map(({ contrast: c, slips }, i) => {
            const done = log[contrastKey(c)]
            return (
              <li key={contrastKey(c)} style={{ '--i': Math.min(i, 8) } as React.CSSProperties}>
                <button type="button" onClick={() => onPick(c)}
                  className={`press flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[1.25rem] px-4 py-2.5 text-start shadow-[var(--desk-shadow)] ${i === 0 ? 'bg-p-mint ring-2 ring-act' : 'bg-sheet'}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-bold">{nameOf(c)}</span>
                    <span dir="ltr" lang="en" className="en block truncate text-sm text-muted">{c.pairs[0][0]} · {c.pairs[0][1]}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="flex gap-0.5" role="img" aria-label={`الأهمية ${c.load} من 5`}>
                      {Array.from({ length: 5 }, (_, k) => <i key={k} className={`size-2 rounded-full ${k < c.load ? 'bg-act' : 'bg-line'}`} />)}
                    </span>
                    {i === 0 ? <span className="rounded-full bg-act px-2 py-0.5 text-xs font-semibold text-white">ابدأ هنا</span>
                      : slips >= 1 ? <span className="rounded-full bg-ambush/15 px-2 py-0.5 text-xs font-semibold text-ambush">تلخبط فيها</span>
                      : done ? <span className="rounded-full bg-hit/10 px-2 py-0.5 text-xs font-semibold text-hit">تدرّبت ✓</span> : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </TaskScreen>
  )
}

function Learn({ c, visit, onBack, onGo }: { c: Contrast; visit: number; onBack: () => void; onGo: () => void }) {
  const pair = pairFor(c, visit)
  const line = choiceLine(pair)
  const hearPair = async ([x, y]: readonly [string, string]) => { await speak(x, { rate: RATE.slowWord }).catch(() => {}); await speak(y, { rate: RATE.slowWord }).catch(() => {}) }
  return (
    <TaskScreen variant="wide" label={`الصوت ${nameText(c)}`}
      bar={<LessonBar stops={3} at={0} sub={1} onExit={onBack} label="تقدّمك في الصوت" />}
      footer={
        <TaskAction>
          <button type="button" autoFocus onClick={onGo}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer truncate rounded-full bg-cta px-6 text-base font-bold text-on-cta md:max-w-sm">
            جاهز؟ اسمع واختار
          </button>
        </TaskAction>
      }
      aside={
        <div className="flex flex-col gap-3">
          <SyllableMelody syllables={line.syllables} ending="fall" />
          <button type="button" onClick={() => speak(line.text, { rate: RATE.word }).catch(() => {})}
            className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-card px-4 font-semibold">
            <span aria-hidden>▶</span> <span dir="ltr" lang="en" className="en">{line.text}</span>
          </button>
          <p className="text-sm text-muted">الكلمتين عليهم الضغط: قولهم أعلى وأوضح، والصوت ينزل في الآخر.</p>
          <div>
            <p className="mb-1.5 text-sm font-semibold">أزواج تانية (اضغط واسمع)</p>
            <div className="flex flex-wrap gap-1.5" dir="ltr">
              {c.pairs.map(p => (
                <button key={p.join()} type="button" onClick={() => hearPair(p)} lang="en"
                  className="press en min-h-11 cursor-pointer rounded-full bg-sheet px-3 font-semibold shadow-[var(--desk-shadow)]">{p[0]} · {p[1]}</button>
              ))}
            </div>
          </div>
        </div>
      }>
      <div className="enter flex flex-col gap-3">
        <h1 className="fun text-center text-2xl">{nameOf(c)}</h1>
        <p className="text-center text-sm text-muted">شوف الفم في الصوتين، اسمع الفرق، وبعدين جرّب.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[c.a, c.b].map(s => <MouthCard key={s} sound={s} size={120} />)}
        </div>
      </div>
    </TaskScreen>
  )
}
