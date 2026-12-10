// How a sound is made, drawn two ways: a side view (lips, teeth, tongue, voice, air; face to the right) and a
// front view (lip shape, teeth, tongue tip). Shapes glide between positions with CSS transitions, so the global
// prefers-reduced-motion rule (index.css) turns every glide into a jump; the "say it" loop also stops under it.
import { useEffect, useId, useState, type CSSProperties } from 'react'
import type { Articulation } from './articulation'
import { articulationFor, frontView, mouthShape, MOUTH_SHAPES, type FrontView } from './mouthShapes'
import { RATE, speak } from '../lib/voice'

type Pt = [number, number]
const TONGUE: Record<Articulation['tongue'], { back: Pt; front: Pt; tip: Pt }> = {
  rest: { back: [92, 98], front: [128, 94], tip: [150, 96] },
  teeth: { back: [92, 98], front: [138, 86], tip: [171, 80] },
  ridge: { back: [92, 98], front: [130, 84], tip: [150, 67] },
  nearRidge: { back: [92, 98], front: [132, 84], tip: [152, 73] },
  postRidge: { back: [92, 92], front: [128, 74], tip: [146, 76] },
  back: { back: [90, 66], front: [124, 88], tip: [150, 97] },
  curl: { back: [92, 90], front: [126, 80], tip: [138, 72] },
  high: { back: [94, 86], front: [128, 70], tip: [152, 88] },
  low: { back: [90, 108], front: [128, 106], tip: [152, 104] },
  mid: { back: [92, 92], front: [128, 88], tip: [151, 94] },
  highBack: { back: [90, 70], front: [124, 90], tip: [150, 98] },
}

/** Mouth at rest (slightly open, tongue down): where every "say it" starts. */
export const REST: Articulation = { lips: 'open', tongue: 'rest', jaw: 0.15, voice: false, ar: '', tip: '' }

function shapes(a: Articulation) {
  const drop = a.jaw * 18
  const t = TONGUE[a.tongue]
  const dy = a.tongue === 'teeth' || a.tongue === 'ridge' || a.tongue === 'nearRidge' || a.tongue === 'curl' ? 0 : drop * 0.6
  const [bx, by] = [t.back[0], t.back[1] + dy], [fx, fy] = [t.front[0], t.front[1] + dy], [tx, ty] = [t.tip[0], t.tip[1] + (a.tongue === 'teeth' ? drop * 0.3 : dy)]
  const tongue = `M78 140 C76 ${by + 10} ${bx - 6} ${by} ${bx} ${by} S${fx - 8} ${fy} ${fx} ${fy} S${tx - 4} ${ty - 2} ${tx} ${ty} C${tx + 2} ${ty + 6} ${tx - 6} ${ty + 10} ${tx - 14} ${ty + 12} L120 ${118 + drop} L94 140 Z`
  const out = a.lips === 'round' ? 7 : 0
  const upperLip = `M164 52 C170 56 ${176 + out} 62 ${177 + out} 70 C${175 + out} 75 170 77 166 77`
  let lowY = 86 + drop, lowX = 177 + out
  if (a.lips === 'closed') { lowY = 80; lowX = 177 }
  if (a.lips === 'bite') { lowY = 80; lowX = 168 }
  if (a.lips === 'round') lowY = Math.min(lowY, 84 + drop * 0.5)
  const lowerLip = `M166 ${lowY + 2} C${lowX - 2} ${lowY - 1} ${lowX} ${lowY + 2} ${lowX - 1} ${lowY + 8} C${lowX - 4} ${lowY + 18} 168 ${lowY + 24} 160 ${lowY + 30}`
  return { tongue, upperLip, lowerLip, drop, out }
}

// Path morphs: Chrome/Firefox animate `d`; Safari jumps (still correct). The global reduced-motion rule shortens it to 1ms.
const morph = (d: string): CSSProperties => ({ d: `path('${d}')`, transition: 'd .35s cubic-bezier(.3,.7,.4,1)' } as CSSProperties)
const glide: CSSProperties = { transition: 'transform .35s cubic-bezier(.3,.7,.4,1)' }

/** Side view from an articulation (use this to animate: pass REST, then the target). */
export function SideMouth({ a, label, className = 'h-32 w-auto', height }: { a: Articulation; label: string; className?: string; height?: number }) {
  const s = shapes(a)
  return (
    <svg viewBox="36 28 180 128" overflow="hidden" className={className} style={height ? { height } : undefined} role="img" aria-label={label}>
      <path d="M58 140 C54 110 52 80 64 60 C80 40 120 34 150 40 C160 42 164 46 164 52" fill="none" stroke="var(--color-line)" strokeWidth={2} />
      <path d="M150 40 C162 30 176 34 186 46 C180 50 172 52 164 52" fill="none" stroke="var(--color-line)" strokeWidth={2} />
      <path d="M70 66 C90 54 130 52 150 62 C154 64 158 64 160 64" fill="none" stroke="var(--color-muted)" strokeWidth={2} />
      <rect x={159} y={62} width={7} height={15} rx={2} fill="var(--color-paper)" stroke="var(--color-muted)" strokeWidth={1.5} />
      <rect x={157} y={82} width={7} height={13} rx={2} fill="var(--color-paper)" stroke="var(--color-muted)" strokeWidth={1.5} style={{ ...glide, transform: `translateY(${s.drop}px)` }} />
      <path d={s.tongue} style={morph(s.tongue)} fill="var(--color-miss)" fillOpacity={0.16} stroke="var(--color-miss)" strokeWidth={2} strokeLinejoin="round" />
      <path d={s.upperLip} style={morph(s.upperLip)} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinecap="round" />
      <path d={s.lowerLip} style={morph(s.lowerLip)} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinecap="round" />
      {a.voice && [0, 1, 2].map(i => <path key={i} d={`M${46 + i * 6} 120 q3 -4 0 -8 q-3 -4 0 -8`} fill="none" stroke="var(--color-listen)" strokeWidth={1.6} strokeLinecap="round" className="animate-pulse motion-reduce:animate-none" />)}
      {a.air === 'puff' && <path d={`M${185 + s.out} 76 h14 m-5 -5 5 5 -5 5`} fill="none" stroke="var(--color-listen)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
      {a.air === 'hiss' && <path d={`M${185 + s.out} 76 c4 -3 6 3 10 0 s6 3 10 0`} fill="none" stroke="var(--color-listen)" strokeWidth={1.6} strokeLinecap="round" />}
      {a.air === 'nose' && <path d="M190 44 h12 m-5 -5 5 5 -5 5" fill="none" stroke="var(--color-listen)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

/** Front view: lip opening, teeth, tongue tip. Each shape is a unit circle/rect scaled with a CSS transform (glides). */
export function FrontMouth({ f, label, className = 'h-24 w-auto', height }: { f: FrontView; label: string; className?: string; height?: number }) {
  const clip = useId().replace(/:/g, '')
  const rx = 44 * f.w, ry = Math.max(0.6, 30 * f.h)
  const lipT = f.round ? 11 : 7
  const at = (sx: number, sy: number, dy = 0): CSSProperties => ({ ...glide, transform: `translate(60px, ${45 + dy}px) scale(${sx}, ${sy})` })
  return (
    <svg viewBox="0 0 120 90" className={className} style={height ? { height } : undefined} role="img" aria-label={label}>
      <ellipse cx={0} cy={0} rx={1} ry={1} style={at(rx + lipT, ry + lipT - (f.h === 0 ? 2 : 0))} fill="#f09aae" stroke="var(--color-ink)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {f.round && <ellipse cx={0} cy={0} rx={1} ry={1} style={at(rx + lipT - 3, ry + lipT - 3)} fill="none" stroke="#d56f88" strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />}
      <clipPath id={clip}><ellipse cx={0} cy={0} rx={1} ry={1} style={at(rx, ry)} /></clipPath>
      <ellipse cx={0} cy={0} rx={1} ry={1} style={at(rx, ry)} fill="#5b2333" />
      <g clipPath={`url(#${clip})`}>
        {(f.teeth === 'top' || f.teeth === 'both') && <rect x={-1} y={-1} width={2} height={0.42} style={at(rx, ry)} fill="#fff" />}
        {f.teeth === 'both' && <rect x={-1} y={0.62} width={2} height={0.4} style={at(rx, ry)} fill="#fff" />}
        <ellipse cx={0} cy={0.95} rx={0.7} ry={0.45} style={at(rx, ry)} fill="#e06b86" />
      </g>
      {f.teeth === 'bite' && <rect x={60 - rx * 0.6} y={41} width={rx * 1.2} height={7} rx={2} fill="#fff" stroke="var(--color-muted)" strokeWidth={1} />}
      {f.tongueOut && <ellipse cx={60} cy={45 + ry * 0.2} rx={rx * 0.45} ry={5} fill="#e06b86" stroke="var(--color-ink)" strokeWidth={1.2} />}
      {f.h === 0 && <line x1={60 - rx - 2} x2={60 + rx + 2} y1={45} y2={45} stroke="var(--color-ink)" strokeWidth={2} strokeLinecap="round" />}
    </svg>
  )
}

/** Kept for WordSheet: the side view of one sound, drawn at its final position. */
export function MouthGuide({ sound, className = 'h-32' }: { sound: string; className?: string }) {
  const a = articulationFor(sound)
  if (!a) return null
  return <SideMouth a={a} label={`كيف تنطق /${sound}/`} className={`w-auto ${className}`} />
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Plays rest → step 0 → step 1 … (one step every `ms`), then holds the last step. Returns the step to draw (-1 = rest).
 * Under reduced motion it never loops: it shows the last step and the learner taps steps by hand.
 */
function useSaySteps(n: number, run: number, ms = 520) {
  const [i, setI] = useState(-1)
  useEffect(() => {
    if (reducedMotion()) { setI(n - 1); return }
    setI(-1)
    const timers = Array.from({ length: n }, (_, k) => setTimeout(() => setI(k), 180 + k * ms))
    return () => timers.forEach(clearTimeout)
  }, [n, run, ms])
  return [i, setI] as const
}

/**
 * The Sounds card: both views animate into the sound, the example word plays, and one short Arabic tip.
 * Clusters (e.g. "str") step through each sound. `size` = side-view height in px (160 on the Sounds hero).
 */
export function MouthCard({ sound, size = 160, className = '' }: { sound: string; size?: number; className?: string }) {
  const m = mouthShape(sound)
  const [run, setRun] = useState(0)
  const [i, setI] = useSaySteps(m?.steps.length ?? 1, run)
  if (!m) return null
  const shape = m.shape ?? MOUTH_SHAPES[sound]
  const a = i < 0 ? REST : m.steps[i]
  const f = frontView(a)
  const last = m.steps[m.steps.length - 1]
  const word = shape?.word
  const play = () => { setRun(r => r + 1); if (word) speak(word, { rate: RATE.slowWord }).catch(() => {}) }
  return (
    <section className={`fun-card bg-p-mint ${className}`} aria-label={`الصوت /${sound}/`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">
          الصوت <span dir="ltr" className="en text-listen">/{sound}/</span>
          {word && <> زي <span dir="ltr" className="en">{word}</span></>}
        </h3>
        <button type="button" onClick={play} className="press btn-glow min-h-12 min-w-12 rounded-full bg-act px-4 font-semibold text-white" aria-label="اسمعها وشوف الفم">
          ▶ اسمع
        </button>
      </div>
      <div className="mt-2 flex items-end justify-center gap-3" dir="ltr">
        <SideMouth a={a} label={`الفم من الجنب: /${sound}/`} className="w-auto" height={size} />
        <FrontMouth f={f} label={`الفم من قدّام: /${sound}/`} className="w-auto" height={Math.round(size * 0.62)} />
      </div>
      {m.steps.length > 1 && (
        <div className="mt-2 flex justify-center gap-2" dir="ltr" role="group" aria-label="الأصوات بالترتيب">
          {shape?.seq?.map((p, k) => (
            <button key={k} type="button" onClick={() => setI(k)} aria-pressed={i === k}
              className={`press en min-h-11 min-w-11 rounded-full px-3 text-lg font-bold ${i === k ? 'bg-act text-white' : 'bg-card text-ink'}`}>{p}</button>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 ${last.voice ? 'bg-listen/10 text-listen' : 'bg-card text-muted'}`}>{last.voice ? 'الحنجرة تهتز' : 'بدون صوت من الحنجرة'}</span>
        {last.air === 'puff' && <span className="rounded-full bg-listen/10 px-2 py-0.5 text-listen">نفخة هوا</span>}
        {last.air === 'nose' && <span className="rounded-full bg-listen/10 px-2 py-0.5 text-listen">من الأنف</span>}
        {last.ar && <span className="rounded-full bg-card px-2 py-0.5 text-muted">قريب من: {last.ar}</span>}
      </div>
      <p className="mt-2 text-base leading-relaxed">{shape?.tip ?? last.tip}</p>
      {shape?.slip && shape.slip !== 'عادي' && <p className="mt-1 text-sm text-muted">انتبه: كثير منّا {shape.slip}.</p>}
    </section>
  )
}

/** One sound explained: drawing, voice on/off, closest Arabic sound, and the tip. Optionally next to the one you made. */
export function SoundGuide({ expected, heard }: { expected: string; heard?: string }) {
  const a = articulationFor(expected)
  if (!a) return null
  const h = heard ? articulationFor(heard) : undefined
  return (
    <div className="rounded-[.875rem] border border-line bg-card p-3">
      <div className="flex flex-wrap items-end justify-center gap-4" dir="ltr">
        {h && (
          <figure className="text-center opacity-70">
            <MouthGuide sound={heard!} className="h-24" />
            <figcaption className="text-xs text-miss" dir="rtl">اللي قلته <span className="en font-semibold">/{heard}/</span></figcaption>
          </figure>
        )}
        <figure className="text-center">
          <MouthGuide sound={expected} />
          <figcaption className="text-xs text-hit" dir="rtl">الصح <span className="en font-semibold">/{expected}/</span></figcaption>
        </figure>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 ${a.voice ? 'bg-listen/10 text-listen' : 'bg-line text-muted'}`}>{a.voice ? 'الحنجرة تهتز' : 'بدون صوت من الحنجرة'}</span>
        {a.air === 'puff' && <span className="rounded-full bg-listen/10 px-2 py-0.5 text-listen">نفخة هوا</span>}
        {a.air === 'nose' && <span className="rounded-full bg-listen/10 px-2 py-0.5 text-listen">من الأنف</span>}
        <span className="rounded-full bg-line px-2 py-0.5 text-muted">قريب من: {a.ar}</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{a.tip}</p>
    </div>
  )
}
