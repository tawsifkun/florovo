import * as THREE from 'three'
import { glowFragment, glowVertex, LIGHT_BLEND, sparkFragment, sparkVertex } from './shaders'

/** Everything the graphics chip must know to fly one spark from birth to ash by itself. */
export type Spark = {
  from: THREE.Vector3
  /** Seconds after the burst before it is born. */
  delay: number
  /** Speed at birth, and the direction it would curl towards (as long as `out`), by `spin` radians in all. */
  out: THREE.Vector3; side: THREE.Vector3; spin: number
  life: number
  /** How hard the air holds it back, and how fast it sinks once it has been stopped. */
  drag: number; fall: number
  /** How many seconds of its path stay lit behind it, and half its width in world units. */
  trail: number; wide: number
  main: THREE.Vector3; second: THREE.Vector3
  /** Share of its life at which `main` turns into `second`. Above 1 never. */
  change: number
  /** A wavering path: how far, in radians, and how fast. */
  sway: number; swaySpeed: number
  /** 0 to 1: how much the trail breaks up into grains, and how much the spark flickers at the end. */
  grain: number; glitter: number
}
export const freshSpark = (): Spark => ({
  from: new THREE.Vector3(), delay: 0, out: new THREE.Vector3(), side: new THREE.Vector3(), spin: 0, life: 1, drag: 2, fall: 0.4, trail: 0.4, wide: 0.02,
  main: new THREE.Vector3(1, 1, 1), second: new THREE.Vector3(1, 1, 1), change: 2, sway: 0, swaySpeed: 0, grain: 0, glitter: 0,
})

const FLOATS = 28
const NAMES = ['aFrom', 'aOut', 'aSide', 'aHow', 'aMain', 'aSecond', 'aWave']
/** Room is handed out in blocks of this many. */
const BLOCK = 16

/** A strip of `pieces` pieces for the trail, and a square for the glow at the head. See sparkVertex. */
export function strokeGeometry(pieces: number) {
  const at: number[] = [], index: number[] = []
  for (let i = 0; i <= pieces; i++) at.push(i / pieces, -1, 0, i / pieces, 1, 0)
  for (let i = 0; i < pieces; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  const n = pieces * 2 + 2
  at.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1)
  index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.instanceCount = 0
  return g
}

/** One buffer for every spark there is. Each burst claims a stretch of it, writes it once, and never touches it again. */
export function sparkPool(most: number, pieces: number, uniforms: Record<string, THREE.IUniform>, calm: boolean) {
  const blocks = Math.ceil(most / BLOCK)
  const data = new Float32Array(blocks * BLOCK * FLOATS)
  const buffer = new THREE.InstancedInterleavedBuffer(data, FLOATS).setUsage(THREE.DynamicDrawUsage)
  const geometry = strokeGeometry(pieces)
  NAMES.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  const material = new THREE.ShaderMaterial({ ...LIGHT_BLEND, vertexShader: sparkVertex, fragmentShader: sparkFragment, uniforms, defines: calm ? { CALM: '' } : {} })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 12
  /** When each block is free again. */
  const until = new Float64Array(blocks)
  let next = 0, end = 0, last = 0, first = 0

  return {
    mesh,
    /** Makes room for `n` sparks. With none left, the ones nearest their end give way. */
    claim(n: number, now: number) {
      const need = Math.min(blocks, Math.ceil(n / BLOCK))
      let best = 0, least = Infinity
      for (let i = 0, run = 0; i < blocks; i++) {
        run = until[i]! <= now ? run + 1 : 0
        if (run === need) { best = i - need + 1; least = -Infinity; break }
      }
      if (least === Infinity) {
        for (let i = 0; i + need <= blocks; i++) {
          let most = 0
          for (let k = i; k < i + need; k++) most = Math.max(most, until[k]!)
          if (most < least) { least = most; best = i }
        }
      }
      first = best
      next = best * BLOCK
      end = (best + need) * BLOCK
      last = now
    },
    put(s: Spark, born: number, seed: number, thick: number, slow: number) {
      if (next >= end) return
      const o = next++ * FLOATS, d = data
      d[o] = s.from.x; d[o + 1] = s.from.y; d[o + 2] = s.from.z; d[o + 3] = born + s.delay
      d[o + 4] = s.out.x; d[o + 5] = s.out.y; d[o + 6] = s.out.z; d[o + 7] = s.life * slow
      d[o + 8] = s.side.x; d[o + 9] = s.side.y; d[o + 10] = s.side.z; d[o + 11] = s.spin
      d[o + 12] = s.drag; d[o + 13] = s.fall; d[o + 14] = s.trail; d[o + 15] = s.wide * thick
      d[o + 16] = s.main.x; d[o + 17] = s.main.y; d[o + 18] = s.main.z; d[o + 19] = seed
      d[o + 20] = s.second.x; d[o + 21] = s.second.y; d[o + 22] = s.second.z; d[o + 23] = s.change
      d[o + 24] = s.sway; d[o + 25] = s.swaySpeed; d[o + 26] = s.grain; d[o + 27] = s.glitter
      last = Math.max(last, born + s.delay + s.life * slow + s.trail)
    },
    /** Nothing old may show through in the room that wasn't needed. */
    seal() {
      for (let i = next; i < end; i++) data[i * FLOATS + 7] = data[i * FLOATS + 14] = 0
      until.fill(last, first, end / BLOCK)
      buffer.addUpdateRange(first * BLOCK * FLOATS, (end - first * BLOCK) * FLOATS)
      buffer.needsUpdate = true
    },
    /** Where the burst that was just sealed lies in the buffer. */
    get stretch(): [number, number] { return [first * BLOCK, next] },
    /** The sparks born at `born` in this stretch have only `left` seconds to go. */
    hurry([from, to]: [number, number], born: number, now: number, left: number) {
      for (let i = from; i < to; i++) {
        const o = i * FLOATS
        // The room may belong to a newer burst by now.
        if (Math.abs(data[o + 3]! - born) < 1e-3) data[o + 7] = Math.min(data[o + 7]!, now - born + left * (0.6 + 0.8 * data[o + 19]!))
      }
      buffer.addUpdateRange(from * FLOATS, (to - from) * FLOATS)
      buffer.needsUpdate = true
    },
    /** Draws no further than the last spark that is still alive, and at least one block if `always`. True while there is something to draw. */
    trim(now: number, always: boolean) {
      let n = blocks
      while (n && until[n - 1]! <= now) n--
      if (always && !n) n = 1
      geometry.instanceCount = n * BLOCK
      return n > 0
    },
    clear() {
      until.fill(0)
      data.fill(0)
      buffer.addUpdateRange(0, data.length)
      buffer.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export const FLASH = 0, HALO = 1, SMOKE = 2
const GLOW_FLOATS = 16

/** The big soft things. Always the same few squares, the oldest of its kind making way for the next. */
export function glowPool(most: [number, number, number], uniforms: Record<string, THREE.IUniform>, calm: boolean) {
  const all = most[0] + most[1] + most[2], start = [0, most[0], most[0] + most[1]]
  const data = new Float32Array(all * GLOW_FLOATS)
  const buffer = new THREE.InstancedInterleavedBuffer(data, GLOW_FLOATS).setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  ;['aFrom', 'aTint', 'aHow', 'aDrift'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  geometry.instanceCount = all
  const cloud = cloudTexture()
  const material = new THREE.ShaderMaterial({
    ...LIGHT_BLEND, vertexShader: glowVertex, fragmentShader: glowFragment, uniforms: { ...uniforms, uCloud: { value: cloud } }, defines: calm ? { CALM: '' } : {},
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 11
  const turn = [0, 0, 0]
  let last = 0
  return {
    mesh,
    put(kind: 0 | 1 | 2, at: THREE.Vector3, born: number, life: number, size: number, power: number, colour: THREE.Vector3, seed: number, dx = 0, dy = 0, dz = 0) {
      if (!most[kind]) return
      const o = (start[kind]! + (turn[kind]!++ % most[kind])) * GLOW_FLOATS
      data[o] = at.x; data[o + 1] = at.y; data[o + 2] = at.z; data[o + 3] = born
      data[o + 4] = colour.x; data[o + 5] = colour.y; data[o + 6] = colour.z; data[o + 7] = kind
      data[o + 8] = size; data[o + 9] = life; data[o + 10] = power; data[o + 11] = seed
      data[o + 12] = dx; data[o + 13] = dy; data[o + 14] = dz
      last = Math.max(last, born + life)
      buffer.addUpdateRange(o, GLOW_FLOATS)
      buffer.needsUpdate = true
    },
    trim: (now: number, always: boolean) => always || now < last,
    clear() {
      data.fill(0)
      buffer.addUpdateRange(0, data.length)
      buffer.needsUpdate = true
      last = 0
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      cloud.dispose()
    },
  }
}

/** A soft billow, from a few layers of smooth noise. */
function cloudTexture() {
  const n = 96, data = new Uint8Array(n * n)
  const grid = Array.from({ length: 4 }, (_, k) => { const m = 4 << k; return { m, v: Array.from({ length: m * m }, (_, i) => { const t = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return t - Math.floor(t) }) } })
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sum = 0, weight = 0.5
      for (const { m, v } of grid) {
        const fx = (x / n) * m, fy = (y / n) * m, ix = Math.floor(fx), iy = Math.floor(fy), tx = ease(fx - ix), ty = ease(fy - iy)
        const p = (i: number, j: number) => v[((iy + j) % m) * m + ((ix + i) % m)]!
        sum += weight * ((p(0, 0) * (1 - tx) + p(1, 0) * tx) * (1 - ty) + (p(0, 1) * (1 - tx) + p(1, 1) * tx) * ty)
        weight *= 0.5
      }
      data[y * n + x] = 255 * ease(Math.min(1, Math.max(0, (sum - 0.24) / 0.5)))
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}
