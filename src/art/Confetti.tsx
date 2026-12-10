// CSS-only confetti burst over a `relative` box (session finish, level up). Falls twice then is gone.
// Reduced motion: the burst is hidden (08 §5 "still + frame"); the still `finish` scene carries the moment.
import type { CSSProperties } from 'react'
import { ArtStyle } from './ArtStyle'

const COLORS = ['#2449b8', '#94a3b8', '#1e3a8a', '#cbd5e1', '#5f7fd0', '#64748b'] // formal: blues and slates only

export function Confetti({ count = 28, className = '' }: { count?: number; className?: string }) {
  return (
    <div aria-hidden className={`deco art-rain ${className}`} style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 5 }}>
      <ArtStyle />
      {Array.from({ length: count }, (_, i) => {
        const st = {
          left: `${(i * 37) % 100}%`, top: `${(i * 13) % 18}%`, width: i % 3 ? 8 : 6, height: i % 2 ? 14 : 8, background: COLORS[i % COLORS.length],
          transform: `rotate(${(i * 47) % 90 - 45}deg)`,
          '--d': `${(i % 9) * .14}s`, '--t': `${2.4 + (i % 5) * .25}s`, '--x': `${((i * 29) % 80) - 40}px`, '--r': `${i % 2 ? 540 : -420}deg`,
        } as CSSProperties
        return <i key={i} style={st} />
      })}
    </div>
  )
}
