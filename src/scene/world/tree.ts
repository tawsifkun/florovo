import * as THREE from 'three'
import type { Look } from '../../../shared/garden'
import { rng } from '../util'
import { blossom, foliage, hearts, perch, type Puff, sprig } from './foliage'
import { ball, clamp, dist, type Geo, hex, type Kit, merge, mix, noise, paint, sheet, spike, tube, type Vec } from './kit'
import { ground, insideSolid, onStone, type Plot, TREE } from './layout'

type Limb = { pts: Vec[]; from: number; to: number }
type Plan = { puffs: Puff[]; core: [string, string]; bark: [string, string]; trunk: Limb; limbs: Limb[]; fallen?: [string, string] }

const X = TREE.x, Zt = TREE.z, G = ground(X, Zt)
const HEART = { x: X, y: 2.2, z: Zt }
const at = (x: number, y: number, z: number): Vec => [X + x, y, Zt + z]
const puff = (x: number, y: number, z: number, r: number): Puff => ({ x: X + x, y, z: Zt + z, r })

/** A vine that winds once and a half around the trunk on its way up. */
const twine = (turn: number, wide: number, top: number): Vec[] => Array.from({ length: 9 }, (_, i) => {
  const t = i / 8, a = turn + t * 8.6, r = wide * (1 - t * 0.35)
  return at(Math.sin(a) * r + 0.1 * Math.sin(t * 5), mix(G - 0.1, top, t), Math.cos(a) * r)
})

const PLANS: Record<Exclude<Look['tree'], 'birch'>, Plan> = {
  wisteria: {
    puffs: [
      puff(0, 2.84, 0, 0.6), puff(0.12, 3.1, -0.04, 0.42), puff(-0.42, 2.98, 0.1, 0.36),
      ...Array.from({ length: 7 }, (_, i) => puff(Math.sin(i * 0.898 + 0.3) * 0.8, 2.64 + 0.07 * Math.sin(i * 2.3), Math.cos(i * 0.898 + 0.3) * 0.74, 0.42)),
      ...Array.from({ length: 9 }, (_, i) => puff(Math.sin(i * 0.698 + 0.1) * (1.2 + 0.1 * Math.sin(i * 3)), 2.42 + 0.06 * Math.sin(i * 1.9), Math.cos(i * 0.698 + 0.1) * 1.08, 0.29)),
    ],
    core: ['#7a6a9c', '#9d92ae'], bark: ['#5c4a40', '#a08874'], fallen: ['#b9a2de', '#e6dbf4'],
    trunk: { pts: twine(0.4, 0.1, 2.3), from: 0.15, to: 0.085 },
    limbs: [
      { pts: twine(3.5, 0.13, 2.25), from: 0.1, to: 0.055 },
      { pts: [at(0.05, 1.6, 0), at(0.42, 1.95, 0.12), at(0.8, 2.3, 0.2), at(1.12, 2.42, 0.3)], from: 0.08, to: 0.03 },
      { pts: [at(0, 1.5, 0), at(-0.36, 1.9, 0.16), at(-0.74, 2.28, 0.2), at(-1.1, 2.42, 0.2)], from: 0.08, to: 0.03 },
      { pts: [at(0, 1.7, 0), at(0.02, 2.05, 0.34), at(-0.1, 2.36, 0.8)], from: 0.066, to: 0.03 },
      { pts: [at(0, 1.7, 0), at(0.1, 2.05, -0.34), at(0.1, 2.36, -0.8)], from: 0.066, to: 0.03 },
    ],
  },
  cherry: {
    puffs: [
      puff(0.0, 2.72, -0.05, 0.78), puff(0.12, 3.16, -0.1, 0.5), puff(-1.0, 2.42, 0.1, 0.55), puff(-0.62, 2.86, -0.2, 0.5),
      puff(0.98, 2.5, 0.05, 0.56), puff(1.42, 2.2, 0.2, 0.36), puff(-0.3, 2.3, 0.72, 0.48), puff(0.52, 2.72, 0.5, 0.46),
      puff(0.1, 2.36, -0.95, 0.56), puff(-0.85, 2.4, -0.7, 0.44), puff(-1.42, 2.08, 0.3, 0.32), puff(0.85, 2.55, -0.6, 0.46),
      puff(-1.12, 2.78, -0.05, 0.3), puff(0.62, 3.02, 0.05, 0.34), puff(-0.28, 3.2, 0.14, 0.32), puff(0.12, 2.42, 0.98, 0.28), puff(-0.72, 2.12, 0.62, 0.27), puff(0.92, 2.2, 0.48, 0.27), puff(-0.42, 2.72, 0.55, 0.34),
    ],
    core: ['#cf7f97', '#f3bcc9'], bark: ['#6b463c', '#a47a66'], fallen: ['#f6c8d1', '#fdf0ec'],
    trunk: { pts: [at(0.06, G - 0.12, 0), at(0.02, G + 0.2, 0.02), at(-0.16, 1.0, 0.05), at(0.02, 1.42, -0.02), at(0, 2.2, -0.05)], from: 0.17, to: 0.075 },
    limbs: [
      { pts: [at(-0.14, 1.08, 0.05), at(-0.42, 1.42, 0.12), at(-0.72, 1.86, 0.1), at(-1.05, 2.35, 0.12)], from: 0.085, to: 0.035 },
      { pts: [at(0.0, 1.34, 0), at(0.36, 1.62, 0.02), at(0.66, 1.98, 0.08), at(1.0, 2.4, 0.05)], from: 0.085, to: 0.035 },
      { pts: [at(-0.06, 1.24, 0), at(-0.06, 1.55, 0.26), at(-0.24, 1.9, 0.5), at(-0.3, 2.2, 0.7)], from: 0.06, to: 0.028 },
      { pts: [at(0.0, 1.4, 0), at(0.06, 1.72, -0.3), at(0.1, 2.2, -0.85)], from: 0.066, to: 0.03 },
      { pts: [at(0.62, 1.93, 0.08), at(1.0, 2.02, 0.16), at(1.36, 2.16, 0.2)], from: 0.04, to: 0.02 },
      { pts: [at(-0.7, 1.82, 0.1), at(-1.08, 1.88, 0.22), at(-1.38, 2.05, 0.3)], from: 0.04, to: 0.02 },
    ],
  },
  willow: {
    puffs: [
      puff(0, 2.95, 0, 0.68), puff(0.62, 2.72, 0.22, 0.5), puff(-0.62, 2.74, 0.2, 0.5), puff(0.08, 2.72, 0.62, 0.48),
      puff(0.32, 2.72, -0.6, 0.5), puff(-0.42, 2.74, -0.55, 0.5), puff(0.1, 3.18, -0.05, 0.46),
    ],
    core: ['#5f7a45', '#8fa863'], bark: ['#66543f', '#a08a6a'],
    trunk: { pts: [at(-0.06, G - 0.12, 0), at(-0.03, G + 0.2, 0), at(0.12, 1.15, 0.03), at(0.02, 1.9, 0), at(0, 2.75, 0)], from: 0.2, to: 0.09 },
    limbs: [
      { pts: [at(0.08, 1.5, 0), at(0.32, 1.95, 0.1), at(0.6, 2.62, 0.2)], from: 0.085, to: 0.04 },
      { pts: [at(0.06, 1.6, 0), at(-0.22, 2.0, 0.08), at(-0.58, 2.62, 0.18)], from: 0.085, to: 0.04 },
      { pts: [at(0.05, 1.7, 0), at(0.1, 2.1, -0.24), at(0.28, 2.6, -0.52)], from: 0.07, to: 0.035 },
    ],
  },
  lemon: {
    puffs: [
      puff(0, 2.5, 0, 0.92), puff(0.02, 3.08, 0, 0.55), puff(0.62, 2.72, 0.3, 0.52), puff(-0.6, 2.78, 0.26, 0.52),
      puff(0.1, 2.5, 0.68, 0.48), puff(0.5, 2.1, 0.42, 0.44), puff(-0.52, 2.12, 0.42, 0.46), puff(0.62, 2.45, -0.42, 0.52),
      puff(-0.58, 2.5, -0.46, 0.54), puff(0, 2.22, -0.66, 0.5), puff(-0.86, 2.4, 0, 0.36), puff(0.9, 2.3, 0.02, 0.36),
    ],
    core: ['#3f6646', '#5d8453'], bark: ['#74563f', '#b08d6b'],
    trunk: { pts: [at(0.05, G - 0.12, 0), at(0.02, G + 0.2, 0), at(-0.07, 0.95, 0.02), at(0.03, 1.4, 0), at(0, 2.2, 0)], from: 0.145, to: 0.08 },
    limbs: [
      { pts: [at(-0.02, 1.22, 0), at(-0.24, 1.5, 0.1), at(-0.46, 1.95, 0.3)], from: 0.06, to: 0.03 },
      { pts: [at(0.0, 1.3, 0), at(0.24, 1.56, 0.06), at(0.5, 1.95, 0.22)], from: 0.06, to: 0.03 },
      { pts: [at(0.0, 1.34, 0), at(0.04, 1.6, -0.24), at(0, 2.0, -0.5)], from: 0.055, to: 0.03 },
    ],
  },
}

export function buildTree(kit: Kit, look: Look['tree'], plot: Plot) {
  if (look === 'birch') return birch(kit)
  const plan = PLANS[look], rand = rng(910)
  const wood = buildWood(kit, plan)
  kit.ghost(wood.clone(), kit.blockers)
  kit.mesh(merge([wood, hearts(plan.puffs, look === 'wisteria' ? 0.8 : 0.87, hex(plan.core[0]), hex(plan.core[1]))]), kit.matt)
  perch(kit, plan.puffs)
  crowns[look](kit, plan.puffs, rand)
  if (plan.fallen) fallen(kit, plan.fallen, plot)
}

function buildWood(kit: Kit, plan: Plan): Geo {
  const parts: Geo[] = []
  const sides = kit.high ? 10 : 7
  const { trunk } = plan
  parts.push(tube(trunk.pts, (t) => mix(trunk.from, trunk.to, t ** 0.8) * (1 + 0.75 * Math.exp(-t * 16)), kit.high ? 26 : 16, sides, 0.05))
  for (const l of plan.limbs) parts.push(tube(l.pts, (t) => mix(l.from, l.to, t), kit.high ? 9 : 6, sides - 3, 0.03))
  // Roots easing into the lawn.
  const base = trunk.pts[0]!
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.35, L = 0.3 + (i % 3) * 0.05, s = Math.sin(a), c = Math.cos(a)
    const p = (d: number, y: number): Vec => {
      const x = base[0] + s * d, z = base[2] + c * d
      return [x, ground(x, z) + y, z]
    }
    parts.push(tube([p(0.04, 0.2), p(L * 0.5, 0.055), p(L, -0.05)], (t) => mix(0.075, 0.026, t), 5, 5))
  }
  const dark = hex(plan.bark[0]), light = hex(plan.bark[1])
  return paint(merge(parts), (x, y, z, n, c) => {
    const grain = noise(Math.atan2(z - Zt, x - X) * 5 + y * 1.5, y * 9)
    c.copy(dark).lerp(light, clamp(0.12 + 0.55 * grain + 0.3 * n.y + 0.12 * n.z))
    c.multiplyScalar(mix(0.72, 1, clamp((y - G) * 3 + 0.2)))
  })
}

const crowns = { cherry, willow, lemon, wisteria }

/** Petals lying in the grass under the crown. */
function fallen(kit: Kit, [from, to]: [string, string], plot: Plot) {
  const rand = rng(377), a = hex(from), b = hex(to)
  const petal = sheet(2, 2, (u, v) => {
    // Narrow at the base, notched at the tip.
    const w = Math.sin(Math.PI * (0.05 + v * 0.74)) * (u - 0.5) * 0.95
    return [w, 0.25 * Math.abs(u - 0.5) + 0.12 * v * v, v - 0.5 - (v === 1 && u === 0.5 ? 0.16 : 0)]
  }, (_u, v, c) => c.setScalar(mix(0.94, 1.02, v)))
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3()
  const mat = kit.paints.get('petal', () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  kit.instances(petal, mat, kit.high ? 150 : 90, false, (_i, m, c) => {
    const r = 0.25 + Math.sqrt(rand()) * 2.2, w = rand() * 6.283, x = X + 0.15 + Math.sin(w) * r, z = Zt + 0.35 + Math.cos(w) * r
    const r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand(), r5 = rand(), r6 = rand()
    if (dist(x, z) > 2.9 || insideSolid(x, z, 0, plot.extra, plot.sign)) return false
    p.set(x, ground(x, z) + (onStone(x, z) ? 0.062 : 0.1 + r1 * 0.05), z)
    m.compose(p, q.setFromEuler(e.set((r2 - 0.5) * 0.7, r3 * 6.283, (r4 - 0.5) * 0.7)), s.setScalar(0.06 + r5 * 0.03))
    c.copy(a).lerp(b, r6)
  })
}

function cherry(kit: Kit, puffs: Puff[], rand: () => number) {
  const deep = hex('#e697ac'), mid = hex('#f6c8d1'), pale = hex('#fdf0ec')
  foliage(kit, blossom(kit.high), puffs, kit.high ? 3000 : 1550, rand, kit.high ? [0.155, 0.25] : [0.21, 0.32], () => HEART, (open, high, _p, c) => {
    if (rand() < 0.2 * open) return c.copy(pale)
    return c.copy(deep).lerp(mid, clamp(open * 0.9 + rand() * 0.25)).lerp(pale, clamp(high * 0.95 * open - 0.1 + (rand() - 0.45) * 0.7))
  })
}

function willow(kit: Kit, puffs: Puff[], rand: () => number) {
  const deep = hex('#789456'), mid = hex('#a5bb72'), pale = hex('#d2d79c')
  foliage(kit, sprig(0.62), puffs, kit.high ? 1600 : 850, rand, kit.high ? [0.16, 0.25] : [0.22, 0.33], () => HEART, (open, high, _p, c) => {
    c.copy(deep).lerp(mid, clamp(open * 0.8 + rand() * 0.3)).lerp(pale, clamp(high * 0.5 + (rand() - 0.5) * 0.5))
  })
  // A strand is 1 long and hangs from y = 0, so windy() moves its tip and leaves its root alone.
  const leaves = kit.high ? 26 : 16, parts: Geo[] = []
  const arc = (t: number) => 0.2 * (1 - Math.exp(-t * 5))
  parts.push(sheet(1, 5, (u, v) => [arc(v), -v, (u - 0.5) * 0.012], (_u, v, c) => c.setScalar(mix(0.7, 0.95, v))))
  for (let i = 0; i < leaves; i++) {
    const t = 0.02 + (i / leaves) * 0.97, a = i * 2.4, len = mix(0.085, 0.05, t), w = kit.high ? 0.017 : 0.024
    const s = Math.sin(a), c = Math.cos(a)
    // A leaf is a kite: narrow stalk, widest in the middle, pointed.
    parts.push(spike(2, (u, v) => {
      const side = (u - 0.5) * 2 * w * (v ? 1 : 0.35), out = v * 0.052
      return [arc(t) + out * c - side * s, -t - v * len * 1.08 + 0.01, out * s + side * c]
    }, (_u, v, col) => col.setScalar(mix(0.82, 1.1, v) * mix(0.86, 1.08, t))))
  }
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3()
  const count = kit.high ? 310 : 200
  kit.instances(merge(parts), kit.strand, count, true, (i, m, c, n) => {
    const layer = i % 3, a = i * 2.399963 + rand() * 0.3
    const r = [1.0, 0.78, 0.5][layer]! * (0.92 + rand() * 0.16)
    const x = X + Math.sin(a) * r, z = Zt + Math.cos(a) * r
    const top = [2.78, 2.62, 2.5][layer]! + rand() * 0.16
    // The curtain parts towards the front right, so the trunk and its hiding places can be seen.
    const gap = Math.exp(-((Math.atan2(Math.sin(a - 0.55), Math.cos(a - 0.55)) / 0.42) ** 2))
    const locks = 0.5 + 0.5 * Math.sin(a * 5 + 0.6)
    const L = Math.min(top - ground(x, z) - 0.24, mix(1.3, 2.2, locks) * (0.86 + rand() * 0.2) * (1 - 0.55 * gap) * [1, 0.92, 0.7][layer]!)
    p.set(x, top, z)
    m.compose(p, q.setFromAxisAngle(up, a - Math.PI / 2 + (rand() - 0.5) * 0.7), s.set(1, L, 1))
    c.copy(deep).lerp(mid, 0.35 + rand() * 0.6).lerp(pale, rand() * 0.5 * (layer ? 0.3 : 1)).multiplyScalar([1, 0.86, 0.72][layer]!)
    n.set(Math.sin(a), 0.5, Math.cos(a)).normalize()
  })
}

function lemon(kit: Kit, puffs: Puff[], rand: () => number) {
  const deep = hex('#527f55'), mid = hex('#6f9657'), pale = hex('#a9bf78')
  foliage(kit, sprig(1.1), puffs, kit.high ? 2500 : 1250, rand, kit.high ? [0.2, 0.32] : [0.28, 0.42], () => HEART, (open, high, _p, c) => {
    c.copy(deep).lerp(mid, clamp(open * 0.75 + rand() * 0.35)).lerp(pale, clamp(high * 0.35 + (rand() - 0.55) * 0.7))
  })
  const fruit = paint(ball(kit.high ? 4 : 3, (_x, y) => 0.5 + 0.09 * clamp((Math.abs(y) - 0.8) / 0.2) ** 1.5 * (y < 0 ? 1 : 0.6), [0, 0, 0], [0.84, 1.12, 0.84]), (_x, y, _z, _n, c) => {
    c.set('#fff3c8').lerp(hex('#b9c25a'), clamp((y - 0.45) * 5) * 0.6)
  })
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3()
  const mesh = kit.instances(fruit, kit.paints.get('fruit', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })), 30, false, (i, m, c) => {
    c.set('#f6cb38').lerp(hex('#f9dc62'), rand() * 0.7)
    if (i >= 27) {
      // Three windfalls.
      const [x, z] = [[-1.15, 0.1], [0.12, -0.05], [-0.62, -1.75]][i - 27]!
      m.compose(p.set(x!, ground(x!, z!) + 0.09, z!), q.setFromEuler(e.set(1.35, i * 2.1, 0.2)), s.setScalar(0.2))
      return
    }
    for (let tries = 0; ; tries++) {
      const o = puffs[(i * 5 + tries) % puffs.length]!, y = rand() * 1.15 - 0.72, a = i * 2.4 + rand() * 0.8, k = Math.sqrt(1 - y * y)
      p.set(o.x + Math.sin(a) * k * o.r * 1.1, o.y + y * o.r * 1.1, o.z + Math.cos(a) * k * o.r * 1.1)
      if (puffs.every((u) => u === o || dist(p.x - u.x, p.y - u.y, p.z - u.z) > u.r * 1.07)) break
      if (tries > 12) return false
    }
    p.y -= 0.03
    m.compose(p, q.setFromEuler(e.set((rand() - 0.5) * 0.5, rand() * 6, (rand() - 0.5) * 0.5)), s.setScalar(0.21 + rand() * 0.045))
  })
  mesh.castShadow = true
}

function wisteria(kit: Kit, puffs: Puff[], rand: () => number) {
  const deep = hex('#8f78c4'), mid = hex('#b9a4e0'), pale = hex('#e4d9f4'), leaf = hex('#8fae62'), young = hex('#c3d08a')
  foliage(kit, sprig(1.05), puffs, kit.high ? 2500 : 1250, rand, kit.high ? [0.15, 0.24] : [0.22, 0.33], () => HEART, (open, high, _p, c) => {
    if (rand() < 0.3) return c.copy(leaf).lerp(young, rand())
    return c.copy(deep).lerp(mid, clamp(open * 0.8 + rand() * 0.3)).lerp(pale, clamp(high * 0.7 * open + (rand() - 0.5) * 0.6))
  })
  // One hanging cluster, 1 long: small petals round a tapering cone, pale where it opened first, violet at the tip.
  const petals = kit.high ? 30 : 19, pos: number[] = [], col: number[] = [], idx: number[] = []
  const top = hex('#d9c8f0'), low = hex('#8a6fc6'), c = new THREE.Color()
  for (let i = 0; i < petals; i++) {
    const t = i / petals, a = i * 2.399963, s = Math.sin(a), k = Math.cos(a)
    const r = 0.088 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8, w = mix(0.062, 0.026, t) * (kit.high ? 1 : 1.35), o = pos.length / 3
    c.copy(top).lerp(low, clamp(t * 1.25 - 0.05))
    for (const [side, y, out] of [[0, 0.075, -0.02], [-w, 0, 0.012], [w, 0, 0.012], [0, -0.085, 0.004]] as const) {
      const d = r + out
      pos.push(s * d + k * side, -t * 0.94 - 0.02 + y * (1 - t * 0.5), k * d - s * side)
      const tone = side ? 1 : y > 0 ? 0.86 : 1.06
      col.push(c.r * tone, c.g * tone, c.b * tone)
    }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
  }
  const cluster = new THREE.BufferGeometry()
  cluster.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  cluster.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  cluster.setIndex(idx)
  cluster.computeVertexNormals()
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3()
  const count = kit.high ? 210 : 140
  kit.instances(cluster, kit.strand, count, true, (i, m, tint, n) => {
    const d = Math.sqrt((i + 0.5) / count), a = i * 2.399963, r = d * 1.42 + (rand() - 0.5) * 0.08
    const x = X + Math.sin(a) * r, z = Zt + Math.cos(a) * r * 0.94
    const L = mix(0.5, 1.12, rand() ** 1.2) * mix(0.8, 1.08, d) * (0.85 + 0.2 * Math.sin(a * 4)), wide = 0.85 + rand() * 0.45
    p.set(x, 2.5 - 0.02 * d * d + (rand() - 0.5) * 0.14, z)
    m.compose(p, q.setFromAxisAngle(up, rand() * 6.283), s.set(wide, L, wide))
    tint.setRGB(1, 1, 1).lerp(mid, rand() * 0.45).multiplyScalar(mix(0.74, 1.02, d))
    n.set(Math.sin(a) * d, 0.55, Math.cos(a) * d).normalize()
  })
}

/** Three slim white stems from one root, under a thin crown that lets the sky through. */
function birch(kit: Kit) {
  const rand = rng(1213)
  const stems: { base: [number, number]; top: [number, number]; h: number }[] = [
    { base: [-0.2, 0.12], top: [-0.62, 0.2], h: 3.12 }, { base: [0.06, -0.14], top: [0.08, -0.32], h: 3.4 }, { base: [0.24, 0.14], top: [0.66, 0.24], h: 2.86 },
  ]
  const puffs: Puff[] = [], parts: Geo[] = [], marks: Geo[] = []
  const white = hex('#f6f1e8'), grey = hex('#cfc7bb'), dark = hex('#4a4039'), twig = hex('#8d7565')
  for (const [j, s] of stems.entries()) {
    const g = ground(X + s.base[0], Zt + s.base[1])
    const lean = (t: number): Vec => {
      const k = t ** 1.5
      return at(mix(s.base[0], s.top[0], k) + 0.05 * Math.sin(t * 5 + j * 2), mix(g - 0.08, s.h, t), mix(s.base[1], s.top[1], k))
    }
    const thick = (t: number) => mix(0.082, 0.018, t ** 0.85) * (1 + 0.5 * Math.exp(-t * 26))
    parts.push(paint(tube([0, 0.14, 0.3, 0.48, 0.66, 0.84, 1].map(lean), thick, kit.high ? 16 : 10, kit.high ? 9 : 7), (x, y, z, n, c) => {
      c.copy(grey).lerp(white, clamp(0.55 + 0.5 * n.z - 0.35 * n.x + 0.4 * (noise(x * 9, y * 7 + z) - 0.5)))
      c.lerp(dark, 0.85 * smoothDown(g + 0.02, g + 0.2 + 0.16 * noise(x * 16, z * 16), y))
    }))
    // The bark's dark dashes, each a thin lens wrapped part way round the stem.
    for (let i = 0; i < 17; i++) {
      const t = 0.09 + (i / 17) * 0.66 + rand() * 0.02, [cx, cy, cz] = lean(t), r = thick(t) * 1.035
      const a0 = i * 2.4 + rand(), half = 0.45 + rand() * 0.55, tall = 0.009 + rand() ** 2 * 0.02
      marks.push(sheet(4, 1, (u, v) => {
        const a = a0 + (u - 0.5) * 2 * half
        return [cx + Math.sin(a) * r, cy + (v - 0.5) * 2 * tall * (1 - (2 * u - 1) ** 2) + 0.006 * Math.sin(u * 7), cz + Math.cos(a) * r]
      }, (_u, _v, c) => c.copy(dark)))
    }
    for (let k = 0; k < 6; k++) {
      const y = mix(1.72 + j * 0.06, s.h - 0.02, k / 5), t = (y - g) / (s.h - g), [cx, , cz] = lean(Math.min(1, t))
      const a = k * 2.4 + j * 2.1 + 0.6, d = [0.36, 0.42, 0.34, 0.26, 0.15, 0.02][k]!, r = [0.27, 0.33, 0.35, 0.32, 0.28, 0.25][k]!
      const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d
      puffs.push({ x, y, z, r })
      if (k < 5) parts.push(paint(tube([lean(Math.max(0, t - 0.16)), [mix(cx, x, 0.5), y - 0.1, mix(cz, z, 0.5)], [x, y + 0.05, z]], (v) => mix(0.022, 0.008, v), 5, 5), twig))
    }
  }
  const wood = merge([...parts, ...marks])
  kit.ghost(wood.clone(), kit.blockers)
  kit.mesh(merge([wood, hearts(puffs, 0.5, hex('#87a352'), hex('#b3c873'))]), kit.matt)
  perch(kit, puffs)
  const deep = hex('#92ad62'), mid = hex('#b3c67c'), pale = hex('#e1e5b0')
  foliage(kit, sprig(0.9), puffs, kit.high ? 2300 : 1000, rand, kit.high ? [0.11, 0.18] : [0.17, 0.27], () => ({ x: X, y: 2.3, z: Zt }), (open, high, _p, c) => {
    c.copy(deep).lerp(mid, clamp(open * 0.6 + rand() * 0.5)).lerp(pale, clamp(high * 0.5 + (rand() - 0.5) * 0.7))
  }, 1)
}
const smoothDown = (a: number, b: number, v: number) => 1 - clamp((v - a) / (b - a))
