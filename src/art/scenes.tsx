// Hero scenes (08 §3–§5), learning-app style: an activity is one clear symbol, a rounded blue tile with a white
// icon (the same tile marks that activity everywhere); a feeling (welcome, finish, rest, oops, empty) is Ava herself,
// live 3D, wearing that mood. No photos, no stock objects. Decoration only: the text always says what it means.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Companion from '../companion/Companion'
import type { Mood } from '../domain/companion/mood'
import { Illo, type IlloKind } from '../Illo'

/** Old pastel names, still used to tint small tiles (talk topics). */
export type Pastel = 'blue' | 'pink' | 'yellow' | 'mint' | 'lilac' | 'peach' | 'sky' | 'lime'

type Look = { label: string } & ({ icon: IlloKind } | { ava: Mood })
export const SCENES = {
  today: { label: 'اليوم / بداية الجولة', icon: 'calendar' },
  think: { label: 'فكّر', icon: 'bulb' },
  listenTry: { label: 'اسمع وجرّب', icon: 'headphones' },
  speak: { label: 'احكي', icon: 'mic' },
  takeAway: { label: 'خذ معاك', icon: 'cards' },
  talk: { label: 'احكي مع إيفا', icon: 'chat' },
  listenRead: { label: 'اسمع واقرأ', icon: 'books' },
  sounds: { label: 'الأصوات', icon: 'mouth' },
  map: { label: 'خريطتي', icon: 'map' },
  review: { label: 'راجع', icon: 'loop' },
  welcome: { label: 'أهلاً (أول مرة)', ava: 'happy' },
  empty: { label: 'فاضي', ava: 'curious' },
  rest: { label: 'هادئ / رجعة', ava: 'sleepy' },
  offline: { label: 'مافيش نت', ava: 'concerned' },
  error: { label: 'خطأ', ava: 'concerned' },
  finish: { label: 'خلصت!', ava: 'proud' },
} as const satisfies Record<string, Look>

export type SceneName = keyof typeof SCENES
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[]

/** An activity's mark: a rounded tile (app-icon shape) in the accent blue with the white icon. px. */
export function IconTile({ kind, size = 56, className = '' }: { kind: IlloKind; size?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`deco grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), background: 'linear-gradient(160deg, var(--color-act), var(--color-cta))',
        boxShadow: `0 ${size * 0.12}px ${size * 0.3}px -${size * 0.1}px rgb(36 73 184 / .45), inset 0 1px 0 rgb(255 255 255 / .25)` }}>
      <Illo kind={kind} size={Math.round(size * 0.56)} color="#fff" />
    </span>
  )
}

/** Measures its box so a px-sized child (the tile, Ava) fills it. */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [h, setH] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setH(Math.round(e.contentRect.height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, h] as const
}

export function Scene({ name, size = 320, className = '', style }: { name: SceneName; size?: number | string; className?: string; style?: CSSProperties }) {
  const look: Look = SCENES[name] ?? SCENES.today
  const [ref, h] = useBox<HTMLDivElement>()
  return (
    <div ref={ref} aria-hidden="true" data-scene={name} className={`deco relative grid place-items-center ${className}`}
      style={{ width: size, maxWidth: '100%', aspectRatio: '16 / 10', ...style }}>
      {'icon' in look ? (
        <>
          {/* a soft halo behind the tile */}
          <span className="absolute rounded-full" style={{ height: '78%', aspectRatio: '1', background: 'radial-gradient(closest-side, var(--color-act-soft), transparent)' }} />
          {h > 0 && <IconTile kind={look.icon} size={Math.round(h * 0.5)} />}
        </>
      ) : h > 0 && <Companion mood={look.ava} size={h} framing="bust" />}
    </div>
  )
}

/** Session-node scene by node id (08 §4 path strip): think → listen & try → speak → take away. */
export const NODE_SCENE = { think: 'think', listen: 'listenTry', speak: 'speak', takeaway: 'takeAway' } as const satisfies Record<string, SceneName>
