import * as THREE from 'three'
import { SPARKS, type FireworkStyle, type Spark as SparkName } from '../../../shared/newyear'
import { rng } from '../../scene/util'
import { LIGHT_BLEND, rainFragment, rainVertex } from './fireworks/shaders'
import { OUTLINES, REACH, SHAPES, type Maker } from './fireworks/shapes'
import { FLASH, freshSpark, glowPool, HALO, SMOKE, sparkPool } from './fireworks/sparks'
import { GATHER, yearText } from './fireworks/year'
import type { Fireworks, Quality } from './types'

const YEAR_TEXT = '2027'
/** A breeze from the left, the same one that carries the smoke and the lanterns. */
export const BREEZE = { x: 0.14, z: 0.03 }

/** Sparks are mixed as they look on screen, so their colours are kept as they are written, not in linear light. */
const paint = Object.fromEntries(Object.entries(SPARKS).map(([name, hex]) => {
  const n = parseInt(hex.slice(1), 16)
  return [name, new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)]
})) as Record<SparkName, THREE.Vector3>
const GOLD = paint.gold, HONEY = paint.honey, WHITE = new THREE.Vector3(1, 0.93, 0.8)

type Coming = { at: number; style: FireworkStyle; to: THREE.Vector3; size: number; onOpen?: () => void }
type Outline = { stretch: [number, number]; at: THREE.Vector3; reach: number; born: number }
type Shine = { born: number; power: number; colour: THREE.Color; at: THREE.Vector3; lasts: number }

/**
 * All the sparks of all the bursts. A burst writes its sparks into a shared buffer once, and from then on every one of them
 * finds its own way from the time that has passed. The clock only moves in step(), so a pause holds each spark where it is.
 */
export function createFireworks(quality: Quality, calm: boolean): Fireworks {
  const high = quality === 'high'
  const rand = rng(20270101)
  const group = new THREE.Group()
  const u = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(BREEZE.x, BREEZE.z) }, uView: { value: new THREE.Vector2(1, 1) }, uSky: { value: new THREE.Vector3() },
    uRain: { value: 0 }, uFar: { value: 10 }, uSpan: { value: new THREE.Vector2(1, 1) }, uSize: { value: 3 },
  }
  const sparks = sparkPool(high ? 6400 : 2800, high ? 9 : 5, u, calm)
  const glows = glowPool(high ? [6, 14, 26] : [4, 8, 8], u, calm)
  const year = yearText(quality, calm, u.uView)
  group.add(glows.mesh, sparks.mesh, year.group)

  const flakes = new THREE.BufferGeometry()
  flakes.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: (high ? 260 : 130) * 3 }, rand), 3))
  const rain = new THREE.Points(flakes, new THREE.ShaderMaterial({ ...LIGHT_BLEND, vertexShader: rainVertex, fragmentShader: rainFragment, uniforms: u }))
  rain.frustumCulled = false
  rain.renderOrder = 10
  group.add(rain)

  let clock = 0, raining = false
  /** Everything is drawn for the first few frames, so the chip has met every shader before midnight. */
  let warm = 3
  let coming: Coming[] = []
  let shines: Shine[] = []
  let outlines: Outline[] = []
  const eye = new THREE.Quaternion()
  const lean = new THREE.Quaternion(), tilt = new THREE.Quaternion(), tip = new THREE.Euler()
  const maker: Maker = {
    at: new THREE.Vector3(), size: 1, born: 0, style: { shape: 'peony', main: 'gold', second: 'honey' },
    right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), back: new THREE.Vector3(0, 0, 1), main: new THREE.Vector3(), second: new THREE.Vector3(),
    rand, share: 1, thick: 1, slow: 1, spark: freshSpark(),
    put() { sparks.put(maker.spark, maker.born, rand(), maker.thick, maker.slow) },
  }
  const plain = freshSpark()
  const reset = () => {
    const { from, out, side, main, second } = maker.spark
    Object.assign(maker.spark, plain, { from, out, side, main, second })
  }
  const spot = new THREE.Vector3(), way = new THREE.Vector3(), across = new THREE.Vector3()

  const light: Fireworks['light'] = { colour: new THREE.Color('#ffd9a0'), power: 0, from: new THREE.Vector3(0, 6, 0) }

  function burst(style: FireworkStyle, at: THREE.Vector3, size: number, born: number, quiet: boolean) {
    reset()
    maker.at.copy(at)
    maker.size = size
    maker.born = born
    maker.style = style
    maker.share = (high ? 1 : 0.56) * Math.min(1.45, 0.45 + size * 0.55)
    maker.thick = Math.min(1.3, 0.55 + size * 0.45)
    maker.slow = Math.min(1.25, Math.max(0.9, 0.68 + size * 0.32))
    maker.main.copy(paint[style.main])
    maker.second.copy(paint[style.second])
    // Flat shapes look at the camera, but never quite straight at it.
    lean.copy(eye).multiply(tilt.setFromEuler(tip.set((rand() - 0.5) * 0.3, (rand() < 0.5 ? -1 : 1) * (0.14 + rand() * 0.2), (rand() - 0.5) * 0.2)))
    maker.right.set(1, 0, 0).applyQuaternion(lean)
    maker.up.set(0, 1, 0).applyQuaternion(lean)
    maker.back.set(0, 0, 1).applyQuaternion(lean)
    const reach = REACH * size
    outlines = outlines.filter((o) => {
      if (born - o.born < 0.95) return true
      if (born - o.born < 2.6 && o.at.distanceTo(at) < (o.reach + reach) * 0.95) sparks.hurry(o.stretch, o.born, born, 0.34)
      else return born - o.born < 2.6
      return false
    })
    const s = maker.spark
    s.from.copy(at)
    s.main.copy(maker.main)
    s.second.copy(maker.second)
    sparks.claim(ROOM[style.shape] * maker.share + 24, clock)
    SHAPES[style.shape](maker)
    sparks.seal()
    if (OUTLINES.has(style.shape)) outlines.push({ stretch: sparks.stretch, at: at.clone(), reach, born })

    glows.put(HALO, at, born, style.shape === 'willow' ? 3.2 : 2, reach * (high ? 2.1 : 1.7), 0.34 + 0.06 * size, maker.main, rand())
    if (!calm) {
      spot.copy(maker.main).lerp(WHITE, 0.72)
      glows.put(FLASH, at, born, 0.4, reach * 0.95, 0.95, spot, rand())
      const puffs = high ? 2 : 1
      for (let i = 0; i < puffs; i++) {
        way.set((rand() - 0.5) * 0.9, (rand() - 0.4) * 0.8, (rand() - 0.5) * 0.4).multiplyScalar(reach).add(at)
        glows.put(SMOKE, way, born + 0.05, 5.5 + rand() * 2.5, reach * (0.9 + rand() * 0.4), 0.2, maker.main, rand(), BREEZE.x * 1.6, 0.03, 0)
      }
    }
    if (!quiet) shine(style, at, size, born)
  }

  function shine(style: FireworkStyle, at: THREE.Vector3, size: number, born: number) {
    shines.push({ born, power: Math.min(1.7, 0.6 + size * 0.7) * (calm ? 0.5 : 1), colour: new THREE.Color(SPARKS[style.main]).lerp(new THREE.Color(SPARKS[style.second]), 0.2), at: at.clone(), lasts: style.shape === 'willow' ? 1.2 : 0.8 })
  }

  /** The way up: a bright head on a slightly wavering path, and a tail that sputters gold. */
  function rocket(from: THREE.Vector3, to: THREE.Vector3, rise: number, size: number, colour: THREE.Vector3) {
    reset()
    maker.thick = maker.slow = 1
    const s = maker.spark
    maker.born = clock
    // The same path every spark takes, solved backwards: it arrives in time and nearly out of breath.
    const drag = 1.5 / rise, fall = 0.9, e = (1 - Math.exp(-1.5)) / drag, sunk = rise - e
    way.copy(to).sub(from)
    way.x -= u.uWind.value.x * sunk
    way.y += fall * sunk
    way.z -= u.uWind.value.y * sunk
    way.divideScalar(e)
    across.set(way.y, -way.x, way.z * 0.3).setLength(way.length())
    const sway = (0.012 + rand() * 0.012) * (rand() < 0.5 ? -1 : 1), swaySpeed = (Math.PI * (2 + Math.floor(rand() * 2))) / rise
    const tail = Math.round((high ? 84 : 36) * Math.min(1, 0.5 + size * 0.4))
    sparks.claim(tail + 3, clock)
    s.from.copy(from)
    s.out.copy(way)
    s.side.copy(across)
    s.main.copy(HONEY).lerp(WHITE, 0.4)
    s.second.copy(colour)
    // It goes out a moment before the burst, as real ones do.
    Object.assign(s, { drag, fall, sway, swaySpeed, life: rise * 1.02, trail: 0.2, wide: 0.034 + 0.008 * size, grain: 0.2, change: 2 })
    maker.put()
    // A second, longer trail of glowing dust behind the bright one.
    s.main.copy(GOLD)
    Object.assign(s, { trail: 0.8, wide: 0.02 + 0.006 * size, grain: 0.7 })
    maker.put()
    s.main.copy(GOLD)
    s.second.copy(paint.ember)
    for (let i = 0; i < tail; i++) {
      const t = rise * (0.02 + 0.9 * ((i + rand()) / tail)), f = 1 - Math.exp(-drag * t), turn = sway * Math.sin(swaySpeed * t)
      s.from.copy(from).addScaledVector(way, (Math.cos(turn) * f) / drag).addScaledVector(across, (Math.sin(turn) * f) / drag)
      s.from.x += u.uWind.value.x * (t - f / drag)
      s.from.y -= fall * (t - f / drag)
      s.delay = t
      s.out.set((rand() - 0.5) * 1.3, -0.4 - rand() * 1.4, (rand() - 0.5) * 0.8)
      Object.assign(s, { drag: 3.2, fall: 0.5, sway: 0, trail: 0.14 + rand() * 0.16, wide: 0.004 + rand() * rand() * 0.012, life: 0.25 + rand() * rand() * 1, grain: 0, glitter: 1, change: 0.55 })
      maker.put()
    }
    sparks.seal()
  }

  /** Glitter that drips off the numerals while they burn. */
  function drip(points: Float32Array, count: number, at: THREE.Vector3, width: number, hold: number) {
    reset()
    maker.thick = maker.slow = 1
    const s = maker.spark, n = high ? 288 : 112
    maker.born = clock
    sparks.claim(n, clock)
    s.main.copy(GOLD)
    s.second.copy(paint.ember)
    for (let i = 0; i < n; i++) {
      const p = Math.floor(rand() * count) * 3
      s.from.copy(at).addScaledVector(maker.right, points[p]! * width).addScaledVector(maker.up, points[p + 1]! * width)
      s.out.set((rand() - 0.5) * 0.3, rand() * 0.25, (rand() - 0.5) * 0.3)
      Object.assign(s, { delay: GATHER * 0.6 + rand() * hold, drag: 2.2, fall: 0.55 + rand() * 0.5, trail: 0.2, wide: 0.01 + rand() * 0.007, life: 0.8 + rand() * 1.3, glitter: 1, change: 0.6 })
      maker.put()
    }
    sparks.seal()
  }

  return {
    group,
    light,
    async prepare() {
      await year.prepare(YEAR_TEXT)
      // The chip gets to see them too.
      warm = 3
    },
    launch({ style, from, to, rise, size, onOpen }) {
      const seconds = Math.max(0.05, rise / 1000)
      if (!calm) rocket(from, to, seconds, size, paint[style.main])
      coming.push({ at: clock + seconds, style, to: to.clone(), size, onOpen })
    },
    open(style, at, size, quiet = false) {
      burst(style, at, size, clock, quiet)
    },
    write(text, at, width, hold) {
      if (!text) return year.release()
      const { points, count } = year.write(text, at, width, hold / 1000)
      maker.right.set(1, 0, 0).applyQuaternion(eye)
      maker.up.set(0, 1, 0).applyQuaternion(eye)
      if (calm) return
      drip(points, count, at, width, hold / 1000)
      glows.put(HALO, at, clock, 1.6, width * 0.55, 0.42, GOLD, rand())
      glows.put(FLASH, at, clock, 0.4, width * 0.3, 1, WHITE, rand())
      shine({ shape: 'willow', main: 'gold', second: 'honey' }, at, 1.4, clock)
    },
    rain(on) {
      raining = on
    },
    step(dt, camera, pixelHeight) {
      clock += dt
      camera.getWorldQuaternion(eye)
      for (const c of coming) if (c.at <= clock) {
        burst(c.style, c.to, c.size, c.at, false)
        c.onOpen?.()
      }
      if (coming.some((c) => c.at <= clock)) coming = coming.filter((c) => c.at > clock)

      const written = year.step(dt, camera)
      const falling = u.uRain.value
      u.uRain.value += Math.max(-dt / 2.5, Math.min(dt / 2.5, (raining ? 1 : 0) - falling))
      u.uTime.value = clock
      u.uView.value.set(pixelHeight * camera.aspect, pixelHeight)
      const far = camera.position.length(), half = Math.tan((camera.fov * Math.PI) / 360)
      u.uFar.value = far
      u.uSpan.value.set(half * far * camera.aspect, half * far)
      u.uSize.value = Math.max(2.2, pixelHeight / 240)

      // Light on the town: what burns now, then smoothed, so however many go off it swells and sinks and never blinks.
      let sum = written * 0.55, r = written * 0.55, g = written * 0.36, b = written * 0.13
      spot.set(0, 0, 0)
      let place = 0
      if (shines.length && clock - shines[0]!.born > 5) shines.shift()
      for (const s of shines) {
        const w = s.power * Math.exp(-Math.max(0, clock - s.born) / s.lasts)
        sum += w; r += w * s.colour.r; g += w * s.colour.g; b += w * s.colour.b
        spot.addScaledVector(s.at, w)
        place += w
      }
      const want = 1.5 * (1 - Math.exp(-sum * 1.05))
      light.power += (want - light.power) * (1 - Math.exp(-dt / (want > light.power ? 0.09 : 0.9)))
      if (sum > 0.02) {
        const k = 1 - Math.exp(-dt / 0.16)
        light.colour.r += (r / sum - light.colour.r) * k
        light.colour.g += (g / sum - light.colour.g) * k
        light.colour.b += (b / sum - light.colour.b) * k
      }
      if (place > 0.02) light.from.lerp(spot.divideScalar(place), 1 - Math.exp(-dt / 0.2))
      u.uSky.value.set(light.colour.r, light.colour.g, light.colour.b).multiplyScalar(light.power * 0.55)

      if (warm) warm--
      const first = warm > 0
      sparks.mesh.visible = sparks.trim(clock, first)
      glows.mesh.visible = glows.trim(clock, first)
      rain.visible = u.uRain.value > 0 || first
      year.group.visible = year.busy || first
      // After a long quiet time the clock starts over, so it never grows too big for the chip to tell moments apart.
      if (clock > 900 && !coming.length && !sparks.mesh.visible && !glows.mesh.visible && !rain.visible) {
        clock = 0
        shines = []
        outlines = []
        sparks.clear()
        glows.clear()
      }
    },
    clear() {
      coming = []
      shines = []
      outlines = []
      raining = false
      u.uRain.value = light.power = 0
      sparks.clear()
      glows.clear()
      year.clear()
    },
    dispose() {
      group.removeFromParent()
      sparks.dispose()
      glows.dispose()
      year.dispose()
      flakes.dispose()
      rain.material.dispose()
    },
  }
}

/** The most sparks each shape sends off, so its room is the right size. */
const ROOM: Record<FireworkStyle['shape'], number> = { peony: 146, willow: 84, palm: 330, ring: 196, heart: 250, star: 236, bloom: 272, spiral: 70, crackle: 392, egg: 238 }
