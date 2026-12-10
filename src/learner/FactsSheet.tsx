// «إيفا تتذكر…» (06 §6.5, R3.7): what Ava remembers about you. See it, delete one, delete all, or switch memory off
// (off = nothing is extracted after a call and nothing is put in her instructions). A bottom sheet on a phone, a
// centred card on a laptop; only the list scrolls. Opened from the call's «⋯», the call review and Settings.
import { useEffect, useId, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Illo, type IlloKind } from '../Illo'
import { clearFacts, deleteFact, listFacts, rememberOn, setRememberOn, type FactCategory } from '../lib/facts'

const CAT: Record<FactCategory, { ar: string; illo: IlloKind }> = {
  person: { ar: 'ناس', illo: 'heart' },
  place: { ar: 'مكان', illo: 'house' },
  job: { ar: 'شغل', illo: 'briefcase' },
  goal: { ar: 'هدف', illo: 'trophy' },
  like: { ar: 'يعجبك', illo: 'star' },
  event: { ar: 'حدث', illo: 'ticket' },
}

export function FactsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = useId()
  const facts = useLiveQuery(listFacts, [], [])
  const [on, setOn] = useState(rememberOn)
  const [sure, setSure] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const toggle = () => { const v = !on; setRememberOn(v); setOn(v) }
  const wipe = async () => { if (!sure) { setSure(true); return } await clearFacts(); setSure(false) }

  return (
    <dialog ref={ref} aria-labelledby={title} onClose={() => { setSure(false); onClose() }}
      onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-[1.75rem] bg-sheet p-0 text-ink shadow-[var(--float-shadow)] backdrop:bg-ink/40 md:m-auto md:w-[min(30rem,calc(100vw-2rem))] md:rounded-[1.75rem]">
      <div dir="rtl" className="flex max-h-[85dvh] flex-col gap-3 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <Illo kind="pin" size={44} tilt={-8} />
          <div className="min-w-0 flex-1">
            <h2 id={title} className="fun text-xl">إيفا تتذكر…</h2>
            <p className="text-sm text-muted">حاجات صغيرة قلتها في مكالماتك، باش تسألك عليها.</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="سكّر"
            className="press grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-card text-xl">×</button>
        </header>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[1.25rem] bg-card px-4 py-3">
          <span className="font-semibold">خلّي إيفا تتذكر</span>
          <input type="checkbox" role="switch" checked={on} onChange={toggle} className="size-5 accent-[var(--color-act)]" />
        </label>
        {!on && <p className="text-sm text-muted">مطفية: ما تحفظ شي جديد، وما تحكيش على اللي فات.</p>}

        <ul aria-label="اللي تتذكره إيفا" className="no-bar min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain">
          {facts.length === 0 && <li className="py-6 text-center text-sm text-muted">لسه ما تتذكر حتى حاجة. احكي معاها وبتعرفك.</li>}
          {facts.map(f => (
            <li key={f.id} className="chip-in flex items-center gap-3 rounded-[1.25rem] border border-line px-3 py-2">
              <Illo kind={CAT[f.category]?.illo ?? 'pin'} size={32} />
              <div className="min-w-0 flex-1">
                <p className="en truncate font-semibold" dir="ltr" lang="en" title={f.text}>{f.text}</p>
                <p className="text-xs text-muted">{CAT[f.category]?.ar ?? ''}</p>
              </div>
              <button type="button" onClick={() => f.id != null && deleteFact(f.id)} aria-label={`امسح: ${f.text}`}
                className="press shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold text-miss hover:bg-miss/10">امسح</button>
            </li>
          ))}
        </ul>

        {facts.length > 0 && (
          <button type="button" onClick={wipe}
            className={`press min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold ${sure ? 'bg-miss text-white' : 'text-miss ring-[1.5px] ring-miss/30'}`}>
            {sure ? 'متأكد؟ اضغط مرة ثانية باش تمسح الكل' : 'امسح الكل'}
          </button>
        )}
        <p className="text-xs leading-relaxed text-muted">
          الحاجات هذي تتبعت لـ <span className="en" dir="ltr">Gemini</span> بس داخل تعليمات المكالمة، وتدخل في النسخة الاحتياطية متاعك.
        </p>
      </div>
    </dialog>
  )
}

export default FactsSheet
