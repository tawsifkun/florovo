import * as THREE from 'three'
import type { TownLook } from '../../../../shared/newyear'
import { ball, clamp, type Geo, hex, type Kit, merge, mix, noise, type Paint, place, sheet, slab, smooth, tube, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { blanket, snowPaint, stuff } from './ground'
import { block, type Face, icicles, plaster, ring, stand, stone, wood, Yard } from './houses'
import { ALWAYS, buildHalos, glass, type Halo, LAMPLIGHT, type Light, setOrder, shine } from './lamps'
import { snowAt, TOWER } from './layout'

/** `hook` is where strings of bulbs are tied. */
export type Tower = { lights: Light[]; hook: Vec; tick(time: number): void; setClock(left: number): void; toll(): void }
/** What a style hands over besides its walls: clock faces, where the bell hangs, and the lighthouse's lamp. */
type Plan = { clocks: { face: Face; y: number; out: number; r: number }[]; dial: [string, string]; bell: { at: Vec; size: number }; lamp?: Vec; glow: Vec; hook: Vec; windows: number[] }

const SIDES: Face[] = ['front', 'right', 'back', 'left']

/** A form turned on a wheel. `at` gives half its width and its height; `square` above 2 presses it into four sides. */
function turned(n: number, rows: number, at: (a: number, v: number) => [number, number], square = 2): Geo {
  const g = sheet(n, rows, (u, v) => {
    const a = u * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), [r, y] = at(a, v), k = square === 2 ? r : r / (Math.abs(s) ** square + Math.abs(c) ** square) ** (1 / square)
    return [s * k, y, c * k]
  })
  // First and last column are the same edge, so they share a normal.
  const nor = g.attributes.normal!
  for (let j = 0; j <= rows; j++) {
    const a = j * (n + 1), b = a + n, x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1
    for (const i of [a, b]) nor.setXYZ(i, x / l, y / l, z / l)
  }
  return g
}
/** Straight pieces between heights: walls, cornices. */
const drum = (n: number, line: [number, number][], square = 2) => turned(n, line.length - 1, (_a, v) => line[Math.round(v * (line.length - 1))]!, square)
/** Snow all round a ledge that is `half` wide and `deep` from edge to wall. */
const ledge = (n: number, half: number, y: number, deep: number, tall: number, square: number, seed: number) => paint(turned(n, 6, (a, v) => {
  const w = v * Math.PI * 1.05 - 0.15, k = 0.55 + 0.9 * noise(Math.sin(a) * 2 + seed, Math.cos(a) * 2 + 4)
  return [half - deep / 2 + Math.cos(w) * (deep / 2 + 0.012), y + Math.sin(w) * tall * k]
}, square), snowPaint)
/**
 * Snow on a roof whose outline is `line` (half width by height, from the eaves up). It begins raggedly somewhere above the
 * eaves, thick, and thins out towards the top.
 */
function capped(n: number, line: (h: number) => [number, number], from: number, rag: number, deep: number, square: number, seed: number) {
  const rows = 9
  return paint(turned(n, rows, (a, v) => {
    const start = from + rag * (noise(Math.sin(a) * 2.4 + seed, Math.cos(a) * 2.4 + 5) - 0.5) + rag * 0.5 * (noise(Math.sin(a) * 6 + seed, Math.cos(a) * 6) - 0.5)
    const h = v === 0 ? start + 0.02 : mix(start, 1, ((v * rows - 1) / (rows - 1)) ** 1.15), [r, y] = line(h)
    const t = v === 0 ? -0.006 : deep * mix(1, 0.45, h) * (0.7 + 0.6 * noise(Math.sin(a) * 3 + seed, Math.cos(a) * 3 + h * 5))
    return [Math.max(0.004, r + t * (h > 0.97 ? 0.4 : 1)), y + t * 0.35]
  }, square), snowPaint)
}
/** Rows of slates or shingles, each a little proud of the one above. */
function scales(n: number, line: (h: number) => [number, number], from: number, to: number, rows: number, tones: [string, string], square: number): Geo {
  const lo = hex(tones[0]), hi = hex(tones[1])
  return merge(Array.from({ length: rows }, (_, r) => {
    const a0 = mix(from, to, r / rows), a1 = mix(from, to, (r + 1.3) / rows), cut = 3
    return paint(turned(n * cut, 2, (a, v) => {
      const k = Math.round((a / (Math.PI * 2)) * n * cut), tip = v === 0 ? (k % cut === (r % 2) ? 0.006 : -0.008) : 0, [w, y] = line(Math.min(1, mix(a0, a1, v)))
      return [w + 0.022 * (1 - v) + 0.004, y + tip]
    }, square), (x, y, z, nn, c) => {
      const k = Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * n + (r % 2) * 0.5)
      c.copy(lo).lerp(hi, clamp(0.2 + 0.75 * noise(k * 5.3 + r * 7.7, r + 2.5) + nn.y * 0.2)).multiplyScalar(0.94 + 0.1 * noise(x * 40 + z * 40, y * 40))
    })
  }))
}
const gold = wood('#a8742c', '#ffd77e'), iron = wood('#262d49', '#59658f')

/** Bricks or stones set into every side, some proud, some worn back, none where a door or window goes. */
function courses(y: Yard, half: (v: number) => number, from: number, to: number, tall: number, wide: number, share: number, p: Paint, holes: (face: Face, u: number, v: number) => boolean) {
  const rows = Math.round((to - from) / tall)
  for (const f of SIDES) for (let r = 0; r < rows; r++) {
    const v = from + (r + 0.5) * tall, w = half(v), n = Math.max(2, Math.round((w * 2) / wide)), bw = (w * 2) / (n - 0.5)
    for (let k = 0; k < n; k++) {
      const half0 = k === (r % 2 ? 0 : n - 1), x0 = -w + (r % 2 ? Math.max(0, k - 0.5) : k) * bw, bwide = half0 ? bw / 2 : bw, u = x0 + bwide / 2
      if (y.rand() > share || holes(f, u, v)) continue
      y.put(block(bwide - 0.013, tall - 0.013, 0.04, true, 0.3), p, f, u, v, w - y.w / 2 - 0.008 + y.rand() * 0.012, (y.rand() - 0.5) * 0.02)
    }
  }
}
/** A thing on a stick: ball, spike and a little flag that has turned with the wind. */
function vane(y: Yard, at: number, tall: number) {
  y.add(ball(3, 0.03), gold, [0, at + 0.02, 0])
  y.add(tube([[0, at, 0], [0, at + tall / 2, 0], [0, at + tall, 0]], (t) => mix(0.009, 0.004, t), 3, 5), gold)
  y.add(slab([[0.012, 0], [0.12, 0.012], [0.095, 0.035], [0.12, 0.058], [0.012, 0.07]], 0.01, 0.05), gold, [0, at + tall * 0.55, 0], [0, 0.35, 0])
  y.add(ball(2, 0.013), gold, [0, at + tall, 0])
}

// ---------------------------------------------------------------- the four towers

function stoneTower(y: Yard, high: boolean): Plan {
  const n = high ? 32 : 24, rock = stone('#767a97', '#d3cfd0'), pale = stone('#a3a4b8', '#efe9df'), half = (v: number) => mix(0.325, 0.272, clamp(v / 1.14))
  y.w = y.d = 0.6
  y.solid.push(paint(drum(n, [[0.335, -0.35], [0.325, 0], [half(0.4), 0.4], [half(0.8), 0.8], [0.27, 1.16]], 14), stone('#5c617f', '#8a8ea8')))
  courses(y, half, 0.02, 1.13, high ? 0.111 : 0.185, high ? 0.155 : 0.25, 0.94, rock, (f, u, v) => (f === 'front' && Math.abs(u) < 0.14 && v < 0.38) || (Math.abs(u) < 0.085 && v > 0.55 && v < 0.87))
  y.door('front', 0, 0.17, 0.29, { leaf: wood('#7d2f2c', '#c55f4c'), frame: pale, arch: 0.085, out: 0.03, light: true })
  for (const f of SIDES) y.window(f, 0, 0.71, 0.095, 0.21, { frame: pale, arch: 0.0475, bars: [2, 3], out: half(0.71) - 0.3 + 0.018, home: f === 'left' })
  // The clock's own storey reaches out on stone brackets.
  y.solid.push(paint(drum(n, [[0.27, 1.1], [0.335, 1.17], [0.338, 1.21], [0.312, 1.225], [0.306, 1.5], [0.312, 1.765], [0.352, 1.79], [0.356, 1.83], [0.3, 1.845], [0.002, 1.85]], 14), pale))
  for (const f of SIDES) {
    for (const s of [-1, 1]) {
      y.put(block(0.05, 0.54, 0.03, true), rock, f, s * 0.284, 1.495, 0.012)
      for (const k of [1, 2.6]) y.put(block(0.05, 0.075, 0.06, true), rock, f, s * k * 0.09, 1.125, 0.0)
    }
  }
  y.snow.push(ledge(n, 0.356, 1.83, 0.13, 0.05, 14, 3))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) y.add(block(0.105, 0.3, 0.105), pale, [sx * 0.2, 1.99, sz * 0.2])
  for (const f of SIDES) y.put(arch(0.3, 0.13, 0.09), pale, f, 0, 2.075, -0.092)
  const line = (h: number): [number, number] => [0.315 * (1 - h) ** 1.12 + 0.012 + 0.05 * (1 - h) ** 9, 2.13 + h * 0.63]
  y.solid.push(paint(turned(n, 6, (_a, v) => line(v), 10), wood('#3d4259', '#6f7690')), paint(drum(n, [[0.25, 2.12], [0.372, 2.115], [0.377, 2.135]], 10), pale))
  y.solid.push(scales(high ? 32 : 24, line, 0, 0.42, high ? 5 : 3, ['#474d68', '#8f95ac'], 10))
  y.snow.push(capped(high ? 40 : 28, line, 0.27, 0.24, 0.05, 10, 2))
  vane(y, 2.76, 0.2)
  return {
    clocks: SIDES.map((face) => ({ face, y: 1.495, out: 0.01, r: 0.265 })), dial: ['#fff0c8', '#f8cf86'],
    bell: { at: [0, 2.11, 0], size: 0.95 }, glow: [0, 1.93, 0], hook: [0, 1.09, 0.33], windows: [5, 17, 29],
  }
}
/** A flat piece with a round opening cut out of its lower edge, between two posts. */
function arch(w: number, h: number, d: number): Geo {
  const n = 10, front = sheet(n, 1, (u, v) => {
    const x = (u - 0.5) * w
    return [x, v ? h / 2 : -h / 2 + Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) * h * 0.72, d / 2]
  })
  const under = sheet(n, 1, (u, v) => {
    const x = (u - 0.5) * w
    return [x, -h / 2 + Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) * h * 0.72, (v - 0.5) * d]
  })
  return merge([front, under])
}

function timberTower(y: Yard, high: boolean): Plan {
  const n = high ? 32 : 24, red = wood('#7f2b26', '#c65a45'), white = wood('#c9c4c6', '#fff8ea'), dark = wood('#40322f', '#7d665c')
  y.w = y.d = 0.62
  const boards = (half: number, from: number, to: number, count: number) => {
    y.solid.push(paint(drum(n, [[half - 0.012, from - 0.02], [half - 0.012, (from + to) / 2], [half - 0.012, to + 0.02]], 16), wood('#5e211f', '#8b3a30')))
    for (const f of SIDES) {
      for (let k = 0; k < count; k++) y.put(block((half * 2) / count - 0.012, to - from, 0.024, true), red, f, ((k + 0.5) / count - 0.5) * half * 2, (from + to) / 2, half - y.w / 2 - 0.008 + 0.006 * (k % 2))
      for (const s of [-1, 1]) y.put(block(0.05, to - from, 0.034, true), white, f, s * (half - 0.016), (from + to) / 2, half - y.w / 2)
    }
  }
  y.solid.push(paint(drum(n, [[0.35, -0.35], [0.345, 0.05], [0.335, 0.085], [0.3, 0.09]], 14), stone('#6f738e', '#bfc0cc')))
  courses(y, () => 0.342, -0.02, 0.09, 0.09, 0.15, 1, stone('#767a97', '#c9c8d2'), (f, u) => f === 'front' && Math.abs(u) < 0.13)
  boards(0.315, 0.08, 0.87, high ? 7 : 5)
  y.door('front', 0, 0.18, 0.3, { leaf: wood('#2d5f55', '#5f9f8a'), frame: white, out: 0.028, light: true })
  for (const f of SIDES) y.window(f, 0, 0.63, 0.14, 0.19, { frame: white, bars: [2, 3], out: 0.03, home: f === 'right' })
  const skirt = (h: number): [number, number] => [0.46 - 0.17 * h ** 0.75, 0.82 + 0.29 * h]
  y.solid.push(paint(turned(n, 4, (_a, v) => skirt(v), 12), dark), paint(drum(n, [[0.3, 0.845], [0.455, 0.805], [0.462, 0.825]], 12), white))
  y.solid.push(scales(high ? 36 : 26, skirt, 0, 0.7, 3, ['#4b3a3c', '#9a7f74'], 12))
  y.snow.push(capped(high ? 44 : 30, skirt, 0.34, 0.3, 0.045, 12, 7))
  boards(0.292, 1.08, 1.7, high ? 6 : 4)
  const upper = (h: number): [number, number] => [0.4 - 0.2 * h ** 0.8, 1.67 + 0.24 * h]
  y.solid.push(paint(turned(n, 4, (_a, v) => upper(v), 12), dark), paint(drum(n, [[0.26, 1.69], [0.395, 1.655], [0.402, 1.675]], 12), white), scales(high ? 32 : 24, upper, 0, 0.6, 2, ['#4b3a3c', '#9a7f74'], 12))
  y.snow.push(capped(high ? 40 : 28, upper, 0.3, 0.26, 0.042, 12, 11))
  y.solid.push(paint(drum(n, [[0.21, 1.86], [0.2, 1.9], [0.002, 1.905]], 12), white))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) y.add(block(0.052, 0.31, 0.052), white, [sx * 0.165, 2.03, sz * 0.165])
  for (const f of SIDES) { y.put(arch(0.29, 0.09, 0.03), white, f, 0, 2.145, 0.165 - 0.31); y.put(block(0.3, 0.02, 0.022), white, f, 0, 1.97, 0.165 - 0.31) }
  // A slim spire with a skirt of its own.
  const line = (h: number): [number, number] => [0.29 * (1 - h) ** 1.9 + 0.055 * (1 - h) + 0.006, 2.17 + h * 0.62]
  y.solid.push(paint(turned(n, 8, (_a, v) => line(v), 7), dark), paint(drum(n, [[0.2, 2.185], [0.343, 2.155], [0.35, 2.175]], 7), white), scales(high ? 28 : 20, line, 0, 0.55, high ? 6 : 4, ['#4b3a3c', '#9a7f74'], 7))
  y.snow.push(capped(high ? 36 : 26, line, 0.13, 0.12, 0.045, 7, 5))
  vane(y, 2.78, 0.2)
  return {
    clocks: SIDES.map((face) => ({ face, y: 1.385, out: 0.008, r: 0.265 })), dial: ['#fff3d6', '#f5cd8c'],
    bell: { at: [0, 2.14, 0], size: 0.85 }, glow: [0, 1.99, 0], hook: [0, 0.78, 0.35], windows: [3, 15, 27],
  }
}

function brickTower(y: Yard, high: boolean): Plan {
  const n = high ? 32 : 24, brick = wood('#8a3d33', '#d5836a'), white = stone('#b9b4bb', '#fff5e4')
  y.w = y.d = 0.56
  y.solid.push(paint(drum(n, [[0.33, -0.35], [0.325, 0.1], [0.285, 0.13], [0.28, 0.5], [0.276, 1.1]], 16), (x, py, z, nn, c) => { plaster('#a85444')(x, py, z, nn, c); if (py < 0.13) stone('#8a889c', '#d6d2d4')(x, py, z, nn, c) }))
  courses(y, () => 0.28, 0.14, 1.08, high ? 0.0587 : 0.094, high ? 0.13 : 0.2, high ? 0.5 : 0.6, brick, (f, u, v) => (Math.abs(u) < 0.1 && v > 0.48 && v < 0.98) || (f === 'front' && Math.abs(u) < 0.15 && v < 0.42))
  for (const f of SIDES) {
    // White corner stones, long and short in turn.
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) y.put(block(k % 2 ? 0.055 : 0.085, 0.1, 0.05, true), white, f, s * (0.284 - (k % 2 ? 0.0275 : 0.0425)), 0.19 + k * 0.119, -0.006)
    y.window(f, 0, 0.72, 0.115, 0.36, { frame: white, arch: 0.0575, bars: [2, 4], out: 0.012, home: f === 'right' })
  }
  y.door('front', 0, 0.18, 0.29, { leaf: wood('#28507e', '#6596cb'), frame: white, arch: 0.09, out: 0.05, light: true })
  y.solid.push(paint(drum(n, [[0.27, 1.07], [0.325, 1.1], [0.33, 1.14], [0.302, 1.155]], 14), white))
  y.solid.push(paint(drum(n, [[0.296, 1.14], [0.296, 1.45], [0.296, 1.72]], 16), plaster('#b05a48')))
  courses(y, () => 0.296, 1.16, 1.71, high ? 0.0611 : 0.11, high ? 0.13 : 0.2, 0.55, brick, (_f, u, v) => Math.hypot(u, v - 1.435) < 0.25)
  for (const f of SIDES) for (const s of [-1, 1]) y.put(block(0.05, 0.56, 0.05, true), white, f, s * 0.275, 1.435, 0.012)
  y.solid.push(paint(drum(n, [[0.29, 1.7], [0.355, 1.735], [0.362, 1.78], [0.3, 1.795], [0.002, 1.8]], 14), white))
  if (high) for (const f of SIDES) for (let k = 0; k < 7; k++) y.put(block(0.034, 0.036, 0.04, true), white, f, (k / 6 - 0.5) * 0.54, 1.703, 0.03)
  y.snow.push(ledge(n, 0.362, 1.78, 0.14, 0.05, 14, 8))
  // An open round lantern of white columns under a copper dome.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    y.add(tube([[0, 1.78, 0], [0, 1.94, 0], [0, 2.09, 0]], (t) => 0.024 + 0.012 * (2 * t - 1) ** 6, 6, 6), white, [Math.sin(a) * 0.205, 0, Math.cos(a) * 0.205])
  }
  y.solid.push(paint(drum(n, [[0.17, 2.08], [0.25, 2.075], [0.268, 2.1], [0.268, 2.13], [0.24, 2.14]]), white))
  const line = (h: number): [number, number] => [Math.max(0.03, 0.245 * Math.cos(Math.min(1, h * 1.02) * Math.PI * 0.5) ** 0.75), 2.13 + 0.33 * Math.sin(h * Math.PI * 0.5)]
  y.solid.push(paint(turned(high ? 48 : 32, 9, (a, v) => { const [r, h] = line(v); return [r * (1 + 0.03 * Math.cos(a * 8) ** 8), h] }), wood('#3f7f76', '#9ad0b8')))
  y.snow.push(capped(n, line, 0.42, 0.34, 0.045, 2, 4))
  y.add(drum(12, [[0.05, 2.43], [0.045, 2.55], [0.07, 2.56], [0.02, 2.63]]), wood('#3f7f76', '#9ad0b8'))
  vane(y, 2.62, 0.22)
  return {
    clocks: SIDES.map((face) => ({ face, y: 1.435, out: 0.022, r: 0.265 })), dial: ['#fff6e0', '#f6d49a'],
    bell: { at: [0, 2.08, 0], size: 0.95 }, glow: [0, 1.93, 0], hook: [0, 1.06, 0.34], windows: [8, 20, 32],
  }
}

function lightTower(y: Yard, high: boolean): Plan {
  const n = high ? 36 : 24, radius = (v: number) => mix(0.355, 0.225, clamp(v / 1.8) ** 0.8), white = '#f4eee2', red = '#c5493d'
  y.w = y.d = 0.6
  // Doubled rows keep the edges of the painted bands sharp.
  const heights = [-0.35, 0, 0.12, 0.3, 0.44, 0.446, 0.62, 0.8, 0.806, 0.98, 1.12, 1.4, 1.52, 1.526, 1.62, 1.76]
  const chalk = plaster(white), band = plaster(red)
  y.solid.push(paint(drum(n, heights.map((h) => [radius(h), h])), (x, v, z, nn, c) => ((v > 0.445 && v < 0.801) || v > 1.525 ? band : chalk)(x, v, z, nn, c)))
  y.solid.push(paint(drum(n, [[0.39, -0.3], [0.385, 0.03], [0.37, 0.055], [0.33, 0.06]]), stone('#6f738e', '#c0c1cd')))
  y.door('front', 0, 0.17, 0.29, { leaf: wood('#28507e', '#6596cb'), frame: wood('#c9c4c6', '#fff8ea'), arch: 0.085, out: 0.05, light: true })
  const trim = wood('#c9c4c6', '#fff8ea')
  y.window('front', 0, 0.63, 0.105, 0.17, { frame: trim, arch: 0.0525, out: radius(0.63) - 0.295, home: true })
  for (const [f, v] of [['right', 0.33], ['left', 0.95], ['right', 1.2], ['back', 0.62]] as const) y.window(f, 0, v, 0.1, 0.16, { frame: trim, arch: 0.05, out: radius(v) - 0.295 })
  // The clocks sit in a round drum that goes right through the tower.
  const turn: Vec = [Math.PI / 2, 0, 0], tubeOf = (line: [number, number][]) => place(drum(n, line), [0, 1.18, 0], turn)
  y.solid.push(paint(tubeOf([[0.02, -0.345], [0.295, -0.345], [0.31, -0.33], [0.31, -0.29], [0.292, -0.28], [0.292, 0], [0.292, 0.28], [0.31, 0.29], [0.31, 0.33], [0.295, 0.345], [0.02, 0.345]]), wood('#bfb9bf', '#fff6e6')))
  y.snow.push(blanket(12, high ? 14 : 10, (s, t) => [Math.sin(s * 0.95) * 0.296, 1.18 + Math.cos(s * 0.95) * 0.296, t * 0.33], (s, t) => 0.018 + 0.034 * noise(s * 2 + 3, t * 2 + 8) * (1.2 - Math.abs(s))))
  // Gallery and rail.
  y.solid.push(paint(drum(n, [[0.22, 1.66], [0.3, 1.735], [0.345, 1.745], [0.35, 1.78], [0.3, 1.79], [0.05, 1.795]]), trim))
  y.snow.push(ledge(n, 0.335, 1.785, 0.13, 0.026, 2, 6))
  const posts = high ? 14 : 10
  for (let k = 0; k < posts; k++) {
    const a = (k / posts) * Math.PI * 2
    y.add(tube([[0, 1.77, 0], [0, 1.84, 0], [0, 1.915, 0]], () => 0.0075, 2, 4), iron, [Math.sin(a) * 0.325, 0, Math.cos(a) * 0.325])
  }
  for (const h of [1.85, 1.915]) y.solid.push(paint(drum(n, [[0.316, h - 0.004], [0.325, h - 0.009], [0.334, h], [0.325, h + 0.009], [0.316, h + 0.004]]), iron))
  // Lamp room: an iron cage round the light, and a red cap.
  y.solid.push(paint(drum(n, [[0.19, 1.78], [0.19, 1.835], [0.165, 1.845]]), plaster(red)))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2
    y.add(tube([[0, 1.83, 0], [0, 1.96, 0], [0, 2.1, 0]], () => 0.009, 2, 4), iron, [Math.sin(a) * 0.168, 0, Math.cos(a) * 0.168])
  }
  const line = (h: number): [number, number] => [Math.max(0.02, 0.235 * Math.cos(Math.min(1, h * 1.02) * Math.PI * 0.5) ** 0.85), 2.1 + 0.25 * Math.sin(h * Math.PI * 0.5)]
  y.solid.push(paint(turned(n, 8, (_a, v) => line(v)), wood('#8e2f2a', '#dd6a55')), paint(drum(n, [[0.16, 2.1], [0.245, 2.085], [0.252, 2.105], [0.23, 2.12]]), trim))
  y.snow.push(capped(n, line, 0.34, 0.3, 0.045, 2, 9))
  y.add(ball(3, 0.045), wood('#8e2f2a', '#dd6a55'), [0, 2.37, 0])
  vane(y, 2.4, 0.22)
  // The bell hangs under the gallery on a bracket of its own.
  y.add(tube([[0.2, 1.5, 0], [0.34, 1.56, 0], [0.43, 1.52, 0]], () => 0.014, 6, 6), iron)
  y.add(tube([[0.22, 1.36, 0], [0.28, 1.47, 0], [0.37, 1.545, 0]], () => 0.01, 5, 5), iron)
  return {
    clocks: (['front', 'back'] as const).map((face) => ({ face, y: 1.18, out: 0.047, r: 0.265 })), dial: ['#fff3d6', '#f6d090'],
    bell: { at: [0.43, 1.52, 0], size: 0.72 }, lamp: [0, 1.97, 0], glow: [0.43, 1.45, 0.12], hook: [0, 0.86, 0.335], windows: [4, 11, 22, 34],
  }
}

const TOWERS: Record<TownLook['tower'], (y: Yard, high: boolean) => Plan> = { stone: stoneTower, timber: timberTower, brick: brickTower, lighthouse: lightTower }
const TURN = 0.2, SIZE = 0.93

// ---------------------------------------------------------------- clock, bell and beam

/** Hours, minutes, and a slim gold hand that only comes out for the last minute. */
const HANDS: [outline: [number, number][], colour: string][] = [
  [[[-0.017, -0.035], [0.017, -0.035], [0.014, 0.075], [0.034, 0.1], [0, 0.158], [-0.034, 0.1], [-0.014, 0.075]], '#1d2444'],
  [[[-0.013, -0.05], [0.013, -0.05], [0.008, 0.13], [0.021, 0.152], [0, 0.222], [-0.021, 0.152], [-0.008, 0.13]], '#1d2444'],
  [[[-0.0065, -0.07], [0.0065, -0.07], [0.003, 0.205], [-0.003, 0.205]], '#d9482f'],
]

export function buildTower(kit: Kit, style: TownLook['tower']): Tower {
  const y = new Yard(40, kit.high), plan = TOWERS[style](y, kit.high), base: Vec = [TOWER.x, snowAt(TOWER.x + Math.sin(TURN) * TOWER.r, TOWER.z + Math.cos(TURN) * TOWER.r) + 0.02, TOWER.z]
  const dials: Geo[] = [], pale = hex(plan.dial[0]), edge = hex(plan.dial[1]), rim = plan.lamp ? wood('#a8742c', '#ffd77e') : style === 'timber' ? wood('#c9c4c6', '#fff8ea') : gold
  for (const c of plan.clocks) {
    const n = kit.high ? 32 : 22, round = Array.from({ length: n }, (_, i): [number, number] => [Math.cos((i / n) * Math.PI * 2) * (c.r + 0.004), Math.sin((i / n) * Math.PI * 2) * (c.r + 0.004)])
    dials.push(paint(y.on(sheet(n, 2, (u, v) => {
      const a = u * Math.PI * 2, r = (1 - v) * c.r
      return [Math.cos(a) * r, Math.sin(a) * r, 0.012 * v]
    }), c.face, 0, c.y, c.out), (x, v, z, _n, o) => {
      const across = c.face === 'front' || c.face === 'back' ? x : z
      o.copy(pale).lerp(edge, smooth(0.35, 1.02, Math.hypot(across, v - c.y) / c.r)).multiplyScalar(1.04)
    }))
    y.put(ring(round, 0.042, 0.04), rim, c.face, 0, c.y, c.out)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, big = k % 3 === 0, long = big ? 0.054 : 0.034
      y.put(block(big ? 0.022 : 0.012, long, 0.01, true), '#2a3157', c.face, Math.sin(a) * (c.r - 0.026 - long / 2), c.y + Math.cos(a) * (c.r - 0.026 - long / 2), c.out + 0.012, -a)
    }
    y.put(ball(2, 0.017), gold, c.face, 0, c.y, c.out + 0.044)
  }
  if (style !== 'lighthouse') {
    const tips: Vec[] = [], long: number[] = []
    for (let k = 0; k < 9; k++) { tips.push([(y.rand() - 0.5) * 0.6, style === 'timber' ? 1.66 : style === 'brick' ? 1.74 : 1.795, style === 'timber' ? 0.4 : 0.352]); long.push(0.025 + y.rand() * 0.05) }
    y.solid.push(icicles(tips, long))
  }
  y.rough.push(turned(8, 1, (_a, v) => [plan.lamp ? 0.24 : 0.28, mix(-0.3, plan.lamp ? 1.75 : 1.8, v)], 8), turned(8, 2, (_a, v) => (plan.lamp ? [[0.16, 1.7], [0.22, 2.1], [0.02, 2.4]] : [[0.22, 1.75], [0.3, 2.12], [0.02, 2.74]])[Math.round(v * 2)] as [number, number], 4))
  y.hook = plan.hook
  const done = stand(y, base, TURN, SIZE, () => {}), move = (g: Geo) => place(g, base, [0, TURN, 0], SIZE)

  // Light: windows, the clock faces themselves, and the glow the bell hangs in.
  let k = 0
  for (const p of y.panes) if (!p.home) p.light.order = p.halo.order = plan.windows[k++ % plan.windows.length]! + (k > plan.windows.length ? 2 : 0)
  for (const p of y.panes) setOrder(p.g, p.light.order)
  const lights: Light[] = y.panes.map((p) => p.light), halos: Halo[] = y.panes.map((p) => p.halo)
  for (const c of plan.clocks) {
    const at = y.on(ball(1, 0.001), c.face, 0, c.y, c.out + 0.05).attributes.position!.array, yaw = TURN + SIDES.indexOf(c.face) * (Math.PI / 2), dir: Vec = [Math.sin(yaw), 0, Math.cos(yaw)], p = done.point([at[0]!, at[1]!, at[2]!])
    lights.push({ at: p, dir, power: 1.1, order: ALWAYS })
    halos.push({ at: p, dir, size: 0.62, power: 0.5, order: ALWAYS })
  }
  const glow = done.point(plan.glow), lamp = plan.lamp && done.point(plan.lamp)
  lights.push({ at: glow, power: plan.lamp ? 0.6 : 1.5, order: ALWAYS })
  if (lamp) {
    lights.push({ at: lamp, power: 3, order: ALWAYS })
    halos.push({ at: lamp, size: 0.85, power: 1.25, order: ALWAYS }, { at: lamp, size: 0.36, power: 1, order: ALWAYS })
    dials.push(paint(place(drum(16, [[0.12, -0.13], [0.15, -0.09], [0.15, 0.09], [0.12, 0.12]]), plan.lamp!), (_x, v, _z, _n, c) => { c.set('#ffd98c').lerp(hex('#fff6d8'), smooth(0.12, 0, Math.abs(v - plan.lamp![1]))).multiplyScalar(1.15) }))
  } else halos.push({ at: glow, size: 0.42, power: 0.55, order: ALWAYS })

  const near = [...LAMPLIGHT, ...lights]
  kit.ghost(done.rough.clone(), kit.blockers)
  kit.mesh(merge([shine(done.solid, 0, near), shine(done.snow, 1, near)]), stuff(kit), { coarse: shine(paint(done.rough, '#fff'), 0) })
  kit.mesh(merge(y.panes.map((p) => p.g)), glass(kit), { cast: false, receive: false })
  kit.mesh(move(merge(dials)), kit.paints.get('bulb', () => new THREE.MeshBasicMaterial({ vertexColors: true })), { cast: false, receive: false })
  buildHalos(kit, halos)

  // One mesh holds every hand of every face. The graphics chip turns each about its own hub.
  const { uHands, uThin } = handUniforms(kit), hands: Geo[] = []
  for (const c of plan.clocks) HANDS.forEach(([outline, colour], h) => {
    const g = paint(move(y.on(slab(outline, 0.01, 0.06), c.face, 0, c.y, c.out + 0.022 + h * 0.008)), colour), n = g.attributes.position!.count
    const yaw = TURN + SIDES.indexOf(c.face) * (Math.PI / 2), hub = done.point(y.on(ball(1, 0), c.face, 0, c.y, c.out).attributes.position!.array.slice(0, 3) as unknown as Vec)
    g.setAttribute('aHub', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? hub[i % 4]! : h)), 4))
    g.setAttribute('aFace', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? Math.cos(yaw) : Math.sin(yaw))), 2))
    hands.push(g)
  })
  kit.mesh(merge(hands), kit.paints.get('hands', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHands, uThin })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHub;\nattribute vec2 aFace;\nuniform vec3 uHands;\nuniform float uThin;')
        .replace('#include <begin_vertex>', `vec3 axis = vec3(aFace.x, 0.0, aFace.y), arm = position - aHub.xyz;
        float turn = aHub.w < 0.5 ? uHands.x : aHub.w < 1.5 ? uHands.y : uHands.z, c = cos(turn), s = sin(turn);
        // Clockwise for whoever stands in front of the face.
        arm = arm * c - cross(axis, arm) * s + axis * dot(axis, arm) * (1.0 - c);
        vec3 transformed = aHub.xyz + arm * (aHub.w > 1.5 ? uThin : 1.0);`)
    }
    m.customProgramCacheKey = () => 'hands'
    return m
  }), { cast: false })

  // The bell turns about the yoke it hangs from.
  const swing = new THREE.Group()
  swing.position.set(...done.point(plan.bell.at))
  swing.rotation.y = TURN
  kit.group.add(swing)
  const k0 = plan.bell.size * SIZE, bronze = wood('#9a5f22', '#ffc865')
  const bell = merge([
    paint(drum(kit.high ? 18 : 12, [[0.06, -0.186], [0.108, -0.2], [0.112, -0.188], [0.088, -0.15], [0.07, -0.1], [0.062, -0.06], [0.045, -0.034], [0.004, -0.026]]), bronze),
    paint(ball(2, 0.026, [0, -0.205, 0]), wood('#5b3a20', '#a06a34')), paint(block(0.15, 0.026, 0.034), wood('#5a3d2c', '#94694a')), paint(block(0.03, 0.04, 0.03), wood('#5a3d2c', '#94694a')),
  ])
  shine(bell, 0, [{ at: [0.05, -0.1, 0.26], power: 1.5, order: ALWAYS }, { at: [-0.2, -0.05, -0.1], power: 0.8, order: ALWAYS }])
  kit.mesh(place(bell, [0, 0, 0], [0, 0, 0], k0), stuff(kit), { cast: false, parent: swing })
  let angle = 0, speed = 0, push = 1, before = -1

  const beam = lamp && buildBeam(kit, lamp)
  return {
    lights, hook: done.hook,
    tick(time) {
      let dt = before < 0 ? 0 : Math.min(0.1, Math.max(0, time - before))
      before = time
      for (; dt > 0; dt -= 0.02) {
        const h = Math.min(dt, 0.02)
        speed -= (angle * 30 + speed * 0.75) * h
        angle += speed * h
      }
      swing.rotation.z = angle
      if (beam) beam.rotation.y = time * 0.22
    },
    setClock(left) {
      const s = left / 1000, whole = Math.floor(s), rest = s - whole
      uHands.value.set(-left / 43_200_000, -left / 3_600_000, 0).multiplyScalar(Math.PI * 2)
      // The gold hand waits, then jumps so that it lands on the second. All three meet on the stroke.
      uHands.value.z = s > 0 ? -((whole + smooth(0, 0.16, rest)) / 60) * Math.PI * 2 : 0
      uThin.value = clamp(Math.min(60 - s, 1 + s / 2))
    },
    toll() {
      // Always along with the swing it already has.
      push = Math.abs(speed) > 0.3 ? Math.sign(speed) : -push
      speed = clamp(speed + push * 3.4, -5, 5)
    },
  }
}

function handUniforms(kit: Kit) {
  return kit.paints.get('handUniforms', () => ({ uHands: { value: new THREE.Vector3() }, uThin: { value: 0 }, dispose() {} }))
}

/** Two soft cones of light that go slowly round. */
function buildBeam(kit: Kit, at: Vec) {
  const cone = (s: number) => sheet(kit.high ? 20 : 14, 6, (u, v) => {
    const a = -u * Math.PI * 2, r = mix(0.07, 0.62, v)
    return [s * (0.1 + v * 3.1), Math.sin(a) * r * 0.62 - 0.12 * v, Math.cos(a) * r * s]
  })
  const mesh = kit.mesh(merge([cone(1), cone(-1)]), kit.paints.get('beam', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vFar; varying float vEdge; void main() { vFar = abs(position.x) / 3.2; vec4 p = modelViewMatrix * vec4(position, 1.0); vEdge = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float vFar; varying float vEdge; void main() { float a = pow(1.0 - vFar, 1.8) * vEdge * vEdge * 0.2; gl_FragColor = vec4(1.0, 0.84, 0.55, a); }',
  })), { cast: false, receive: false })
  mesh.position.set(...at)
  mesh.renderOrder = 5
  return mesh
}
