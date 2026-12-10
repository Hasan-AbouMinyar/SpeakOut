// The four-strand ring (08 §4 خريطتي, 05 §A.6): Nation's four strands as four equal quarters of one ring, with
// the learner's own words — سمعت (input, lilac) / حكيت (output, pink) / تمرّنت (language focus, mint) / سرعة
// (fluency, peach). Each quarter fills with this week's minutes toward an equal share. Balance and growth,
// never a streak or a debt: the quarter furthest behind gets a dashed outline and one gentle line, nothing red.
// Arcs grow in on mount (stroke-dasharray transition); prefers-reduced-motion: drawn full at once.
// The picture is aria-hidden-ish (one label); a visually hidden table carries the numbers.
import { useEffect, useState } from 'react'
import { Illo, type IlloKind } from '../Illo'
import { STRAND_AR, STRANDS, lowestStrand, type Strand, type StrandMinutes } from '../domain/session/strands'

export const STRAND_UI: Record<Strand, { name: string; nudge: string; color: string; bg: string; kind: IlloKind }> = {
  input: { name: STRAND_AR.input, nudge: 'اسمع أو اقرا شوية', color: 'var(--color-listen)', bg: 'bg-p-lilac', kind: 'ear' },
  output: { name: STRAND_AR.output, nudge: 'احكي مع نور', color: '#e0528a', bg: 'bg-p-pink', kind: 'chat' },
  language: { name: STRAND_AR.language, nudge: 'راجع كلماتك', color: 'var(--color-hit)', bg: 'bg-p-mint', kind: 'mouth' },
  fluency: { name: STRAND_AR.fluency, nudge: 'أعد حكاية بسرعة', color: 'var(--color-ambush)', bg: 'bg-p-peach', kind: 'loop' },
}

/** Older callers (the dev gallery) still say `focus` for language-focused learning: both are accepted. */
export type RingMinutes = StrandMinutes | (Omit<StrandMinutes, 'language'> & { focus: number })
export const normalizeMinutes = (m: RingMinutes): StrandMinutes =>
  'language' in m ? m : { input: m.input, output: m.output, language: m.focus, fluency: m.fluency }

export type Arc = { strand: Strand; start: number; length: number; fill: number; minutes: number }

/** Four equal quarters, each filled by minutes ÷ target (capped at 1). Fractions of the circle; `gap` between quarters. */
export function ringArcs(min: StrandMinutes, target = 15, gap = 0.07): Arc[] {
  const q = 1 / STRANDS.length
  return STRANDS.map((s, i) => {
    const length = q - gap
    const ratio = target > 0 ? Math.min(1, Math.max(0, min[s]) / target) : 0
    return { strand: s, start: i * q + gap / 2, length, fill: length * ratio, minutes: min[s] }
  })
}

/** The strand to nudge: furthest behind, but only once there is any practice this week and it is clearly behind. */
export function behindStrand(min: StrandMinutes): Strand | null {
  const total = STRANDS.reduce((a, s) => a + Math.max(0, min[s]), 0)
  if (total < 4) return null // an empty or tiny week is just a small ring, not a to-do
  const lo = lowestStrand(min)
  return min[lo] < total / STRANDS.length / 2 ? lo : null
}

type Props = {
  minutes: RingMinutes
  /** Minutes per strand that fill a quarter (default 15 → one hour a week in balance). */
  target?: number
  /** px */
  size?: number
  /** Show the four-line key beside the ring. */
  legend?: boolean
  /** Show the one gentle line under the ring for the strand furthest behind. */
  nudge?: boolean
  className?: string
}

export const fmtMin = (m: number) => (m < 1 && m > 0 ? '<1' : String(Math.round(m)))

export function StrandRing({ minutes: raw, target = 15, size = 148, legend = false, nudge = false, className = '' }: Props) {
  const [on, setOn] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id) }, [])
  const minutes = normalizeMinutes(raw)
  // Round caps add half the stroke at each end: the gap must beat 13/289 of the circle or the quarters fuse.
  const arcs = ringArcs(minutes, target, 0.07)
  const total = Math.round(STRANDS.reduce((a, s) => a + Math.max(0, minutes[s]), 0))
  const behind = behindStrand(minutes)
  const R = 46, SW = 13

  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <div className="flex shrink-0 flex-col items-center">
        <div className="relative" style={{ width: size, height: size }}>
          <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden focusable="false" className="-rotate-90 overflow-visible">
            {arcs.map((a, i) => {
              const c = STRAND_UI[a.strand].color
              const off = -a.start * 100
              const dash = `${a.length * 100} ${100 - a.length * 100}`
              return (
                <g key={a.strand}>
                  <circle cx="60" cy="60" r={R} fill="none" pathLength={100} stroke={c} strokeOpacity={0.16} strokeWidth={SW}
                    strokeLinecap="round" strokeDasharray={dash} strokeDashoffset={off} />
                  {behind === a.strand && (
                    // Dashed outline just outside the quarter: "this one has room", drawn in the strand's own colour.
                    <path d={arcPath(60, 60, R + SW / 2 + 3.5, a.start, a.start + a.length)} fill="none" stroke={c} strokeWidth={1.8}
                      strokeDasharray="3 3" strokeLinecap="round" />
                  )}
                  {a.fill > 0 && (
                    <circle cx="60" cy="60" r={R} fill="none" pathLength={100} stroke={c} strokeWidth={SW} strokeLinecap="round"
                      strokeDashoffset={off}
                      className="transition-[stroke-dasharray] duration-[900ms] ease-[cubic-bezier(.2,.9,.25,1.1)] motion-reduce:transition-none"
                      style={{ strokeDasharray: `${(on ? a.fill : 0) * 100} 100`, transitionDelay: `${i * 120}ms` }} />
                  )}
                </g>
              )
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center" aria-hidden>
            <div className="num font-extrabold leading-none" style={{ fontSize: Math.max(18, size * 0.22) }}>{total}</div>
            <div className="mt-0.5 text-[11px] text-muted">{size >= 120 ? 'دقيقة هالأسبوع' : 'دقيقة'}</div>
          </div>
        </div>
        {nudge && behind && (
          <p className="mt-1 max-w-[11rem] text-center text-xs font-semibold" style={{ color: STRAND_UI[behind].color }} aria-hidden>
            فيه مجال: {STRAND_UI[behind].name}
          </p>
        )}
      </div>
      {legend && (
        <ul className="min-w-0 space-y-1.5 text-sm" aria-hidden>
          {STRANDS.map(s => (
            <li key={s} className="flex items-center gap-2">
              <span className={`grid size-7 shrink-0 place-items-center rounded-full ${STRAND_UI[s].bg} ${behind === s ? 'outline-dashed outline-[1.5px] outline-offset-1' : ''}`}
                style={behind === s ? { outlineColor: STRAND_UI[s].color } : undefined}><Illo kind={STRAND_UI[s].kind} size={20} /></span>
              <span className="truncate font-semibold">{STRAND_UI[s].name}</span>
              <span className="num ms-auto ps-2 text-muted">{fmtMin(minutes[s])}د</span>
            </li>
          ))}
        </ul>
      )}
      <StrandTable minutes={minutes} behind={behind} />
    </div>
  )
}

/** The ring's numbers for screen readers (08 §4: a visually hidden data table). */
function StrandTable({ minutes, behind }: { minutes: StrandMinutes; behind: Strand | null }) {
  return (
    <table className="sr-only">
      <caption>دقائقك هالأسبوع في كل خيط</caption>
      <thead><tr><th scope="col">الخيط</th><th scope="col">دقائق</th></tr></thead>
      <tbody>
        {STRANDS.map(s => (
          <tr key={s}><th scope="row">{STRAND_UI[s].name}</th><td>{fmtMin(minutes[s])}{behind === s ? ` (فيه مجال: ${STRAND_UI[s].nudge})` : ''}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

/** An SVG arc from fraction a to b of a circle (0 = 3 o'clock, clockwise; the svg is rotated -90° so 0 = top). */
function arcPath(cx: number, cy: number, r: number, a: number, b: number) {
  const p = (f: number) => [cx + r * Math.cos(2 * Math.PI * f), cy + r * Math.sin(2 * Math.PI * f)].map(n => n.toFixed(2)).join(' ')
  return `M${p(a)}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${p(b)}`
}

export default StrandRing
