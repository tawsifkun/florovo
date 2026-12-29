import { playful } from './playful'
import * as THREE from 'three'
import type { Counts, FireworkStyle, GiftKind, GiftStyle, TownLook } from '../../../shared/newyear'
import { disposeEggs, makeEgg } from '../../scene/egg'
import { wind } from '../../scene/util'
import { NIGHTS } from '../nights'
import { playNight } from '../sound'
import { createFireworks } from './fireworks'
import { makeCapsule, makeLantern, spareGifts } from './gifts'
import { createPace } from './pace'
import { createShow, type ShowStage } from './show'
import { createSky, nightRoom, type SkyView } from './sky'
import { createPuffs, createSnowfall, type Puffs } from './snowfall'
import { finish, openAll, STORY } from './story'
import './shading'
import { breath, job, type Slowly } from './slowly'
import type { CapsuleModel, Insets, LanternModel, Light, Quality, ShowControl, Town, TownScene } from './types'
import { createWaiting, SIZE } from './waiting'
import { buildTown } from './world'
import { snowAt } from './world/layout'

type Night = {
  key: string; power: number; from: [number, number, number]; above: string; below: string; fill: number; env: number
  /** Strength of the soft shade under the bowl. */
  shade: number
  /** How thickly it snows. */
  snow: number
}
/** The moon gives shape, the sky fills the shade with blue, and both stay low enough for the windows to glow. */
const LIGHT: Record<TownLook['sky'], Night> = {
  clear: { key: '#dbe5ff', power: 1.55, from: [5, 8.5, 3.6], above: '#879fe6', below: '#3a4c80', fill: 0.56, env: 0.2, shade: 0.62, snow: 0.3 },
  moon: { key: '#e6edff', power: 2, from: [5.4, 8, 2.6], above: '#8aa2e4', below: '#3e5086', fill: 0.52, env: 0.22, shade: 0.6, snow: 0.2 },
  aurora: { key: '#cfe8f2', power: 1.35, from: [-4.4, 8.5, 3.4], above: '#62b8ae', below: '#2c5066', fill: 0.66, env: 0.2, shade: 0.62, snow: 0.3 },
  snowfall: { key: '#dbe3f4', power: 1.15, from: [-3, 10, 4], above: '#9db0dc', below: '#50608c', fill: 0.85, env: 0.24, shade: 0.5, snow: 1 },
  ember: { key: '#d6dffa', power: 1.4, from: [-5, 8, 3.8], above: '#8496cc', below: '#9a5c40', fill: 0.66, env: 0.2, shade: 0.62, snow: 0.3 },
}

const FOV = 28
const tan = Math.tan((FOV * Math.PI) / 360)
const FLOOR = -1.2
const TARGET = new THREE.Vector3(0, 0.8, 0)
/** World-space size that must stay inside the free part of the screen. */
const FRAME_W = 7.1
const FRAME_H = 5.7
/** From the middle of the picture down to the bowl's foot, seen from as low as the show is, and up to the roofs. */
const FOOT = 2.5
const ROOFS = 1.35
const TURNED = 0.32, TILTED = 1.2, LOW = 1.35
/** Fireworks open at most this far behind the middle of the town, with the tower in front of them. */
const BEHIND = 2.6
/** What a firework of size 1 measures from its middle, and how tall the held things are. */
const BURST_R = 1.6, LANTERN_H = 0.62, CAPSULE_H = 0.5

/** The front page's own fireworks. */
const AMBIENT: readonly FireworkStyle[] = [
  { shape: 'peony', main: 'gold', second: 'snow' }, { shape: 'willow', main: 'honey', second: 'gold' }, { shape: 'heart', main: 'rose', second: 'snow' },
  { shape: 'bloom', main: 'ice', second: 'honey' }, { shape: 'palm', main: 'ember', second: 'gold' }, { shape: 'ring', main: 'sea', second: 'snow' },
  { shape: 'star', main: 'honey', second: 'ice' }, { shape: 'crackle', main: 'snow', second: 'gold' }, { shape: 'spiral', main: 'orchid', second: 'honey' },
  { shape: 'peony', main: 'scarlet', second: 'gold' }, { shape: 'egg', main: 'lime', second: 'snow' }, { shape: 'bloom', main: 'rose', second: 'gold' },
]
/** A preview goes off this often, and a new choice at least this long after the last, so tapping quickly never flickers. */
const AGAIN = 2600, SOONEST = 520

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const outCubic = (t: number) => 1 - (1 - t) ** 3
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const outBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

/** Where the middle of the town is on the screen, and how many pixels one world unit is there. */
type Frame = { x: number; y: number; unit: number }

export function createTownScene(canvas: HTMLCanvasElement): TownScene {
  // The sky is part of the picture, so nothing behind the canvas shows through. It stays away until there is something to see.
  canvas.style.visibility = 'hidden'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  // Asking the chip whether each shader is right makes the page wait for it.
  renderer.debug.checkShaderErrors = import.meta.env.DEV

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const nav = navigator as Navigator & { deviceMemory?: number }
  const phone = matchMedia('(pointer: coarse)').matches
  const quality: Quality = phone && ((nav.deviceMemory ?? 8) <= 4 || nav.hardwareConcurrency <= 4) ? 'low' : 'high'
  const high = quality === 'high'
  const best = Math.min(devicePixelRatio, 1.75), pace = createPace(best, Math.min(best, 1))
  let ratio = best

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120)
  /** Stands where the camera is going to be, to find places in the sky ahead of time. */
  const scout = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120)

  // Light: the moon with its shadows, the sky's blue, and one that belongs to the fireworks.
  const moon = new THREE.DirectionalLight()
  moon.castShadow = true
  moon.shadow.mapSize.setScalar(high ? 2048 : 1024)
  Object.assign(moon.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 24 })
  moon.shadow.radius = 5
  moon.shadow.bias = -0.0006
  moon.shadow.normalBias = 0.03
  const hemi = new THREE.HemisphereLight()
  const flare = new THREE.DirectionalLight('#ffffff', 0)
  scene.add(moon, moon.target, hemi, flare, flare.target)
  flare.target.position.set(0, 0.3, 0)

  const pmrem = new THREE.PMREMGenerator(renderer)
  let envTarget: THREE.WebGLRenderTarget | undefined
  const sky = createSky(high)
  const snowfall = createSnowfall(high, calm)
  const puffs = createPuffs(high)
  const fun = playful(scene, camera, calm, puffs)
  const fireworks = createFireworks(quality, calm)
  const pool = poolTexture()
  const shadeMat = new THREE.MeshBasicMaterial({ map: pool, color: '#040818', transparent: true, depthWrite: false, toneMapped: false })
  const glowMat = new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })
  const floor = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const shade = new THREE.Mesh(floor, shadeMat), under = new THREE.Mesh(floor, glowMat)
  shade.scale.setScalar(9.4)
  under.scale.setScalar(8.6)
  shade.position.y = FLOOR + 0.004
  under.position.y = FLOOR + 0.002
  shade.renderOrder = -10
  under.renderOrder = -11
  const front = new THREE.Group() // things held in front of the camera
  const extras = new THREE.Group() // the egg after the show
  scene.add(sky.group, shade, under, extras, front, fireworks.group, snowfall.points, puffs.points)

  const waiting = createWaiting(high, calm, puffs, (_kind, nth) => {
    playNight('plant', { gain: 0.6, rate: 0.92 + (nth % 5) * 0.05 })
    town?.setLit(alight())
  }, () => (renderer.shadowMap.needsUpdate = true))
  scene.add(waiting.group)

  let town: Town | undefined
  /** What was asked for while the first town was still being built. It happens once everything stands. Undefined from then on. */
  let later: (() => void)[] | undefined
  function stood() {
    const all = later ?? []
    later = undefined
    for (const one of all) one()
  }
  /** For whoever can't wait for that. */
  function settle() {
    if (!later) return
    town?.finish()
    stood()
  }
  /** Looks up what every shader wants to be told. The first picture would do it for all of them at once. */
  function* meet(): Slowly {
    for (const shader of gone ? [] : renderer.info.programs ?? []) {
      shader.getUniforms()
      yield
    }
  }
  /** Never shown. See spareGifts(). */
  const spare: (LanternModel | CapsuleModel)[] = []
  /** What will be wanted later, made bit by bit while nobody is waiting for anything. */
  async function lookAhead() {
    await fireworks.prepare()
    const known: Promise<unknown>[] = []
    await job(spareGifts((one) => {
      if (gone) return one.dispose()
      spare.push(one)
      known.push(renderer.compileAsync(one.group, camera, scene))
    })).grow(5)
    await Promise.all(known)
    await job(meet()).grow()
  }
  /** False until the graphics chip has everything ready, so the first town never stutters into view. */
  let ready = Promise.resolve()
  let drawable = false
  let gone = false
  let look: TownLook | undefined
  let room = ''
  let left: number | null = null
  /** A window for each gift until midnight. From then on everyone is up. */
  const alight = () => (left !== null && left <= 0 ? 40 : waiting.total)
  /** Sparks out of an opened capsule. */
  let spill: Puffs | undefined
  /** Capsules that have been dug up. */
  let dug = 0
  const FIVE_TO = 5 * 60_000

  // Animation: every running tween is stepped by the frame loop.
  type Tween = { start: number; ms: number; step: (t: number) => void; done: () => void }
  const tweens = new Set<Tween>()
  const tween = (ms: number, step: (t: number) => void, delay = 0) =>
    new Promise<void>((done) => tweens.add({ start: performance.now() + delay, ms: calm ? Math.min(ms, 160) : ms, step, done }))
  const wait = (ms: number) => new Promise<void>((done) => tweens.add({ start: performance.now(), ms, step: () => {}, done }))

  // Camera: an orbit around the town, with its middle pushed into the free part of the screen.
  const orbit = { theta: TURNED, phi: TILTED, zoom: 1 }
  const aim = { ...orbit }
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  const view = { ...insets }
  let width = 1, height = 1, placed = false
  let touched = false
  /** How far the town makes room above itself for a firework: 0 not at all, 1 enough for the front page. */
  let above = 0
  /** Someone choosing a firework sees all of it, clear of the tower, where the screen is wide enough for that. */
  const clearing = () => (chosen?.kind === 'firework' ? (width > height ? 1.35 : 1.1) : ambient && !chosen ? (height - view.top - view.bottom < 240 ? 0.45 : 1) : 0)
  /** 0 is the everyday view, 1 the show's. */
  let staged = 0
  let staging: { from: number; to: number; start: number; ms: number } | undefined
  let hush = 0, hushTo = 0

  const free = (v: Insets, w: number, h: number) => ({
    w: Math.max(120, w - v.left - v.right),
    h: Math.max(120, h - v.top - v.bottom),
    x: v.left,
    y: v.top,
  })
  const everyday: Frame = { x: 0, y: 0, unit: 1 }, onStage: Frame = { x: 0, y: 0, unit: 1 }, frame: Frame = { x: 0, y: 0, unit: 1 }
  /** The camera's frame for this much room above the town and this much of the show's view. */
  function frameFor(v: Insets, w: number, h: number, space: number, k: number, out: Frame) {
    const fw = Math.max(120, w - v.left - v.right), fh = Math.max(120, h - v.top - v.bottom), sky = fh * 0.32 * space
    const close = w <= 600 && h >= w && !chosen
    everyday.unit = close
      ? Math.min((fh - sky * 0.36) / 5.05, fw / 6.35)
      : Math.min((fh - sky) / FRAME_H, fw / FRAME_W)
    everyday.x = v.left + fw / 2
    const middle = v.top + fh / 2, low = v.top + fh - ((close ? 5.05 : FRAME_H) * everyday.unit) / 2
    // Ease toward the centre as the eye button clears the control insets.
    const controls = Math.min(1, Math.max(0, (v.top + v.bottom + v.left + v.right) / 80))
    everyday.y = middle + (low - middle) * controls * (close ? 1 : Math.min(1, space))
    // The show: words underneath, the town low, and the rest is sky.
    const words = h * (w < h ? 0.22 : 0.212)
    onStage.unit = Math.min(w / 6.9, h * (w < h ? 0.061 : 0.082))
    onStage.x = w / 2
    onStage.y = h - words - FOOT * onStage.unit
    out.x = everyday.x + (onStage.x - everyday.x) * k
    out.y = everyday.y + (onStage.y - everyday.y) * k
    out.unit = everyday.unit * (onStage.unit / everyday.unit) ** k
    return out
  }
  let distance = 13
  function aimCamera(cam: THREE.PerspectiveCamera, f: Frame, w: number, h: number, o: typeof orbit, k: number) {
    const d = (h / (f.unit * 2 * tan)) * o.zoom, phi = Math.min(1.47, o.phi + (LOW - TILTED) * k)
    cam.aspect = w / h
    cam.setViewOffset(w, h, w / 2 - f.x, h / 2 - f.y, w, h)
    const s = Math.sin(phi)
    cam.position.set(Math.sin(o.theta) * s, Math.cos(phi), Math.cos(o.theta) * s).multiplyScalar(d).add(TARGET)
    cam.lookAt(TARGET)
    cam.updateMatrixWorld()
    return d
  }

  /** The world under a pixel of the screen, `depth` in front of the camera. */
  function through(cam: THREE.PerspectiveCamera, px: number, py: number, w: number, h: number, depth: number, out: THREE.Vector3) {
    out.set((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(cam).sub(cam.position)
    cam.getWorldDirection(forward)
    return out.multiplyScalar(depth / out.dot(forward)).add(cam.position)
  }
  const forward = new THREE.Vector3(), spot = new THREE.Vector3(), lift = new THREE.Vector3(), tint = new THREE.Color()
  const planned: Frame = { x: 0, y: 0, unit: 1 }

  /** The plan's sky box, seen from where the show's camera is or will be. A burst of size 1 fits on the screen in the middle of it. */
  function skyPoint(x: number, y: number, out: THREE.Vector3) {
    const k = staging ? staging.to : staged
    frameFor(insets, width, height, 0, k, planned)
    const middle = aimCamera(scout, planned, width, height, aim, k), roofs = planned.y - (ROOFS * planned.unit) / aim.zoom
    // As large as the sky allows. On a wide screen the town is far away, so they come towards us to be large enough.
    const r = Math.min(width * 0.235, roofs * 0.33), d = clamp((BURST_R * height) / (2 * tan * r), middle * 0.55, middle + BEHIND)
    const low = roofs - r * 0.3, top = Math.min(low - 40, r * (width < height ? 0.86 : 1.06) + height * 0.015)
    const half = Math.min(width / 2 - r * 0.45, (low - top) * 1.5 + r)
    return through(scout, planned.x + x * half, low + (top - low) * y, width, height, d, out)
  }

  /** Where a held thing floats, and how big it must be to fill `share` of the free screen. */
  const held = { at: new THREE.Vector3(), scale: 1 }
  function hold(share: number, tall: number) {
    const f = free(view, width, height), d = clamp((distance - 3.8) * 0.8, 1.2, 5)
    through(camera, f.x + f.w / 2, f.y + f.h / 2, width, height, d, held.at)
    held.scale = ((Math.min(f.w, f.h) * share) / height) * ((2 * d * tan) / tall)
    return held
  }

  function resize() {
    width = canvas.clientWidth || innerWidth
    height = canvas.clientHeight || innerHeight
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    awake = performance.now() + 400
  }
  let awake = 0
  const watch = new ResizeObserver(resize)
  watch.observe(canvas)
  resize()

  // Night. One turns into the next: the colours glide while the sky dissolves.
  type Lit = { key: THREE.Color; above: THREE.Color; below: THREE.Color; power: number; fill: number; env: number; shade: number; snow: number }
  const lit: Lit = { key: new THREE.Color(), above: new THREE.Color(), below: new THREE.Color(), power: 0, fill: 0, env: 0, shade: 0, snow: 0.3 }
  let night: Night = LIGHT.clear
  function applyNight(name: TownLook['sky'], time: TownLook['time']) {
    night = { ...LIGHT[name] }
    if (time === 'dusk') Object.assign(night, { key: '#ffcc9c', above: '#ffb798', below: '#97506f', fill: .87, from: [-6, 4, 4] })
    if (time === 'late') Object.assign(night, { key: '#b2caff', above: '#677ac8', below: '#28325b', fill: .42, power: 1.12 })
    aims.key.set(night.key)
    aims.above.set(night.above)
    aims.below.set(night.below)
    moon.position.set(...night.from)
    sky.set(name, performance.now(), !drawable)
    const { room, dispose } = nightRoom(name)
    const next = pmrem.fromScene(room, 0.02)
    dispose()
    scene.environment = next.texture
    envTarget?.dispose()
    envTarget = next
    if (!drawable) glideNight(1)
    renderer.shadowMap.needsUpdate = true
  }
  const aims = { key: new THREE.Color(), above: new THREE.Color(), below: new THREE.Color() }, PARTS = ['power', 'fill', 'env', 'shade', 'snow'] as const
  function glideNight(k: number) {
    lit.key.lerp(aims.key, k)
    lit.above.lerp(aims.above, k)
    lit.below.lerp(aims.below, k)
    for (const part of PARTS) lit[part] += (night[part] - lit[part]) * k
  }
  /** Everything that gives light, for the sky as it is now. `light` is what the fireworks throw. */
  function shine(light: typeof fireworks.light, eye: THREE.PerspectiveCamera) {
    const p = light.power
    // While fireworks are up the moon steps back a little, so their colours carry.
    moon.color.copy(lit.key)
    moon.intensity = lit.power * (1 - 0.3 * hush)
    hemi.color.copy(lit.above).lerp(light.colour, Math.min(0.7, p * 0.55))
    hemi.groundColor.copy(lit.below).lerp(light.colour, Math.min(0.35, p * 0.25))
    hemi.intensity = lit.fill * (1 - 0.22 * hush) + p * 0.7
    scene.environmentIntensity = lit.env * (1 - 0.25 * hush)
    flare.color.copy(light.colour)
    flare.intensity = p * 2.3
    // From the burst, but a step towards us, so walls and faces catch it too.
    lift.copy(light.from).sub(flare.target.position)
    if (lift.lengthSq() < 0.01) lift.set(0, 1, 0)
    spot.copy(eye.position).sub(TARGET).setY(0).normalize()
    flare.position.copy(lift.normalize().addScaledVector(spot, 0.42)).multiplyScalar(12).add(flare.target.position)
    shadeMat.opacity = lit.shade
    under.visible = p > 0.01
    glowMat.color.copy(light.colour).multiplyScalar(Math.min(0.2, p * 0.13))
    snowfall.tint(tint.copy(light.colour).multiplyScalar(p * 0.7))
    spot.copy(light.from).project(eye)
    sky.flash(light.colour, p, (spot.x + 1) / 2, (spot.y + 1) / 2)
  }

  // A gift while it is being chosen.
  /** `flat`: it has only two good sides, so it swings to and fro where the others turn right round. */
  type Held = { kind: 'lantern' | 'capsule'; key: string; flat: boolean; model: LanternModel | CapsuleModel; since: number }
  let chosen: GiftStyle | null = null
  let inHand: Held | undefined
  /** When the previewed firework goes off next, when the last one did, and whether the next is a new choice. */
  let fuse = 0, lastOpen = -Infinity, fresh = false
  const keyOf = (gift: GiftStyle) => JSON.stringify(gift)
  function putAway() {
    inHand?.model.group.removeFromParent()
    inHand?.model.dispose()
    inHand = undefined
  }
  /** The free sky over the roofs once the town has made room, as a place and a size. */
  function overRoofs(x: number, share: number, out: THREE.Vector3) {
    frameFor(insets, width, height, clearing() || 1, 0, planned)
    const d = aimCamera(scout, planned, width, height, orbit, 0) + BEHIND, f = free(insets, width, height)
    const unit = height / (2 * tan * d), space = Math.max(60, planned.y - (ROOFS * planned.unit) / orbit.zoom - f.y)
    const r = Math.min(space * 0.6, f.w * 0.42) * share
    through(scout, f.x + f.w / 2 + x * Math.max(0, f.w / 2 - r), f.y + Math.max(r * 1.02, space * 0.52), width, height, d, out)
    return r / unit / BURST_R
  }
  /** Out from behind the houses. */
  const behind = (x: number, out: THREE.Vector3) => out.set(x, 0.9, -1.7)
  function playPreview(now: number) {
    if (chosen?.kind !== 'firework' || !drawable || now < fuse) return
    const size = overRoofs(0, 1, spot)
    if (fresh) fireworks.clear()
    // A new choice opens at once. Afterwards it goes up again and again like the real thing.
    const rise = calm ? 0 : 780
    const onOpen = () => playNight('boom', { gain: .52 })
    if (fresh || calm) { fireworks.open(chosen.style, spot, size); onOpen() }
    else fireworks.launch({ style: chosen.style, from: behind(0.5 * Math.sin(now), lift), to: spot, rise, size, onOpen })
    lastOpen = now + (fresh ? 0 : rise)
    fuse = lastOpen + AGAIN - (calm ? 0 : 780)
    fresh = false
  }

  // Whose firework is where, for as long as its sparks can be seen.
  type Aloft = Pick<Light, 'key' | 'item' | 'part' | 'age' | 'lasts'> & { at: THREE.Vector3; size: number }
  let aloft: Aloft[] = [], keys = 0
  const opened: ShowStage['opened'] = (item, part, style, at, size) =>
    void aloft.push({ key: ++keys, item, part, at: at.clone(), size, age: 0, lasts: style.shape === 'willow' ? 4.2 : style.shape === 'palm' ? 3.4 : 2.7 })
  /** Pixels of the screen for a place in the world, and how many of them one world unit is there. */
  function onScreen(at: THREE.Vector3) {
    spot.copy(at).sub(camera.position)
    const unit = height / (2 * tan * Math.max(0.1, spot.dot(camera.getWorldDirection(forward))))
    spot.copy(at).project(camera)
    return { x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height, unit }
  }

  // The front page's fireworks, or friends' own over a town that has seen its midnight.
  let friends: readonly FireworkStyle[] = []
  let ambient = false, nextAmbient = 0, turn = Math.floor(Math.random() * AMBIENT.length), side = 1
  function playAmbient(now: number) {
    if (!ambient || performing || chosen || !drawable || now < nextAmbient) return
    side = -side
    const theirs = friends.length > 0, share = theirs ? 0.85 + Math.random() * 0.15 : 0.55 + Math.random() * 0.25
    const size = overRoofs(side * (0.15 + Math.random() * (theirs ? 0.5 : 0.75)), share, spot)
    turn = theirs ? (turn + 1) % friends.length : (turn + 5) % AMBIENT.length
    const item = turn, style = (theirs ? friends : AMBIENT)[item]!, there = spot.clone()
    const onOpen = () => { if (ambient) playNight('boom', { gain: .45 }); if (theirs && ambient) opened(item, 'gift', style, there, size) }
    if (calm) {
      fireworks.open(style, spot, size)
      onOpen()
    } else fireworks.launch({ style, from: behind(spot.x * 0.5, lift), to: spot, rise: 1000, size, onOpen })
    lastOpen = now + 1000
    nextAmbient = now + (theirs ? 4600 : 4000) + Math.random() * (theirs ? 1400 : 3000)
  }

  // The show
  let show: ReturnType<typeof createShow> | undefined
  let control: ShowControl | undefined
  let performing = false
  const stage: ShowStage = {
    scene, camera, fireworks, calm, quality,
    town: () => town,
    skyPoint,
    leave(kind, nth, out) {
      waiting.leave(kind, nth, out)
      puffs.snow(out, 0.8)
      return out
    },
    setView(on, ms) {
      staging = { from: staged, to: on ? 1 : 0, start: performance.now(), ms: calm ? Math.min(ms, 400) : ms }
    },
    setHush: (v) => void (hushTo = v),
    opened,
  }
  function backToEveryday() {
    performing = false
    aloft = []
    control = undefined
    if ((staging?.to ?? staged) !== 0) stage.setView(false, 900)
    hushTo = 0
    nextAmbient = performance.now() + 2500
  }

  // Pointers: one finger turns, two fingers or the wheel zoom.
  const fingers = new Map<number, { x: number; y: number }>()
  let pinch = 0
  const spread = () => {
    const [a, b] = [...fingers.values()]
    return Math.hypot(a!.x - b!.x, a!.y - b!.y)
  }
  const zoomTo = (z: number) => (aim.zoom = clamp(z, performing ? 0.7 : 0.42, 1.15))
  let tapStart: { x: number; y: number } | null = null
  let used = false
  const down = (e: PointerEvent) => {
    if (e.button) return
    used = false
    tapStart = fingers.size ? null : { x:e.clientX, y:e.clientY }
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    touched = true
    if (fingers.size === 2) pinch = spread()
  }
  const move = (e: PointerEvent) => {
    const last = fingers.get(e.pointerId)
    if (!last) return
    if (tapStart && Math.hypot(tapStart.x-e.clientX, tapStart.y-e.clientY)>7) tapStart = null
    const dx = e.clientX - last.x, dy = e.clientY - last.y
    last.x = e.clientX
    last.y = e.clientY
    if (fingers.size === 2) {
      const now = spread()
      if (pinch > 0 && now > 0) zoomTo(aim.zoom * (pinch / now))
      pinch = now
    } else if (fingers.size === 1) {
      aim.theta -= dx * 0.0075
      aim.phi = clamp(aim.phi - dy * 0.005, 0.42, 1.42)
    }
  }
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId)
    used = !tapStart
    if (tapStart && e.type === 'pointerup' && town && drawable && !performing && !chosen && !later) {
      const box = canvas.getBoundingClientRect()
      used = fun.tap(town, 2*(e.clientX-box.left)/box.width-1, 1-2*(e.clientY-box.top)/box.height,clock)
    }
    tapStart = null
  }
  const eat = (e: MouseEvent) => { if (used) e.stopImmediatePropagation() }
  canvas.addEventListener('click', eat, true)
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
  canvas.addEventListener('wheel', wheel, { passive: false })

  // Frame loop
  let ticket = 0, before = 0, woke = 0, clock = 0
  const SIDES = ['top', 'right', 'bottom', 'left'] as const
  const seen: SkyView = { w: 1, h: 1, ratio: 1, centre: 0.5, foot: 0.2, open: 0, theta: 0, phi: 0, edge: -2 }
  /** Falling snow looks the same at 30 frames a second, and a phone stays cool. Sparks and anything the visitor moves get all of them. */
  const moving = (now: number) =>
    performing || fingers.size > 0 || tweens.size > 0 || inHand !== undefined || chosen !== null || now < awake || now < lastOpen + 3200 || staging !== undefined ||
    puffs.busy || sky.turning || Math.abs(aim.phi - orbit.phi) + Math.abs(aim.zoom - orbit.zoom) > 0.001 || (touched && Math.abs(aim.theta - orbit.theta) > 0.001)
  /** Where the words beside the town end, from -1 to 1 across the screen, or far off when there are none. */
  let edge = -2
  function drawSky(w: number, h: number, pixels: number, f: Frame, o: typeof orbit, now: number) {
    seen.w = w
    seen.h = h
    seen.ratio = pixels
    seen.centre = f.x / w
    seen.foot = 1 - (f.y + (FOOT * f.unit) / o.zoom) / h
    seen.open = staged
    seen.theta = o.theta
    seen.phi = o.phi
    seen.edge = edge
    sky.step(calm ? 40 : 40 + clock, now, seen, hush)
  }
  function step(now: number) {
    ticket = requestAnimationFrame(step)
    if (!drawable && woke) pace.idle(now - woke)
    woke = now
    const falling = waiting.step(now), busy = falling || moving(now), want = phone && !busy ? 1000 / 30 : 1000 / 60
    // Allow a little early arrival, or a 60 Hz screen would miss every other turn. Nothing needs more than 60.
    if (before && now - before < want - 4) return
    const gap = before ? now - before : 16
    before = now
    const dt = Math.min(gap, 60) / 1000
    clock += dt
    wind.uTime.value = calm ? 0 : clock

    // If the device struggles, draw fewer pixels rather than dropping frames. Never more of them in the middle of a show.
    if (drawable && pace.drew(gap, want, now, !performing)) {
      ratio = pace.ratio
      resize()
    }

    // Left alone, the town turns to and fro. In the show it goes on doing so, very slowly, after a finger has let go.
    if (!calm && performing) {
      if (!fingers.size) aim.theta += Math.cos(clock * 0.09) * 0.016 * dt
    } else if (!calm && !touched) aim.theta = TURNED + Math.sin(clock * 0.16) * 0.24
    const ease = 1 - Math.exp(-dt * (performing && !fingers.size ? 3 : 9))
    orbit.theta += (aim.theta - orbit.theta) * ease
    orbit.phi += (aim.phi - orbit.phi) * ease
    orbit.zoom += (aim.zoom - orbit.zoom) * ease
    const glide = placed && !calm ? 1 - Math.exp(-dt * 7) : 1
    for (const k of SIDES) view[k] += (insets[k] - view[k]) * glide
    above += ((performing ? 0 : clearing()) - above) * (calm ? 1 : 1 - Math.exp(-dt * 3.4))
    if (staging) {
      const k = staging.ms > 0 ? clamp((now - staging.start) / staging.ms, 0, 1) : 1
      staged = staging.from + (staging.to - staging.from) * inOut(k)
      if (k === 1) staging = undefined
    }
    hush += (hushTo - hush) * (1 - Math.exp(-dt * 2.6))
    edge = view.left > width * 0.2 ? ((view.left / width) * 2 - 1) * (1 - staged) - 2 * staged : -2
    frameFor(view, width, height, above, staged, frame)
    distance = aimCamera(camera, frame, width, height, orbit, staged)

    for (const t of tweens) {
      const k = Math.min(1, Math.max(0, (now - t.start) / t.ms))
      if (now >= t.start) t.step(k)
      if (k === 1) {
        tweens.delete(t)
        t.done()
      }
    }
    if (inHand) {
      const h = hold(inHand.kind === 'lantern' ? 0.44 : 0.4, inHand.kind === 'lantern' ? LANTERN_H : CAPSULE_H), g = inHand.model.group
      const grow = calm ? 1 : outBack(Math.min(1, (now - inHand.since) / 480))
      g.position.copy(h.at)
      g.scale.setScalar(h.scale * Math.max(0.01, grow))
      // A capsule stands on its foot, so half its height goes below the middle.
      g.position.y += (calm ? 0 : Math.sin(clock * 1.5) * 0.016 * h.scale) - (inHand.kind === 'capsule' ? CAPSULE_H * 0.5 * h.scale : 0)
      g.rotation.set(inHand.kind === 'capsule' ? 0.16 : 0.05, orbit.theta + (inHand.flat ? (calm ? 0.3 : Math.sin(clock * 0.8) * 0.65) : calm ? 0.5 : clock * 0.45), calm ? 0 : Math.sin(clock * 1.1) * 0.05)
    }

    playPreview(now)
    playAmbient(now)
    show?.step(dt, now)
    if (performing && !show?.on) backToEveryday()
    const paused = performing && control?.paused === true
    fireworks.step(paused ? 0 : dt, camera, height * ratio)
    if (aloft.length && !paused) {
      for (const one of aloft) one.age += dt
      aloft = aloft.filter((one) => one.age < one.lasts)
    }
    if (!calm && !later) town?.tick(clock)
    fun.step(clock,dt,drawable && !performing)
    const unit = (height * ratio) / (2 * tan)
    puffs.step(dt, unit)
    spill?.step(dt, unit)
    snowfall.step(paused ? 0 : dt, (width / 2 / frame.unit) * orbit.zoom, TARGET.y + (frame.y / frame.unit) * orbit.zoom, unit, edge)
    glideNight(calm ? 1 : 1 - Math.exp(-dt * 4))
    snowfall.amount = look?.snow === 'none' ? 0 : look?.snow === 'heavy' ? 1 : look?.snow === 'light' ? .22 : lit.snow
    drawSky(width, height, ratio, frame, orbit, now)
    shine(fireworks.light, camera)
    // Nothing to see, and no shadow map to read, until the first town is built.
    if (!drawable) return
    renderer.render(scene, camera)
    canvas.style.visibility = ''
  }
  const visible = () => {
    cancelAnimationFrame(ticket)
    before = woke = 0
    if (!document.hidden) ticket = requestAnimationFrame(step)
  }
  document.addEventListener('visibilitychange', visible)
  visible()
  if (import.meta.env.DEV) Object.assign(window, { townDebug: { THREE, scene, camera, renderer, orbit, aim, fireworks, waiting, stage, puffs, snowfall, LIGHT, lit, control: () => control, frame, town: () => town } })

  /** The egg from the other edition, half in the snow beside the path. */
  let egg: THREE.Mesh | undefined
  const EGG = { x: 0.14, z: 0.86 }

  const flight = new THREE.Matrix4(), spin = new THREE.Quaternion(), turned = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3()
  /** From in front of the camera down to `to`, in an arc. */
  const arc = (from: THREE.Vector3, to: THREE.Vector3, k: number, out: THREE.Vector3) => {
    out.lerpVectors(from, to, k)
    out.y += Math.sin(k * Math.PI) * 1.5
    return out
  }

  return {
    setLook(next, nextName) {
      if (look?.sky !== next.sky || look?.time !== next.time) applyNight(next.sky, next.time)
      look = { ...next }
      const signed = (nextName?.trim() ?? '') !== ''
      if (town) {
        settle()
        town.update(next, nextName)
      } else {
        // The chip gets to know every part as soon as it stands, while the rest is still being built.
        town = buildTown(next, quality, nextName, (part) => void renderer.compile(part, camera, scene))
        town.setClock(left ?? FIVE_TO)
        scene.add(town.group)
        later = []
        const first = town
        ready = breath().then(() => first.grow()).then(() => {
          if (gone) return
          stood()
          const compiled = renderer.compileAsync(scene, camera).then(() => {}, () => {})
          return Promise.race([compiled, new Promise<void>((done) => setTimeout(done, 3000))])
        }).then(() => job(meet()).grow()).then(() => {
          drawable = true
          // Only speculative shader preparation can wait for idle time.
          setTimeout(() => {
            const warm = () => { if (!gone) void lookAhead() }
            if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 2400 })
            else warm()
          }, 900)
          nextAmbient = performance.now() + 1200
          fuse = Math.max(fuse, performance.now() + 500)
        })
      }
      // Only what takes up room on the snow can move the gifts.
      const taken = `${next.extra} ${signed}`
      if (taken !== room) waiting.seat(next.extra, signed)
      room = taken
      town.setLit(alight())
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
    setWaiting(counts: Counts, arrive = false) {
      if (later) return void later.push(() => this.setWaiting(counts, arrive))
      waiting.set(counts, arrive)
      // With `arrive` more windows light up as each gift lands.
      town?.setLit(alight())
    },
    setClock(ms) {
      left = ms
      town?.setClock(ms ?? FIVE_TO)
    },
    preview(gift) {
      const same = gift && chosen && keyOf(gift) === keyOf(chosen)
      const was = chosen?.kind
      chosen = gift
      awake = performance.now() + 900
      if (same) return
      const now = performance.now()
      if (gift?.kind === 'firework') {
        // The first one waits until the town has made room for it.
        fresh = was === 'firework'
        fuse = fresh ? Math.max(now + 90, lastOpen + SOONEST) : now + 420
      } else if (was === 'firework') fireworks.clear()
      const again = inHand && gift?.kind === inHand.kind
      const since = again ? inHand!.since : now
      // The new one first: what both have in common is then still there.
      const model = !gift || gift.kind === 'firework' ? undefined : gift.kind === 'lantern' ? makeLantern(gift.style) : makeCapsule(gift.style)
      putAway()
      if (!model || !gift || gift.kind === 'firework') return
      if ('setGlow' in model) model.setGlow(1)
      model.group.traverse((o) => (o.castShadow = o.receiveShadow = false))
      front.add(model.group)
      inHand = { kind: gift.kind, key: keyOf(gift), flat: gift.kind === 'lantern' && gift.style.form === 'star', model, since }
    },
    async plant(gift) {
      settle()
      if (!town) return
      const kind: GiftKind = gift.kind
      if (chosen?.kind === 'firework') fireworks.clear()
      chosen = null
      const seat = waiting.next(kind)
      // What was in the hand goes. A rocket hasn't been seen up close yet, so it shows itself first.
      const model = inHand?.kind === kind ? inHand.model : kind === 'lantern' ? makeLantern(gift.style as never) : kind === 'capsule' ? makeCapsule(gift.style as never) : undefined
      if (inHand && inHand.model !== model) putAway()
      inHand = undefined
      if (model && !model.group.parent) front.add(model.group)
      const gone = () => {
        model?.group.removeFromParent()
        model?.dispose()
      }
      const place = seat?.place
      const to = place ? new THREE.Vector3(place.x, place.y, place.z) : new THREE.Vector3(0, 0.4, 0.6)
      if (calm || !seat || !place) {
        gone()
        if (seat) waiting.land(kind, seat.nth)
        puffs.snow(to)
        town.setLit(alight())
        return
      }
      const from = hold(kind === 'firework' ? 0.34 : 0.44, LANTERN_H).at.clone(), big = held.scale
      const facing = model?.group.rotation.y ?? orbit.theta
      if (kind === 'firework') {
        from.addScaledVector(camera.up, -0.25 * big)
        await tween(340, (t) => {
          size.setScalar(Math.max(0.001, big * outBack(t)))
          waiting.carry(kind, seat.nth, flight.compose(from, spin.setFromEuler(turned.set(0.1, orbit.theta + 1.2 * t, 0.18 * Math.sin(t * 9) * (1 - t))), size))
        })
      }
      await tween(760, (t) => {
        const k = t * t * (3 - 2 * t), turnBy = kind === 'firework' ? Math.PI * 2 : Math.PI
        arc(from, to, k, spot)
        const grown = big + (SIZE - big) * k
        if (kind === 'firework') {
          size.setScalar(grown)
          spin.setFromEuler(turned.set(0.1 * (1 - k), orbit.theta + 1.2 + (place.yaw - orbit.theta - 1.2) * k, place.lean * k + Math.sin(k * Math.PI) * 0.5))
          waiting.carry(kind, seat.nth, flight.compose(spot, spin, size))
          return
        }
        const g = model!.group
        g.position.copy(spot)
        g.rotation.set(0.1 * (1 - k), facing + (place.yaw + turnBy - facing) * k, Math.sin(k * Math.PI) * 0.3)
        // The flame goes out and the paper folds before it reaches the snow.
        const flat = kind === 'lantern' ? Math.max(0, (k - 0.55) / 0.45) : 0
        g.scale.set(grown * (1 - 0.25 * flat), grown * (1 - 0.6 * flat), grown * (1 - 0.25 * flat))
        if ('setGlow' in model!) model.setGlow(1 - Math.min(1, k * 1.5))
      })
      puffs.snow(to, kind === 'capsule' ? 1.25 : 1.05)
      if (kind === 'capsule') {
        await tween(420, (t) => {
          model!.group.position.y = to.y - 0.62 * t * t
          model!.group.rotation.z = Math.sin(t * 16) * 0.12 * (1 - t)
        })
        puffs.snow(to, 0.7)
      }
      gone()
      waiting.land(kind, seat.nth)
      town.setLit(alight())
    },
    ambient(on, theirs = []) {
      if (on && !ambient) nextAmbient = Math.max(nextAmbient, performance.now() + 900)
      // The first friend's goes first.
      if (theirs.length && theirs !== friends) turn = -1
      else if (!theirs.length && friends.length) turn = Math.floor(Math.random() * AMBIENT.length)
      if (!on || theirs !== friends) aloft = []
      friends = theirs
      ambient = on
      awake = performance.now() + 900
    },
    lights() {
      const all = aloft.map((one): Light => {
        const { x, y, unit } = onScreen(one.at)
        return { key: one.key, item: one.item, part: one.part, age: one.age, lasts: one.lasts, x, y, r: BURST_R * one.size * unit }
      })
      show?.lanterns((item, at, tall, age) => {
        const { x, y, unit } = onScreen(at)
        all.push({ key: -1 - item, item, part: 'lantern', age, lasts: Infinity, x, y, r: (tall / 2) * unit })
      })
      return all
    },
    standing(x, y) {
      let best: { kind: GiftKind; nth: number } | null = null, near = Infinity
      const at = new THREE.Vector3(), found = new THREE.Vector3()
      waiting.each((kind, nth, place) => {
        at.set(place.x, place.y + (kind === 'firework' ? 0.3 : 0.12), place.z)
        const p = onScreen(at), away = Math.hypot((p.x - x) * (kind === 'firework' ? 1.7 : 1), p.y - y) / Math.max(15, p.unit * 0.34)
        if (away > 1 || away >= near) return
        near = away
        best = { kind, nth }
        found.copy(at)
      })
      if (!best || !town) return null
      const way = found.sub(camera.position), far = way.length()
      const ray = new THREE.Raycaster(camera.position, way.normalize(), 0.1, far - 0.25)
      return ray.intersectObjects(town.blockers, true).length ? null : best
    },
    startShow(options) {
      settle()
      control?.stop()
      show?.dispose()
      putAway()
      chosen = null
      aloft = []
      fireworks.clear()
      waiting.restore()
      town?.setLit(alight())
      // Straight on, the short way round.
      aim.theta = TURNED * 0.6 + Math.round((orbit.theta - TURNED) / (Math.PI * 2)) * Math.PI * 2
      aim.phi = TILTED
      aim.zoom = 1
      touched = false
      void fireworks.prepare()
      show = createShow(stage)
      performing = true
      control = show.start(options)
      return control
    },
    setSpring(on) {
      if (on === !!egg) return
      if (egg) {
        egg.removeFromParent()
        egg = undefined
      } else {
        egg = makeEgg({ pattern: 'petals', base: 'yolk', mark: 'cream' })
        egg.position.set(EGG.x, snowAt(EGG.x, EGG.z) + 0.03, EGG.z)
        egg.rotation.set(0.35, 0.4, -0.5, 'YXZ')
        egg.scale.setScalar(0.86)
        extras.add(egg)
      }
      renderer.shadowMap.needsUpdate = true
    },
    async openCapsule(style) {
      settle()
      if (!town) return
      const model = makeCapsule(style), g = model.group
      const from = waiting.leave('capsule', dug++, new THREE.Vector3())
      town.setLit(alight())
      front.add(g)
      // Something stirs, then it digs itself out.
      if (!calm) {
        puffs.snow(from, 0.5)
        await wait(260)
        puffs.snow(from, 0.7)
        await wait(200)
      }
      puffs.snow(from, 1.3)
      const facing = orbit.theta - 0.25
      await tween(1050, (t) => {
        const h = hold(0.46, CAPSULE_H), k = inOut(t)
        spot.copy(h.at)
        spot.y -= CAPSULE_H * 0.5 * h.scale
        arc(from, spot, k, g.position)
        g.scale.setScalar(1 + (h.scale - 1) * k)
        g.rotation.set(0.14 * k, facing - 1.2 * (1 - k), Math.sin(k * Math.PI) * 0.35, 'YXZ')
      })
      const stay = () => {
        const h = hold(0.46, CAPSULE_H)
        g.position.copy(h.at)
        g.position.y -= CAPSULE_H * 0.5 * h.scale
        g.scale.setScalar(h.scale)
      }
      await tween(420, (t) => {
        stay()
        g.rotation.z = Math.sin(t * Math.PI * 6) * 0.09 * (1 - t * 0.4)
      })
      // The sparks stay with the capsule while the camera drifts.
      spill = createPuffs(high)
      front.add(spill.points)
      playNight('glitter')
      if (!calm) spill.sparks(lift.set(0, 0, 0), 0.8)
      const mouth = () => {
        spill!.points.position.copy(g.position)
        spill!.points.position.y += CAPSULE_H * 0.62 * g.scale.y
        spill!.points.scale.copy(g.scale)
      }
      const part = tween(700, (t) => {
        stay()
        g.rotation.z = 0
        model.setOpen(outCubic(t))
        mouth()
      })
      void part
        .then(() => tween(700, () => {
          stay()
          mouth()
        }))
        // Its prediction is on the screen by now, so the empty capsule makes itself small and is gone.
        .then(() => tween(320, (t) => {
          stay()
          g.scale.multiplyScalar(Math.max(0.001, 1 - t * t))
        }))
        .then(() => {
          g.removeFromParent()
          model.dispose()
          spill?.points.removeFromParent()
          spill?.dispose()
          spill = undefined
        })
      await wait(calm ? 200 : 1000)
    },
    async storyImage(heading, link, styles = []) {
      await document.fonts.ready
      settle()
      const { w: W, h: H } = STORY, name = look?.sky ?? 'clear'
      const out = document.createElement('canvas')
      out.width = W
      out.height = H

      // Borrow the live renderer for one tall frame, then put it back before the browser paints.
      const shown = [front.visible, fireworks.group.visible, puffs.points.visible]
      const quiet = hush, words = edge
      front.visible = fireworks.group.visible = puffs.points.visible = false
      const still = { theta: TURNED * 0.7, phi: TILTED, zoom: 1 }, unit = W / 8.7
      const f: Frame = { x: W / 2, y: STORY.foot - FOOT * unit, unit }
      renderer.setPixelRatio(1)
      renderer.setSize(W, H, false)
      const d = aimCamera(scout, f, W, H, still, 0.7) + BEHIND
      const bursts = createFireworks(quality, false)
      scene.add(bursts.group)
      openAll(bursts, scout, styles, (x, y) => through(scout, x, y, W, H, d, new THREE.Vector3()))
      hush = 0.5
      edge = -2
      // The picture always shows the snow in firework light, whichever moment the bursts were caught at.
      shine({ ...bursts.light, power: Math.max(0.75, bursts.light.power) }, scout)
      snowfall.step(0, W / 2 / unit, TARGET.y + f.y / unit, H / (2 * tan), edge)
      drawSky(W, H, W / 400, f, still, performance.now())
      renderer.render(scene, scout)
      out.getContext('2d')!.drawImage(canvas, 0, 0, W, H)

      bursts.group.removeFromParent()
      ;[front.visible, fireworks.group.visible, puffs.points.visible] = shown as [boolean, boolean, boolean]
      hush = quiet
      edge = words
      resize()
      aimCamera(camera, frame, width, height, orbit, staged)
      shine(fireworks.light, camera)
      snowfall.step(0, (width / 2 / frame.unit) * orbit.zoom, TARGET.y + (frame.y / frame.unit) * orbit.zoom, (height * ratio) / (2 * tan), edge)
      drawSky(width, height, ratio, frame, orbit, performance.now())
      if (drawable) renderer.render(scene, camera)
      bursts.dispose()
      return finish(out, heading, link, NIGHTS[name])
    },
    dispose() {
      gone = true
      later = undefined
      cancelAnimationFrame(ticket)
      document.removeEventListener('visibilitychange', visible)
      watch.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('wheel', wheel)
      control?.stop()
      show?.dispose()
      putAway()
      for (const one of spare) one.dispose()
      canvas.removeEventListener('click', eat, true)
      fun.dispose()
      town?.dispose()
      waiting.dispose()
      fireworks.dispose()
      sky.dispose()
      snowfall.dispose()
      puffs.dispose()
      spill?.dispose()
      disposeEggs()
      pool.dispose()
      shadeMat.dispose()
      glowMat.dispose()
      floor.dispose()
      envTarget?.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}

/** Softness round, for the shade where the bowl's foot meets the floor and for the light that lands there. */
function poolTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(128, 128, 12, 128, 128, 128)
  for (const [at, a] of [[0, 1], [0.3, 0.86], [0.5, 0.45], [0.7, 0.16], [0.86, 0.04], [1, 0]] as const) r.addColorStop(at, `rgba(255,255,255,${a})`)
  g.fillStyle = r
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}
