import * as THREE from 'three'
import { type FireworkStyle, type LanternStyle, PAPERS } from '../../../shared/newyear'
import { type Burst, COUNT, type Cue, LEAST_GAP, type Lift, OPENING, type ShowItem, type ShowPlan } from '../plan'
import { hold, loadMusic, music, playNight } from '../sound'
import { LIGHT_BLEND } from './fireworks/shaders'
import { REACH } from './fireworks/shapes'
import { GATHER } from './fireworks/year'
import { makeLantern } from './gifts'
import type { Fireworks, LanternModel, Quality, ShowControl, ShowOptions, Town } from './types'
import { TOWER } from './world/layout'

export type ShowStage = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; fireworks: Fireworks; town: () => Town | undefined
  calm: boolean; quality: Quality
  /** The plan's sky box in the world. */
  skyPoint(x: number, y: number, out: THREE.Vector3): THREE.Vector3
  /** Where the nth one stood in the snow. It is gone from there now. */
  leave(kind: 'firework' | 'lantern', nth: number, out: THREE.Vector3): THREE.Vector3
  /** The camera of the show, or the everyday one. */
  setView(show: boolean, ms: number): void
  /** 0 to 1: how far the world steps back for the fireworks. */
  setHush(v: number): void
  /** A friend's firework has just opened there. */
  opened(item: number, part: 'gift' | 'echo' | 'finale', style: FireworkStyle, at: THREE.Vector3, size: number): void
}

/** A moment of the show. `must` ones happen even when they are skipped over. `brings` is the gift it sends up, or the first of the finale. */
type Moment = { at: number; run: () => void; must?: true; brings?: number | 'finale' }

const GOLDEN: FireworkStyle = { shape: 'peony', main: 'gold', second: 'honey' }
/** The rocket that carries the year climbs for this long, up from behind the clock tower. */
const YEAR_RISE = 1150
/** Without gifts, the show waits here with gold in the air. */
const WAIT = OPENING.gifts - 1500
/** After a skip the next one comes this quickly. */
const SOON = 780

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export function createShow(stage: ShowStage): { start(options: ShowOptions): ShowControl; readonly on: boolean; step(dt: number, now: number): void; dispose(): void; /** Every lantern in the sky: whose it is, where, how tall and since when. */ lanterns(each: (item: number, at: THREE.Vector3, tall: number, age: number) => void): void } {
  const { fireworks, calm } = stage
  const lanterns = createLanterns(stage)
  const spot = new THREE.Vector3(), ground = new THREE.Vector3(), other = new THREE.Vector3()

  let on = false, paused = false
  let options: ShowOptions | undefined
  /** Milliseconds from the stroke on the plan's clock, which jumps when something is skipped, and time really played, which never does. */
  let t = 0, played = 0, last = 0
  let moments: Moment[] = [], turn = 0
  let items: readonly ShowItem[] = [], plan: ShowPlan | undefined
  let cue: Cue | null = null
  /** Gifts that are in the air or were shown. Their cue comes when they open. */
  const up = new Set<number>()
  /** When the last of the rockets in the air will open, on the clock that never jumps: skipping must not bring flashes closer together. */
  let lastOpen = -1e9
  let gold = 0, golds = 0, eager = false

  const show = (next: Cue | null) => {
    if (cue === next) return
    cue = next
    options?.on.cue(next)
  }
  const nth = (item: number, kind: ShowItem['kind']) => { let n = 0; for (let i = 0; i < item; i++) if (items[i]!.kind === kind) n++; return n }
  /** So the same sound never comes twice in quite the same voice. */
  const vary = (n: number, by: number) => 1 + (((n * 0.61803) % 1) - 0.5) * by

  function heard(style: FireworkStyle, x: number, size: number, soft = 1) {
    const pan = x * 0.55, n = Math.round(played)
    // Light comes first. The bigger and nearer, the deeper.
    const delay = 0.05 + 0.09 * clamp(1.4 - size, 0, 1)
    if (size > 0.95 && !calm) playNight('boom', { gain: clamp(0.5 + size * 0.36, 0, 1) * soft, rate: (1.16 - size * 0.14) * vary(n, 0.12), pan, delay })
    else playNight('boomFar', { gain: clamp(0.3 + size * 0.5, 0, 0.9) * soft, rate: (1.2 - size * 0.2) * vary(n, 0.16), pan, delay })
    if (style.shape === 'crackle') playNight('crackle', { gain: 0.35 + size * 0.35, rate: vary(n, 0.1), pan, delay: 0.8 })
    if (style.shape === 'willow' || style.shape === 'palm') playNight('glitter', { gain: 0.22 + size * 0.2, rate: vary(n, 0.1), pan, delay: 1 })
  }

  /** Fits a burst to this screen: never taller than the free sky nor over its sides, and small ones a little further off. Fills `spot` and returns the size. */
  function place(b: Burst) {
    const high = stage.skyPoint(0, 1, spot).distanceTo(stage.skyPoint(0, 0, other)), size = Math.min(b.size, high / 2 / REACH + 0.6)
    const { camera } = stage, e = camera.matrixWorld.elements
    stage.skyPoint(b.x, b.y, spot).sub(camera.position)
    if (b.part === 'gift') {
      const deep = -(spot.x * e[8]! + spot.y * e[9]! + spot.z * e[10]!), side = spot.x * e[0]! + spot.y * e[1]! + spot.z * e[2]!
      const room = Math.max(0, Math.tan((camera.fov * Math.PI) / 360) * deep * camera.aspect - size * REACH * 1.06)
      other.set(e[0]!, e[1]!, e[2]!)
      spot.addScaledVector(other, clamp(side, -room, room) - side)
    } else if (size < 1) spot.multiplyScalar(1 + (1 - size) * 0.4)
    spot.add(camera.position)
    return size
  }

  function launch(b: Burst) {
    const rise = Math.max(60, b.at - t), size = place(b)
    const fire = b.item < 0 ? 97 + Math.round(b.x * 9) : nth(b.item, 'firework')
    stage.leave('firework', fire, ground)
    ground.y += 0.18
    lastOpen = Math.max(lastOpen, played + rise)
    const great = b.item < 0 && b.size > 1.2
    if (!calm && (b.part === 'gift' || great)) playNight('whistle', { gain: 0.2 + 0.18 * b.size, rate: vary(b.at, 0.24), pan: b.x * 0.4 })
    const mine = plan, there = spot.clone()
    fireworks.launch({
      style: b.style, from: ground, to: spot, rise, size,
      onOpen() {
        if (!on || plan !== mine) return
        heard(b.style, b.x, b.size, b.part === 'finale' && !great ? 0.72 : 1)
        if (b.item >= 0 && b.part !== 'year') stage.opened(b.item, b.part, b.style, there, size)
        if (b.part !== 'gift' || t >= mine!.finaleAt - 1200) return
        const c = mine!.cues.find((one) => one.item === b.item)
        if (c && t < c.until) show(c)
      },
    })
    if (b.part === 'gift') up.add(b.item)
  }

  function lift(l: Lift) {
    const item = items[l.item]!
    if (item.kind !== 'lantern') return
    stage.leave('lantern', nth(l.item, 'lantern'), ground)
    lanterns.add(l.item, item.style, ground, stage.skyPoint(l.x, l.y, spot))
    playNight('lift', { gain: 0.55, rate: vary(l.at, 0.16), pan: l.x * 0.4 })
    up.add(l.item)
  }

  /** The stroke: gold opens over the town and its sparks spell the year. */
  function writeYear() {
    const wide = stage.skyPoint(1, 0.55, spot).distanceTo(stage.skyPoint(-1, 0.55, other))
    const high = stage.skyPoint(0, 1, spot).distanceTo(stage.skyPoint(0, 0, other))
    fireworks.write('2027', yearSpot(), Math.min(wide * 1.07, high * 1.75), OPENING.year.until - OPENING.year.at - GATHER * 1000)
  }
  const yearSpot = () => stage.skyPoint(0, 0.58, spot)

  /** Puts moments in line, those of the same time in the order given. */
  function line(more: Moment[]) {
    moments = [...moments.slice(turn), ...more].sort((a, b) => a.at - b.at)
    turn = 0
  }

  function opening(lead: number) {
    const o = options!.on
    const count: Moment[] = []
    for (let n = Math.min(COUNT, Math.floor(lead / 1000)); n > 0; n--) {
      count.push({ at: -n * 1000, run() {
        // A tab that slept through part of the countdown picks it up where it is now.
        if (t + n * 1000 > 900) return
        o.count(n)
        playNight('tick', { gain: n > 3 ? 0.45 : 0.8, rate: n > 3 ? 1 : 1.12 })
      } })
    }
    const rise = Math.min(YEAR_RISE, lead)
    line([
      ...(lead > 0 ? [{ at: -lead, run: () => o.part('count') }] : []),
      ...count,
      { at: Math.max(-lead, -3400), run: () => stage.setHush(1), must: true },
      { at: -rise, must: true, run() {
        stage.town()?.setMood('show')
        const left = -t
        lastOpen = played + left
        if (left < 200) return fireworks.open(GOLDEN, yearSpot(), 1.8)
        if (!calm) playNight('whistle', { gain: 0.42 })
        fireworks.launch({ style: GOLDEN, from: ground.set(TOWER.x + 0.12, 0.9, TOWER.z - 0.75), to: yearSpot(), rise: left, size: 1.8 })
      } },
      { at: 0, run() {
        stage.town()?.setClock(0)
        // Everyone is up.
        stage.town()?.setLit(40)
        o.count(0)
        o.part('year')
        writeYear()
        heard(GOLDEN, 0, 1.5)
      } },
      ...OPENING.bells.map((at, n): Moment => ({ at, run() {
        stage.town()?.toll()
        playNight('bell', { gain: 1 - n * 0.12 })
      } })),
      { at: 1500, run: () => playNight('cheer', { gain: 0.8 }) },
      { at: 2600, run: () => stage.setHush(0.85), must: true },
      { at: OPENING.year.until, run: () => playNight('glitter', { gain: 0.6 }) },
      { at: OPENING.year.until + 200, run: () => fireworks.rain(true) },
    ])
  }

  function program(p: ShowPlan) {
    const finaleAt = p.finaleAt - 1100
    const great = p.bursts.slice(-3)[0]!.at, first = p.bursts.find((b) => b.part === 'finale')
    line([
      { at: WAIT + 60, must: true, run() {
        options!.on.part('gifts')
        music(true, 2.5)
      } },
      { at: OPENING.gifts + 900, run: () => fireworks.rain(false), must: true },
      ...p.bursts.map((b): Moment => ({ at: b.at - b.rise, run: () => launch(b), brings: b.part === 'gift' ? b.item : b === first ? 'finale' : undefined })),
      ...p.lifts.map((l): Moment => ({ at: l.at, run: () => lift(l), brings: l.item })),
      ...p.cues.flatMap((c): Moment[] => [
        // A firework brings its own cue as it opens. A lantern's comes by the clock.
        ...(items[c.item]!.kind === 'lantern' ? [{ at: c.at, run: () => { if (up.has(c.item)) show(c) } }] : []),
        { at: c.until, run: () => { if (cue === c) show(null) } },
      ]),
      { at: finaleAt, must: true, run() {
        show(null)
        stage.setHush(1)
        options!.on.part('finale')
      } },
      { at: great + 300, run: () => fireworks.rain(true), must: true },
      { at: great + 1500, run: () => playNight('cheer', { gain: 1 }) },
      { at: p.end - 3400, run: () => fireworks.rain(false), must: true },
      { at: p.end, must: true, run() {
        stage.setHush(0.55)
        music(false, 6)
        options!.on.part('end')
      } },
    ])
  }

  /**
   * Moves the plan's clock on. What lies between is dropped, except what must happen and what we are going to,
   * which sets off at once and has the time that is left to get there.
   */
  function jump(to: number, target: number | 'finale') {
    if (to <= t) return
    t = to
    while (turn < moments.length && moments[turn]!.at <= to) {
      const m = moments[turn++]!
      if (m.must || m.brings === target) m.run()
    }
  }
  /** Late enough for a rocket that sets off now, and never sooner after the last flash than the plan allows. */
  const lead = () => Math.max(SOON, lastOpen + LEAST_GAP - played)

  function toFinale() {
    if (!on || t < 0) return
    if (!plan) return void (eager = true)
    const first = plan.bursts.find((b) => b.part === 'finale')!
    if (t >= first.at - first.rise) return
    show(null)
    fireworks.write('', spot, 0, 0)
    jump(first.at - lead(), 'finale')
  }

  function toNext() {
    if (!on || !plan || t < 0) return
    const c = plan.cues.find((one) => one.at > t && one !== cue)
    if (!c) return toFinale()
    show(null)
    fireworks.write('', spot, 0, 0)
    // One that is already on its way only has to arrive.
    if (!up.has(c.item)) jump(c.at - lead(), c.item)
    else if (items[c.item]!.kind === 'lantern') jump(c.at - 350, c.item)
  }

  const control: ShowControl = {
    feed(list, next) {
      if (!on || plan) return
      items = list
      plan = next
      program(next)
      if (eager) toFinale()
    },
    pause() {
      if (!on || paused) return
      paused = true
      hold(true)
    },
    resume() {
      if (!on || !paused) return
      paused = false
      hold(false)
    },
    get paused() { return paused },
    next: toNext,
    finale: toFinale,
    stop() {
      if (!on) return
      show(null)
      on = false
      // Left while paused, the page would stay silent for good.
      if (paused) hold(false)
      paused = false
      fireworks.clear()
      // Watched to the end, the lanterns are still there far up when the page comes back, and drift out of sight.
      lanterns.leave(plan && t >= plan.finaleAt ? 14 : 1.2)
      music(false, 0.8)
      stage.town()?.setMood('calm')
      stage.setHush(0)
      stage.setView(false, 1300)
    },
  }

  return {
    get on() { return on },
    start(next) {
      control.stop()
      lanterns.clear()
      options = next
      on = true
      paused = eager = false
      items = []
      plan = undefined
      up.clear()
      moments = []
      turn = played = last = golds = 0
      gold = 700
      lastOpen = -1e9
      t = -Math.max(0, next.lead)
      stage.setHush(next.lead > 3400 ? 0.4 : 1)
      stage.setView(true, clamp(next.lead * 0.55, 900, 4200))
      opening(-t)
      void loadMusic()
      return control
    },
    step(dt, now) {
      const real = last ? now - last : dt * 1000
      last = now
      if (!on) lanterns.step(dt)
      if (!on || paused) return
      const was = t
      // The countdown keeps real time, so the stroke is never late. From then on nothing may be missed, so the clock follows the frames.
      t = t < 0 ? Math.min(t + Math.max(0, real), real > 250 ? 0 : Infinity) : t + dt * 1000
      if (!plan && t > WAIT) t = Math.max(was, WAIT)
      played += dt * 1000
      if (t < 0) stage.town()?.setClock(-t)
      while (on && turn < moments.length && moments[turn]!.at <= t) moments[turn++]!.run()

      // The gifts are late: small golden ones keep the sky company.
      if (on && !plan && t >= WAIT) {
        gold -= dt * 1000
        if (gold <= 0) {
          const x = [-0.5, 0.6, 0.08, -0.72, 0.36][golds % 5]!, y = [0.6, 0.76, 0.5, 0.84, 0.66][golds % 5]!, size = 0.44 + (golds % 3) * 0.08
          const style: FireworkStyle = { shape: golds % 3 === 1 ? 'willow' : 'peony', main: golds % 2 ? 'honey' : 'gold', second: 'gold' }
          golds++
          gold = 2300 + (golds % 3) * 500
          lastOpen = Math.max(lastOpen, played + 900)
          fireworks.launch({ style, from: ground.set(x * 0.8, 0.8, -1.8), to: stage.skyPoint(x, y, spot), rise: 900, size, onOpen: () => { if (on) heard(style, x, size, 0.8) } })
        }
      }
      lanterns.step(dt)
    },
    lanterns: lanterns.each,
    dispose() {
      control.stop()
      lanterns.dispose()
    },
  }
}

/** A lantern on its way, or already a point of light. Time is in seconds since it left the snow, and below 0 while it is being lit. */
type Afloat = { item: number; model?: LanternModel; from: THREE.Vector3; to: THREE.Vector3; age: number; seed: number; colour: THREE.Vector3; form: number; /** Seconds since it began to turn into a point. */ far?: number }
const LANTERN_TALL = 0.62
/** Seconds it glows in the snow before it leaves. The plan's time for it is when it leaves, so this comes off the climb. */
const LIGHTING = 0.5
const FORMS: LanternStyle['form'][] = ['sky', 'globe', 'star', 'house']

/** The lanterns are the real models while they are near. High up, where they are a few pixels tall, they become points of the same size and colour. */
function createLanterns({ scene, camera, calm, quality }: ShowStage) {
  const MOST = 64
  const near = quality === 'high' ? 9 : 4
  const group = new THREE.Group()
  const at = new Float32Array(MOST * 4), look = new Float32Array(MOST * 4), flame = new Float32Array(MOST * 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const attributes = [new THREE.InstancedBufferAttribute(at, 4), new THREE.InstancedBufferAttribute(look, 4), new THREE.InstancedBufferAttribute(flame, 2)]
  ;['aAt', 'aLook', 'aFlame'].forEach((name, i) => geometry.setAttribute(name, attributes[i]!.setUsage(THREE.DynamicDrawUsage)))
  geometry.instanceCount = 0
  const material = new THREE.ShaderMaterial({ ...LIGHT_BLEND, vertexShader: lanternVertex, fragmentShader: lanternFragment })
  const points = new THREE.Mesh(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 9
  group.add(points)
  scene.add(group)

  let all: Afloat[] = [], clock = 0, going = 0, gone = 0
  const where = new THREE.Vector3()
  const land = (one: Afloat) => {
    one.model?.group.removeFromParent()
    one.model?.dispose()
    one.model = undefined
  }

  return {
    add(item: number, style: LanternStyle, from: THREE.Vector3, to: THREE.Vector3) {
      if (all.length >= MOST) return
      const model = makeLantern(style)
      model.group.visible = false
      model.group.traverse((o) => { o.castShadow = false })
      group.add(model.group)
      const c = parseInt(PAPERS[style.paper].slice(1), 16), n = all.length
      const start = from.clone()
      start.y += LANTERN_TALL * 0.55
      // Without movement it is simply there, a little below its place.
      if (calm) start.copy(to).setY(to.y - 0.5)
      all.push({ item, model, from: start, to: to.clone(), age: -LIGHTING, seed: (n * 0.61803) % 1, colour: new THREE.Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255), form: FORMS.indexOf(style.form) })
      // Too many up close for this chip: the highest becomes a point early.
      const close = all.filter((one) => one.model && one.far === undefined)
      if (close.length > near) close[0]!.far = 0
    },
    step(dt: number) {
      if (!all.length) return
      clock += dt
      if (going && (gone += dt) >= going) return this.clear()
      // The camera comes closer again, so they move off, or they would hang large over the page.
      const left = going ? 1 - smooth(0.25 * going, going, gone) : 1, away = going ? 1 - 0.66 * smooth(0, 1.1, gone) : 1
      all.forEach((one, i) => {
        one.age += dt
        const a = Math.max(0, one.age), lit = smooth(-LIGHTING, 0.35, one.age)
        // A slow start, a steady climb, and hardly any movement at the top.
        const climb = 1 - Math.exp(-0.3 * (a * a) / (a + 0.9)), free = Math.min(1, a / 2.2) * (calm ? 0.25 : 1)
        const s = one.seed * 40, swing = Math.sin(a * 0.85 + s) * 0.13 + Math.sin(a * 0.37 + s * 2) * 0.16
        const x = one.from.x + (one.to.x - one.from.x) * climb + swing * free
        const y = one.from.y + (one.to.y - one.from.y) * climb + Math.sin(a * 0.6 + s) * 0.05 * free
        const z = one.from.z + (one.to.z - one.from.z) * climb + Math.cos(a * 0.7 + s) * 0.08 * free
        // It comes towards us while its wish is read, and is small by the time it is far up.
        const size = (1.1 + 0.95 * smooth(0.4, 2.8, a)) * (1 - 0.73 * smooth(0.5, 1, climb)) * (calm ? 0.7 + 0.3 * lit : 1) * away
        // The point comes up inside the model, and then the model shrinks away behind it.
        if (one.model && (one.far !== undefined || climb > 0.96 || going)) one.far = (one.far ?? 0) + dt
        if (one.model && one.far! > 1) land(one)
        const point = one.model ? smooth(0, 0.6, one.far ?? 0) : 1
        if (one.model) {
          const g = one.model.group
          g.visible = true
          g.position.set(x, y, z)
          g.scale.setScalar(size * (1 - 0.98 * smooth(0.55, 1, one.far ?? 0)))
          // A star is flat, so it swings to and fro and never shows only its edge. The others turn right round.
          const turn = FORMS[one.form] === 'star' ? Math.atan2(camera.position.x - x, camera.position.z - z) + Math.sin(a * 0.5 + s) * 0.65 : s + a * 0.22 * free
          g.rotation.set(0.05 * free, turn, -Math.cos(a * 0.85 + s) * 0.09 * free)
          one.model.setGlow(lit)
        }
        at.set([x, y, z, size * LANTERN_TALL * 0.5], i * 4)
        look.set([one.colour.x, one.colour.y, one.colour.z, point], i * 4)
        flame.set([left * lit * (0.9 + 0.1 * Math.sin(clock * (5 + one.seed * 3) + s)), one.form], i * 2)
      })
      for (const a of attributes) a.needsUpdate = true
      geometry.instanceCount = all.length
    },
    each(tell: (item: number, at: THREE.Vector3, tall: number, age: number) => void) {
      // On their way out they are only scenery.
      if (!going) all.forEach((one, i) => { if (one.age > 0) tell(one.item, where.set(at[i * 4]!, at[i * 4 + 1]!, at[i * 4 + 2]!), at[i * 4 + 3]! * 2, one.age) })
    },
    /** They fade out over this many seconds. */
    leave(seconds: number) {
      going = seconds
      gone = 0
    },
    clear() {
      all.forEach(land)
      all = []
      going = 0
      geometry.instanceCount = 0
    },
    dispose() {
      this.clear()
      group.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}

const lanternVertex = `
  attribute vec4 aAt, aLook;
  attribute vec2 aFlame;
  varying vec2 vAt;
  varying vec4 vLook;
  varying vec2 vFlame;
  void main() {
    vAt = position.xy * 5.;
    vLook = aLook;
    vFlame = aFlame;
    vec4 at = viewMatrix * vec4(aAt.xyz, 1.);
    at.xy += position.xy * aAt.w * 5.;
    gl_Position = projectionMatrix * at;
  }`

/** A soft halo, and for those far away the lantern itself: brightest low down, where the flame is. */
const lanternFragment = `
  precision highp float;
  varying vec2 vAt;
  varying vec4 vLook;
  varying vec2 vFlame;
  void main() {
    float d = length(vAt), halo = max(0., 1. - d / 5.);
    vec2 p = vAt;
    float body = vFlame.y < .5 ? max(abs(p.x) - .1 * p.y - .58, abs(p.y) - .9)
      : vFlame.y < 1.5 ? length(p) - .86
      : vFlame.y < 2.5 ? length(p) - .55 - .32 * pow(abs(cos(atan(p.x, p.y) * 2.5)), 3.)
      : max(abs(p.x) - .6, max(abs(p.y) - .85, abs(p.x) + p.y - 1.05));
    float ink = smoothstep(.22, -.22, body) * vLook.a;
    vec3 hot = mix(vLook.rgb, vec3(1., .86, .55), .35);
    vec3 light = vLook.rgb * vec3(1., .72, .45) * halo * halo * halo * .34 + hot * ink * mix(.62, 1.1, smoothstep(.9, -.8, p.y));
    light = min(light * vFlame.x, 1.);
    gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
  }`
