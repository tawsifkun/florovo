import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EGG_PATTERNS, type EggStyle, type Look, type Spot } from '../../shared/garden'
import { play } from '../sound'
import { disposeEggs, EGG_H, makeEgg, makeHalves } from './egg'
import { reseat } from './settle'
import type { GardenSceneApi, Insets, Peek, SceneEgg } from './types'
import { heightAt, rng, SOIL_R, wind } from './util'
import { buildWorld } from './world'
import type { Quality, World } from './world.types'
import { insideSolid, TREE } from './world/layout'

type Light = { sun: string; power: number; from: [number, number, number]; above: string; below: string; fill: number; env: number; /** Strength of the soft shade under the bowl. */ shadow: number; sky: [string, string]; ink: string }
/** Sky colours match style.css; they are repeated here only for the saved picture. */
const LIGHT: Record<Look['sky'], Light> = {
  morning: { sun: '#fff0d6', power: 2.7, from: [-5, 8, 5], above: '#dcecf2', below: '#d9c9a0', fill: 1.35, env: 0.35, shadow: 0.4, sky: ['#cfe3ea', '#f7ecd6'], ink: '#2b2118' },
  noon: { sun: '#ffffff', power: 3, from: [-2.5, 10, 4], above: '#d3ecf8', below: '#c8d6a4', fill: 1.4, env: 0.4, shadow: 0.42, sky: ['#a9d3e6', '#e6f1ea'], ink: '#2b2118' },
  dusk: { sun: '#ffc48a', power: 2.9, from: [-8, 4.6, 3.5], above: '#f3cfc8', below: '#b98f86', fill: 1.2, env: 0.32, shadow: 0.42, sky: ['#e8b4a4', '#f7e2c4'], ink: '#2b2118' },
  moonlit: { sun: '#c3d3ff', power: 2, from: [5, 9, 3], above: '#8ea2dc', below: '#38456f', fill: 1.15, env: 0.22, shadow: 0.62, sky: ['#1c2948', '#4a5a86'], ink: '#f6f0e2' },
  lavender: { sun: '#ffe3e6', power: 2.6, from: [-6, 7, 4.5], above: '#ded3f3', below: '#cdb6b4', fill: 1.35, env: 0.35, shadow: 0.4, sky: ['#cdbfe6', '#f6e3ea'], ink: '#2b2118' },
  rain: { sun: '#e6eef2', power: 1.7, from: [-3, 10, 4], above: '#d5e0e6', below: '#a9b3a0', fill: 1.75, env: 0.45, shadow: 0.4, sky: ['#b9c7cf', '#dfe5e2'], ink: '#2b2118' },
}

const FOV = 28
const FLOOR = -1.2
const TARGET = new THREE.Vector3(0, 0.95, 0)
/** World-space size that must stay inside the free part of the screen. */
const FRAME_W = 7.1
const FRAME_H = 6.3

const outCubic = (t: number) => 1 - (1 - t) ** 3
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const outBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

export function createScene(canvas: HTMLCanvasElement): GardenSceneApi {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const nav = navigator as Navigator & { deviceMemory?: number }
  const phone = matchMedia('(pointer: coarse)').matches
  const quality: Quality = phone && ((nav.deviceMemory ?? 8) <= 4 || nav.hardwareConcurrency <= 4) ? 'low' : 'high'
  let ratio = Math.min(devicePixelRatio, 1.75)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envTarget = pmrem.fromScene(room, 0.05)
  scene.environment = envTarget.texture
  pmrem.dispose()
  room.dispose()

  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024)
  Object.assign(sun.shadow.camera, { left: -5.2, right: 5.2, top: 5.2, bottom: -5.2, near: 1, far: 26 })
  sun.shadow.radius = 5
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  const hemi = new THREE.HemisphereLight()
  scene.add(sun, sun.target, hemi)

  const contactMat = new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, toneMapped: false })
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4).rotateX(-Math.PI / 2), contactMat)
  contact.position.y = FLOOR + 0.004
  scene.add(contact)

  const fireflies = makeFireflies()
  const rain = makeRain()
  scene.add(fireflies, rain)

  const eggLayer = new THREE.Group()
  const front = new THREE.Group() // things held in front of the camera
  const passing = new THREE.Group() // eggs that only drop by
  scene.add(eggLayer, front, passing)

  let world: World | undefined
  /** False until the graphics chip has everything ready, so the first garden never stutters into view. */
  let ready = Promise.resolve()
  let drawable = false
  let look: Look | undefined
  /** `up` is how far it has popped out, `sway` and `hop` are movements on top of how it lies. */
  type Lying = { mesh: THREE.Mesh; data: SceneEgg; at: THREE.Vector3; turn: THREE.Euler; up: number; sway: number; hop: number; move: number }
  const eggs = new Map<string, Lying>()

  // Animation: every running tween is stepped by the frame loop.
  type Tween = { start: number; ms: number; step: (t: number) => void; done: () => void; shade: boolean }
  const tweens = new Set<Tween>()
  /** `shade` is for eggs moving on the lawn, whose shadow must follow. Redrawing shadows costs as much as the garden itself. */
  const tween = (ms: number, step: (t: number) => void, delay = 0, shade = false) =>
    new Promise<void>((done) => tweens.add({ start: performance.now() + delay, ms: calm ? Math.min(ms, 160) : ms, step, done, shade }))

  // Camera: an orbit around the garden, with its centre pushed into the free part of the screen.
  const orbit = { theta: 0.32, phi: 1.2, zoom: 1 }
  const aim = { ...orbit }
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  const view = { ...insets }
  let width = 1, height = 1, placed = false
  let touched = false

  const free = (v: Insets, w: number, h: number) => ({
    w: Math.max(120, w - v.left - v.right),
    h: Math.max(120, h - v.top - v.bottom),
    cx: v.left + (w - v.left - v.right) / 2,
    cy: v.top + (h - v.top - v.bottom) / 2,
  })
  const tan = Math.tan((FOV * Math.PI) / 360)
  let distance = 13

  function aimCamera(v: Insets, w: number, h: number, o: typeof orbit) {
    const f = free(v, w, h)
    const seen = Math.max((FRAME_H * h) / f.h, (FRAME_W * h) / f.w)
    distance = (seen / (2 * tan)) * o.zoom
    camera.aspect = w / h
    camera.setViewOffset(w, h, w / 2 - f.cx, h / 2 - f.cy, w, h)
    const s = Math.sin(o.phi)
    camera.position.set(Math.sin(o.theta) * s, Math.cos(o.phi), Math.cos(o.theta) * s).multiplyScalar(distance).add(TARGET)
    camera.lookAt(TARGET)
    camera.updateMatrixWorld()
  }

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()

  /** Where a held egg floats, and how big it must be to fill `share` of the free screen. */
  function hold(share: number) {
    const f = free(view, width, height)
    ndc.set((f.cx / width) * 2 - 1, 1 - (f.cy / height) * 2)
    ray.setFromCamera(ndc, camera)
    const d = Math.max(1.2, Math.min(5, (distance - 3.8) * 0.8))
    const pos = ray.ray.at(d, new THREE.Vector3())
    const scale = ((Math.min(f.w, f.h) * share) / height) * (2 * d * tan) / EGG_H
    return { pos, scale }
  }

  function resize() {
    width = canvas.clientWidth || innerWidth
    height = canvas.clientHeight || innerHeight
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
  }
  const watch = new ResizeObserver(resize)
  watch.observe(canvas)
  resize()

  function applyLight(sky: Look['sky']) {
    const l = LIGHT[sky]
    sun.color.set(l.sun)
    sun.intensity = l.power
    sun.position.set(...l.from)
    hemi.color.set(l.above)
    hemi.groundColor.set(l.below)
    hemi.intensity = l.fill
    scene.environmentIntensity = l.env
    contactMat.color.set(sky === 'moonlit' ? '#070c1c' : '#4a3a2c')
    contactMat.opacity = l.shadow
    fireflies.visible = sky === 'moonlit'
    rain.visible = sky === 'rain'
    renderer.shadowMap.needsUpdate = true
  }

  function rest(mesh: THREE.Mesh, spot: Spot) {
    // The lean comes from the position, so an egg lies the same way for everyone.
    const r = rng(Math.round((spot.x + 5) * 977 + (spot.z + 5) * 7919))
    mesh.position.set(spot.x, spot.y, spot.z)
    mesh.rotation.set((r() - 0.5) * 0.9, r() * Math.PI * 2, (r() - 0.5) * 0.9)
    mesh.scale.setScalar(1)
  }

  /** Lays every egg down where it belongs in the garden as it is now. */
  function seat() {
    const taken: Spot[] = []
    for (const egg of eggs.values()) {
      const spot = world && look ? reseat(egg.data.spot, world, look.extra, taken) : egg.data.spot
      taken.push(spot)
      rest(egg.mesh, spot)
      egg.at.copy(egg.mesh.position)
      egg.turn.copy(egg.mesh.rotation)
      pose(egg)
    }
  }
  function pose({ mesh, at, turn, up, sway, hop }: Lying) {
    mesh.position.copy(at)
    mesh.position.y += up * 0.26 + hop
    // Out of the grass it straightens up, as if to show itself.
    const lean = 1 - 0.8 * Math.min(1, up)
    mesh.rotation.set(turn.x * lean, turn.y + up * 0.7, turn.z * lean + sway)
    mesh.scale.setScalar(1 + up * 0.3)
  }

  // Falling: eggs drop in, bounce once and settle.
  const waiting: (() => void)[] = []
  /** Runs once the garden has been on screen for a moment. */
  const whenSeen = (fn: () => void) => {
    const soon = () => void setTimeout(fn, 320)
    if (drawable) soon()
    else waiting.push(soon)
  }
  /** `move` gets the height above where it lies, how squashed it is, and its size as it appears. */
  function fall(delay: number, note: number, shade: boolean, move: (height: number, squash: number, size: number) => void) {
    const from = 5.4
    const hit = 0.6
    let landed = false
    return tween(860, (t) => {
      if (t < hit) return move(from * (1 - (t / hit) ** 2), -0.08 * (t / hit), Math.min(1, t * 7))
      if (!landed) {
        landed = true
        play('plop', { step: note, gain: 0.75 + (note % 3) * 0.12 })
      }
      const u = (t - hit) / (1 - hit)
      const second = u < 0.68 ? 4 * (u / 0.68) * (1 - u / 0.68) * 0.3 : 0
      move(second, 0.24 * Math.cos(u * Math.PI * 3) * (1 - u) ** 2, 1)
    }, delay, shade)
  }
  const squashed = (mesh: THREE.Mesh, size: number, squash: number) =>
    mesh.scale.set(size * (1 + squash * 0.5), size * (1 - squash), size * (1 + squash * 0.5))

  // Held egg while painting
  let held: THREE.Mesh | undefined
  let heldSince = 0
  function drop(mesh?: THREE.Object3D) {
    mesh?.removeFromParent()
  }

  // Placing
  let placing: { style: EggStyle; onSpot: (s: Spot) => void; mesh?: THREE.Mesh } | undefined

  function spotAt(x: number, y: number): Spot | null {
    if (!world) return null
    ndc.set((x / width) * 2 - 1, 1 - (y / height) * 2)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects([...world.hideable, ...world.blockers], true)[0]
    if (!hit) return null
    const canHide = world.hideable.some((o) => {
      for (let p: THREE.Object3D | null = hit.object; p; p = p.parent) if (p === o) return true
      return false
    })
    if (!canHide) return null
    const p = hit.point
    const ground = heightAt(p.x, p.z)
    if (Math.abs(p.y - ground) < 0.12) {
      if (Math.hypot(p.x, p.z) > SOIL_R - 0.22) return null
      return { x: p.x, y: ground + 0.1, z: p.z }
    }
    const n = hit.normal ?? hit.face!.normal.clone()
    p.addScaledVector(n, 0.05)
    if (p.y > 4.4 || Math.hypot(p.x, p.z) > 3.08) return null
    return { x: p.x, y: Math.max(p.y, ground + 0.1), z: p.z }
  }

  /** A tap on a stone, the visitor or just off the edge still means "around here", so try close by. */
  function nearestSpot(x: number, y: number) {
    for (const d of [0, 14, 26, 40, 56]) {
      for (let i = 0; i < (d ? 8 : 1); i++) {
        const a = (i / 8) * Math.PI * 2
        const spot = spotAt(x + Math.cos(a) * d, y + Math.sin(a) * d)
        if (spot) return spot
      }
    }
    return null
  }

  // Hunting
  let onFind: ((id: string) => void) | null = null
  let peek: Peek | undefined
  let opening = false
  const reach = phone ? 34 : 24

  function eggAt(x: number, y: number, least = reach) {
    let best: { id: string; d: number } | null = null
    const p = new THREE.Vector3()
    const from = (at: THREE.Vector3) => {
      p.copy(at).project(camera)
      return Math.hypot(((p.x + 1) / 2) * width - x, ((1 - p.y) / 2) * height - y)
    }
    for (const [id, { mesh, at }] of eggs) {
      // An egg that has popped up still counts where it was lying, or it would slip away from the pointer.
      const d = Math.min(from(at), from(mesh.position))
      // Eggs look bigger when zoomed in, so the reach grows with them.
      const size = ((EGG_H / (2 * tan * camera.position.distanceTo(mesh.position))) * height) / 2
      if (d < Math.max(least, size * 1.15) && (!best || d < best.d) && !hidden(at)) best = { id, d }
    }
    return best?.id
  }
  /** True when something solid stands between the camera and all of the egg. */
  function hidden(pos: THREE.Vector3) {
    if (!world) return false
    const dir = new THREE.Vector3()
    for (const lift of [0.14, 0, -0.05]) {
      dir.copy(pos).setY(pos.y + lift).sub(camera.position)
      const far = dir.length()
      ray.set(camera.position, dir.normalize())
      const hit = ray.intersectObjects(world.blockers, true)[0]
      if (!hit || hit.distance > far - 0.16) return false
    }
    return true
  }

  // Peeking: the egg under the mouse, or under a finger that rests on it, pops up with the sender's tag.
  let peeked: string | null = null
  let pointer: { x: number; y: number } | undefined
  let checked = 0
  let resting = 0

  function show(id: string | null) {
    if (id === peeked) return
    const lift = (egg: Lying | undefined, to: number) => {
      if (!egg) return
      const from = egg.up
      const mine = ++egg.move
      void tween(to ? 460 : 300, (t) => {
        if (egg.move !== mine) return
        egg.up = from + (to - from) * (to ? outBack(t) : outCubic(t))
        egg.sway = to ? Math.sin(t * Math.PI * 4) * 0.16 * (1 - t) : 0
        pose(egg)
      }, 0, true)
    }
    lift(peeked === null ? undefined : eggs.get(peeked), 0)
    peeked = id
    lift(id === null ? undefined : eggs.get(id), 1)
    if (id !== null) play('pop')
    canvas.style.cursor = id === null ? '' : 'pointer'
    peek?.onPeek(id)
  }
  function lookForEgg(now: number) {
    if (!peek || !pointer || fingers.size || now - checked < 50) return
    checked = now
    show(onFind && !opening ? (eggAt(pointer.x, pointer.y, 18) ?? null) : null)
  }
  function placeTag() {
    const egg = peeked === null ? undefined : eggs.get(peeked)
    if (!egg || !peek) return
    const top = egg.mesh.position.clone()
    top.y += EGG_H * 0.62 * egg.mesh.scale.y
    top.project(camera)
    const half = peek.tag.offsetWidth / 2 + 12
    const x = Math.min(width - half, Math.max(half, ((top.x + 1) / 2) * width))
    const y = Math.max(peek.tag.offsetHeight + 8, ((1 - top.y) / 2) * height)
    peek.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
  }

  function tap(x: number, y: number) {
    if (placing) {
      const spot = nearestSpot(x, y)
      if (!spot) return
      play('plop', { step: 2 })
      placing.mesh ??= makeEgg(placing.style)
      const mesh = placing.mesh
      eggLayer.add(mesh)
      rest(mesh, spot)
      void tween(420, (t) => {
        mesh.position.y = spot.y + 0.7 * (1 - outBack(t))
        mesh.scale.setScalar(0.6 + 0.4 * outCubic(t))
      }, 0, true)
      placing.onSpot(spot)
    } else if (onFind) {
      const id = eggAt(x, y)
      if (id) onFind(id)
    }
  }

  // Pointers: one finger turns, two fingers or the wheel zoom, a short press is a tap.
  const fingers = new Map<number, { x: number; y: number }>()
  let press: { x: number; y: number; at: number; moved: boolean } | undefined
  let pinch = 0
  const spread = () => {
    const [a, b] = [...fingers.values()]
    return Math.hypot(a!.x - b!.x, a!.y - b!.y)
  }
  const zoomTo = (z: number) => (aim.zoom = Math.min(1.15, Math.max(0.42, z)))
  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const down = (e: PointerEvent) => {
    if (e.button) return
    const p = local(e)
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, p)
    touched = true
    clearTimeout(resting)
    if (fingers.size === 1) {
      press = { ...p, at: performance.now(), moved: false }
      if (e.pointerType !== 'mouse' && peek && onFind && !opening) {
        resting = window.setTimeout(() => {
          const id = press && !press.moved ? eggAt(p.x, p.y) : undefined
          if (!id) return
          press!.moved = true // Letting go now shouldn't open it.
          show(id)
        }, 360)
      }
    } else {
      if (press) press.moved = true
      if (fingers.size === 2) pinch = spread()
    }
  }
  const move = (e: PointerEvent) => {
    const p = local(e)
    if (e.pointerType === 'mouse') pointer = p
    const last = fingers.get(e.pointerId)
    if (!last) return
    fingers.set(e.pointerId, p)
    if (fingers.size === 2) {
      const now = spread()
      if (pinch > 0 && now > 0) zoomTo(aim.zoom * (pinch / now))
      pinch = now
    } else if (press && fingers.size === 1) {
      if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) < 7) return
      press.moved = true
      aim.theta -= (p.x - last.x) * 0.0075
      aim.phi = Math.min(1.42, Math.max(0.42, aim.phi - (p.y - last.y) * 0.005))
    }
  }
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return
    if (press && !press.moved && e.type === 'pointerup' && performance.now() - press.at < 600) tap(press.x, press.y)
    if (!fingers.size) press = undefined
    clearTimeout(resting)
    // The tag stays a moment after the finger lifts, so it can be read.
    if (e.pointerType !== 'mouse' && peeked !== null) resting = window.setTimeout(() => show(null), 1300)
  }
  const leave = () => {
    pointer = undefined
    if (!fingers.size) show(null)
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    touched = true
    zoomTo(aim.zoom * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)))
  }
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('mouseleave', leave)
  canvas.addEventListener('wheel', wheel, { passive: false })

  // Frame loop
  let frame = 0, before = 0, clock = 0, slow = 0, counted = 0
  let awake = 0
  /** Grass in a breeze looks the same at 30 frames a second, and a phone stays cool. Anything the visitor moves gets all of them. */
  const moving = (now: number) =>
    fingers.size > 0 || tweens.size > 0 || held !== undefined || now < awake ||
    Math.abs(aim.phi - orbit.phi) + Math.abs(aim.zoom - orbit.zoom) > 0.001 || (touched && Math.abs(aim.theta - orbit.theta) > 0.001)
  function step(now: number) {
    frame = requestAnimationFrame(step)
    const busy = moving(now)
    // Allow a little early arrival, or a 60 Hz screen would miss every other turn. Nothing needs more than 60.
    if (before && now - before < (phone && !busy ? 1000 / 30 : 1000 / 60) - 4) return
    const gap = before ? now - before : 16
    before = now
    const dt = Math.min(gap, 60) / 1000
    clock += dt
    wind.uTime.value = calm ? 0 : clock

    // If the device struggles, draw fewer pixels rather than dropping frames.
    if (gap < 200 && drawable) {
      counted++
      if (gap > (phone && !busy ? 44 : 26)) slow++
      if (counted === 80) {
        if (slow > 40 && ratio > 1) {
          ratio = Math.max(1, ratio * 0.78)
          resize()
        }
        slow = counted = 0
      }
    }

    if (!touched && !calm) aim.theta = 0.32 + Math.sin(clock * 0.16) * 0.28
    const ease = 1 - Math.exp(-dt * 9)
    orbit.theta += (aim.theta - orbit.theta) * ease
    orbit.phi += (aim.phi - orbit.phi) * ease
    orbit.zoom += (aim.zoom - orbit.zoom) * ease
    const glide = placed && !calm ? 1 - Math.exp(-dt * 7) : 1
    for (const k of ['top', 'right', 'bottom', 'left'] as const) view[k] += (insets[k] - view[k]) * glide
    aimCamera(view, width, height, orbit)

    lookForEgg(now)
    for (const t of tweens) {
      const k = Math.min(1, Math.max(0, (now - t.start) / t.ms))
      if (now >= t.start) t.step(k)
      if (k === 1) {
        tweens.delete(t)
        t.done()
      }
      if (t.shade && now >= t.start) renderer.shadowMap.needsUpdate = true
    }
    if (held) {
      const h = hold(0.38)
      const grow = calm ? 1 : outBack(Math.min(1, (now - heldSince) / 480))
      held.position.copy(h.pos)
      held.position.y += calm ? 0 : Math.sin(clock * 1.6) * 0.012 * h.scale
      held.scale.setScalar(h.scale * Math.max(0.01, grow))
      held.rotation.set(0.12, calm ? 0.6 : clock * 0.7, 0.1)
    }
    placeTag()
    if (!calm) world?.tick(clock)
    if (rain.visible && !calm) (rain.material as THREE.ShaderMaterial).uniforms.uTime!.value = clock
    if (fireflies.visible) (fireflies.material as THREE.ShaderMaterial).uniforms.uTime!.value = clock
    // Nothing to see, and no shadow map to read, until the first garden is built.
    if (drawable) renderer.render(scene, camera)
  }
  const visible = () => {
    cancelAnimationFrame(frame)
    before = 0
    if (!document.hidden) frame = requestAnimationFrame(step)
  }
  document.addEventListener('visibilitychange', visible)
  visible()
  if (import.meta.env.DEV) Object.assign(window, { eggDebug: { camera, eggs, orbit, aim, renderer } })

  return {
    setLook(next, nextName) {
      if (look?.sky !== next.sky) applyLight(next.sky)
      look = { ...next }
      if (world) world.update(next, nextName)
      else {
        world = buildWorld(next, quality, nextName)
        scene.add(world.group)
        const compiled = renderer.compileAsync(scene, camera).then(() => {}, () => {})
        ready = Promise.race([compiled, new Promise<void>((done) => setTimeout(done, 3000))]).then(() => {
          drawable = true
          for (const fn of waiting.splice(0)) fn()
        })
      }
      seat()
      awake = performance.now() + 400
      renderer.shadowMap.needsUpdate = true
      return ready
    },
    setInsets(next) {
      Object.assign(insets, next)
      awake = performance.now() + 900
      if (!placed) Object.assign(view, next)
      placed = true
    },
    setEggs(list, falling = false) {
      eggLayer.clear()
      if (placing?.mesh) eggLayer.add(placing.mesh)
      show(null)
      eggs.clear()
      for (const data of list) {
        const mesh = makeEgg(data.style)
        eggLayer.add(mesh)
        eggs.set(data.id, { mesh, data, at: new THREE.Vector3(), turn: new THREE.Euler(), up: 0, sway: 0, hop: 0, move: 0 })
      }
      seat()
      renderer.shadowMap.needsUpdate = true
      if (!falling || calm) return
      const all = [...eggs.values()]
      for (const egg of all) egg.mesh.visible = false
      whenSeen(() =>
        all.forEach((egg, i) => {
          const mine = ++egg.move
          void fall(i * 150 + Math.random() * 60, i, true, (height, squash, size) => {
            if (egg.move !== mine) return
            egg.mesh.visible = true
            egg.hop = height
            egg.sway = height * 0.35
            pose(egg)
            squashed(egg.mesh, size, squash)
          }).then(() => egg.move === mine && pose(egg))
        }),
      )
    },
    shower(count) {
      if (calm || count < 1) return
      const n = Math.min(count, quality === 'high' ? 26 : 16)
      // The real eggs slip in while everyone is watching the others.
      const real = [...eggs.values()]
      for (const { mesh } of real) mesh.visible = false
      whenSeen(() => {
        setTimeout(() => {
          for (const { mesh } of real) mesh.visible = true
          renderer.shadowMap.needsUpdate = true
        }, 620)
        const colours = [['yolk', 'cream'], ['coral', 'cream'], ['sky', 'cream'], ['lilac', 'yolk'], ['mint', 'cocoa'], ['rose', 'berry']] as const
        const gap = Math.min(130, 1900 / n)
        const shade = quality === 'high'
        for (let i = 0; i < n; i++) {
          let x = 0, z = 0
          do {
            const a = Math.random() * Math.PI * 2, d = 2.45 * Math.sqrt(Math.random())
            x = Math.cos(a) * d
            z = Math.sin(a) * d
          } while (insideSolid(x, z, 0.16, look?.extra, true) || Math.hypot(x - TREE.x, z - TREE.z) < 0.7)
          const [base, mark] = colours[i % colours.length]!
          const mesh = makeEgg({ pattern: EGG_PATTERNS[(i * 2) % EGG_PATTERNS.length]!, base, mark })
          mesh.castShadow = shade
          const y = heightAt(x, z) + 0.1
          const lean = (Math.random() - 0.5) * 0.7
          const turn = Math.random() * 6
          mesh.visible = false
          passing.add(mesh)
          void fall(i * gap + Math.random() * 50, Math.floor(Math.random() * 6), shade, (height, squash, size) => {
            mesh.visible = true
            mesh.position.set(x, y + height, z)
            mesh.rotation.set(lean + height * 0.5, turn, lean + height * 0.3)
            squashed(mesh, size, squash)
          })
            // A look around, then down into the grass.
            .then(() => tween(620, (t) => {
              const look = Math.min(1, t / 0.55), dive = Math.max(0, (t - 0.55) / 0.45)
              mesh.rotation.z = lean + Math.sin(look * Math.PI * 4) * 0.24 * (1 - look)
              mesh.position.y = y + Math.sin(dive * Math.PI) * 0.2 - dive * dive * 0.36
              mesh.scale.setScalar(1 - dive ** 3 * 0.85)
            }, 120 + Math.random() * 380, shade))
            .then(() => drop(mesh))
        }
      })
    },
    cheer(id) {
      const egg = eggs.get(id)
      if (!egg) return
      const mine = ++egg.move
      void tween(900, (t) => {
        if (egg.move !== mine) return
        egg.hop = Math.abs(Math.sin(t * Math.PI * 2)) * 0.34 * (1 - t)
        egg.sway = Math.sin(t * Math.PI * 4) * 0.2 * (1 - t)
        pose(egg)
      }, 0, true)
    },
    holdEgg(style) {
      const fresh = !held
      drop(held)
      held = undefined
      if (!style) return
      held = makeEgg(style)
      held.castShadow = held.receiveShadow = false
      front.add(held)
      if (fresh) heldSince = performance.now()
    },
    startPlacing(style, onSpot) {
      drop(placing?.mesh)
      placing = { style, onSpot }
    },
    stopPlacing(keep) {
      if (!keep) drop(placing?.mesh)
      placing = undefined
      renderer.shadowMap.needsUpdate = true
    },
    startHunt(fn, withPeek) {
      show(null)
      onFind = fn
      peek = withPeek
    },
    async openEgg(id) {
      const found = eggs.get(id)
      if (!found) return
      opening = true
      // Out of the map first, so putting the tag away leaves this egg where it popped up to. It lifts out from there.
      found.move++
      eggs.delete(id)
      show(null)
      const { mesh, data } = found
      const from = mesh.position.clone()
      const turn = mesh.rotation.clone()
      const size = mesh.scale.x
      mesh.castShadow = false
      renderer.shadowMap.needsUpdate = true
      await tween(950, (t) => {
        const h = hold(0.46)
        const k = inOut(t)
        mesh.position.lerpVectors(from, h.pos, k)
        mesh.position.y += Math.sin(k * Math.PI) * 0.5
        mesh.scale.setScalar(size + (h.scale - size) * k)
        mesh.rotation.set(turn.x * (1 - k), turn.y + (0.4 + Math.PI * 2 - turn.y) * k, turn.z * (1 - k))
      })
      await tween(460, (t) => {
        const h = hold(0.46)
        mesh.position.copy(h.pos)
        mesh.rotation.z = Math.sin(t * Math.PI * 6) * 0.13 * (1 - t * 0.4)
      })
      play('crack')
      play('twinkle', { delay: 0.32 })
      drop(mesh)
      const { bottom, top } = makeHalves(data.style)
      const petals = makePetals(data)
      const open = new THREE.Group().add(bottom, top, petals.points)
      open.rotation.y = mesh.rotation.y
      front.add(open)
      const part = tween(620, (t) => {
        const h = hold(0.46)
        open.position.copy(h.pos)
        open.scale.setScalar(h.scale)
        const k = outCubic(t)
        top.position.set(0.05 * k, 0.17 * k, 0)
        top.rotation.z = -0.7 * k
        bottom.position.y = -0.05 * k
        petals.step(t)
      })
      void part.then(() =>
        tween(520, (t) => {
          const h = hold(0.46)
          const k = t * t
          open.position.copy(h.pos)
          open.scale.setScalar(h.scale)
          top.position.y = 0.17 - 1.6 * k
          top.rotation.z = -0.7 - 1.4 * t
          bottom.position.y = -0.05 - 1.5 * k
          petals.fade(1 - t)
        }).then(() => {
          drop(open)
          petals.dispose()
        }),
      )
      await tween(calm ? 1 : 900, () => {})
      opening = false
    },
    hint() {
      const left = [...eggs.values()]
      const pick = left[Math.floor(Math.random() * left.length)]
      if (!pick) return
      touched = true
      const { x, z } = pick.mesh.position
      const want = Math.atan2(x, z)
      aim.theta += Math.atan2(Math.sin(want - aim.theta), Math.cos(want - aim.theta))
      aim.phi = 1.05
      zoomTo(0.8)
      void tween(1500, (t) => {
        const fade = Math.sin(t * Math.PI)
        if (!eggs.has(pick.data.id)) return
        pick.sway = Math.sin(t * Math.PI * 10) * 0.35 * fade
        pick.hop = Math.abs(Math.sin(t * Math.PI * 5)) * 0.12 * fade
        pose(pick)
      }, calm ? 0 : 450, true)
    },
    async storyImage(heading, link) {
      await document.fonts.ready
      const W = 1080, H = 1920
      const l = LIGHT[look?.sky ?? 'morning']
      const out = document.createElement('canvas')
      out.width = W
      out.height = H
      const g = out.getContext('2d')!
      const sky = g.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, l.sky[0])
      sky.addColorStop(1, l.sky[1])
      g.fillStyle = sky
      g.fillRect(0, 0, W, H)

      // Borrow the live renderer for one tall frame, then put it back before the browser paints.
      const heldWas = front.visible
      front.visible = passing.visible = false
      renderer.setPixelRatio(1)
      renderer.setSize(W, H, false)
      aimCamera({ top: 540, bottom: 520, left: 24, right: 24 }, W, H, { theta: 0.32, phi: 1.2, zoom: 1 })
      renderer.render(scene, camera)
      g.drawImage(canvas, 0, 0, W, H)
      front.visible = heldWas
      passing.visible = true
      resize()
      aimCamera(view, width, height, orbit)
      renderer.render(scene, camera)

      g.fillStyle = l.ink
      g.textAlign = 'center'
      let size = 92
      let lines: string[]
      do {
        g.font = `400 ${size}px "Young Serif", serif`
        lines = wrap(g, heading, W - 180)
        size -= 6
      } while (lines.length > 3 && size > 48)
      const leading = (size + 6) * 1.12
      // Instagram covers roughly the top 250 and bottom 340 pixels with its own buttons.
      lines.forEach((t, i) => g.fillText(t, W / 2, 365 + i * leading))
      g.font = '600 40px "Onest Variable", Onest, sans-serif'
      g.fillText(link, W / 2, H - 425)
      return new Promise((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/jpeg', 0.92))
    },
    dispose() {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', visible)
      watch.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('mouseleave', leave)
      clearTimeout(resting)
      canvas.removeEventListener('wheel', wheel)
      world?.dispose()
      disposeEggs()
      envTarget.dispose()
      renderer.dispose()
    },
  }
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && g.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else line = next
  }
  return [...lines, line]
}

/** Soft darkness where the bowl's foot meets the floor. */
function contactTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(128, 128, 20, 128, 128, 128)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.36, 'rgba(255,255,255,.85)')
  r.addColorStop(0.62, 'rgba(255,255,255,.25)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

/** A light spring shower, drawn as one mesh and moved on the graphics chip. */
function makeRain() {
  const r = rng(77)
  const n = 170
  const pos = new Float32Array(n * 6)
  const drop = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 4.2
    const at = [Math.cos(a) * d, r() * 7, Math.sin(a) * d]
    pos.set([...at, ...at], i * 6)
    const speed = 5 + r() * 2.5
    drop.set([0, speed, 1, speed], i * 4)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('drop', new THREE.BufferAttribute(drop, 2))
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec2 drop; uniform float uTime; varying float vEnd;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * drop.y, 7.) - 1.1;
        p += drop.x * vec3(.02, .24, 0.);
        vEnd = drop.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying float vEnd; void main() { gl_FragColor = vec4(.93, .97, 1., .62 * (1. - vEnd)); }`,
  })
  const lines = new THREE.LineSegments(g, m)
  lines.frustumCulled = false
  lines.visible = false
  return lines
}

function makeFireflies() {
  const r = rng(41)
  const n = 26
  const pos = new Float32Array(n * 3)
  const seed = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = 0.8 + r() * 2.6
    pos.set([Math.cos(a) * d, 0.5 + r() * 2.6, Math.sin(a) * d], i * 3)
    seed[i] = r() * 50
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float seed; uniform float uTime; varying float vGlow;
      void main() {
        vec3 p = position + vec3(sin(uTime * .4 + seed), sin(uTime * .55 + seed * 2.), cos(uTime * .35 + seed)) * .28;
        vGlow = .35 + .65 * pow(.5 + .5 * sin(uTime * 1.3 + seed * 3.), 2.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 190. / -mv.z;
      }`,
    fragmentShader: `varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float a = smoothstep(1., 0., d);
        gl_FragColor = vec4(1., .87, .5, (pow(a, 3.) * .75 + smoothstep(.28, .16, d)) * vGlow);
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  points.visible = false
  return points
}

/** A small puff of petals as the shell parts. */
function makePetals(egg: SceneEgg) {
  const r = rng(Math.round(egg.spot.x * 1000) + 9000)
  const n = 22
  const g = new THREE.CircleGeometry(0.017, 7).scale(1, 1.5, 1)
  const m = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })
  const points = new THREE.InstancedMesh(g, m, n)
  points.frustumCulled = false
  const bits = Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2
    return { dir: new THREE.Vector3(Math.cos(a), 0.5 + r() * 1.3, Math.sin(a)).multiplyScalar(0.12 + r() * 0.2), spin: r() * 9, size: 0.6 + r() * 0.8 }
  })
  const colours = ['#f6b91a', '#fff3d6', '#f0a9b4']
  bits.forEach((_, i) => points.setColorAt(i, new THREE.Color(colours[i % 3])))
  const o = new THREE.Object3D()
  const step = (t: number) => {
    const k = outCubic(t)
    bits.forEach((b, i) => {
      o.position.copy(b.dir).multiplyScalar(k)
      o.position.y -= 0.16 * t * t
      o.rotation.set(b.spin * t, b.spin, b.spin * t * 0.7)
      o.scale.setScalar(b.size * Math.min(1, t * 6 + 0.01))
      o.updateMatrix()
      points.setMatrixAt(i, o.matrix)
    })
    points.instanceMatrix.needsUpdate = true
  }
  step(0)
  return {
    points,
    step,
    fade: (a: number) => (m.opacity = a),
    dispose: () => {
      g.dispose()
      m.dispose()
      points.dispose()
    },
  }
}
