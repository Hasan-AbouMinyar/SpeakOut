// Your level per skill on one CEFR ruler (A1 … C2). The dot is where the evidence puts you.
import { BANDS, bandOf } from '../domain/learner/cefr'
import { SKILLS, type Mastery } from '../domain/learner/mastery'
import { SKILL_AR, SOURCE_AR } from './labels'
import { Illo, SKILL_STICKER } from '../Illo'
import type { SkillId, SkillRow } from './journey'

export function SkillBars({ m, detail = true }: { m: Mastery; detail?: boolean }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[6.5rem_1fr] gap-x-4 text-xs text-muted">
        <span />
        <div className="grid grid-cols-6 text-center" dir="ltr">{BANDS.map(b => <span key={b} className="num">{b}</span>)}</div>
      </div>
      {SKILLS.map((s, i) => {
        const v = m[s]
        return (
          <div key={s} className="pop grid grid-cols-[6.5rem_1fr] items-center gap-x-4" style={{ animationDelay: `${i * 60}ms` }}>
            <div>
              <div className="font-semibold">{SKILL_AR[s].name}</div>
              <div className="num text-sm text-muted">{v ? v.band : 'ما نعرفش بعد'}</div>
            </div>
            <div>
              <div className="relative h-3 rounded-full bg-card" dir="ltr">
                <div className="absolute inset-y-0 grid w-full grid-cols-6">{BANDS.map(b => <span key={b} className="border-e border-paper last:border-0" />)}</div>
                {v && <>
                  <div className="absolute inset-y-0 left-0 rounded-full bg-listen/20 transition-[width] duration-700" style={{ width: `${(v.value / 6) * 100}%` }} />
                  <div className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper shadow ${v.confidence === 'low' ? 'bg-listen/50' : 'bg-listen'}`}
                    style={{ left: `${(v.value / 6) * 100}%` }} title={`${bandOf(v.value)} (${v.value.toFixed(1)})`} />
                </>}
              </div>
              {detail && (
                <div className="mt-1 text-xs text-muted">
                  {v ? <>من: {v.sources.map(x => SOURCE_AR[x] ?? x).join('، ')}{v.confidence === 'low' && ' · تقدير أولي، يتحسن مع الوقت'}</> : SKILL_AR[s].hint}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---- The four skills learners recognise, as pastel cards with a sticker (08 §4 خريطتي, lane MAP) ----
// Growth framing (05): a band and a filled bar; a "+0.4" chip only when you grew; nothing sad when you didn't.
// Short screens (max-height 640px) get smaller cards so خريطتي never needs a page scroll.

export const FUN_SKILL: Record<SkillId, { name: string; hint: string; sticker: keyof typeof SKILL_STICKER; bar: string }> = {
  listen: { name: 'السمع', hint: 'يبان لما تسمع وتقرا مع الصوت', sticker: 'listen', bar: 'var(--color-act)' },
  speak: { name: 'الحكي', hint: 'يبان من مكالماتك مع إيفا', sticker: 'speak', bar: 'var(--color-act)' },
  pronounce: { name: 'النطق', hint: 'يبان لما تقرا بصوتك', sticker: 'pronounce', bar: 'var(--color-act)' },
  vocab: { name: 'المفردات', hint: 'يبان من الكلمات اللي تستعملها', sticker: 'memory', bar: 'var(--color-act)' },
}

export function FunSkillBars({ rows, className = '' }: { rows: SkillRow[]; className?: string }) {
  return (
    <ul className={`grid grid-cols-2 gap-3 ${className}`}>
      {rows.map((r, i) => {
        const ui = FUN_SKILL[r.id]
        const st = SKILL_STICKER[ui.sticker]
        const pct = r.value === null ? 0 : Math.max(4, Math.min(100, (r.value / 6) * 100))
        return (
          <li key={r.id} className={`fun-card pop min-h-[7.5rem] hover:transform-none short:min-h-[6rem] short:p-3 ${st.bg}`} style={{ animationDelay: `${i * 70}ms` }}>
            <span className="illo-pop short:scale-75"><Illo kind={st.kind} size={64} tilt={-8} /></span>
            <div className="relative flex h-full flex-col pe-12">
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold">{ui.name}</span>
                {r.delta !== null && <span className="num rounded-full bg-sheet px-2 py-0.5 text-xs font-bold text-hit" dir="ltr"><span aria-hidden>↑ {r.delta.toFixed(1)}</span><span className="sr-only">{`تحسّنت ${r.delta.toFixed(1)}`}</span></span>}
              </div>
              {r.band
                ? <div className="num mt-1 text-2xl font-extrabold leading-none" dir="ltr">{r.band}</div>
                : <div className="mt-1 text-sm text-muted">{ui.hint}</div>}
              <div className="mt-auto pt-3">
                <div className="h-2.5 overflow-hidden rounded-full bg-sheet/70" dir="ltr" role="meter" aria-label={ui.name}
                  aria-valuemin={0} aria-valuemax={6} aria-valuenow={r.value ?? 0} aria-valuetext={r.band ?? 'ما نعرفش بعد'}>
                  <div className="h-full origin-left rounded-full transition-[width] duration-700 motion-reduce:transition-none"
                    style={{ width: `${pct}%`, background: ui.bar, opacity: r.value === null ? 0.25 : r.low ? 0.6 : 1 }} />
                </div>
                {r.low && r.band && <div className="mt-1 text-[11px] text-muted">تقدير أولي</div>}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
