// Hero scenes (08 §3–§5): one real object per screen, cut out on a transparent ground with a soft studio shadow,
// product-shot style. Rendered from Poly Haven CC0 3D models in the same light as Ava (scripts/objects/),
// stored as 16:10 WebP with alpha in public/objects/ (outside the JS bundle).
// Decoration only: aria-hidden + `.deco`, never carries meaning the text does not already give.
import type { CSSProperties } from 'react'

/** Old pastel names, still used to tint small tiles (talk topics). */
export type Pastel = 'blue' | 'pink' | 'yellow' | 'mint' | 'lilac' | 'peach' | 'sky' | 'lime'

export const SCENES = {
  today: { label: 'اليوم / بداية الجولة', alt: 'an alarm clock' },
  think: { label: 'فكّر', alt: 'a light bulb' },
  listenTry: { label: 'اسمع وجرّب', alt: 'a portable cassette player' },
  speak: { label: 'احكي', alt: 'a megaphone' },
  takeAway: { label: 'خذ معاك', alt: 'a leather notebook' },
  talk: { label: 'احكي مع إيفا', alt: 'a teapot' },
  listenRead: { label: 'اسمع واقرأ', alt: 'a row of books' },
  sounds: { label: 'الأصوات', alt: 'a boombox' },
  map: { label: 'خريطتي', alt: 'an old compass' },
  review: { label: 'راجع', alt: 'a set of postcards' },
  welcome: { label: 'أهلاً (أول مرة)', alt: 'a suitcase' },
  empty: { label: 'فاضي', alt: 'a potted plant' },
  rest: { label: 'هادئ / رجعة', alt: 'a wooden lantern' },
  offline: { label: 'مافيش نت', alt: 'an old laptop' },
  error: { label: 'خطأ', alt: 'a magnifying glass' },
  finish: { label: 'خلصت!', alt: 'two brass goblets' },
} as const satisfies Record<string, { label: string; alt: string }>

export type SceneName = keyof typeof SCENES
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[]

/** URL of a scene's object (public/, not bundled). */
export const sceneSrc = (name: SceneName) => `${import.meta.env.BASE_URL}objects/${SCENES[name] ? name : 'today'}.webp`

export function Scene({ name, size = 320, className = '', style }: { name: SceneName; size?: number | string; className?: string; style?: CSSProperties }) {
  return (
    <img src={sceneSrc(name)} alt="" aria-hidden="true" draggable={false} decoding="async" loading="lazy" data-scene={name}
      className={`deco ${className}`}
      style={{ display: 'block', width: size, maxWidth: '100%', height: 'auto', aspectRatio: '16 / 10', objectFit: 'contain', ...style }} />
  )
}

/** Session-node scene by node id (08 §4 path strip): think → listen & try → speak → take away. */
export const NODE_SCENE = { think: 'think', listen: 'listenTry', speak: 'speak', takeaway: 'takeAway' } as const satisfies Record<string, SceneName>
