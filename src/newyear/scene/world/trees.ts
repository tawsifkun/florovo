import * as THREE from 'three'
import type { TownLook } from '../../../../shared/newyear'
import { rng } from '../../../scene/util'
import { ball, clamp, type Geo, hex, type Kit, merge, mix, noise, type Paint, place, sheet, slab, smooth, tube, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { SNOW, snowPaint, stuff } from './ground'
import { rod, wood } from './houses'
import { ALWAYS, buildHalos, bulbs, type Halo, LAMPLIGHT, type Light, shine } from './lamps'
import { snowAt, TREES } from './layout'

type Spot = { x: number; y: number; z: number; r: number; size: number; i: number; rand: () => number }
/** `limbs` throw a bare tree's shadow, `rough` stops rays, `tips` are where bulbs hang. */
type Grown = { solid: Geo[]; snow: Geo[]; rough: Geo[]; limbs: Geo[]; tips: Vec[] }

const spots = (): Spot[] => TREES.map((t, i) => ({ ...t, y: snowAt(t.x, t.z), i, rand: rng(400 + i * 31) }))
/** Trees with lights on them warm the snow they stand in. */
export const TREELIGHT: readonly Light[] = spots().map((s) => ({ at: [s.x, s.y + 0.2, s.z], power: 1.5, order: ALWAYS }))

export function buildTrees(kit: Kit, style: TownLook['trees'], lights: readonly Light[]) {
  const grown = spots().map((s) => ({ s, ...{ fir, lights: fir, birch, berry }[style](s, kit.high) })), halos: Halo[] = []
  const garlands = new Map<number, Geo[]>()
  let near: readonly Light[] = [...LAMPLIGHT, ...lights]
  if (style === 'lights') {
    const tones = ['#ffb84d', '#ff6a4a', '#ffd98a', '#6fc3ff', '#ffa14d', '#8fe08a', '#ffe6b8', '#ff86a8'].map(hex), own: Light[] = []
    for (const { s, tips } of grown) {
      const lamps: Geo[] = []
      garlands.set(s.i, lamps)
      tips.forEach((p, k) => {
        const c = tones[(k * 5 + s.i * 3) % 8]!, beat = 0.1 + ((k * 0.618 + s.i * 0.27) % 0.9)
        lamps.push(bulbs(paint(ball(1, 0.0165 * (0.8 + s.size * 0.25), p, [1, 1.25, 1]), c), beat))
        halos.push({ at: p, size: 0.1, power: 0.85, order: ALWAYS, colour: c, beat })
        if (k % 4 === s.i % 4) own.push({ at: p, power: 0.55, order: ALWAYS })
      })
      // The two tallest wear a star.
      if (s.size < 1.2) continue
      const top = s.y + 1.17 * s.size, pts = Array.from({ length: 10 }, (_, k): [number, number] => { const a = (k / 10) * Math.PI * 2, r = k % 2 ? 0.032 : 0.074; return [Math.sin(a) * r, Math.cos(a) * r] })
      lamps.push(bulbs(paint(place(slab(pts, 0.03, 0.12), [s.x, top + 0.03, s.z], [0, 0.3, 0]), '#ffd886'), 0))
      halos.push({ at: [s.x, top + 0.03, s.z], size: 0.34, power: 0.9, order: ALWAYS })
      own.push({ at: [s.x, top + 0.06, s.z], power: 0.8, order: ALWAYS })
    }
    near = [...near, ...own]
  }
  const trees = grown.map(g => {
    const {x, y, z, i} = g.s
    const pivot = new THREE.Group()
    pivot.position.set(x, y, z)
    pivot.userData.tree = i
    kit.group.add(pivot)
    const rough = merge(g.rough)
    kit.ghost(rough, kit.blockers)
    const shade = g.limbs.length ? merge(g.limbs) : rough.clone()
    const parts = [shine(merge(g.solid), 0, near), shine(merge(g.snow), 1, near)]
    const trunk = kit.mesh(merge(parts), stuff(kit), { parent: pivot, coarse: shine(paint(shade, '#fff'), 0) })
    trunk.position.set(-x, -y, -z)
    const lights = garlands.get(i)
    if (lights?.length) kit.mesh(merge(lights), bulbs.material(kit), { parent: pivot, cast:false, receive:false }).position.copy(trunk.position)
    return pivot
  })
  if (halos.length) buildHalos(kit, halos)
  return { tick(time: number) {
    for (const [i, tree] of trees.entries()) {
      const age = time - (tree.userData.shaken ?? -10)
      const breeze = .012 * Math.sin(time * 1.75 + i * 1.2) + .008 * Math.sin(time * .87 + i)
      tree.rotation.z = breeze + (age < 1 ? .17 * Math.sin(age * 29) * Math.exp(-age * 4) : 0)
    }
  } }

}

const cone = (s: Spot, r: number, from: number, to: number, top = 0.01): Geo => {
  const g = sheet(8, 1, (u, v) => { const a = u * Math.PI * 2, w = mix(r, top, v); return [s.x + Math.sin(a) * w, s.y + mix(from, to, v), s.z + Math.cos(a) * w] })
  return g
}

// ---------------------------------------------------------------- firs

/** Skirts of drooping boughs, one above the other, with the snow lying on each bough and the green tips looking out. */
function fir(s: Spot, high: boolean): Grown {
  const { rand, size } = s, H = 1.15 * size, R = s.r * 1.2, n = high ? 6 : 5, solid: Geo[] = [], snow: Geo[] = [], tips: Vec[] = []
  const deep = hex('#1d4440'), mid = hex('#33705d'), tip = hex('#79ad8b'), lean = (rand() - 0.5) * 0.05
  solid.push(paint(tube([[s.x, s.y - 0.1, s.z], [s.x, s.y + H * 0.1, s.z], [s.x, s.y + H * 0.22, s.z]], () => 0.038 * size, 3, 7), wood('#3b2a2a', '#745646')))
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), m = Math.round(mix(11, 6, t)), turn = i * 0.9 + rand(), r = R * mix(1, 0.2, t ** 0.92), low = H * mix(0.12, 0.8, t), tall = H * mix(0.25, 0.2, t), k0 = rand() * 20
    /** Length and hang of the bough in direction a: long in its middle, short between two. */
    const bough = (a: number) => {
      const w = Math.abs(Math.cos((a * m) / 2 + turn)), own = noise(Math.floor((a * m) / (Math.PI * 2) + turn / Math.PI + 0.5) * 3.7 + k0, i + 0.5)
      return { w, reach: (0.7 + 0.3 * w ** 0.8) * (0.86 + 0.24 * own) }
    }
    const at = (a: number, f: number, lift: number): Vec => {
      const { w, reach } = bough(a), q = r * reach * f, y = low + tall * (1 - f) ** 1.25 - 0.055 * size * w * f ** 3 + lift
      return [s.x + Math.sin(a) * q + lean * (low + y) * 0.5, s.y + y, s.z + Math.cos(a) * q]
    }
    const cols = m * (high ? 6 : 4), rows = high ? 4 : 3
    const skirt = sheet(cols, rows, (u, v) => {
      const a = u * Math.PI * 2, j = Math.round(v * rows)
      // The first row turns under, so the edge is thick.
      return j === 0 ? at(a, 0.8, -0.05 * size) : at(a, 1 - ((j - 1) / (rows - 1)) * 0.9, 0)
    }, (u, v, c) => {
      const a = u * Math.PI * 2, { w } = bough(a), out = 1 - v
      c.copy(deep).lerp(mid, clamp(out * 0.9 * w + 0.25 * noise(a * 9, i))).lerp(tip, 0.75 * smooth(0.5, 1, w) * smooth(0.6, 0.8, out) * (v < 0.1 ? 0.2 : 1))
      c.multiplyScalar(0.82 + 0.36 * noise(a * 16 + i * 4, out * 9))
    })
    solid.push(skirt)
    snow.push(paint(sheet(cols, rows, (u, v) => {
      const a = u * Math.PI * 2, j = Math.round(v * rows), w = bough(a).w, far = 0.72 + 0.17 * w + 0.12 * (noise(a * 3 + k0, i + 7) - 0.5)
      if (j === 0) return at(a, far + 0.015, -0.004)
      return at(a, far * (1 - ((j - 1) / (rows - 1)) * 0.96), size * (0.016 + 0.024 * w * (0.6 + 0.8 * noise(a * 5 + k0, i * 2))))
    }), snowPaint))
    for (let k = 0; k < m; k++) if (i < n - 1 && (k + i) % (high ? 1 : 2) === 0) tips.push(at(((k * 2 * Math.PI - turn * 2) / m), 0.99, 0.012))
  }
  const top = s.y + H * 0.99
  snow.push(paint(ball(3, 0.036 * size, [s.x + lean * H, top, s.z], [0.85, 1.3, 0.85]), snowPaint))
  return { solid, snow, tips, limbs: [], rough: [cone(s, R * 0.88, H * 0.1, H * 0.55, R * 0.28), cone(s, R * 0.5, H * 0.5, H)] }
}

// ---------------------------------------------------------------- bare trees

/** One twig grows into the next. `each` is called for every piece, thickest first. */
function grow(from: THREE.Vector3, dir: THREE.Vector3, long: number, thick: number, depth: number, rand: () => number, o: { spread: number; kids: number; rise: number; keep: (p: THREE.Vector3) => boolean }, each: (pts: Vec[], thick: number, depth: number) => void) {
  const pts: THREE.Vector3[] = [from.clone()], d = dir.clone()
  for (let k = 0; k < 3; k++) {
    d.x += (rand() - 0.5) * 0.35
    d.z += (rand() - 0.5) * 0.35
    d.y += o.rise * (depth ? 1 : 1.7)
    d.normalize()
    pts.push(pts.at(-1)!.clone().addScaledVector(d, long / 3))
  }
  if (!o.keep(pts[3]!)) return
  each(pts.map((p) => p.toArray() as Vec), thick, depth)
  if (!depth) return
  for (let k = 0; k < o.kids; k++) {
    const t = (k + 0.6 + rand() * 0.5) / o.kids, i = Math.min(2, Math.floor(t * 3)), at = pts[i]!.clone().lerp(pts[i + 1]!, clamp(t * 3 - i)), a = k * 2.4 + rand() * 1.2
    const side = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).addScaledVector(d, -d.dot(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)))).normalize()
    grow(at, d.clone().addScaledVector(side, o.spread * (0.8 + rand() * 0.5)).normalize(), long * (0.62 + rand() * 0.2), thick * 0.55, depth - 1, rand, o, each)
  }
}

/** Two or three white stems and a haze of fine twigs, every one furred with frost on top. */
function birch(s: Spot, high: boolean): Grown {
  const { rand, size } = s, solid: Geo[] = [], snow: Geo[] = [], stems = 2 + (s.i % 2), H = 1.3 * size, reach = s.r + 0.1, limbs: Geo[] = []
  const white = hex('#f4efe9'), grey = hex('#b9b6c4'), dark = hex('#3a3440'), twig = hex('#7c6474'), frost = hex('#eef5ff')
  const bark: Paint = (x, y, z, n, c) => {
    c.copy(grey).lerp(white, clamp(0.5 + 0.5 * n.z + 0.3 * n.x + 0.5 * (noise(x * 19, y * 14 + z) - 0.5))).lerp(dark, 0.8 * smooth(0.16, 0.03, y - s.y - 0.1 * noise(x * 30, z * 30)))
  }
  const furred: Paint = (x, y, z, n, c) => { c.copy(twig).lerp(frost, clamp(0.35 + 0.75 * n.y + 0.4 * noise(x * 30, z * 30 + y * 20))) }
  for (let j = 0; j < stems; j++) {
    const a = (j / stems) * Math.PI * 2 + s.i, out = reach * 0.42, h = H * (1 - j * 0.12)
    const on = (t: number): Vec => [s.x + Math.sin(a) * (0.05 + out * t ** 1.5) + 0.016 * Math.sin(t * 7 + j), s.y + mix(-0.08, h, t), s.z + Math.cos(a) * (0.05 + out * t ** 1.5)]
    const thick = (t: number) => size * mix(0.036, 0.007, t ** 0.8) * (1 + 0.45 * Math.exp(-t * 20))
    solid.push(paint(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(on), thick, high ? 12 : 8, high ? 7 : 5), bark))
    limbs.push(tube([0, 0.33, 0.66, 1].map(on), thick, 5, 4))
    for (let k = 0; k < (high ? 9 : 6); k++) {
      const t = 0.08 + (k / 9) * 0.62 + rand() * 0.03, [cx, cy, cz] = on(t), r = thick(t) * 1.05, a0 = k * 2.4 + rand(), half = 0.5 + rand() * 0.6, tall = 0.004 + rand() * 0.007
      solid.push(paint(sheet(3, 1, (u, v) => {
        const w = a0 + (u - 0.5) * 2 * half
        return [cx + Math.sin(w) * r, cy + (v - 0.5) * 2 * tall * (1 - (2 * u - 1) ** 2), cz + Math.cos(w) * r]
      }), '#3a3440'))
    }
    const v = new THREE.Vector3(), d = new THREE.Vector3(), n = high ? 10 : 8
    for (let k = 0; k < n; k++) {
      const t = mix(0.34, 0.97, k / (n - 1)), w = k * 2.4 + j * 1.9 + s.i
      grow(v.set(...on(t)), d.set(Math.sin(w), mix(0.75, 1.5, t), Math.cos(w)).normalize(), size * mix(0.34, 0.14, t), size * 0.0105, high ? 2 : 1, rand, { spread: 0.8, kids: high ? 3 : 4, rise: -0.2, keep: (p) => Math.hypot(p.x - s.x, p.z - s.z) < reach },
        (pts, wide, depth) => {
          if (depth === (high ? 2 : 1)) limbs.push(rod(pts, () => wide, 3))
          solid.push(paint(rod(depth ? pts : [pts[0]!, pts[1]!, pts[3]!], (q) => Math.max(0.0032, wide * mix(1, 0.5, q)) * (high ? 1 : 1.25), 3), furred))
        })
    }
  }
  snow.push(paint(ball(3, 1, [s.x, s.y + 0.005, s.z], [0.14 * size, 0.04, 0.14 * size]), snowPaint))
  return { solid, snow, tips: [], limbs, rough: [cone(s, 0.05, -0.05, H * 0.6, 0.03), cone(s, reach * 0.6, H * 0.45, H, 0.05)] }
}

/** A rowan: dark crooked limbs with snow along the top of each, and bunches of red berries under little white hats. */
function berry(s: Spot, high: boolean): Grown {
  const { rand, size } = s, solid: Geo[] = [], snow: Geo[] = [], H = 1.12 * size, reach = s.r + 0.08, ends: Vec[] = [], limbs: Geo[] = []
  const bark = wood('#33252d', '#7d6064'), red = hex('#e0362f'), dark = hex('#9c1e27')
  const fork = H * 0.36, lean = (rand() - 0.5) * 0.08
  solid.push(paint(tube([[s.x, s.y - 0.1, s.z], [s.x + lean, s.y + fork * 0.5, s.z + 0.01], [s.x + lean * 0.4, s.y + fork, s.z]], (t) => size * mix(0.05, 0.036, t) * (1 + 0.6 * Math.exp(-t * 9)), high ? 8 : 5, high ? 8 : 6, 0.06), bark))
  const v = new THREE.Vector3(), d = new THREE.Vector3()
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + s.i * 1.3, up = k === 4 ? 2.6 : 1.05 + rand() * 0.4
    grow(v.set(s.x + lean * 0.4, s.y + fork * (0.86 + 0.14 * (k % 2)), s.z), d.set(Math.sin(a), up, Math.cos(a)).normalize(), size * 0.42, size * 0.027, 2, rand, { spread: 0.85, kids: high ? 3 : 2, rise: 0.05, keep: (p) => Math.hypot(p.x - s.x, p.z - s.z) < reach && p.y < s.y + H },
      (pts, wide, depth) => {
        solid.push(paint(rod(pts, (q) => Math.max(0.005, wide * mix(1, 0.6, q)), depth ? 5 : 3), bark))
        // Snow only stays where the limb isn't too steep, and never quite reaches the tip.
        if (depth) limbs.push(rod(pts, () => wide, 3))
        if (depth) snow.push(paint(tube(pts.map(([x, y, z]): Vec => [x, y + wide * 0.75, z]), (q) => wide * 0.95 * Math.sin(Math.PI * clamp(q * 0.9 + 0.08)) ** 0.5 + 0.001, 5, 5, 0.1), snowPaint))
        if (depth < 2) ends.push(pts[3]!)
      })
  }
  ends.forEach((p, k) => {
    if (k % (high ? 2 : 3)) return
    for (let b = 0; b < 6; b++) {
      const a = b * 2.4 + k, r = 0.024 * Math.sqrt((b + 0.3) / 6) * size
      solid.push(paint(ball(1, 0.0175 * (0.9 + size * 0.2) * (high ? 1 : 1.2), [p[0] + Math.sin(a) * r * 1.3, p[1] - 0.012 - (b % 3) * 0.013, p[2] + Math.cos(a) * r * 1.3]), (_x, _y, _z, n, c) => { c.copy(dark).lerp(red, clamp(0.55 + n.y * 0.4 + n.z * 0.3)); if (n.y > 0.7 && n.x > 0) c.lerp(SNOW, 0.35) }))
    }
    snow.push(paint(ball(high ? 2 : 1, 1, [p[0], p[1] + 0.012, p[2]], [0.044 * size, 0.023, 0.044 * size]), snowPaint))
  })
  snow.push(paint(ball(3, 1, [s.x, s.y + 0.005, s.z], [0.15 * size, 0.045, 0.14 * size]), snowPaint))
  return { solid, snow, tips: [], limbs, rough: [cone(s, 0.055, -0.05, fork, 0.04), cone(s, reach * 0.35, fork, H * 0.7, reach * 0.8)] }
}
