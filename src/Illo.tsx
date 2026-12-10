// Pictures for the screens (38 kinds): Microsoft Fluent Emoji 3D renders (MIT, docs/licenses.md), one small WebP each
// in public/icons3d/. Decoration only: aria-hidden, class `.deco` (paused while the mic is open), never on the English line.
// Skill → picture is fixed everywhere: see SKILL_STICKER.
const NAMES = {
  suitcase: 'Luggage', coffee: 'Hot beverage', plane: 'Airplane', headphones: 'Headphone', mic: 'Studio microphone',
  books: 'Books', chat: 'Speech balloon', ticket: 'Ticket', globe: 'Globe with meridians', gift: 'Wrapped gift',
  trophy: 'Trophy', briefcase: 'Briefcase', pizza: 'Pizza', music: 'Musical notes', star: 'Star', flame: 'Fire',
  heart: 'Red heart', house: 'House', plant: 'Potted plant', mouth: 'Mouth', ear: 'Ear', pencil: 'Pencil',
  film: 'Clapper board', pin: 'Round pushpin', bulb: 'Light bulb', moon: 'Crescent moon', compass: 'Compass',
  loop: 'Repeat button', brain: 'Brain',
} as const
const EXTRA = {
  map: 'World map', calendar: 'Spiral calendar', bookOpen: 'Open book', bag: 'Shopping bags', cards: 'Card index dividers',
  wave: 'Speaker high volume', flag: 'Chequered flag', cloud: 'Cloud', check: 'Check mark button',
} as const
const ALL: Record<string, string> = { ...NAMES, ...EXTRA }

export type IlloKind = keyof typeof NAMES | keyof typeof EXTRA
/** The core 29 pictures, in declaration order. */
export const ILLO_KINDS = Object.keys(NAMES) as IlloKind[]
/** Core + the v2 extras (map, calendar, bookOpen, bag, cards, wave, flag, cloud, check). */
export const ALL_ILLO_KINDS = Object.keys(ALL) as IlloKind[]

/** Skill → picture: the same pairing on every screen (08 §3). bg is a quiet neutral tile (formal theme). */
export const SKILL_STICKER = {
  listen: { kind: 'ear', bg: 'bg-p-lilac' },
  speak: { kind: 'mic', bg: 'bg-p-pink' },
  pronounce: { kind: 'mouth', bg: 'bg-p-mint' },
  read: { kind: 'books', bg: 'bg-p-yellow' },
  write: { kind: 'pencil', bg: 'bg-p-peach' },
  talk: { kind: 'chat', bg: 'bg-p-blue' },
  speed: { kind: 'loop', bg: 'bg-p-peach' },
  memory: { kind: 'brain', bg: 'bg-p-blue' },
} as const satisfies Record<string, { kind: IlloKind; bg: string }>

/** URL of a picture (served from public/, so it is not in the JS bundle). */
export const illoSrc = (kind: IlloKind) => `${import.meta.env.BASE_URL}icons3d/${ALL[kind] ? kind : 'star'}.webp`
/** English name of a picture (dev galleries, tooling). */
export const illoName = (kind: IlloKind) => ALL[kind] ?? ALL.star

// `tilt` is accepted for old callers and ignored: the formal theme keeps pictures upright.
export function Illo({ kind, size = 92, className = '' }: { kind: IlloKind; size?: number; tilt?: number; className?: string }) {
  return (
    <img src={illoSrc(kind)} width={size} height={size} alt="" aria-hidden="true" draggable={false} decoding="async" loading="lazy"
      className={`deco ${className}`} style={{ display: 'block', width: size, height: size, objectFit: 'contain', filter: 'drop-shadow(0 6px 10px rgb(15 23 42 / .14))' }} />
  )
}

/** The same picture inside a bigger SVG (art/scenes). Centre (x, y), width `size`. */
export function IlloG({ kind, x, y, size }: { kind: IlloKind; x: number; y: number; size: number; tilt?: number }) {
  return <image href={illoSrc(kind)} x={x - size / 2} y={y - size / 2} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
}
