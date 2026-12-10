// Where the free quota stands: today's AI requests, live-call minutes against your own daily limit,
// and each model's state (free / busy for a moment / out until a given hour).
import { useEffect, useState } from 'react'
import { CALL_CAP_SEC, liveLeft, totalRequests, type ModelState } from '../domain/budget/budget'
import { mainModelsBack, modelHealth } from '../lib/gemini'
import { liveBudget, setLiveBudget, usageToday } from '../lib/usage'
import { Card } from '../ui'

/** "اليوم 18:40" / "بكرة الصبح 09:59": plain words, digits kept LTR. */
function at(t: number) {
  const d = new Date(t), now = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const tomorrow = d.toDateString() !== now.toDateString()
  const part = d.getHours() < 12 ? 'الصبح' : d.getHours() < 17 ? 'بعد الظهر' : 'العشية'
  return { day: tomorrow ? `بكرة ${part}` : part, hm }
}
const When = ({ t }: { t: number }) => { const w = at(t); return <>{w.day} الساعة <span className="num">{w.hm}</span></> }
const STATE_AR: Record<ModelState['state'], string> = { ok: 'شغال', busy: 'مشغول شوية', quota: 'خلصت حصته اليوم', gone: 'مش متاح' }
const STATE_CLS: Record<ModelState['state'], string> = { ok: 'text-hit', busy: 'text-ambush', quota: 'text-miss', gone: 'text-muted' }
const BUDGETS: (number | null)[] = [15, 30, 45, 60, null]

export function UsagePanel() {
  const [u] = useState(usageToday)
  const [budget, setBudget] = useState(liveBudget)
  const [health, setHealth] = useState(modelHealth)
  useEffect(() => { const t = setInterval(() => setHealth(modelHealth()), 15_000); return () => clearInterval(t) }, [])
  const left = liveLeft(u.liveSec, budget)
  const liveMin = Math.round(u.liveSec / 60)

  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold">الاستهلاك والحدود</h2>
      <p className="mt-1 text-sm text-muted">المفتاح المجاني عنده حصة يومية. هنا تشوف وين وصلت اليوم.</p>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-[.875rem] bg-card p-3"><dt className="text-muted">طلبات الذكاء الاصطناعي اليوم</dt><dd className="num mt-1 text-2xl font-bold">{totalRequests(u)}</dd></div>
        <div className="rounded-[.875rem] bg-card p-3"><dt className="text-muted">مكالمات حية اليوم</dt>
          <dd className="mt-1"><span className="num text-2xl font-bold">{liveMin}</span> <span className="text-muted">دقيقة{budget ? ` من ${budget}` : ''}</span></dd>
          {left.over && <dd className="mt-1 text-xs text-ambush">وصلت حدك اليومي</dd>}
        </div>
      </dl>

      <div className="mt-5">
        <div className="text-sm font-semibold">حدك اليومي للمكالمات الحية</div>
        <div role="radiogroup" aria-label="حد المكالمات الحية" className="mt-2 inline-flex flex-wrap rounded-[.875rem] border border-line p-1">
          {BUDGETS.map(b => (
            <button key={String(b)} role="radio" aria-checked={budget === b} onClick={() => { setLiveBudget(b); setBudget(b) }}
              className={`press cursor-pointer rounded-full px-3 py-1.5 text-sm ${budget === b ? 'bg-act text-on-act' : 'text-muted hover:text-ink'}`}>
              {b == null ? 'بدون حد' : <><span className="num">{b}</span> د</>}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">الحد يذكّرك بس، ما يقفلش. والمكالمة الوحدة تخلص وحدها بعد {CALL_CAP_SEC / 60} دقايق.</p>
      </div>

      <div className="mt-5">
        <div className="text-sm font-semibold">الموديلات</div>
        <ul className="mt-2 divide-y divide-line text-sm">
          {health.map(h => (
            <li key={h.model} className="flex items-center justify-between gap-3 py-1.5">
              <span className="en truncate" dir="ltr">{h.model}</span>
              <span className={STATE_CLS[h.state]}>{STATE_AR[h.state]}{h.back && h.state !== 'gone' ? <> · يرجع <When t={h.back} /></> : null}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  )
}

/** One line on the home screen when the big models are out for the day (so failures make sense). */
export function QuotaNotice() {
  const [back] = useState(mainModelsBack)
  if (!back) return null
  return (
    <Card className="mb-6 border border-ambush/30">
      <p className="text-ambush">الموديلات الكبيرة خلّصت حصتها المجانية اليوم، وترجع <When t={back} />. الحاجات الخفيفة شغالة، والثقيلة (تحليل فيديو، بودكاست) ممكن تتأخر.</p>
    </Card>
  )
}
