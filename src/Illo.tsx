// Flat 3D-ish stickers from the Lingo kit (29 kinds). Pure SVG, no assets. Decoration only: aria-hidden, class `.deco`
// (paused while the mic is open), and never on the English line. Same rules for every kind: two-tone fill, a white
// highlight (HI), a ground shadow. More kinds for the v2 screens live in art/kinds.ts (ALL_ILLO_KINDS).
// Skill → colour → sticker is fixed everywhere: see SKILL_STICKER.
import { C, E, F, GROUND, HI, R, S, type Shape } from './art/shape'
import { EXTRA_KINDS } from './art/kinds'
const L = {
  suitcase: ['Suitcase', [S(R(44, 16, 32, 24, 10), '#B2500E', 6), F(R(18, 34, 84, 70, 16), '#E06A1B'), F(R(18, 30, 84, 68, 16), '#FF8A3D'), F(R(38, 30, 8, 68, 0), '#FFD6B8'), F(R(74, 30, 8, 68, 0), '#FFD6B8'), F(R(24, 38, 8, 28, 4), HI), F(C(60, 62, 9), '#4A63EE'), F(C(32, 105, 6), '#3A4166'), F(C(88, 105, 6), '#3A4166')]],
  coffee: ['Coffee cup', [F(E(60, 100, 42, 9), '#BCC8FF'), F(E(60, 97, 42, 8), '#EEF1FF'), S(R(74, 52, 24, 26, 12), '#F0569A', 7), F('M28,46h60v26a30,30 0 0 1 -60,0z', '#FF86B5'), F('M28,46h14v26a30,30 0 0 0 18,27a30,30 0 0 1 -32,-27z', '#F0569A'), F(E(58, 46, 30, 7), '#7A3E22'), F(E(58, 45, 10, 3), '#E8C3A8'), S('M46,34c-6,-8 6,-12 0,-22', '#BCC8FF', 4), S('M62,34c-6,-8 6,-12 0,-22', '#BCC8FF', 4), F(R(34, 54, 6, 18, 3), HI)]],
  plane: ['Plane', [F('M22,56l-12,-26h14l18,26z', '#FF8A3D'), F('M14,66c0,-8 10,-12 22,-12h56c10,0 20,6 20,12s-10,12 -20,12h-56c-12,0 -22,-4 -22,-12z', '#FFFFFF'), F('M14,66c0,8 10,12 22,12h56c10,0 20,-6 20,-12z', '#DDE3FF'), F('M48,68h24l-16,32h-14z', '#4A63EE'), F('M54,56h14l-12,-22h-10z', '#6C83F6'), F(C(66, 62, 3.5), '#4A63EE'), F(C(77, 62, 3.5), '#4A63EE'), F(C(88, 62, 3.5), '#4A63EE'), F('M98,58c5,0 10,3 12,8h-12z', '#93A5FB'), F(E(26, 100, 14, 6), '#FFFFFF'), F(E(96, 30, 12, 5), '#FFFFFF')]],
  headphones: ['Headphones', [S('M26,72v-12a34,34 0 0 1 68,0v12', '#8A63F2', 10), F(R(14, 60, 26, 42, 13), '#B193FF'), F(R(80, 60, 26, 42, 13), '#B193FF'), F(R(32, 66, 12, 30, 6), '#8A63F2'), F(R(76, 66, 12, 30, 6), '#8A63F2'), F(R(19, 66, 6, 18, 3), HI), F(R(85, 66, 6, 18, 3), HI)]],
  mic: ['Microphone', [S('M60,86v14', '#3A4166', 6), F(R(40, 98, 40, 9, 4.5), '#3A4166'), S('M34,56a26,26 0 0 0 52,0', '#5F6689', 6), F(R(44, 12, 32, 62, 16), '#FF86B5'), S('M46,30h28M46,40h28M46,50h28', '#F0569A', 3), F(R(50, 18, 6, 26, 3), HI)]],
  books: ['Books', [F(R(18, 80, 84, 20, 6), '#4A63EE'), F(R(22, 84, 76, 5, 2.5), '#DDE3FF'), F(R(26, 60, 74, 20, 6), '#FFCC33'), F(R(34, 60, 7, 20, 0), '#F5A524'), F(R(20, 40, 76, 20, 6), '#5FD49A'), F(R(80, 40, 7, 20, 0), '#1FA463'), F(C(58, 28, 11), '#FF5A5F'), F('M58,18c3,-8 12,-9 12,-9c0,7 -6,11 -12,9z', '#1FA463'), F(C(54, 24, 3), HI)]],
  chat: ['Chat bubbles', [F(R(12, 18, 66, 44, 20), '#4A63EE'), F('M24,58l-8,16l20,-12z', '#4A63EE'), F(C(31, 40, 4.5), '#FFFFFF'), F(C(45, 40, 4.5), '#FFFFFF'), F(C(59, 40, 4.5), '#FFFFFF'), F(R(42, 56, 66, 42, 20), '#FFCC33'), F('M98,92l8,14l-22,-8z', '#FFCC33'), F(R(56, 70, 38, 5, 2.5), '#B27A00'), F(R(56, 80, 24, 5, 2.5), '#B27A00')]],
  ticket: ['Ticket', [F('M18,44h84v12a8,8 0 0 0 0,16v12h-84v-12a8,8 0 0 0 0,-16z', '#F5A524'), F('M18,38h84v12a8,8 0 0 0 0,16v12h-84v-12a8,8 0 0 0 0,-16z', '#FFCC33'), F(R(77, 42, 3, 6, 1.5), '#B27A00'), F(R(77, 54, 3, 6, 1.5), '#B27A00'), F(R(77, 66, 3, 6, 1.5), '#B27A00'), F('M46,46l4,9 10,1-7,7 2,10-9,-5-9,5 2,-10-7,-7 10,-1z', '#FF5A5F')]],
  globe: ['Globe', [S('M16,58a44,44 0 0 0 88,0', '#3A4166', 4), F(R(56, 98, 8, 8, 2), '#3A4166'), F(R(40, 104, 40, 7, 3.5), '#3A4166'), F(C(60, 58, 38), '#6C83F6'), F('M36,40c8,-6 20,-4 22,4s-6,12 -14,12s-12,8 -14,14c-6,-4 -10,-14 -6,-22z', '#5FD49A'), F('M70,62c8,-2 16,4 16,12s-8,14 -16,12s-4,-10 -2,-14z', '#5FD49A'), F('M66,26c6,-2 14,2 16,8c-6,2 -14,0 -16,-8z', '#5FD49A'), S('M32,44a32,32 0 0 1 14,-16', HI, 5)]],
  gift: ['Gift', [F(R(20, 52, 80, 52, 10), '#FF86B5'), F(R(20, 52, 18, 52, 10), '#F0569A'), F(R(14, 40, 92, 18, 8), '#F0569A'), F(R(54, 40, 12, 64, 0), '#FFCC33'), F(E(47, 31, 13, 9), '#FFCC33'), F(E(73, 31, 13, 9), '#FFCC33'), F(C(60, 36, 7), '#F5A524')]],
  trophy: ['Trophy', [S('M34,30h-10a11,11 0 0 0 11,20', '#F5A524', 6), S('M86,30h10a11,11 0 0 1 -11,20', '#F5A524', 6), F('M32,20h56v24a28,28 0 0 1 -56,0z', '#FFCC33'), F(R(40, 26, 7, 20, 3.5), HI), F(R(54, 70, 12, 14, 3), '#F5A524'), F(R(36, 84, 48, 18, 7), '#4A63EE'), F(R(48, 89, 24, 6, 3), '#FFCC33'), F('M60,30l3,7 7,1-5,5 1,7-6,-3-6,3 1,-7-5,-5 7,-1z', '#FFFFFF')]],
  briefcase: ['Briefcase', [S(R(44, 22, 32, 22, 8), '#3A4166', 6), F(R(14, 36, 92, 64, 14), '#A0673E'), F(R(14, 36, 92, 28, 14), '#C2875A'), F(R(54, 56, 12, 14, 3), '#FFCC33'), F(R(22, 42, 8, 16, 4), HI)]],
  pizza: ['Pizza slice', [F('M60,106l-42,-70a80,80 0 0 1 84,0z', '#FFCC33'), F('M18,36a80,80 0 0 1 84,0l-6,10a68,68 0 0 0 -72,0z', '#E0A04A'), F(C(50, 54, 7), '#FF5A5F'), F(C(72, 60, 6), '#FF5A5F'), F(C(60, 80, 6), '#FF5A5F'), F(C(42, 70, 3), '#1FA463'), F(C(66, 46, 3), '#1FA463')]],
  music: ['Music notes', [S('M44,32v56', '#8A63F2', 7), S('M88,22v52', '#8A63F2', 7), S('M44,32l44,-10', '#8A63F2', 12), F(E(34, 88, 13, 10), '#B193FF'), F(E(78, 76, 13, 10), '#B193FF'), F(E(30, 85, 4, 3), HI)]],
  star: ['Star', [F('M60,12l14,29 31,4-23,22 6,31-28,-15-28,15 6,-31-23,-22 31,-4z', '#F5A524'), F('M60,8l14,29 31,4-23,22 6,31-28,-15-28,15 6,-31-23,-22 31,-4z', '#FFCC33'), F(E(50, 44, 4, 8), HI)]],
  flame: ['Flame', [F('M60,106c-24,0 -38,-14 -38,-34c0,-18 12,-28 18,-44c4,12 10,16 16,18c2,-12 8,-22 16,-32c4,16 24,28 24,56c0,22 -14,36 -36,36z', '#FF8A3D'), F('M60,106c-12,0 -20,-8 -20,-18c0,-10 8,-16 12,-26c2,8 6,10 10,10c6,6 16,12 16,18c0,10 -8,16 -18,16z', '#FFCC33')]],
  heart: ['Heart', [F('M60,100c-30,-20 -46,-36 -46,-54c0,-12 10,-24 24,-24c10,0 18,6 22,14c4,-8 12,-14 22,-14c14,0 24,12 24,24c0,18 -16,34 -46,54z', '#FF5A5F'), F(E(36, 42, 6, 10), HI)]],
  house: ['House', [F(R(26, 54, 68, 48, 8), '#FFE68A'), F('M16,60l44,-38 44,38z', '#FF5A5F'), F(R(52, 72, 16, 30, 5), '#4A63EE'), F(R(32, 64, 14, 14, 3), '#93A5FB'), F(R(74, 64, 14, 14, 3), '#93A5FB')]],
  plant: ['Plant', [S('M60,82v-56', '#0E7340', 3), F('M60,82c-22,-10 -26,-36 -16,-54c14,12 18,34 16,54z', '#1FA463'), F('M60,82c20,-8 28,-30 20,-48c-14,8 -20,30 -20,48z', '#5FD49A'), F('M38,78h44l-6,28h-32z', '#FF8A3D'), F(R(34, 74, 52, 10, 4), '#E06A1B')]],
  mouth: ['Lips', [F('M14,62c14,4 30,6 46,6s32,-2 46,-6c-8,24 -26,36 -46,36s-38,-12 -46,-36z', '#F0569A'), F('M14,58c14,4 30,6 46,6s32,-2 46,-6c-8,24 -26,36 -46,36s-38,-12 -46,-36z', '#FF86B5'), F('M14,58c10,-18 26,-26 36,-20c6,-4 14,-4 20,0c10,-6 26,2 36,20c-14,4 -30,6 -46,6s-32,-2 -46,-6z', '#F0569A'), F(R(38, 60, 44, 7, 3.5), '#FFFFFF'), F(E(42, 80, 10, 4), HI), F(E(36, 46, 7, 3), HI)]],
  ear: ['Ear', [F('M62,16c-24,0 -40,18 -40,40c0,14 6,22 12,30c6,8 6,22 18,26c12,4 22,-4 24,-14c2,-8 8,-12 14,-18c8,-8 12,-16 12,-26c0,-22 -18,-38 -40,-38z', '#8A63F2'), F('M60,12c-24,0 -40,18 -40,40c0,14 6,22 12,30c6,8 6,22 18,26c12,4 22,-4 24,-14c2,-8 8,-12 14,-18c8,-8 12,-16 12,-26c0,-22 -18,-38 -40,-38z', '#B193FF'), S('M44,50c0,-12 8,-20 18,-20s18,8 18,18c0,8 -6,12 -10,16s-6,10 -10,10', '#8A63F2', 7), F(E(34, 40, 5, 11), HI)]],
  pencil: ['Pencil', [F('M22,98l8.3,-23.8l15.5,15.5z', '#FFD6B8'), F('M22,98l3.2,-9l5.8,5.8z', '#3A4166'), F('M30.2,74.2l44,-44l15.6,15.6l-44,44z', '#FFCC33'), F('M38,82l44,-44l7.8,7.8l-44,44z', '#F5A524'), F('M74.2,30.2l6,-6l15.6,15.6l-6,6z', '#BCC8FF'), F('M80.2,24.2l5,-5a8,8 0 0 1 11,0l4.6,4.6a8,8 0 0 1 0,11l-5,5z', '#FF86B5'), S('M36,72l36,-36', HI, 3)]],
  film: ['Clapperboard', [F(R(18, 52, 86, 54, 8), '#262B4D'), F(R(16, 48, 86, 54, 8), '#3A4166'), F(R(16, 48, 86, 14, 0), '#FFFFFF'), F('M26,48h12l-8,14h-12z', '#3A4166'), F('M50,48h12l-8,14h-12z', '#3A4166'), F('M74,48h12l-8,14h-12z', '#3A4166'), F('M14,40l82,-22l3.5,13l-82,22z', '#FFFFFF'), F('M26,37l11,-3l-3,13l-11,3z', '#3A4166'), F('M50,31l11,-3l-3,13l-11,3z', '#3A4166'), F('M74,24l11,-3l-3,13l-11,3z', '#3A4166'), F(C(16, 46, 5), '#FF5A5F'), F(R(28, 72, 44, 6, 3), '#93A5FB'), F(R(28, 85, 28, 6, 3), '#93A5FB')]],
  pin: ['Map pin', [F('M60,108c-4,-14 -30,-36 -30,-60a30,30 0 0 1 60,0c0,24 -26,46 -30,60z', '#D93F45'), F('M60,104c-4,-14 -28,-34 -28,-56a28,28 0 0 1 56,0c0,22 -24,42 -28,56z', '#FF5A5F'), F(C(60, 48, 11), '#FFFFFF'), F(E(44, 38, 5, 9), HI)]],
  bulb: ['Light bulb', [S('M22,28l-8,-6M98,28l8,-6M60,10v-8M14,58h-8M106,58h8', '#F5A524', 4), F('M60,14a34,34 0 0 1 20,62c-4,4 -6,8 -6,12h-28c0,-4 -2,-8 -6,-12a34,34 0 0 1 20,-62z', '#F5A524'), F('M60,12a32,32 0 0 1 19,58c-4,4 -6,8 -6,12h-26c0,-4 -2,-8 -6,-12a32,32 0 0 1 19,-58z', '#FFCC33'), S('M50,62l5,-8 5,8 5,-8 5,8', '#E06A1B', 3), F(R(44, 86, 32, 9, 4.5), '#BCC8FF'), F(R(46, 96, 28, 8, 4), '#93A5FB'), F(R(52, 104, 16, 6, 3), '#3A4166'), F(E(46, 36, 6, 12), HI)]],
  moon: ['Moon', [F('M84,10a46,46 0 1 0 26,74a38,38 0 0 1 -26,-74z', '#F5A524'), F('M80,8a46,46 0 1 0 26,74a38,38 0 0 1 -26,-74z', '#FFCC33'), F('M100,18l3,8 8,3-8,3-3,8-3,-8-8,-3 8,-3z', '#B193FF'), F('M24,16l2,5 5,2-5,2-2,5-2,-5-5,-2 5,-2z', '#B193FF'), F('M104,96l2,5 5,2-5,2-2,5-2,-5-5,-2 5,-2z', '#8A63F2'), F(E(30, 58, 5, 13), HI)]],
  compass: ['Compass', [F(R(52, 10, 16, 12, 5), '#E06A1B'), F(C(60, 64, 44), '#E06A1B'), F(C(60, 60, 44), '#FF8A3D'), F(C(60, 60, 33), '#FFFFFF'), S('M60,31v6M60,83v6M31,60h6M83,60h6', '#BCC8FF', 3), F('M60,30l9,30h-18z', '#FF5A5F'), F('M60,90l9,-30h-18z', '#4A63EE'), F(C(60, 60, 5), '#3A4166'), S('M30,40a36,36 0 0 1 14,-14', HI, 5)]],
  loop: ['Repeat arrows', [F(C(60, 60, 46), '#FFE3D1'), S('M30,62a30,30 0 0 1 50,-22', '#FF8A3D', 10), F('M90,26l0,26l-24,-8z', '#FF8A3D'), S('M90,58a30,30 0 0 1 -50,22', '#E06A1B', 10), F('M30,94l0,-26l24,8z', '#E06A1B'), F(E(36, 40, 4, 8), HI)]],
  brain: ['Brain', [F('M58,24c-10,-8 -28,-6 -32,8c-12,2 -18,16 -12,28c-8,10 -4,28 10,30c4,12 22,16 34,6z', '#4A63EE'), F('M62,24c10,-8 28,-6 32,8c12,2 18,16 12,28c8,10 4,28 -10,30c-4,12 -22,16 -34,6z', '#6C83F6'), F('M58,20c-10,-8 -28,-6 -32,8c-12,2 -18,16 -12,28c-8,10 -4,28 10,30c4,12 22,16 34,6z', '#6C83F6'), F('M62,20c10,-8 28,-6 32,8c12,2 18,16 12,28c8,10 4,28 -10,30c-4,12 -22,16 -34,6z', '#93A5FB'), S('M34,42c8,-2 14,4 12,12M28,70c8,0 14,-6 16,-12M86,42c-8,-2 -14,4 -12,12M92,70c-8,0 -14,-6 -16,-12', '#4A63EE', 3.5), S('M60,22v70', '#4A63EE', 3), F(E(36, 32, 7, 4), HI)]],
} satisfies Record<string, [string, Shape[]]>

const ALL = { ...L, ...EXTRA_KINDS } as Record<string, [string, Shape[]]>

export type IlloKind = keyof typeof L | keyof typeof EXTRA_KINDS
/** The core 29 stickers, in declaration order. */
export const ILLO_KINDS = Object.keys(L) as IlloKind[]
/** Core + the v2 extras (map, calendar, bookOpen, bag, cards, wave, flag, cloud, check). */
export const ALL_ILLO_KINDS = Object.keys(ALL) as IlloKind[]

/** Skill → pastel → sticker: the same pairing on every screen (08 §3). Threads on My Map use ear / chat / mouth / loop. */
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

const paths = (kind: IlloKind) => [GROUND, ...(ALL[kind] ?? L.star)[1]].map((s, i) =>
  <path key={i} d={s.d} fill={s.f} stroke={s.s} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />)

/** English name of a sticker (for dev galleries / alt text in tooling). */
export const illoName = (kind: IlloKind) => (ALL[kind] ?? L.star)[0]

export function Illo({ kind, size = 92, tilt = 0, className = '' }: { kind: IlloKind; size?: number; tilt?: number; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden focusable="false" className={`deco ${className}`}
      style={{ display: 'block', overflow: 'visible', transform: `rotate(${tilt}deg)`, filter: 'drop-shadow(0 6px 8px rgba(14,18,48,0.16))' }}>
      {paths(kind)}
    </svg>
  )
}

/** The same sticker as an SVG <g>, for composing inside a bigger SVG (art/scenes). Centre (x, y), width `size`. */
export function IlloG({ kind, x, y, size, tilt = 0 }: { kind: IlloKind; x: number; y: number; size: number; tilt?: number }) {
  const k = size / 120
  return <g transform={`translate(${x - size / 2} ${y - size / 2}) rotate(${tilt} ${size / 2} ${size / 2}) scale(${k})`}>{paths(kind)}</g>
}
