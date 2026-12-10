// "أقدر نقول": every phrase you can use is a little coloured ball (a MimoBall) dropped onto one pile (08 §4).
// One SVG; balls fall in with a small squash-and-bounce, newest last. Faces are only happy or neutral — never sad.
// prefers-reduced-motion: the pile is drawn already settled. The picture is aria-hidden; a list carries the content.
import { useId } from 'react'
import { pileLayout, pileRadius, toneIndex } from '../learner/journey'

export type BallTone = 'blue' | 'pink' | 'mint' | 'lilac' | 'peach' | 'yellow'
export type Ball = { id: string | number; label?: string; tone?: BallTone; face?: 'happy' | 'neutral' }

// Mid-saturation fills that read on both the light and the dark sheet; the highlight is the pastel.
export const BALL_TONES: Record<BallTone, [string, string]> = {
  blue: ['#6c83f6', '#c9d3ff'],
  pink: ['#f27aa6', '#ffd3e3'],
  mint: ['#3fbf86', '#c8f3de'],
  lilac: ['#9a7cf0', '#e3d8ff'],
  peach: ['#ff9a5c', '#ffdcc6'],
  yellow: ['#f2c23a', '#fff0b3'],
}
const ORDER = Object.keys(BALL_TONES) as BallTone[]

type Props = {
  balls: Ball[]
  /** Balls with index ≥ this drop in; earlier ones are drawn settled. Default 0 (all drop on first show). */
  dropFrom?: number
  /** Most balls drawn; the rest become "+N". */
  max?: number
  /** Visible name for the list read by screen readers. */
  label?: string
  className?: string
}

const W = 200, H = 120

export function BallPile({ balls, dropFrom = 0, max = 160, label = 'العبارات اللي تقدر تقولها', className = '' }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const shown = balls.slice(0, max)
  const extra = balls.length - shown.length
  const r = pileRadius(shown.length, W - 8, H - 10)
  const pos = pileLayout(shown.length, W - 8, r)
  const dropping = Math.max(0, shown.length - dropFrom)
  const step = dropping > 0 ? Math.min(60, 900 / dropping) : 0 // the whole drop stays under ~1.5 s

  return (
    <div className={`relative ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" className="block h-full w-full" aria-hidden focusable="false">
        <style>{`
          .bp-${uid} { transform-box: fill-box; transform-origin: 50% 100%; }
          .bp-${uid}.drop { animation: bp-drop-${uid} 720ms cubic-bezier(.3,.9,.4,1) both; }
          @keyframes bp-drop-${uid} {
            0% { transform: translateY(-${H}px); opacity: 0 }
            12% { opacity: 1 }
            62% { transform: translateY(0) scale(1.08, .86) }
            80% { transform: translateY(-4px) scale(.97, 1.04) }
            100% { transform: none; opacity: 1 }
          }
          @media (prefers-reduced-motion: reduce) { .bp-${uid}.drop { animation: none; } }
        `}</style>
        <ellipse cx={W / 2} cy={H - 3} rx={W / 2 - 6} ry={3} fill="currentColor" opacity={0.08} />
        {shown.map((b, i) => {
          const p = pos[i]
          const tone = b.tone ?? ORDER[toneIndex(b.id, ORDER.length)]
          const [fill, hi] = BALL_TONES[tone]
          const cx = p.x + 4, cy = H - 6 + p.y
          const e = r * 0.28 // eye offset
          const drop = i >= dropFrom
          return (
            <g key={b.id} className={`bp-${uid}${drop ? ' drop' : ''}`} style={drop ? { animationDelay: `${Math.round((i - dropFrom) * step)}ms` } : undefined}>
              <circle cx={cx} cy={cy} r={r} fill={fill} />
              <circle cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.32} fill={hi} opacity={0.75} />
              {r >= 3.5 && <>
                <circle cx={cx - e} cy={cy - r * 0.05} r={r * 0.1} fill="#0e1230" />
                <circle cx={cx + e} cy={cy - r * 0.05} r={r * 0.1} fill="#0e1230" />
                {b.face === 'neutral'
                  ? <path d={`M${cx - r * 0.18} ${cy + r * 0.3}h${r * 0.36}`} stroke="#0e1230" strokeWidth={r * 0.09} strokeLinecap="round" />
                  : <path d={`M${cx - r * 0.22} ${cy + r * 0.22}q${r * 0.22} ${r * 0.24} ${r * 0.44} 0`} fill="none" stroke="#0e1230" strokeWidth={r * 0.09} strokeLinecap="round" />}
              </>}
            </g>
          )
        })}
      </svg>
      {extra > 0 && <span className="num absolute end-2 top-1 rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-muted">+{extra}</span>}
      <div className="sr-only">
        <p>{label}: {balls.length}</p>
        {balls.some(b => b.label) && <ul dir="ltr">{balls.map(b => b.label && <li key={b.id} lang="en">{b.label}</li>)}</ul>}
      </div>
    </div>
  )
}

export default BallPile
