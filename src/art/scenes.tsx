// Hero scenes (08 §3–§5): layered inline SVG on a pastel ground. Each = pastel card + 2 organic blobs + 2–4 Illo
// props + sparkles (+ confetti for `finish`). Pure data → one renderer, so the whole set stays a few KB.
// Light/dark: every surface colour is a CSS var (--color-p-*, --color-card, --color-ambush), so the scene follows
// the device theme with index.css. Decoration only: aria-hidden + `.deco` (paused while the mic is open).
import { useId, type CSSProperties } from 'react'
import { IlloG, type IlloKind } from '../Illo'
import { ArtStyle } from './ArtStyle'

export type Pastel = 'blue' | 'pink' | 'yellow' | 'mint' | 'lilac' | 'peach' | 'sky' | 'lime'
/** a: f = gentle float, p = pop in then float. */
type Prop = [kind: IlloKind, x: number, y: number, size: number, tilt?: number, a?: 'f' | 'p' | '']
type Def = { g: Pastel; a: Pastel; p: Prop[]; label: string; confetti?: boolean }

export const SCENES = {
  today: { g: 'blue', a: 'yellow', label: 'اليوم / بداية الجولة', p: [['calendar', 150, 96, 104, -4, 'f'], ['flag', 238, 108, 70, 8, 'p'], ['star', 82, 128, 50, -12, 'p']] },
  think: { g: 'yellow', a: 'lilac', label: 'فكّر', p: [['bulb', 158, 92, 108, 0, 'f'], ['brain', 76, 124, 58, -10, 'p'], ['star', 244, 64, 40, 12, 'p']] },
  listenTry: { g: 'lilac', a: 'pink', label: 'اسمع وجرّب', p: [['ear', 150, 96, 104, -6, 'f'], ['headphones', 244, 118, 66, 10, 'p'], ['wave', 76, 70, 54, -8, 'p']] },
  speak: { g: 'pink', a: 'blue', label: 'احكي', p: [['mic', 156, 96, 108, 6, 'f'], ['chat', 74, 112, 66, -8, 'p'], ['wave', 246, 72, 52, 10, 'p']] },
  takeAway: { g: 'peach', a: 'mint', label: 'خذ معاك', p: [['bag', 156, 98, 104, -4, 'f'], ['cards', 244, 112, 62, 10, 'p'], ['star', 78, 72, 42, -12, 'p']] },
  talk: { g: 'blue', a: 'lilac', label: 'احكي مع إيفا', p: [['chat', 158, 94, 112, 0, 'f'], ['mic', 70, 120, 56, -10, 'p'], ['heart', 250, 70, 44, 12, 'p']] },
  listenRead: { g: 'lilac', a: 'yellow', label: 'اسمع واقرأ', p: [['bookOpen', 156, 100, 112, 0, 'f'], ['headphones', 74, 76, 56, -12, 'p'], ['music', 248, 76, 50, 10, 'p']] },
  sounds: { g: 'mint', a: 'pink', label: 'الأصوات', p: [['mouth', 156, 96, 108, 0, 'f'], ['wave', 248, 120, 56, 8, 'p'], ['ear', 74, 78, 48, -10, 'p']] },
  map: { g: 'mint', a: 'sky', label: 'خريطتي', p: [['map', 154, 98, 112, -4, 'f'], ['pin', 244, 70, 54, 10, 'p'], ['compass', 76, 124, 52, -8, 'p']] },
  review: { g: 'mint', a: 'blue', label: 'راجع', p: [['cards', 156, 96, 108, -4, 'f'], ['brain', 246, 112, 60, 8, 'p'], ['loop', 76, 74, 46, -10, 'p']] },
  welcome: { g: 'sky', a: 'peach', label: 'أهلاً (أول مرة)', p: [['globe', 156, 98, 108, 0, 'f'], ['plane', 78, 64, 62, -10, 'p'], ['suitcase', 248, 120, 56, 8, 'p'], ['heart', 236, 50, 32, 14, 'p']] },
  empty: { g: 'sky', a: 'lime', label: 'فاضي', p: [['plant', 156, 98, 100, 0, 'f'], ['pencil', 240, 116, 50, 14, 'p']] },
  rest: { g: 'lilac', a: 'blue', label: 'هادئ / رجعة', p: [['moon', 156, 94, 104, -6, 'f'], ['star', 244, 66, 36, 12, 'p']] },
  offline: { g: 'peach', a: 'blue', label: 'مافيش نت', p: [['cloud', 152, 92, 108, 0, 'f'], ['house', 246, 120, 52, 6, 'p']] },
  error: { g: 'pink', a: 'peach', label: 'خطأ', p: [['loop', 156, 96, 100, 0, 'f'], ['bulb', 74, 118, 48, -10, 'p']] },
  finish: { g: 'yellow', a: 'pink', label: 'خلصت!', confetti: true, p: [['trophy', 158, 96, 112, 0, 'p'], ['star', 76, 76, 52, -14, 'p'], ['gift', 246, 120, 58, 10, 'p'], ['check', 240, 58, 38, 8, 'p']] },
} satisfies Record<string, Def>

export type SceneName = keyof typeof SCENES
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[]

const BLOB_MAIN = 'M88,40c34,-30 104,-34 146,-6s50,92 14,126s-122,30 -160,0s-34,-90 0,-120z'
const BLOB_TR = 'M246,18c22,-10 50,0 54,22s-14,40 -36,38s-38,-50 -18,-60z'
const BLOB_BL = 'M22,140c10,-22 44,-26 60,-10s8,46 -18,52s-52,-20 -42,-42z'
const STAR4 = (x: number, y: number, r: number) => `M${x},${y - r}q${r * .18},${r * .82} ${r},${r}q${-r * .82},${r * .18} ${-r},${r}q${-r * .18},${-r * .82} ${-r},${-r}q${r * .82},${-r * .18} ${r},${-r}z`
const SPARKS: [number, number, number][] = [[40, 38, 9], [282, 150, 8], [214, 26, 5], [58, 172, 5], [292, 92, 4]]
const CONF = ['#2449b8', '#94a3b8', '#1e3a8a', '#cbd5e1', '#5f7fd0', '#64748b'] // formal: blues and slates only
const v = (name: string) => ({ fill: `var(--color-${name})` })
const vd = (d: number): CSSProperties => ({ ['--d' as string]: `${d}s` })

export function Scene({ name, size = 320, className = '', style }: { name: SceneName; size?: number | string; className?: string; style?: CSSProperties }) {
  const s: Def = SCENES[name] ?? SCENES.today
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const mix = (p: Pastel, pct: number) => ({ fill: `color-mix(in srgb, var(--color-p-${p}) ${pct}%, var(--color-card))` })
  return (
    <><ArtStyle />
    <svg viewBox="0 0 320 200" width={size} aria-hidden focusable="false" className={`deco ${className}`} data-scene={name}
      style={{ display: 'block', height: 'auto', maxWidth: '100%', ...style }}>
      <defs>
        <filter id={`sh${id}`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0e1230" floodOpacity=".16" /></filter>
        <clipPath id={`cl${id}`}><rect width="320" height="200" rx="28" /></clipPath>
      </defs>
      <g clipPath={`url(#cl${id})`}>
        <rect width="320" height="200" style={v(`p-${s.g}`)} />
        <path className="art-b" d={BLOB_TR} style={{ ...mix(s.a, 85), ...vd(-3) }} />
        <path className="art-b" d={BLOB_BL} style={{ ...mix(s.a, 70), ...vd(-6) }} />
        <path className="art-b" d={BLOB_MAIN} style={mix(s.g, 45)} />
        <ellipse cx="160" cy="166" rx="92" ry="9" fill="rgba(20,30,90,.08)" />
        {SPARKS.map(([x, y, r], i) => <path key={i} className="art-s" d={STAR4(x, y, r)} style={{ fill: i % 2 ? `color-mix(in srgb, var(--color-p-${s.a}) 35%, #fff)` : 'color-mix(in srgb, var(--color-act) 35%, transparent)', ...vd(i * .45) }} />)}
        {s.confetti && Array.from({ length: 22 }, (_, i) => {
          const x = 14 + ((i * 53) % 292), y = 12 + ((i * 37) % 120), w = i % 3 ? 7 : 5
          return <rect key={i} className="art-c" x={x} y={y} width={w} height={i % 2 ? 11 : 6} rx="1.5" fill={CONF[i % CONF.length]}
            style={{ transform: `rotate(${(i * 47) % 90 - 45}deg)`, ['--d' as string]: `${(i % 7) * .16}s`, ['--x' as string]: `${((i * 29) % 40) - 20}px`, ['--r' as string]: `${i % 2 ? 420 : -360}deg` }} />
        })}
        <g filter={`url(#sh${id})`}>
          {s.p.map(([kind, x, y, size, tilt = 0, a = ''], i) => (
            <g key={i} className={a === 'p' ? 'art-p' : ''} style={vd(.12 * i)}>
              <g className={a ? 'art-f' : ''} style={vd(i * .7)}><IlloG kind={kind} x={x} y={y} size={size} tilt={tilt} /></g>
            </g>
          ))}
        </g>
      </g>
    </svg></>
  )
}

/** Session-node scene by node id (08 §4 path strip): think → listen & try → speak → take away. */
export const NODE_SCENE = { think: 'think', listen: 'listenTry', speak: 'speak', takeaway: 'takeAway' } as const satisfies Record<string, SceneName>
