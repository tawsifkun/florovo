import * as THREE from 'three'
import type { Look } from '../../../shared/garden'
import { rng } from '../util'
import { ball, breeze, dist, type Geo, hex, type Kit, merge, mix, paint, place, sheet, spike, trim, tube } from './kit'
import { ground, blocksSign, insideSolid, onStone, type Plot, VISITOR } from './layout'

/** Drifts, the way bulbs naturalise: dense in the middle, a few strays. [x, z, spread, count] */
const DRIFTS = [
  [-1.95, 1.2, 0.36, 12], [-0.35, 2.35, 0.34, 9], [2.25, 0.95, 0.24, 6], [1.15, -1.1, 0.34, 7], [-1.6, -0.95, 0.4, 8], [-0.2, -2.3, 0.34, 7],
] as const

type Bloom = { geo: Geo; tints: string[]; height: [number, number]; nod: number }
type Kind = Exclude<Look['flowers'], 'mixed'>

const BLOOMS: Record<Kind, (high: boolean) => Bloom> = { tulips, daffodils, daisies, bluebells, poppies }
const KINDS = Object.keys(BLOOMS) as Kind[]

export function buildFlowers(kit: Kit, look: Look['flowers'], plot: Plot) {
  const kinds = look === 'mixed' ? KINDS : [look]
  const spots: { x: number; z: number; d: number; kind: number }[] = []
  const rand = rng(2207), sorts = rng(88)
  DRIFTS.forEach(([cx, cz, spread, n], d) => {
    for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
      const a = rand() * 6.283, r = spread * 1.25 * rand() ** 0.75
      const x = cx + Math.sin(a) * r * 1.25, z = cz + Math.cos(a) * r * 0.85
      if (dist(x, z) > 2.82 || onStone(x, z, 0.06) || insideSolid(x, z, 0.1, plot.extra, plot.sign) || dist(x - VISITOR.x, z - VISITOR.z) < VISITOR.r + 0.08) continue
      if (plot.sign && blocksSign(x, z)) continue
      if (spots.some((s) => dist(s.x - x, s.z - z) < 0.125)) continue
      spots.push({ x, z, d, kind: (i + d + (sorts() < 0.3 ? 1 : 0)) % kinds.length })
      i++
    }
  })
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3()
  const mat = kit.paints.get('flower', () => breeze(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.7 }), 0.045))
  kinds.forEach((kind, k) => {
    const b = BLOOMS[kind](kit.high), mine = spots.filter((f) => f.kind === k)
    kit.instances(b.geo, mat, mine.length, false, (i, m, c) => {
      const f = mine[i]!
      // Faces turn outwards, to whoever is walking round the bowl.
      const yaw = Math.atan2(f.x, f.z) + (rand() - 0.5) * b.nod, h = mix(b.height[0], b.height[1], rand())
      m.compose(p.set(f.x, ground(f.x, f.z) - 0.01, f.z), q.setFromEuler(e.set((rand() - 0.5) * 0.16, yaw, (rand() - 0.5) * 0.2)), s.set(h, h, h))
      c.set(b.tints[(f.d * 2 + (rand() < 0.3 ? 1 : 0)) % b.tints.length]!).multiplyScalar(0.95 + rand() * 0.08)
    })
  })
}

// Every flower is modelled 1 tall and scaled to its height in the garden.

/** Marks how much of the instance colour a part takes: none for stems, all for petals. */
const tinted = (g: Geo, t: number) => g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count).fill(t), 1))
const flower = (green: Geo[], head: Geo[]) => merge([tinted(merge(green), 0), tinted(merge(head), 1)])

const stem = (top: [number, number, number], r: number, colour: string) =>
  paint(tube([[0, 0, 0], [top[0] * 0.2 + 0.02, top[1] * 0.5, top[2] * 0.1], top], (t) => mix(r * 1.2, r * 0.85, t), 4, 4), colour)

/** A strap leaf rising from the ground and arching over. */
const strap = (yaw: number, len: number, w: number, reach: number, lo: string, hi: string, high: boolean) => {
  const a = hex(lo), b = hex(hi), s = Math.sin(yaw), c = Math.cos(yaw)
  return sheet(2, high ? 4 : 3, (u, v) => {
    const side = (u - 0.5) * 2 * w * Math.sin(Math.PI * (0.2 + 0.79 * v)) ** 0.7, f = 0.02 + reach * v * v + Math.abs(u - 0.5) * -0.05
    return [side * c + f * s, len * (v - 0.18 * v ** 3), -side * s + f * c]
  }, (u, v, out) => out.copy(a).lerp(b, v).multiplyScalar(u === 0.5 ? 0.9 : 1))
}
/** A grass-thin leaf: a single tapering ribbon. */
const reed = (yaw: number, len: number, w: number, reach: number, lo: string, hi: string, high: boolean) => {
  const a = hex(lo), b = hex(hi), s = Math.sin(yaw), c = Math.cos(yaw)
  return spike(high ? 4 : 3, (u, v) => {
    const side = (u - 0.5) * 2 * w * (1 - v * v * 0.8), f = 0.02 + reach * v * v
    return [side * c + f * s, len * (v - 0.22 * v ** 3), -side * s + f * c]
  }, (_u, v, out) => out.copy(a).lerp(b, v))
}

function tulips(high: boolean): Bloom {
  const green = [stem([0.02, 0.7, 0], 0.02, '#8fb068'), strap(0.6, 0.72, 0.085, 0.24, '#4f7d55', '#8fb67e', high), strap(3.4, 0.58, 0.08, 0.27, '#4f7d55', '#8fb67e', high), strap(5.1, 0.42, 0.06, 0.16, '#4f7d55', '#8fb67e', high)]
  const butter = hex('#fff2c0')
  const petals = Array.from({ length: 6 }, (_, k) => {
    const inner = k % 2, yaw = (k / 6) * Math.PI * 2, s = Math.sin(yaw), c = Math.cos(yaw)
    return sheet(2, high ? 6 : 4, (u, v) => {
      // Egg-shaped cup: wide low, closing towards pointed tips that flick out a little.
      const bulge = (inner ? 0.128 : 0.142) * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.66)) ** 0.75
      const half = 0.66 * Math.sin(Math.PI * (0.16 + 0.8 * v)) ** 0.6 * (v > 0.98 ? 0.12 : 1)
      const a = (u - 0.5) * 2 * half, r = bulge + (v > 0.8 ? (v - 0.8) * 0.07 : 0), y = 0.68 + v * 0.32 - Math.abs(u - 0.5) ** 2 * 0.09 * v
      const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r
      return [0.02 + x0 * c + z0 * s, y, -x0 * s + z0 * c]
    }, (u, v, out) => out.setRGB(1, 1, 1).multiplyScalar(mix(0.8, 1.05, v) * (inner ? 0.9 : 1) * (u === 0.5 ? 0.95 : 1.02)).lerp(butter, 0.4 * (1 - v) ** 3))
  })
  return { geo: flower(green, petals), tints: ['#ee8593', '#f6bf78', '#f6cbd3', '#e97f6c', '#fcf0d8', '#c9a6d4'], height: [0.46, 0.6], nod: 3 }
}

function daffodils(high: boolean): Bloom {
  const green = [
    stem([0, 0.86, 0.0], 0.017, '#86a85c'), reed(0.9, 0.82, 0.036, 0.12, '#4d7a50', '#93b878', high), reed(2.6, 0.74, 0.034, 0.2, '#4d7a50', '#93b878', high),
    reed(4.3, 0.86, 0.036, 0.1, '#4d7a50', '#93b878', high), reed(5.5, 0.58, 0.032, 0.2, '#4d7a50', '#93b878', high),
  ]
  const parts: Geo[] = [], in1 = hex('#fbe27a'), out1 = hex('#fff3b4'), in2 = hex('#e8952c'), out2 = hex('#f8ae36')
  for (let k = 0; k < 6; k++) {
    const back = k % 2, a = (k / 6) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
    parts.push(sheet(2, 3, (u, v) => {
      const w = 0.082 * Math.sin(Math.PI * (0.14 + 0.85 * v)) ** 0.7 * (u * 2 - 1), y = 0.02 + v * 0.2
      return [w * c + y * s, -w * s + y * c, -0.012 * back + 0.035 * v - 0.03 * v * v + Math.abs(u - 0.5) * 0.03]
    }, (u, v, out) => out.copy(in1).lerp(out1, v).multiplyScalar((back ? 0.93 : 1) * (u === 0.5 ? 0.95 : 1))))
  }
  // The trumpet: a flared, frilled cup.
  parts.push(sheet(12, high ? 3 : 2, (u, v) => {
    const a = -u * Math.PI * 2, frill = v > 0.9 ? 1 + 0.09 * Math.cos(u * Math.PI * 2 * 6) : 1, r = (0.045 + 0.026 * v + 0.028 * v ** 4) * frill
    return [Math.sin(a) * r, Math.cos(a) * r, 0.005 + v * 0.13]
  }, (_u, v, out) => out.copy(in2).lerp(out2, v)))
  parts.push(paint(ball(1, 0.034, [0, 0, 0.03]), '#c9772a'))
  parts.push(paint(tube([[0, -0.02, -0.075], [0, 0.0, -0.04], [0, 0, 0]], (t) => mix(0.018, 0.034, t), 2, 5), '#a9b85c'))
  const head = place(merge(parts), [0, 0.87, 0.075], [-0.12, 0, 0], 1.12)
  return { geo: flower(green, [head]), tints: ['#ffffff', '#fff6d8', '#ffffff', '#fffbe9'], height: [0.46, 0.6], nod: 1.5 }
}

function daisies(high: boolean): Bloom {
  const green = [
    stem([0.0, 0.84, 0.05], 0.018, '#86aa5a'), strap(0.4, 0.3, 0.06, 0.24, '#5a8a48', '#9abc62', high), strap(2.0, 0.26, 0.06, 0.26, '#5a8a48', '#9abc62', high),
    strap(3.7, 0.3, 0.06, 0.24, '#5a8a48', '#9abc62', high), strap(5.2, 0.24, 0.055, 0.26, '#5a8a48', '#9abc62', high),
  ]
  const parts: Geo[] = [], n = high ? 14 : 12, inner = hex('#f3e6dc'), white = hex('#ffffff'), y1 = hex('#f2ab2e'), y2 = hex('#fbd04c')
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), len = 0.215 + 0.02 * Math.sin(k * 2.7)
    parts.push(sheet(1, high ? 3 : 2, (u, v) => {
      const w = (0.026 + 0.022 * v) * (v > 0.95 ? 0.55 : 1) * (u * 2 - 1), y = 0.05 + v * (len - 0.05)
      return [w * c + y * s, -w * s + y * c, 0.03 * Math.sin(v * 2.6) - 0.012 * (k % 2)]
    }, (_u, v, out) => out.copy(inner).lerp(white, Math.min(1, v * 1.4))))
  }
  // Only the front of the yellow button shows.
  parts.push(paint(trim(ball(high ? 4 : 3, 0.082, [0, 0, 0.012], [1, 1, 0.55]), (_x, _y, z) => z > 0.01), (x, y, z, _n, c) => { c.copy(y1).lerp(y2, Math.min(1, Math.max(0, z * 22)) * (0.75 + 0.25 * Math.sin(x * 190) * Math.sin(y * 190))) }))
  parts.push(paint(trim(ball(2, 0.06, [0, 0, -0.012], [1, 1, 0.5]), (_x, _y, z) => z < 0), '#7fa052'))
  const head = place(merge(parts), [0, 0.86, 0.075], [-0.8, 0, 0], 1.1)
  return { geo: flower(green, [head]), tints: ['#ffffff', '#ffffff', '#fff4f4'], height: [0.36, 0.5], nod: 1.6 }
}

/** An arching stem with bells nodding from one side of it. */
function bluebells(high: boolean): Bloom {
  const arch = (t: number): [number, number, number] => [0.02 * Math.sin(t * 4), t < 0.7 ? t * 1.18 : 0.826 + 0.16 * Math.sin((t - 0.7) * 4.4), 0.34 * Math.max(0, t - 0.45) ** 1.3 * 1.9]
  const green = [
    paint(tube([0, 0.25, 0.5, 0.7, 0.85, 1].map(arch), (t) => mix(0.019, 0.009, t), 9, 4), (_x, y, _z, _n, c) => { c.set('#7da05c').lerp(hex('#7d78b8'), Math.max(0, y - 0.6) * 2) }),
    reed(0.5, 0.62, 0.036, 0.3, '#46744c', '#86ab6c', high), reed(2.3, 0.56, 0.034, 0.34, '#46744c', '#86ab6c', high), reed(3.9, 0.66, 0.036, 0.28, '#46744c', '#86ab6c', high), reed(5.4, 0.5, 0.032, 0.36, '#46744c', '#86ab6c', high),
  ]
  const bells: Geo[] = [], sides = high ? 10 : 6, rows = high ? 3 : 2
  for (let i = 0; i < 7; i++) {
    const t = 0.52 + i * 0.079, [x, y, z] = arch(t), side = i % 2 ? 1 : -1, size = mix(1.12, 0.62, i / 6)
    const bell = sheet(sides, rows, (u, v) => {
      // Narrow crown, straight body, and a rim whose points curl back.
      const a = u * Math.PI * 2, r = v < 0.1 ? (high ? 0.012 : 0.03) : (0.043 + 0.012 * v + (v > 0.9 ? 0.017 : 0)) * (v > 0.9 ? 1 + 0.16 * Math.cos(u * Math.PI * 2 * (sides / 2)) : 1)
      return [Math.sin(a) * r, -v * 0.135 - 0.004, Math.cos(a) * r]
    }, (_u, v, out) => out.setScalar(mix(0.8, 1.12, v)))
    bells.push(place(bell, [x + side * 0.05, y - 0.012, z + 0.042], [-0.42, side * 0.5, side * 0.4], size * 1.05))
  }
  return { geo: flower(green, bells), tints: ['#94a0e0', '#aaa5e8', '#8b9adc', '#b8b0ec', '#94a0e0'], height: [0.46, 0.62], nod: 2.4 }
}

/** Four crumpled petals round a dark eye, on a wiry stem with one nodding bud. */
function poppies(high: boolean): Bloom {
  const leaf = (yaw: number, len: number) => reed(yaw, len, 0.05, 0.26, '#547f50', '#94b57a', high)
  const green = [
    stem([0.03, 0.82, 0.02], 0.013, '#87a566'),
    paint(tube([[0, 0.2, 0], [-0.08, 0.48, 0.02], [-0.13, 0.62, 0.05], [-0.17, 0.57, 0.08]], (t) => mix(0.011, 0.008, t), 6, 4), '#87a566'),
    paint(ball(2, 0.045, [-0.18, 0.52, 0.09], [0.8, 1.25, 0.8]), '#8fae6e'),
    leaf(0.3, 0.42), leaf(1.6, 0.34), leaf(2.8, 0.44), leaf(4.0, 0.36), leaf(5.2, 0.4),
  ]
  const parts: Geo[] = [], shade = hex('#5a3038')
  for (let k = 0; k < 4; k++) {
    const yaw = k * Math.PI / 2 + 0.3, s = Math.sin(yaw), c = Math.cos(yaw), over = k % 2
    parts.push(sheet(high ? 6 : 4, high ? 4 : 2, (u, v) => {
      const a = (u - 0.5) * 2.15, r = 0.025 + 0.185 * Math.sin(v * 1.45) * (1 - 0.16 * Math.abs(2 * u - 1) ** 3) + 0.007 * v * v * Math.sin(u * 13 + k)
      const y = 0.15 * v ** 1.7 - over * 0.014 + 0.009 * Math.sin(u * 9 + k * 2) * v
      const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r
      return [x0 * c + z0 * s, y, -x0 * s + z0 * c]
    }, (_u, v, out) => { v < 0.2 ? out.copy(shade) : out.setScalar(mix(0.84, 1.1, v) * (over ? 0.93 : 1)) }))
  }
  // Seed pod and the ring of dark stamens. Dark enough to survive any petal tint.
  parts.push(paint(ball(2, 0.04, [0, 0.035, 0], [1, 1, 1]), (_x, y, _z, _n, c) => { c.set(y > 0.055 ? '#b9c48c' : '#6b7a50') }))
  parts.push(sheet(high ? 10 : 7, 1, (u, v) => [Math.sin(u * 6.283) * mix(0.03, 0.078, v), 0.02 + v * 0.03 + 0.008 * Math.cos(u * 6.283 * 5), Math.cos(u * 6.283) * mix(0.03, 0.078, v)], (_u, _v, c) => c.set('#3a2430')))
  const head = place(merge(parts), [0.03, 0.82, 0.02], [0.42, 0, 0], 0.96)
  return { geo: flower(green, [head]), tints: ['#e9705c', '#f08d70', '#e9705c', '#f6b295', '#e4655a'], height: [0.46, 0.62], nod: 1.8 }
}
