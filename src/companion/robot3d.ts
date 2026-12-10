// Ava in real 3D (three.js): the same robot as scripts/robot/render.html, built live, with her face painted on
// the screen glass as light (an emissive canvas texture, so the glass still reflects over it).
// Drag to turn her around; she eases back to face you. Loaded on demand (its own chunk): the first screen never
// waits for it, and the static render (MimoBall) shows until it is ready or when WebGL is missing.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BROWS, BROW_WIDTH, EYES, GAZE, MOUTH, MOUTH_TOP, SCREEN, VISEME, eye, eyeFollows, type FaceFrame, type Prim } from './faceArt'

export type Robot = {
  canvas: HTMLCanvasElement
  /** Show this face (cheap: the screen is repainted only when it changed). */
  draw(f: FaceFrame): void
  setSize(px: number): void
  dispose(): void
}

const SW = 2.28, SH = 1.52
const GW = SW - 0.16, GH = SH - 0.16
const BASE_YAW = -0.55
/** Face canvas pixels per drawing unit. */
const PX = 10

function rr(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  return s
}

function paintPrim(c: CanvasRenderingContext2D, p: Prim) {
  const dark = 'dark' in p && !!p.dark
  c.shadowColor = dark ? 'transparent' : 'rgba(170, 205, 255, .9)'
  c.fillStyle = c.strokeStyle = dark ? '#000' : '#fff'
  if (p.t === 'ellipse') { c.beginPath(); c.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI * 2); c.fill(); return }
  if (p.t === 'rect') { c.beginPath(); c.roundRect(p.x, p.y, p.w, p.h, p.r); c.fill(); return }
  const path = new Path2D(p.d)
  if (p.stroke) { c.lineWidth = p.stroke; c.lineCap = c.lineJoin = 'round'; c.stroke(path) } else c.fill(path)
}

/** Paints one face frame on the screen canvas (black glass, light shapes with a soft glow). */
function paintFace(c: CanvasRenderingContext2D, f: FaceFrame) {
  const { spec } = f
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.shadowBlur = 0
  c.fillStyle = '#000'
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.setTransform(PX, 0, 0, PX, -SCREEN.x * PX, -SCREEN.y * PX)
  c.shadowBlur = 14
  if (spec.brows !== 'none') for (const d of BROWS[spec.brows]) paintPrim(c, { t: 'path', d, stroke: BROW_WIDTH })
  for (const side of [0, 1] as const) {
    const { cx, cy } = EYES[side]
    c.save()
    if (eyeFollows(spec.eyes)) {
      c.translate(f.gx * GAZE.x, f.gy * GAZE.y)
      c.translate(cx, cy); c.scale(1, Math.max(0.08, f.eyeY)); c.translate(-cx, -cy)
    }
    for (const p of eye(spec.eyes, side)) paintPrim(c, p)
    c.restore()
  }
  c.save()
  if (f.lips) { c.translate(48, MOUTH_TOP); c.scale(1, f.lipY); c.translate(-48, -MOUTH_TOP) }
  for (const p of f.lips ? VISEME[f.lips] : MOUTH[spec.mouth]) paintPrim(c, p)
  c.restore()
}

const frameKey = (f: FaceFrame) =>
  `${f.spec.eyes}${f.spec.mouth}${f.spec.brows}|${f.gx.toFixed(2)},${f.gy.toFixed(2)},${f.eyeY.toFixed(2)}|${f.lips}${f.lipY.toFixed(2)}`

export function createRobot(bodyColor: string, px: number): Robot {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const canvas = renderer.domElement
  canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab'

  const scene = new THREE.Scene()
  const pm = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = pm.fromScene(room, 0.04).texture
  scene.environment = env
  scene.environmentIntensity = 0.35

  const shell = new THREE.MeshPhysicalMaterial({ color: bodyColor, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color('#9fc3ff'), sheenRoughness: 0.6 })
  const bezel = new THREE.MeshPhysicalMaterial({ color: '#2a3442', roughness: 0.42, metalness: 0.1, clearcoat: 0.3 })
  // The face canvas, mapped onto the glass's front (its UVs are the shape's own x/y in scene units).
  const face = document.createElement('canvas')
  face.width = SCREEN.w * PX; face.height = SCREEN.h * PX
  const fc = face.getContext('2d')!
  const faceTex = new THREE.CanvasTexture(face)
  faceTex.colorSpace = THREE.SRGBColorSpace
  faceTex.anisotropy = 4
  faceTex.repeat.set(1 / GW, 1 / GH)
  faceTex.offset.set(0.5, 0.5)
  const glass = new THREE.MeshPhysicalMaterial({ color: '#020203', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#ffffff', emissiveMap: faceTex, emissiveIntensity: 1.5 })

  const robot = new THREE.Group()
  scene.add(robot)
  const head = new THREE.Group()
  head.position.set(0, 0.55, 0)
  robot.add(head)
  const geos: THREE.BufferGeometry[] = []
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { geos.push(g); return new THREE.Mesh(g, m) }
  head.add(mesh(new RoundedBoxGeometry(2.75, 1.95, 2.3, 12, 0.72), shell))
  const bz = mesh(new THREE.ExtrudeGeometry(rr(SW, SH, 0.56), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 6, curveSegments: 24 }), bezel)
  bz.position.z = 1.07
  head.add(bz)
  const gl = mesh(new THREE.ExtrudeGeometry(rr(GW, GH, 0.48), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 6, curveSegments: 24 }), glass)
  gl.position.z = 1.16
  head.add(gl)
  const ear = mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.16, 48), shell)
  ear.rotation.z = Math.PI / 2
  ear.position.set(1.4, -0.08, -0.15)
  head.add(ear)
  const finS = new THREE.Shape()
  finS.moveTo(0, 0); finS.lineTo(0.55, 1.05); finS.quadraticCurveTo(0.62, 1.12, 0.6, 0.98); finS.lineTo(0.42, 0.05); finS.lineTo(0, 0)
  const fin = mesh(new THREE.ExtrudeGeometry(finS, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 4 }), shell)
  fin.rotation.y = Math.PI / 2; fin.rotation.x = -0.35
  fin.position.set(1.38, 0.15, 0.05)
  head.add(fin)
  const prof = [[0, -0.8], [0.6, -0.78], [0.72, -0.66], [0.76, -0.4], [0.72, 0], [0.62, 0.4], [0.48, 0.66], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y))
  const body = mesh(new THREE.LatheGeometry(prof, 64), shell)
  body.scale.set(1, 1, 0.82)
  body.position.set(0, -1.12, 0)
  robot.add(body)
  const seamMat = new THREE.MeshStandardMaterial({ color: '#0f1d33', roughness: 0.9 })
  const seam = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.03, 0.62, 0.42), new THREE.Vector3(-0.08, 0, 0.6), new THREE.Vector3(0, -0.74, 0.5)]), 40, 0.012, 8), seamMat)
  seam.position.copy(body.position)
  robot.add(seam)
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CapsuleGeometry(0.24, 0.62, 12, 32), shell)
    arm.position.set(s * 0.86, -1.08, 0.04); arm.rotation.z = s * 0.3
    robot.add(arm)
    const leg = mesh(new THREE.CapsuleGeometry(0.3, 0.34, 12, 32), shell)
    leg.position.set(s * 0.33, -1.98, 0)
    robot.add(leg)
  }
  robot.rotation.set(0.04, BASE_YAW, -0.05)

  const key = new THREE.DirectionalLight('#ffffff', 3.4); key.position.set(-4, 5, 4)
  const rim = new THREE.DirectionalLight('#d8e6ff', 4.5); rim.position.set(5, 3, -3)
  const top = new THREE.DirectionalLight('#ffffff', 0.8); top.position.set(0, 6, 1)
  scene.add(key, rim, top, new THREE.HemisphereLight('#ffffff', '#0b1020', 0.25))

  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100)
  cam.position.set(0, -0.2, 10.2)
  cam.lookAt(0, -0.45, 0)

  // Turning her: drag spins her (full turns allowed); let go and she comes back to face you.
  let yaw = 0, pitch = 0, drag: { x: number; y: number; id: number } | null = null, releasedAt = 0
  let face0: FaceFrame | null = null, painted = '', raf = 0, last = performance.now()
  const onDown = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing' }
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    yaw += (e.clientX - drag.x) * 0.012
    pitch = Math.max(-0.35, Math.min(0.35, pitch + (e.clientY - drag.y) * 0.006))
    drag.x = e.clientX; drag.y = e.clientY
    request()
  }
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    drag = null; releasedAt = performance.now(); canvas.style.cursor = 'grab'
    request()
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)

  function render(now: number) {
    raf = 0
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    let moving = false
    // Back to the front after a moment: the nearest full turn, so she never unwinds several spins.
    if (!drag && now - releasedAt > 900 && (Math.abs(yaw) > 0.001 || Math.abs(pitch) > 0.001)) {
      const home = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2
      const k = 1 - Math.exp(-dt * 5)
      yaw += (home - yaw) * k; pitch += (0 - pitch) * k
      if (Math.abs(home - yaw) < 0.001) yaw = 0
      moving = true
    } else if (!drag && (yaw || pitch)) moving = true
    const f = face0
    if (f) {
      const key = frameKey(f)
      if (key !== painted) { paintFace(fc, f); faceTex.needsUpdate = true; painted = key }
      // Her head follows her eyes a little.
      head.rotation.y = f.gx * 0.12
      head.rotation.x = f.gy * 0.06
    }
    robot.rotation.y = BASE_YAW + yaw
    robot.rotation.x = 0.04 + pitch
    renderer.render(scene, cam)
    if (moving) request()
  }
  function request() { if (!raf) raf = requestAnimationFrame(render) }

  const api: Robot = {
    canvas,
    draw(f) { face0 = f; request() },
    setSize(n) { renderer.setSize(n, n, false) },
    dispose() {
      cancelAnimationFrame(raf)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      geos.forEach(g => g.dispose())
      ;[shell, bezel, glass, seamMat].forEach(m => m.dispose())
      faceTex.dispose(); env.dispose(); pm.dispose(); room.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
  api.setSize(px)
  return api
}
