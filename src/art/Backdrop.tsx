// Full-bleed decorative layer for a screen or card: soft pastel blobs + a few sparkles. Put it as the first child
// of a `relative` container; it never takes clicks and never scrolls (slice-fit to the box).
import type { CSSProperties } from 'react'
import { ArtStyle } from './ArtStyle'
import type { Pastel } from './scenes'

const STAR4 = (x: number, y: number, r: number) => `M${x},${y - r}q${r * .18},${r * .82} ${r},${r}q${-r * .82},${r * .18} ${-r},${r}q${-r * .18},${-r * .82} ${-r},${-r}q${r * .82},${-r * .18} ${r},${-r}z`

export function Backdrop({ tone = 'blue', accent = 'lilac', sparkles = true, className = '', style }:
  { tone?: Pastel; accent?: Pastel; sparkles?: boolean; className?: string; style?: CSSProperties }) {
  const mix = (p: Pastel, pct: number) => ({ fill: `color-mix(in srgb, var(--color-p-${p}) ${pct}%, transparent)` })
  const d = (s: number) => ({ ['--d' as string]: `${s}s` }) as CSSProperties
  return (
    <><ArtStyle />
    <svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false"
      className={`deco ${className}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0, ...style }}>
      <path className="art-b" d="M-40,-30c90,-30 230,-10 250,70s-80,130 -170,120s-150,-160 -80,-190z" style={mix(tone, 90)} />
      <path className="art-b" d="M300,250c60,-30 140,10 130,90s-90,110 -150,80s-40,-140 20,-170z" style={{ ...mix(accent, 70), ...d(-4) }} />
      <path className="art-b" d="M-30,640c40,-60 160,-70 200,0s-10,170 -110,170s-130,-110 -90,-170z" style={{ ...mix(tone, 60), ...d(-7) }} />
      {sparkles && [[330, 120, 10], [60, 330, 7], [350, 560, 8], [210, 720, 6]].map(([x, y, r], i) =>
        <path key={i} className="art-s" d={STAR4(x, y, r)} style={{ fill: 'var(--color-ambush)', opacity: .8, ...d(i * .6) }} />)}
    </svg></>
  )
}
