// Tap a sentence you said → the same idea in 4 native registers, each one playable. Lives in the call review
// (station 4) behind «التفاصيل»: on demand only, one light AI call per sentence you open.
import { useState } from 'react'
import { rephrase, type Rephrasing } from '../lib/rephrase'
import { useSpeak } from '../lib/voice'
import { SpeakerIcon } from '../ui'

const REG_AR = { professional: 'مهني', casual: 'عفوي', concise: 'مختصر', persuasive: 'مقنع' } as const

/** One line's play button: a second tap stops it; it shows as pressed while its own line plays (5B: useSpeak().toggle). */
function PlayLine({ text }: { text: string }) {
  const { playing, toggle } = useSpeak()
  return (
    <button type="button" onClick={() => toggle(text)} aria-label="اسمعها" aria-pressed={playing}
      className={`press cursor-pointer rounded-full p-1 text-listen hover:bg-listen/10 ${playing ? 'bg-listen/10' : ''}`}>
      <SpeakerIcon className="size-4" />
    </button>
  )
}

export function RephraseList({ model, sentences: all, context, max = 4 }: { model: string; sentences: string[]; context: string; max?: number }) {
  const sentences = all.slice(-max)
  const [open, setOpen] = useState<number | null>(null)
  const [res, setRes] = useState<Record<number, Rephrasing[] | 'busy' | 'failed'>>({})
  async function go(i: number) {
    setOpen(open === i ? null : i)
    if (res[i] && res[i] !== 'failed') return
    setRes(r => ({ ...r, [i]: 'busy' }))
    try { const out = await rephrase(model, sentences[i], context); setRes(r => ({ ...r, [i]: out })) }
    catch { setRes(r => ({ ...r, [i]: 'failed' })) }
  }
  return (
    <ul className="space-y-2">
      {sentences.map((s, i) => {
        const r = res[i]
        return (
          <li key={i} className="rounded-[.875rem] border border-line">
            <button onClick={() => go(i)} className="press en flex w-full cursor-pointer items-center gap-3 p-3 text-start hover:bg-card" dir="ltr" lang="en" aria-expanded={open === i}>
              <span className="flex-1">{s}</span>
              <span className="shrink-0 text-xs text-listen" dir="rtl" lang="ar">{open === i ? 'سكّر' : '4 أساليب'}</span>
            </button>
            {open === i && (
              <div className="border-t border-line p-3">
                {r === 'busy' && <p className="text-sm text-muted">يكتبها بأربع أساليب…</p>}
                {r === 'failed' && <p className="text-sm text-ambush">مشغول الآن — اضغط مرة ثانية بعد شوية.</p>}
                {Array.isArray(r) && (
                  <div className="grid gap-2 md:grid-cols-2">
                    {r.map(x => (
                      <div key={x.register} className="chip-in rounded-[.875rem] bg-card p-3">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-listen/10 px-2 py-0.5 text-xs text-listen">{REG_AR[x.register]}</span>
                          <PlayLine text={x.text} />
                        </div>
                        <p className="en mt-2 font-semibold" dir="ltr" lang="en">{x.text}</p>
                        {x.noteAr && <p className="mt-1 text-sm text-muted">{x.noteAr}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
