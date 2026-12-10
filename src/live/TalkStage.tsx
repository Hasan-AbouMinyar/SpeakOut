// "Talk with Ava" stage (08 §4): the open call screen, presentational only. Big Ava on the blue stage with rings
// that pulse with her voice, caption bubbles (you vs Ava), a mic with a level ring, tap/hold/hands-free, a hint
// strip, timer, end-call, reconnecting. Phone: stage on top, captions + controls below. Laptop: stage 60% at the
// start side, captions (the only scroll area) at the end side. Every loop stops under prefers-reduced-motion.
// Scene calls put the characters on stage as coloured MimoBalls (Ava shrinks to a coach in the corner); a tap on a
// Ava-side line asks the caller for its Arabic; with no mic the caller's typing form takes the mic row's place.
import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import Companion from '../companion/Companion'
import MimoBall from '../companion/MimoBall'
import { Illo } from '../Illo'
import { Backdrop } from '../art'
import type { TalkCaption, TalkCastMember, TalkMicMode, TalkQuick, TalkStageProps } from './talkStage.types'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Writes `--lv` (0–1) on the element every frame from `read`; no React render per frame. */
function useLevelVar(read: (() => number) | undefined) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!read || reduced()) { el.style.setProperty('--lv', '0'); return }
    let raf = 0, smooth = 0
    const tick = () => {
      const v = Math.max(0, Math.min(1, read() || 0))
      smooth += (v - smooth) * 0.3
      el.style.setProperty('--lv', smooth.toFixed(3))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [read])
  return ref
}

const LG = '(min-width: 1024px)'
/** Laptop breakpoint (Tailwind lg), so only one Companion (one rAF loop) is mounted. */
function useWide() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia?.(LG); m?.addEventListener('change', cb); return () => m?.removeEventListener('change', cb) },
    () => !!window.matchMedia?.(LG).matches,
    () => false,
  )
}

export const fmtClock = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const MODE_AR: Record<TalkMicMode, string> = { tap: 'اضغط', hold: 'اضغط ومسّك', handsfree: 'بدون يدين' }
const QUICK: { q: TalkQuick; ar: string }[] = [
  { q: 'repeat', ar: 'عاودها' }, { q: 'slower', ar: 'شوية بشوية' }, { q: 'arabic', ar: 'اشرحلي بالعربي' },
]

const CSS = `
.ts-ring{position:absolute;inset:50% auto auto 50%;border-radius:50%;border:2px solid rgb(255 255 255/.35);
  transform:translate(-50%,-50%) scale(calc(1 + var(--lv,0)*.35));transition:transform .08s linear;pointer-events:none}
.ts-ring.b{border-color:rgb(255 255 255/.2);transform:translate(-50%,-50%) scale(calc(1 + var(--lv,0)*.6))}
.ts-ring.c{border-color:rgb(255 255 255/.12);transform:translate(-50%,-50%) scale(calc(1 + var(--lv,0)*.9))}
.ts-idle .ts-ring{animation:ts-breathe 3.2s ease-in-out infinite}
.ts-idle .ts-ring.b{animation-delay:-1s}.ts-idle .ts-ring.c{animation-delay:-2s}
@keyframes ts-breathe{50%{opacity:.55}}
.ts-mic{--lv:0;box-shadow:0 0 0 calc(4px + var(--lv)*18px) color-mix(in srgb,var(--color-cta) 22%,transparent),var(--glow)}
.ts-mic[data-on="true"]{background:var(--color-miss)}
.ts-in{animation:ts-in .32s var(--ease-out,ease-out) both}
@keyframes ts-in{from{opacity:0;transform:translateY(8px)}}
.ts-dots i{display:inline-block;width:.4em;height:.4em;border-radius:50%;background:currentColor;margin-inline:.1em;animation:ts-dot 1s infinite}
.ts-dots i:nth-child(2){animation-delay:.15s}.ts-dots i:nth-child(3){animation-delay:.3s}
@keyframes ts-dot{50%{opacity:.25}}
.ts-cast[data-on="true"]{animation:ts-bob .9s ease-in-out infinite}
@keyframes ts-bob{50%{transform:translateY(-4px)}}
@media (prefers-reduced-motion:reduce){
  .ts-cast[data-on="true"]{animation:none}
  .ts-ring,.ts-ring.b,.ts-ring.c{transform:translate(-50%,-50%);transition:none;animation:none!important}
  .ts-in,.ts-dots i{animation:none}
  .ts-mic{box-shadow:var(--glow)}
}`

/** A character's bubble tint: the pastel of their ball colour. */
const CAST_TONE: Record<TalkCastMember['color'], string> = { pink: 'pink', yellow: 'yellow', mint: 'mint', orange: 'peach', lilac: 'lilac' }

function Bubble({ c, who, onTap, cue }: { c: TalkCaption; who?: TalkCastMember; onTap?: (c: TalkCaption) => void; cue?: boolean }) {
  const you = c.who === 'you'
  const tappable = !you && !c.partial && !!onTap && !!c.en.trim()
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[11px] font-bold opacity-75 mb-0.5">
        {who && <MimoBall face="happy" color={who.color} size={16} label={null} />}
        {you ? 'أنت' : who?.nameAr ?? 'إيفا'}
        {tappable && cue && !c.ar && !c.arBusy && <span className="ms-auto font-semibold text-[var(--color-act)]">اضغط للترجمة</span>}
      </span>
      <span dir="ltr" lang="en" className="block text-base leading-snug text-left">{c.en || '…'}</span>
      {!you && (c.ar || c.arBusy) && (
        <span dir="rtl" lang="ar" className="block text-sm text-[var(--color-muted)] mt-1">{c.ar || 'نترجموا…'}</span>
      )}
    </>
  )
  const shape = `block max-w-[85%] rounded-3xl px-4 py-2.5 shadow-sm ${you
    ? 'bg-[var(--color-act)] text-white rounded-es-md'
    : 'text-[var(--color-ink)] rounded-ee-md border border-[var(--color-line)]'} ${c.partial ? 'opacity-60' : ''}`
  const bg = you ? undefined : { background: who ? `var(--color-p-${CAST_TONE[who.color]})` : 'var(--color-sheet)' }
  return (
    <li className={`ts-in flex ${you ? 'justify-start' : 'justify-end'}`}>
      {tappable ? (
        <button type="button" onClick={() => onTap?.(c)} aria-expanded={!!c.ar}
          className={`${shape} cursor-pointer text-start focus-visible:outline-2 focus-visible:outline-[var(--color-act)]`} style={bg}>
          {body}
        </button>
      ) : <div className={shape} style={bg}>{body}</div>}
    </li>
  )
}

/** The scene's characters on stage: the main one big (it carries the voice), the rest smaller beside it. */
function Cast({ cast, wide, speaking, busy }: { cast: TalkCastMember[]; wide: boolean; speaking: boolean; busy: boolean }) {
  const big = wide ? 200 : 132
  return (
    <div className="relative z-10 flex items-end justify-center gap-3 lg:gap-6">
      {cast.slice(0, 3).map((m, i) => {
        const main = i === 0
        return (
          <figure key={m.id} className={`flex flex-col items-center gap-1.5 ${main ? 'order-2' : i === 1 ? 'order-1' : 'order-3'}`}>
            <span className="ts-cast block" data-on={main && speaking}>
              <MimoBall face={busy ? 'thinking' : main && speaking ? 'speaking' : 'listening'} color={m.color}
                size={main ? big : Math.round(big * 0.6)} label={null} ground />
            </span>
            <figcaption className="rounded-full bg-white/90 text-[var(--color-ink)] px-3 py-0.5 text-xs font-bold shadow-sm">{m.nameAr}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

export function TalkStage(p: TalkStageProps) {
  const {
    status, mood, noorLevel, avaMouth, micLevel, micMode, micActive, noorSpeaking, captions, showCaptions = true,
    hint, hintLoading, elapsedSec, capSec, topicLabel = 'اللي تبيه', topicIllo = 'compass', topicChips, lite,
    cast, onCaptionTap, typingSlot,
  } = p
  const scene = !!cast?.length
  const castOf = (id?: string) => (id ? cast?.find(m => m.id === id) : undefined) ?? (scene ? cast![0] : undefined)
  const wide = useWide()
  const stageRef = useLevelVar(noorLevel)
  const micRef = useLevelVar(micActive ? micLevel : undefined)
  const listRef = useRef<HTMLOListElement>(null)
  const live = status === 'live'
  const busy = status === 'connecting' || status === 'reconnecting'
  const timeLeft = capSec ? capSec - elapsedSec : null
  const clock = timeLeft != null ? fmtClock(timeLeft) : fmtClock(elapsedSec)
  const firstTurn = !captions.some(c => c.who === 'you')
  // «اضغط للترجمة» on the newest Ava-side line only (every line stays tappable; one cue, not a column of them).
  const cueId = onCaptionTap ? captions.findLast(c => c.who === 'noor' && !c.partial)?.id : undefined

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced() ? 'auto' : 'smooth' })
  }, [captions])

  const micLabel = !live ? 'المايك مقفول' : micMode === 'hold' ? (micActive ? 'سيّب باش ترسل' : 'اضغط ومسّك واحكي')
    : micMode === 'handsfree' ? (micActive ? 'نسمع فيك… احكي براحتك' : 'شغّل المايك')
    : micActive ? 'اضغط لما تكمّل' : noorSpeaking ? 'اضغط باش تقاطعها' : 'اضغط واحكي'

  const micHandlers = micMode === 'hold'
    ? {
        onPointerDown: (e: PointerEvent) => { if (e.button !== 0) return; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); p.onMicDown?.() },
        onPointerUp: () => p.onMicUp?.(),
        onPointerCancel: () => p.onMicUp?.(),
        onLostPointerCapture: () => { if (micActive) p.onMicUp?.() },
        onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
        onKeyDown: (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); p.onMicDown?.() } },
        onKeyUp: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); p.onMicUp?.() } },
      }
    : { onClick: () => p.onMicToggle?.() }

  return (
    <div dir="rtl" className="h-dvh w-full overflow-hidden flex flex-col lg:flex-row bg-[var(--color-paper)] text-[var(--color-ink)]">
      <style>{CSS}</style>

      {/* ---------- Stage (start side on laptop) ---------- */}
      <section className="hero relative flex flex-col shrink-0 h-[50dvh] lg:h-full lg:w-[60%] rounded-none rounded-b-[2rem] lg:rounded-none lg:rounded-e-[2rem] overflow-hidden"
        aria-label="إيفا">
        <Backdrop tone="blue" accent="lilac" style={{ opacity: .28 }} />

        {/* Top bar */}
        <header className="relative z-10 flex items-center gap-2 px-4 pt-[max(.75rem,env(safe-area-inset-top))]">
          <span className="flex items-center gap-1.5 rounded-full bg-white/18 backdrop-blur px-3 py-1.5 text-sm font-bold min-w-0">
            <Illo kind={topicIllo} size={22} />
            <span className="truncate">موضوعك: {topicLabel}</span>
          </span>
          {lite && <span className="rounded-full bg-white/18 px-2.5 py-1 text-xs font-bold">مكالمة خفيفة</span>}
          <span role="timer" className="ms-auto rounded-full bg-white/18 px-3 py-1.5 text-sm font-extrabold tabular-nums"
            dir="ltr" aria-label={timeLeft != null ? `باقي ${clock}` : `الوقت ${clock}`}>
            {clock}
          </span>
          {p.onMore && (
            <button type="button" onClick={p.onMore} aria-label="خيارات أكثر"
              className="grid place-items-center size-9 rounded-full bg-white/18 text-xl leading-none">⋯</button>
          )}
        </header>

        {/* Ava + voice rings */}
        <div ref={stageRef} className={`relative flex-1 grid place-items-center ${noorSpeaking ? '' : 'ts-idle'}`}>
          <span className="ts-ring a size-[min(62%,300px)] lg:size-[380px] aspect-square" />
          <span className="ts-ring b size-[min(80%,380px)] lg:size-[480px] aspect-square" />
          <span className="ts-ring c size-[min(98%,460px)] lg:size-[580px] aspect-square" />
          {scene ? (
            <>
              <Cast cast={cast!} wide={wide} speaking={!!noorSpeaking} busy={busy} />
              {/* Ava stays as the coach: small, in the corner, still the one animated Companion (out of the way of the
                  connecting / error pill, which sits on the same bottom line). */}
              {!busy && status !== 'error' && <div className="absolute bottom-3 start-3 z-10 flex items-center gap-1.5 rounded-full bg-white/18 backdrop-blur pe-3">
                <Companion mood={busy ? 'thinking' : mood === 'speaking' ? 'listening' : mood} size={wide ? 64 : 48} onBlue />
                <span className="text-xs font-bold">إيفا معاك</span>
              </div>}
            </>
          ) : (
            <div className="relative z-10"><Companion mood={busy ? 'thinking' : mood} level={noorLevel} mouth={avaMouth} size={wide ? 260 : 180} onBlue /></div>
          )}

          {busy && (
            <div role="status" className="absolute bottom-3 inset-x-0 z-10 flex justify-center">
              <span className="flex items-center gap-2 rounded-full bg-white/90 text-[var(--color-ink)] px-4 py-2 text-sm font-bold shadow">
                <span className="ts-dots text-[var(--color-act)]" aria-hidden><i /><i /><i /></span>
                {status === 'connecting' ? 'نتصلوا بإيفا…' : 'الخط قطع شوية، نرجعوا…'}
              </span>
            </div>
          )}
          {status === 'error' && (
            <div role="alert" className="absolute bottom-3 inset-x-0 z-10 flex justify-center">
              <span className="flex items-center gap-2 rounded-full bg-white text-[var(--color-ink)] ps-4 pe-1.5 py-1.5 text-sm font-bold shadow">
                ما قدرناش نوصلوا
                {p.onRetry && <button type="button" onClick={p.onRetry} className="rounded-full bg-[var(--color-cta)] text-white px-3 py-1">جرّب مرة ثانية</button>}
              </span>
            </div>
          )}
        </div>

        {/* Topic chips: only until the first turn */}
        {firstTurn && topicChips?.length ? (
          <div className="relative z-10 flex gap-2 justify-center flex-wrap px-4 pb-4">
            {topicChips.slice(0, 3).map(t => (
              <button key={t.id} type="button" onClick={() => p.onTopicChip?.(t.id)}
                className="ts-in flex items-center gap-1.5 rounded-full bg-white text-[var(--color-ink)] ps-1.5 pe-3.5 py-1 text-sm font-bold shadow-sm hover:-translate-y-0.5 transition-transform motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <Illo kind={t.illo} size={26} tilt={-8} />{t.ar}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* ---------- Captions + controls (end side on laptop) ---------- */}
      <section className="relative flex-1 min-h-0 flex flex-col lg:w-[40%]">
        {showCaptions ? (
          <ol ref={listRef} aria-live="polite" aria-relevant="additions" aria-label="الكلام"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-2 flex flex-col gap-2.5">
            {captions.length === 0 && (
              <li className="m-auto text-center text-[var(--color-muted)] text-sm">
                <p className="font-bold text-[var(--color-ink)] text-base mb-1">عن شنو تبي تحكي اليوم؟</p>
                احكي على أي حاجة، إيفا تسمع.
              </li>
            )}
            {captions.map(c => <Bubble key={c.id} c={c} who={c.who === 'noor' ? castOf(c.speaker) : undefined} onTap={onCaptionTap} cue={c.id === cueId} />)}
          </ol>
        ) : <div className="flex-1" />}

        {/* Hint strip */}
        <div className="px-4">
          {hint ? (
            <div role="status" className="ts-in flex items-start gap-2 rounded-2xl bg-[var(--color-p-yellow)] text-[var(--color-ink)] p-3">
              <Illo kind="bulb" size={34} tilt={-8} />
              <div className="flex-1 min-w-0">
                <p dir="ltr" lang="en" className="text-left font-bold leading-snug">{hint.en}</p>
                {hint.ar && <p className="text-sm text-[var(--color-muted)]">{hint.ar}</p>}
              </div>
              {p.onHintClose && <button type="button" onClick={p.onHintClose} aria-label="سكّر التلميح" className="text-lg leading-none px-1">×</button>}
            </div>
          ) : (
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] py-1">
              <button type="button" onClick={p.onHintRequest} disabled={!live || hintLoading}
                className="shrink-0 flex items-center gap-1 rounded-full bg-[var(--color-p-yellow)] text-[var(--color-ink)] ps-1.5 pe-3 py-1 text-sm font-bold disabled:opacity-50">
                <Illo kind="bulb" size={22} />{hintLoading ? 'لحظة…' : 'ما لقيتش الكلمة؟'}
              </button>
              {p.onQuick && QUICK.map(({ q, ar }) => (
                <button key={q} type="button" onClick={() => p.onQuick?.(q)} disabled={!live}
                  className="shrink-0 rounded-full border border-[var(--color-line)] bg-[var(--color-sheet)] px-3 py-1 text-sm font-bold disabled:opacity-50">
                  {ar}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {typingSlot ? (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">{typingSlot}</div>
              <button type="button" onClick={p.onEnd} aria-label="سكّر المكالمة"
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--color-miss)] text-white px-4 min-h-12 font-bold shadow-sm">
                <PhoneDownIcon /><span className="hidden sm:inline">سكّر</span>
              </button>
            </div>
          ) : <>
          {p.onMicModeChange && (
            <div role="radiogroup" aria-label="طريقة المايك" className="mx-auto mb-2 flex w-fit rounded-full bg-[var(--color-card)] p-1 text-xs font-bold">
              {(Object.keys(MODE_AR) as TalkMicMode[]).map(m => (
                <button key={m} type="button" role="radio" aria-checked={micMode === m} onClick={() => p.onMicModeChange?.(m)}
                  className={`rounded-full px-3 py-1.5 ${micMode === m ? 'bg-[var(--color-sheet)] text-[var(--color-act)] shadow-sm' : 'text-[var(--color-muted)]'}`}>
                  {MODE_AR[m]}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <span />
            <div className="flex flex-col items-center gap-1.5">
              <div ref={micRef} className="ts-mic rounded-full" data-on={micActive} style={{ '--lv': 0 } as CSSProperties}>
                <button type="button" {...micHandlers} disabled={!live} aria-pressed={micActive} aria-label={micLabel}
                  className="grid place-items-center size-20 lg:size-24 rounded-full bg-[var(--color-cta)] text-white disabled:opacity-50 touch-none select-none transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100">
                  {micActive ? <StopIcon /> : <MicIcon />}
                </button>
              </div>
              <span className="text-xs font-bold text-[var(--color-muted)] h-4" aria-hidden>{micLabel}</span>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={p.onEnd}
                className="flex items-center gap-1.5 rounded-full bg-[var(--color-miss)] text-white px-4 py-2.5 font-bold shadow-sm">
                <PhoneDownIcon />سكّر المكالمة
              </button>
            </div>
          </div>
          </>}
        </div>
      </section>
    </div>
  )
}

const MicIcon = () => (
  <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
)
const StopIcon = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden><rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" /></svg>
)
const PhoneDownIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
    <path d="M12 9c-3.2 0-6.1 1-8.3 2.7a1.6 1.6 0 0 0-.2 2.3l1.4 1.6c.5.6 1.4.7 2 .3l1.9-1.2c.4-.3.6-.8.5-1.3l-.3-1.5a13 13 0 0 1 6 0l-.3 1.5c-.1.5.1 1 .5 1.3l1.9 1.2c.6.4 1.5.3 2-.3l1.4-1.6a1.6 1.6 0 0 0-.2-2.3C18.1 10 15.2 9 12 9z" />
  </svg>
)

export default TalkStage
