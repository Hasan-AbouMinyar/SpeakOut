// Stand-in for robot3d.ts while the three package isn't installed (vite.config.ts swaps it in).
// Companion catches the throw and keeps the static picture of Ava, so the page still works.
import type { Robot } from './robot3d'

export function createRobot(): Robot {
  throw new Error('three.js is not installed: run npm install, then restart npm run dev')
}
