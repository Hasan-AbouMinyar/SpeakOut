// «كلماتك»: after you speak, which CEFR levels your own words came from, your strongest words, and a stronger
// word for the everyday ones you leaned on (lexis.ts). Loads the CEFR-J table on its own; says nothing when there
// was too little speech to judge, rather than guess.
import { useEffect, useMemo, useState } from 'react'
import { Illo } from '../Illo'
import { addPhrases } from '../lib/db'
import { levelName, levelOf, loadCefr, CEFR_LEVELS } from '../lib/cefrWords'
import { lexProfile, upgradesFor, type LexProfile, type Upgrade } from '../domain/learner/lexis'
import { bandOf } from '../domain/learner/cefr'
import { grammarProfile } from '../domain/learner/grammarRange'

type Data = { p: LexProfile; up: Upgrade[] }

export function WordRange({ lines }: { lines: string[] }) {
  const [d, setD] = useState<Data | null>(null)
  const [saved, setSaved] = useState<number | null>(null)
  const key = lines.join('\n')
  useEffect(() => {
    let gone = false
    loadCefr().then(t => {
      if (gone) return
      const lv = (w: string) => levelOf(w, t)
      const p = lexProfile(key.split('\n'), lv)
      if (p.value === null) return
      setD({ p, up: upgradesFor(key.split('\n'), lv, Math.floor(p.value)) })
    }, () => {})
    return () => { gone = true }
  }, [key])
  if (!d) return null
  const { p, up } = d
  const words = up.flatMap(u => u.to.map(t => ({ text: t.word, ar: '', hint: `أقوى من ${u.from}`, source: 'review' as const })))
  return (
    <section aria-labelledby="word-range-h">
      <h3 id="word-range-h" className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="books" size={24} />كلماتك</h3>
      <p className="text-sm">
        مستوى الكلمات اللي استعملتها: <b className="num en" dir="ltr">{bandOf(p.value!)}</b>
        <span className="text-muted"> · <span className="num">{Math.round(p.beyondBasic * 100)}٪</span> منها فوق مستوى المبتدئ</span>
      </p>
      <LevelBar counts={p.counts} />
      {p.strong.length > 0 && (
        <>
          <p className="mb-1 mt-2.5 text-xs font-semibold text-muted">أقوى كلماتك</p>
          <ul className="flex flex-wrap gap-1.5" dir="ltr">
            {p.strong.map(s => (
              <li key={s.word} lang="en" className="en flex items-center gap-1.5 rounded-full bg-act-soft px-3 py-1 text-sm font-semibold text-act">
                {s.word}<span className="num text-[.7rem] opacity-70">{levelName(s.level)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {up.length > 0 && (
        <div className="mt-3 rounded-[1rem] bg-sheet px-3 py-2.5 ring-1 ring-line">
          <p className="mb-1.5 text-xs font-semibold text-muted">كلمة أقوى المرة الجاية (حسب المعنى)</p>
          <ul className="space-y-1.5">
            {up.map(u => (
              <li key={u.from} className="flex flex-wrap items-center gap-1.5 text-sm" dir="ltr">
                <span lang="en" className="en text-muted line-through decoration-1">{u.from}</span>
                {u.uses > 1 && <span className="num text-xs text-muted">×{u.uses}</span>}
                <span aria-hidden className="text-muted">→</span>
                {u.to.map(t => (
                  <span key={t.word} lang="en" className="en rounded-full bg-card px-2.5 py-0.5 font-semibold ring-1 ring-line">
                    {t.word} <span className="num text-[.7rem] text-muted">{levelName(t.level)}</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
          {saved === null ? (
            <button type="button" className="press mt-2 min-h-10 cursor-pointer text-xs font-semibold text-act"
              onClick={() => { setSaved(0); void addPhrases(words).then(setSaved, () => setSaved(0)) }}>
              زيدهم لبنكي
            </button>
          ) : <p role="status" className="mt-2 text-xs text-muted">{saved ? `انحفظو ${saved} في بنكك، وبترجعلك في المراجعة` : 'في بنكك'}</p>}
        </div>
      )}
      <p className="mt-2 text-[.7rem] text-muted">المستويات من قائمة <span className="en" dir="ltr" lang="en">CEFR-J</span></p>
    </section>
  )
}

/** How your words spread over A1…C2: one small column per level, its height = that level's share. */
function LevelBar({ counts }: { counts: number[] }) {
  const all = counts.reduce((a, b) => a + b, 0) || 1
  const top = Math.max(...counts) / all || 1
  return (
    <div className="mt-2.5 grid grid-cols-6 gap-1.5" dir="ltr" role="img"
      aria-label={CEFR_LEVELS.map((l, i) => `${l} ${Math.round((counts[i] / all) * 100)}%`).join('، ')}>
      {CEFR_LEVELS.map((l, i) => {
        const share = counts[i] / all
        return (
          <div key={l} className="flex flex-col items-center gap-1" aria-hidden>
            <span className="num text-[.65rem] text-muted">{share ? `${Math.round(share * 100)}%` : '\u00a0'}</span>
            <div className="flex h-10 w-full items-end overflow-hidden rounded-md bg-line/60">
              <span className="w-full rounded-md" style={{ height: `${(share / top) * 100}%`, background: 'var(--color-act)', opacity: 0.35 + i * 0.13 }} />
            </div>
            <span className="num text-[.7rem] font-semibold text-muted">{l}</span>
          </div>
        )
      })}
    </div>
  )
}

/** «تراكيبك»: the grammar structures you produced, with their level, and one to try next (grammarRange.ts). */
export function StructureRange({ lines }: { lines: string[] }) {
  const p = useMemo(() => grammarProfile(lines), [lines.join('\n')]) // eslint-disable-line react-hooks/exhaustive-deps
  if (p.value === null || !p.hits.length) return null
  return (
    <section aria-labelledby="structure-range-h">
      <h3 id="structure-range-h" className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="brain" size={24} />تراكيبك</h3>
      <p className="mb-2 text-sm">
        مستوى التراكيب اللي استعملتها: <b className="num en" dir="ltr">{bandOf(p.value)}</b>
      </p>
      <ul className="space-y-1.5">
        {p.hits.slice(0, 4).map(h => (
          <li key={h.id} className="rounded-[1rem] bg-act-soft/60 px-3 py-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="num rounded-full bg-card px-2 py-px text-[.7rem] font-bold text-act" dir="ltr">{levelName(h.level)}</span>
              {h.ar}<span className="en font-normal text-muted" dir="ltr" lang="en">{h.form}</span>
            </p>
            <p className="en mt-0.5 truncate text-sm text-muted" dir="ltr" lang="en">“{h.said}”</p>
          </li>
        ))}
      </ul>
      {p.next && (
        <div className="mt-3 rounded-[1rem] bg-sheet px-3 py-2.5 ring-1 ring-line">
          <p className="text-xs font-semibold text-muted">جرّب المرة الجاية</p>
          <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
            <span className="num rounded-full bg-act-soft px-2 py-px text-[.7rem] font-bold text-act" dir="ltr">{levelName(p.next.level)}</span>
            {p.next.ar}<span className="en font-normal text-muted" dir="ltr" lang="en">{p.next.form}</span>
          </p>
          <p className="en mt-0.5 text-sm" dir="ltr" lang="en">{p.next.example}</p>
        </div>
      )}
      <p className="mt-2 text-[.7rem] text-muted">المستويات من <span className="en" dir="ltr" lang="en">CEFR-J Grammar Profile</span></p>
    </section>
  )
}
