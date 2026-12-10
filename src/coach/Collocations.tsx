// "Words that go with it" (free Ozdic-style, Datamuse): tap a partner to hear the pair.
// At most 4 partners per row (ADHD-friendly: a few strong pairs, not a word cloud); English chips are LTR, 44px tall.
import { useEffect, useState } from 'react'
import { collocations, type Collocations as C } from '../lib/datamuse'
import { speak } from '../lib/voice'

export function Collocations({ word }: { word: string }) {
  const [c, setC] = useState<C | null | undefined>(undefined)
  useEffect(() => { let on = true; setC(undefined); collocations(word).then(r => { if (on) setC(r) }, () => { if (on) setC(null) }); return () => { on = false } }, [word])
  if (!c) return null
  const w = word.toLowerCase()
  const MAX = 4
  const rows: [string, string[], (x: string) => string][] = [
    ['قبلها', c.before, x => `${x} ${w}`],
    ['صفات معاها', c.adjectives, x => `${x} ${w}`],
    ['بعدها', c.after, x => `${w} ${x}`],
    ['توصف', c.nouns, x => `${w} ${x}`],
  ]
  const shown = rows.filter(r => r[1].length).map(([l, xs, p]) => [l, xs.slice(0, MAX), p] as const)
  if (!shown.length) return null
  return (
    <div className="pop mt-6">
      <div className="mb-2 text-sm text-muted">كلمات تمشي معاها <span className="text-xs">(من ملايين الجمل الحقيقية)</span></div>
      <div className="space-y-2">
        {shown.map(([label, xs, pair]) => (
          <div key={label} className="flex flex-wrap items-center gap-1.5">
            <span className="w-20 shrink-0 text-xs text-muted">{label}</span>
            <span className="flex flex-wrap gap-1.5" dir="ltr" lang="en">
              {xs.map(x => <button key={x} onClick={() => speak(pair(x)).catch(() => {})} className="press en min-h-11 cursor-pointer rounded-full bg-card px-3 hover:bg-line">{pair(x)}</button>)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
