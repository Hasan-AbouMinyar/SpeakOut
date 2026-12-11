// Ava, the companion: the one animated Mimo on a screen (08 §2.9). She is the MimoBall drawing plus motion:
// she blinks, her eyes follow your pointer when calm, she nods while you talk, hops when happy, and her mouth
// opens with her voice. One rAF loop writes styles directly (no React render per frame).
// `still` (or any ancestor with data-mic="open") stops all of it: no rAF, no CSS loops, a fixed pose.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { FACE_OF, MOOD_AR, bodyLoop, type Mood } from '../domain/companion/mood'
import MimoBall, { GAZE, type MimoRig } from './MimoBall'
import type { MouthFrame, Viseme } from '../lib/visemes'
import { restFrame } from './faceArt'
import type { Robot } from './robot3d'

type Props = {
  mood: Mood
  /** 0–1 voice level, read every frame (her mouth). Leave out when she is quiet. */
  level?: () => number
  /** Her lip shape from the voice she is playing, read every frame (src/lib/visemes.ts). Wins over level. */
  mouth?: () => MouthFrame
  /** px; she is drawn in a square. */
  size: number
  /** 'bust' leaves a little more air around her (home), 'face' fills the square (calls). */
  framing?: 'face' | 'bust'
  /** Sitting on the blue stage: a darker glow. */
  onBlue?: boolean
  /** Hold a fixed pose: no blinking, gaze, mouth or body motion. Also on automatically under [data-mic=open]. */
  still?: boolean
  className?: string
}

/** Ava's body colour in 3D (the same blue as public/robot/blue.webp). */
const BODY_BLUE = '#1b3254'

let webgl: boolean | undefined
/** Once per page: a throwaway context, released at once (browsers allow only a few live ones). */
function hasWebGL() {
  if (webgl === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      webgl = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { webgl = false }
  }
  return webgl
}

const MOVE_CLASS = { hop: 'mimo-hop', wobble: 'mimo-wobble', tilt: 'mimo-tilt' } as const
/** How far each lip shape follows the voice's loudness (a wide ee barely drops the jaw, an ah drops it most). */
const JAW: Record<Viseme, [number, number]> = { rest: [1, 0], aa: [0.45, 0.8], ee: [0.75, 0.4], oo: [0.6, 0.6], ss: [0.85, 0.25] }
/** After the last sound, how long the lips stay in speech (closed between words) before the mood's own mouth returns. */
const WORD_GAP = 0.35

/** True while this element sits inside an open-mic task (data-mic="open" on an ancestor). */
function useMicOpen(ref: RefObject<HTMLElement | null>) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setOpen(!!el.closest('[data-mic="open"]'))
    check()
    const mo = new MutationObserver(check)
    mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-mic'] })
    return () => mo.disconnect()
  }, [ref])
  return open
}

/** One console note per page load, not one per Ava on screen. */
let warned = false

export default function Companion({ mood, level, mouth: mouthOf, size, framing = 'face', onBlue, still: stillProp = false, className = '' }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const bob = useRef<HTMLDivElement>(null)
  const eyes = useRef<(SVGGElement | null)[]>([])
  const pupils = useRef<(SVGGElement | null)[]>([])
  const mouth = useRef<SVGGElement | null>(null)
  const lips = useRef<Partial<Record<Viseme, SVGGElement | null>>>({})
  const still = useMicOpen(box) || stillProp
  const moodRef = useRef(mood)
  const levelRef = useRef(level)
  moodRef.current = mood
  levelRef.current = level
  const mouthRef = useRef(mouthOf)
  mouthRef.current = mouthOf
  // The live 3D Ava (three.js, its own chunk). Until it is ready, or without WebGL, the static render shows.
  const host = useRef<HTMLDivElement>(null)
  const robot = useRef<Robot | null>(null)
  const [live3d, setLive3d] = useState(false)
  useEffect(() => {
    let gone = false, made: Robot | null = null
    // Say why she stays a still picture, so a missing install or a blocked WebGL is easy to spot.
    const why = (reason: unknown) => { if (!warned) { warned = true; console.warn('[Ava] 3D off, still picture instead:', reason) } }
    if (!hasWebGL()) return why('WebGL is not available in this browser')
    import('./robot3d').then(m => {
      if (gone || !host.current) return
      try { made = m.createRobot(BODY_BLUE, host.current.clientWidth || 200) } catch (e) { return why(e) }
      host.current.appendChild(made.canvas)
      robot.current = made
      made.draw(restFrame(FACE_OF[moodRef.current]))
      setLive3d(true)
    }).catch(why)
    return () => { gone = true; robot.current = null; made?.canvas.remove(); made?.dispose() }
  }, [])
  useEffect(() => { robot.current?.setSize(host.current?.clientWidth || size) }, [size, live3d])
  // Still: one fixed pose per mood (the frame loop is off).
  useEffect(() => { if (still && live3d) robot.current?.draw(restFrame(FACE_OF[mood])) }, [still, mood, live3d])

  const rig = useMemo<MimoRig>(() => ({
    eye: (s, el) => { eyes.current[s] = el },
    pupil: (s, el) => { pupils.current[s] = el },
    mouth: el => { mouth.current = el },
    viseme: (v, el) => { lips.current[v] = el },
  }), [])

  // A little move when the feeling arrives (only on a new feeling: the mic closing must not replay the last hop).
  const movedFor = useRef<Mood | null>(null)
  useEffect(() => {
    const el = bob.current, move = FACE_OF[mood].move
    const cls = move === 'hop' || move === 'wobble' || move === 'tilt' ? MOVE_CLASS[move] : undefined
    const fresh = movedFor.current !== mood
    movedFor.current = mood
    if (!el || !cls || still || !fresh) return
    el.classList.remove(...Object.values(MOVE_CLASS))
    void el.offsetWidth
    el.classList.add(cls)
    const t = setTimeout(() => el.classList.remove(cls), move === 'tilt' ? 1300 : 700)
    return () => { clearTimeout(t); el.classList.remove(cls) }
  }, [mood, still])

  useEffect(() => {
    const parts = () => [...eyes.current, ...pupils.current, mouth.current]
    // Still: drop every live transform; the drawing's own rest pose (gaze from the mood) shows.
    let lipsNow: Viseme | null = null, lipY = 1
    const showLips = (v: Viseme | null, scale = 1) => {
      lipsNow = v; lipY = scale
      if (mouth.current) mouth.current.style.display = v ? 'none' : ''
      for (const [k, el] of Object.entries(lips.current)) {
        if (!el) continue
        el.style.display = k === v ? '' : 'none'
        if (k === v) el.style.transform = `scaleY(${scale.toFixed(3)})`
      }
    }
    if (still) { parts().forEach(p => { if (p) p.style.transform = '' }); showLips(null); return }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, visible = true, alive = true, last = performance.now(), t = 0
    let pointer = { x: 0, y: 0, at: -99 }
    const onPointer = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect()
      if (!r) return
      const nx = (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2), ny = (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)
      pointer = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)), at: t }
    }
    addEventListener('pointermove', onPointer, { passive: true })
    let gx = 0, gy = 0, glanceAt = 2, glance = { x: 0, y: 0 }, blinkAt = 1.5, blinkT = -1, open = 0, soundAt = -99

    const tick = (now: number) => {
      raf = 0
      if (!alive || !visible || document.hidden) return
      raf = requestAnimationFrame(tick)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      t += dt
      const dev = import.meta.env.DEV ? (window as unknown as { __ava?: Mood }).__ava : undefined
      const m = dev || moodRef.current
      const [rx, ry] = FACE_OF[m].gaze

      // Where she looks: your pointer when calm, else where the feeling puts her eyes, else a glance now and then.
      glanceAt -= dt
      if (glanceAt <= 0) { glanceAt = 1.8 + Math.random() * 3; glance = { x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 0.8 } }
      const follow = (m === 'idle' || m === 'listening') && t - pointer.at < 5
      const rest = rx !== 0 || ry !== 0 || reduce
      const tx = follow ? pointer.x : rest ? rx : glance.x
      const ty = follow ? pointer.y : rest ? ry : glance.y
      const k = 1 - Math.exp(-dt * 10)
      gx += (tx - gx) * k; gy += (ty - gy) * k
      // Screen space, also in RTL (the drawing is direction-free SVG).
      pupils.current.forEach(p => { if (p) p.style.transform = `translate(${(gx * GAZE.x).toFixed(2)}px, ${(gy * GAZE.y).toFixed(2)}px)` })

      // Blink every few seconds (now and then twice).
      blinkAt -= dt
      if (blinkAt <= 0) { blinkT = 0; blinkAt = Math.random() < 0.15 ? 0.3 : 2.4 + Math.random() * 3.5 }
      if (blinkT >= 0) { blinkT += dt; if (blinkT > 0.14) blinkT = -1 }
      const shut = blinkT >= 0 ? 'scaleY(.08)' : ''
      eyes.current.forEach(e => { if (e && e.style.transform !== shut) e.style.transform = shut })

      // Speaking: the lips follow the sound she is playing (the shape from its spectrum, the jaw from its loudness);
      // closed between words; the mood's own mouth comes back once she has finished.
      const read = mouthRef.current
      if (read) {
        const f = read()
        if (f.shape !== 'rest') soundAt = t
        if (f.shape !== 'rest' || t - soundAt < WORD_GAP) {
          const [base, gain] = JAW[f.shape]
          showLips(f.shape, base + gain * f.open)
        } else showLips(null)
      } else if (mouth.current) {
        // No lip reader: only the level (open and close with the voice, no shapes).
        const lv = levelRef.current
        if (m === 'speaking' && lv) {
          const target = Math.min(1, lv() * 2.4)
          open += (target - open) * (1 - Math.exp(-dt * 22))
          mouth.current.style.transform = `scaleY(${(1 + open * 1.4).toFixed(3)})`
        } else if (mouth.current.style.transform) { mouth.current.style.transform = ''; open = 0 }
      }
      robot.current?.draw({ spec: FACE_OF[m], gx, gy, eyeY: blinkT >= 0 ? 0.08 : 1, lips: lipsNow, lipY })
    }
    const kick = () => { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick) } }
    kick()
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick() })
    if (box.current) io.observe(box.current)
    document.addEventListener('visibilitychange', kick)
    return () => { alive = false; cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', kick); removeEventListener('pointermove', onPointer) }
  }, [still])

  const body = framing === 'bust' ? size * 0.86 : size
  const loop = bodyLoop(mood, still)
  const glow = onBlue ? 'rgb(20 30 120 / .35)' : 'rgb(var(--mimo-glow) / .32)'
  return (
    <figure className={`companion ${className}`} role="img" aria-label={`إيفا، رفيقتك في التمرين: ${MOOD_AR[mood]}`}>
      <div ref={box} className="relative grid place-items-center" style={{ width: size, height: size }} dir="ltr">
        <div className="mimo" style={{ fontSize: body / 10 }}>
          <span className="mimo-shadow" />
          <div ref={bob} className="absolute inset-0">
            <div className={`absolute inset-0 ${loop}`}>
              <MimoBall face={mood} size={body} label={null} ground={false} rig={rig}
                style={{ position: 'absolute', inset: 0, filter: `drop-shadow(0 .6em 1em ${glow})`, opacity: live3d ? 0 : 1 }} />
              {/* the live 3D Ava over the same spot; drag to turn her */}
              <div ref={host} className="absolute inset-0 transition-opacity duration-300"
                style={{ opacity: live3d ? 1 : 0, filter: `drop-shadow(0 .6em 1em ${glow})` }} />
            </div>
          </div>
        </div>
      </div>
    </figure>
  )
}
