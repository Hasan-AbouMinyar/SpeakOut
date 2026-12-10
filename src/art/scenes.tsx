// Hero scenes (08 §3–§5): one real photograph per screen (Wikimedia Commons, credits in docs/licenses.md),
// cropped 16:10 and stored as small WebP files in public/photos/ (outside the JS bundle).
// Decoration only: aria-hidden + `.deco`, never carries meaning the text does not already give.
import type { CSSProperties } from 'react'

/** Old pastel names, still used to tint small tiles (talk topics). */
export type Pastel = 'blue' | 'pink' | 'yellow' | 'mint' | 'lilac' | 'peach' | 'sky' | 'lime'

export const SCENES = {
  today: { label: 'اليوم / بداية الجولة', alt: 'a cup of coffee on a wooden table' },
  think: { label: 'فكّر', alt: 'a light bulb under a white lamp' },
  listenTry: { label: 'اسمع وجرّب', alt: 'open headphones' },
  speak: { label: 'احكي', alt: 'a studio microphone' },
  takeAway: { label: 'خذ معاك', alt: 'an open notebook' },
  talk: { label: 'احكي مع إيفا', alt: 'a cup of coffee and a biscuit' },
  listenRead: { label: 'اسمع واقرأ', alt: 'pages of a book turning' },
  sounds: { label: 'الأصوات', alt: 'a microphone' },
  map: { label: 'خريطتي', alt: 'an old sea chart' },
  review: { label: 'راجع', alt: 'the spiral of a notebook' },
  welcome: { label: 'أهلاً (أول مرة)', alt: 'an airport at dusk' },
  empty: { label: 'فاضي', alt: 'a white flower' },
  rest: { label: 'هادئ / رجعة', alt: 'the full moon behind branches' },
  offline: { label: 'مافيش نت', alt: 'high clouds in a blue sky' },
  error: { label: 'خطأ', alt: 'a tree in the fog' },
  finish: { label: 'خلصت!', alt: 'a mountain summit' },
} as const satisfies Record<string, { label: string; alt: string }>

export type SceneName = keyof typeof SCENES
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[]

/** URL of a scene's photo (public/, not bundled). */
export const sceneSrc = (name: SceneName) => `${import.meta.env.BASE_URL}photos/${SCENES[name] ? name : 'today'}.webp`

export function Scene({ name, size = 320, className = '', style }: { name: SceneName; size?: number | string; className?: string; style?: CSSProperties }) {
  return (
    <img src={sceneSrc(name)} alt="" aria-hidden="true" draggable={false} decoding="async" loading="lazy" data-scene={name}
      className={`deco ${className}`}
      style={{ display: 'block', width: size, maxWidth: '100%', height: 'auto', aspectRatio: '16 / 10', objectFit: 'cover',
        borderRadius: '8.75% / 14%', background: 'var(--color-line)', ...style }} />
  )
}

/** Session-node scene by node id (08 §4 path strip): think → listen & try → speak → take away. */
export const NODE_SCENE = { think: 'think', listen: 'listenTry', speak: 'speak', takeaway: 'takeAway' } as const satisfies Record<string, SceneName>
