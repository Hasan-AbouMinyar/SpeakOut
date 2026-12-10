// Entry to "Talk with Ava": one big open start («احكي على أي حاجة»), then optional topic chips and, as a quiet
// secondary row, «اختار مشهد» role scenarios. Fits h-dvh on phone and laptop; on a phone only the scenario row scrolls (sideways),
// on a laptop every scene fits in one grid row.
import { useSyncExternalStore } from 'react'
import Companion from '../companion/Companion'
import { Illo } from '../Illo'
import { Backdrop, Scene } from '../art'
import type { TalkMenuProps } from './talkStage.types'

const LG = '(min-width: 1024px)'
function useWide() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia?.(LG); m?.addEventListener('change', cb); return () => m?.removeEventListener('change', cb) },
    () => !!window.matchMedia?.(LG).matches,
    () => false,
  )
}

const pastel = (t: string) => `var(--color-p-${t})`

export function TalkMenu({ onStartOpen, topics = [], onTopic, scenarios = [], onScenario, onBack, greeting, disabledReason }: TalkMenuProps) {
  const off = !!disabledReason
  const wide = useWide()
  return (
    <div dir="rtl" className="relative h-dvh w-full overflow-hidden flex flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      <Backdrop tone="blue" accent="lilac" />
      <div className="relative z-10 mx-auto w-full max-w-5xl flex-1 min-h-0 flex flex-col gap-4 px-4 pt-[max(.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-2">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="رجوع"
              className="grid place-items-center size-10 rounded-full bg-[var(--color-sheet)] shadow-sm text-xl">→</button>
          )}
          <h1 className="text-xl font-extrabold">احكي مع إيفا</h1>
        </header>

        {/* Hero: the main action */}
        <section className="hero relative overflow-hidden flex-1 min-h-0 max-h-[460px] flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-8 p-5 lg:p-8">
          <Scene name="talk" size={200} className="absolute -bottom-6 -start-6 opacity-25 pointer-events-none hidden sm:block" />
          <div className="relative shrink-0"><Companion mood="happy" size={wide ? 200 : 130} framing="bust" onBlue /></div>
          <div className="relative flex flex-col items-center lg:items-start text-center lg:text-start gap-3">
            <p className="text-2xl lg:text-3xl font-extrabold leading-tight">{greeting ?? 'عن شنو تبي تحكي اليوم؟'}</p>
            <p className="text-sm opacity-90">ما فيش موضوع محدد. احكي، وإيفا تكمل معاك.</p>
            <button type="button" onClick={onStartOpen} disabled={off}
              className="btn-glow flex items-center gap-2 rounded-full bg-white text-[var(--color-cta)] px-6 py-3.5 text-lg font-extrabold transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60">
              <Illo kind="mic" size={30} tilt={-8} />احكي على أي حاجة
            </button>
            {off && <p role="status" className="text-sm font-bold bg-white/20 rounded-full px-3 py-1">{disabledReason}</p>}
          </div>
        </section>

        {/* Optional topics */}
        {topics.length > 0 && (
          <section aria-label="مواضيع مقترحة" className="shrink-0">
            <p className="text-sm font-bold text-[var(--color-muted)] mb-2">ولا ابدأ بموضوع:</p>
            <div className="flex flex-wrap gap-2">
              {topics.slice(0, 6).map(t => (
                <button key={t.id} type="button" disabled={off} onClick={() => onTopic?.(t)}
                  className="flex items-center gap-1.5 rounded-full ps-1.5 pe-4 py-1 font-bold shadow-sm transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 disabled:opacity-60"
                  style={{ background: pastel(t.tone) }}>
                  <Illo kind={t.illo} size={30} tilt={-8} />{t.ar}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Secondary: role scenarios */}
        {scenarios.length > 0 && (
          <section aria-label="اختار مشهد" className="shrink-0">
            <p className="text-sm font-bold text-[var(--color-muted)] mb-1">اختار مشهد</p>
            {/* Phone/tablet: a sideways strip that bleeds to the screen edges, with its own inner padding and snap
                padding so the first and last cards are never cut (py-2 keeps the hover lift unclipped). Laptop: all
                scenes fit in one grid row, nothing scrolls. */}
            <div className="-mx-4 flex gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] px-4 py-2 snap-x snap-mandatory scroll-px-4
              lg:mx-0 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] lg:overflow-visible lg:px-0 lg:snap-none">
              {scenarios.map(s => (
                <button key={s.id} type="button" disabled={off} onClick={() => onScenario?.(s)}
                  className="fun-card snap-start shrink-0 w-40 h-28 lg:w-auto lg:min-w-0 lg:h-32 flex flex-col justify-start disabled:opacity-60"
                  style={{ background: pastel(s.tone) }}>
                  <span className="font-extrabold text-base leading-tight">{s.ar}</span>
                  <span dir="ltr" lang="en" className="text-xs text-[var(--color-muted)] text-right">{s.en}</span>
                  {s.minutes != null && s.minutes > 0 && <span className="text-xs text-[var(--color-muted)] mt-1">{s.minutes} د</span>}
                  <span className="illo-pop"><Illo kind={s.illo} size={64} tilt={-8} /></span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

export default TalkMenu
