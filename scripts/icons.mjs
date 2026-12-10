// Copies the app's small pictures from Phosphor Icons (MIT, duotone weight) into public/icons/<kind>.svg.
// They are drawn in one colour by CSS (a mask filled with the accent), so they follow the theme.
// Run after changing the list: node scripts/icons.mjs
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const PHOSPHOR = {
  suitcase: 'suitcase-rolling', coffee: 'coffee', plane: 'airplane-tilt', headphones: 'headphones', mic: 'microphone',
  books: 'books', chat: 'chats-circle', ticket: 'ticket', globe: 'globe-hemisphere-west', gift: 'gift',
  trophy: 'trophy', briefcase: 'briefcase', pizza: 'pizza', music: 'music-notes', star: 'star', flame: 'flame',
  heart: 'heart', house: 'house', plant: 'plant', mouth: 'waveform', ear: 'ear', pencil: 'pencil-simple',
  film: 'film-slate', pin: 'map-pin', bulb: 'lightbulb', moon: 'moon', compass: 'compass',
  loop: 'arrows-clockwise', brain: 'brain',
  map: 'map-trifold', calendar: 'calendar-blank', bookOpen: 'book-open', bag: 'shopping-bag', cards: 'cards',
  wave: 'speaker-high', flag: 'flag-checkered', cloud: 'cloud', check: 'check-circle',
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('..', import.meta.url)
  const out = new URL('public/icons/', root)
  mkdirSync(out, { recursive: true })
  for (const [kind, name] of Object.entries(PHOSPHOR))
    copyFileSync(new URL(`node_modules/@phosphor-icons/core/assets/duotone/${name}-duotone.svg`, root), new URL(`${kind}.svg`, out))
  console.log(`icons: ${Object.keys(PHOSPHOR).length} copied to public/icons/`)
}
