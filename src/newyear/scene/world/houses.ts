import * as THREE from 'three'
import type { TownLook } from '../../../../shared/newyear'
import type { Slowly } from '../slowly'
import { rng } from '../../../scene/util'
import { ball, clamp, type Geo, hex, type Kit, merge, mix, noise, type Paint, place, sheet, smooth, tube, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { blanket, SNOW, snowPaint, stuff } from './ground'
import { ALWAYS, buildHalos, glass, type Halo, LAMPLIGHT, type Light, lit, pane, setOrder, shine } from './lamps'
import { HOUSES, snowAt } from './layout'

/** What other parts need to know about the houses: where light comes from, and where a string of bulbs can be tied. */
export type Street = { lights: Light[]; hooks: Vec[] }

// ---------------------------------------------------------------- pieces

const BLOCKS: number[][] = []
/** Triangles of a box with all its edges taken off, wound outwards. `open` leaves out the side nobody sees. */
function blockIndex(open: boolean) {
  const have = BLOCKS[open ? 1 : 0]
  if (have) return have
  const sign = (c: number, a: number) => ((c >> a) & 1 ? 1 : -1), idx: number[] = []
  const at = (v: number) => [0, 1, 2].map((a) => sign(Math.floor(v / 3), a) * (v % 3 === a ? 1 : 0.8))
  const tri = (a: number, b: number, c: number) => {
    const [p, q, r] = [at(a), at(b), at(c)] as [number[], number[], number[]], u = q.map((v, i) => v - p[i]!), w = r.map((v, i) => v - p[i]!)
    const out = (u[1]! * w[2]! - u[2]! * w[1]!) * (p[0]! + q[0]!) + (u[2]! * w[0]! - u[0]! * w[2]!) * (p[1]! + q[1]!) + (u[0]! * w[1]! - u[1]! * w[0]!) * (p[2]! + q[2]!)
    idx.push(a, ...(out > 0 ? [b, c] : [c, b]))
  }
  const back = (...cs: number[]) => open && cs.every((c) => !(c & 4))
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3
    for (const s of [0, 1]) {
      const [p, q, r, t] = [s << a, (s << a) | (1 << b), (s << a) | (1 << b) | (1 << c), (s << a) | (1 << c)] as const
      if (!(a === 2 && back(p, q, r, t))) { tri(p * 3 + a, q * 3 + a, r * 3 + a); tri(p * 3 + a, r * 3 + a, t * 3 + a) }
      for (const o of [0, 1]) {
        const k = (s << a) | (o << b), l = k | (1 << c)
        if (back(k, l)) continue
        tri(k * 3 + a, l * 3 + a, l * 3 + b)
        tri(k * 3 + a, l * 3 + b, k * 3 + b)
      }
    }
  }
  for (let c = 0; c < 8; c++) if (!back(c)) tri(c * 3, c * 3 + 1, c * 3 + 2)
  return (BLOCKS[open ? 1 : 0] = idx)
}
/** A box with worn edges: beams, bricks, steps. Its flat sides stay flat and its edges shade round. */
export function block(w: number, h: number, d: number, open = false, worn = 0.22): Geo {
  const half = [w / 2, h / 2, d / 2], b = Math.min(w, h, d) * worn, pos: number[] = [], nor: number[] = []
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) {
    const s = (c >> k) & 1 ? 1 : -1
    pos.push(s * (half[k]! - (k === a ? 0 : b)))
    nor.push(k === a ? s : 0)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(blockIndex(open)), 1))
  return g
}

/** A flat, soft-edged ring round an outline in x/y: window and door frames. */
export function ring(outline: [number, number][], wide: number, deep: number): Geo {
  const n = outline.length
  return sheet(n, 3, (u, v) => {
    const i = Math.round(u * n) % n, [px, py] = outline[i]!, [ax, ay] = outline[(i + n - 1) % n]!, [bx, by] = outline[(i + 1) % n]!
    const la = Math.hypot(px - ax, py - ay), lb = Math.hypot(bx - px, by - py), nx = (py - ay) / la + (by - py) / lb, ny = -(px - ax) / la - (bx - px) / lb, k = 2 / (nx * nx + ny * ny)
    const row = Math.round(v * 3), out = [0.5, 0.36, -0.36, -0.5][row]! * wide
    return [px + nx * k * out, py + ny * k * out, row === 0 || row === 3 ? -deep * 0.2 : deep]
  })
}
/** Outline of an opening standing on y = -h/2, anticlockwise, with a round top if `arch` is given. */
export function opening(w: number, h: number, arch = 0): [number, number][] {
  if (!arch) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const pts: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2]]
  for (let k = 0; k <= 6; k++) pts.push([(Math.cos((k / 6) * Math.PI) * w) / 2, h / 2 - arch + Math.sin((k / 6) * Math.PI) * arch])
  return pts
}

/** A thin round thing through a few points: twigs, icicles, logs. Much quicker to make than tube(), and there are hundreds. */
export function rod(pts: Vec[], radius: (t: number) => number, sides: number): Geo {
  const n = pts.length, pos: number[] = [], nor: number[] = [], idx: number[] = [], d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  // One turn of the frame for the whole length: they are never bent far enough to twist.
  d.set(pts[n - 1]![0] - pts[0]![0], pts[n - 1]![1] - pts[0]![1], pts[n - 1]![2] - pts[0]![2]).normalize()
  a.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize()
  b.crossVectors(d, a)
  const add = (p: Vec, r: number, x: number, y: number, z: number) => { pos.push(p[0] + x * r, p[1] + y * r, p[2] + z * r); nor.push(x, y, z) }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) {
    const w = (j / sides) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), q = i * sides + j, k = i * sides + ((j + 1) % sides)
    add(pts[i]!, radius(i / (n - 1)), a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s)
    if (i < n - 1) idx.push(q, k, q + sides, k, k + sides, q + sides)
  }
  // Flat ends with corners of their own, so a sawn log looks sawn.
  for (const end of [0, 1]) {
    const p = pts[end * (n - 1)]!, r = radius(end), s = end ? 1 : -1, o = pos.length / 3
    if (r < 0.004) continue
    add(p, 0, d.x * s, d.y * s, d.z * s)
    for (let j = 0; j < sides; j++) {
      const k = (end * (n - 1) * sides + j) * 3
      pos.push(pos[k]!, pos[k + 1]!, pos[k + 2]!)
      nor.push(d.x * s, d.y * s, d.z * s)
      idx.push(o, ...(end ? [o + 1 + j, o + 1 + ((j + 1) % sides)] : [o + 1 + ((j + 1) % sides), o + 1 + j]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  return g
}

export function icicles(at: Vec[], length: number[]): Geo {
  return paint(merge(at.map((p, i) => rod([p, [p[0], p[1] - length[i]! * 0.5, p[2]], [p[0] + 0.002, p[1] - length[i]!, p[2]]], (t) => 0.0085 * (1 - t) ** 0.8 + 0.0008, 4))), (_x, _y, _z, n, c) => {
    c.set('#a9c2f0').lerp(SNOW, clamp(0.4 + n.z * 0.4 + n.x * 0.3))
  })
}

export const wood = (lo: string, hi: string): Paint => {
  const a = hex(lo), b = hex(hi)
  return (x, y, z, n, c) => { c.copy(a).lerp(b, clamp(0.4 + 0.3 * n.y + 0.25 * n.z + 0.6 * (noise(x * 26 + z * 26, y * 8) - 0.5))) }
}
/** Painted plaster, clouded, a little darker under the roof and dusted with snow at the foot. */
export const plaster = (tone: string, eave = 9): Paint => {
  const a = hex(tone), low = hex(tone).lerp(hex('#6d6fa0'), 0.35)
  return (x, y, z, n, c) => {
    c.copy(low).lerp(a, clamp(0.62 + 0.75 * (noise(x * 5 + z * 6, y * 5) - 0.4) + n.y * 0.2)).lerp(low, 0.5 * smooth(eave - 0.13, eave, y) * (1 - Math.abs(n.z) * 0.4))
    c.lerp(SNOW, 0.4 * smooth(0.075, 0.03, y + 0.04 * noise(x * 13 + z * 11, 3)))
  }
}
export const stone = (lo: string, hi: string): Paint => {
  const a = hex(lo), b = hex(hi)
  return (x, y, z, n, c) => { c.copy(a).lerp(b, clamp(0.4 + 0.3 * n.y + 0.2 * n.z + 0.7 * (noise(x * 17 + z * 13, y * 15) - 0.5))) }
}

/** Walls with rounded corners, tall enough for the gable at front and back. The ridge runs along z. */
export function shell(w: number, d: number, from: number, eave: number, ridge: number, round: number, swell = 0): Geo {
  const line: [number, number][] = [], corner = round > 0.05 ? 4 : 2, nx = 8, nz = 4
  for (const [sx, sz, a0, n, along] of [[-1, 1, 180, nx, 0], [1, 1, 90, nz, 1], [1, -1, 0, nx, 0], [-1, -1, -90, nz, 1]] as const) {
    for (let k = 0; k <= corner; k++) {
      const a = ((a0 - (k * 90) / corner) * Math.PI) / 180
      // Angles measured from +x towards +z, walking front, right, back, left.
      line.push([sx * (w / 2 - round) + Math.cos(a) * round, sz * (d / 2 - round) + Math.sin(a) * round])
    }
    const [ex, ez] = along ? [sx * (w / 2), sz * (d / 2 - round)] : [sx * (w / 2 - round), sz * (d / 2)]
    for (let k = 1; k < n; k++) line.push(along ? [ex, ez * (1 - (2 * k) / n)] : [ex * (1 - (2 * k) / n), ez])
  }
  line.push(line[0]!)
  // Two rows close to the snow, so what clings to the foot of the wall stays there.
  const rows = 7, low = from < 0 ? 0.09 : from
  return sheet(line.length - 1, rows, (u, v) => {
    const [x, z] = line[Math.round(u * (line.length - 1))]!, top = mix(ridge, eave, Math.min(1, Math.abs(x) / (w / 2))), j = Math.round(v * rows)
    const y = top <= low ? mix(from, top, v) : j === 0 ? from : j === 1 && from < 0 ? 0 : mix(low, top, from < 0 ? (j - 2) / (rows - 2) : v)
    const k = 1 + swell * Math.sin(Math.PI * clamp((y - from) / (eave - from)))
    return [x * k, y, z * k]
  })
}

export type Face = 'front' | 'right' | 'back' | 'left'
const YAW: Record<Face, number> = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }
type Pane = { g: Geo; light: Light; halo: Halo; home: boolean }

/** One house while it is being built, in its own coordinates: the snow at y = 0, the ridge along z. */
export class Yard {
  solid: Geo[] = []
  snow: Geo[] = []
  /** Plain twins of the big shapes, for shadows and rays. */
  rough: Geo[] = []
  panes: Pane[] = []
  smoke: Vec[] = []
  hook: Vec = [0, 0.7, 0.3]
  w = 0.7
  d = 0.6
  readonly rand: () => number
  constructor(readonly i: number, readonly high: boolean) { this.rand = rng(900 + i * 17) }

  /** Takes in everything of another yard, moved over. */
  take(o: Yard, by: Vec) {
    for (const k of ['solid', 'snow', 'rough'] as const) this[k].push(...o[k].map((g) => place(g, by)))
    const over = (p: Vec): Vec => [p[0] + by[0], p[1] + by[1], p[2] + by[2]]
    this.smoke.push(...o.smoke.map(over))
    for (const p of o.panes) {
      place(p.g, by)
      p.light.at = p.halo.at = over(p.light.at)
      this.panes.push(p)
    }
  }
  add(g: Geo, p: Paint | string, at: Vec = [0, 0, 0], rot: Vec = [0, 0, 0]) { this.solid.push(paint(place(g, at, rot), p)) }
  /** Moves something that faces +z onto a wall: u to the right along it, v up, `out` in front of it. */
  on(g: Geo, face: Face, u: number, v: number, out = 0, roll = 0): Geo {
    const yaw = YAW[face], half = (face === 'front' || face === 'back' ? this.d : this.w) / 2 + out
    return place(place(g, [u, v, half], [0, 0, roll]), [0, 0, 0], [0, yaw, 0])
  }
  put(g: Geo, p: Paint | string, face: Face, u: number, v: number, out = 0, roll = 0) { this.solid.push(paint(this.on(g, face, u, v, out, roll), p)) }
  heap(g: Geo, face: Face, u: number, v: number, out = 0) { this.snow.push(paint(this.on(g, face, u, v, out), snowPaint)) }
  beam(p: Paint, face: Face, ax: number, ay: number, bx: number, by: number, wide: number, deep = 0.034, out = 0) {
    this.put(block(Math.hypot(bx - ax, by - ay), wide, deep, true), p, face, (ax + bx) / 2, (ay + by) / 2, out, Math.atan2(by - ay, bx - ax))
  }

  /** A window with its frame, bars, sill and the snow on it. */
  window(face: Face, u: number, v: number, w: number, h: number, o: { frame: Paint; arch?: number; bars?: [number, number]; shutters?: Paint; sill?: boolean; out?: number; home?: boolean; box?: boolean }) {
    const { arch = 0, bars = [2, 2], out = 0, sill = true } = o, seed = this.rand()
    this.put(ring(opening(w, h, arch), 0.028, 0.02), o.frame, face, u, v, out)
    for (let k = 1; k < bars[0]; k++) this.put(block(0.011, h, 0.016, true), o.frame, face, u + (k / bars[0] - 0.5) * w, v, out)
    for (let k = 1; k < bars[1]; k++) this.put(block(w, 0.011, 0.016, true), o.frame, face, u, v + (k / bars[1] - 0.5) * (h - arch), out)
    if (sill) {
      this.put(block(w + 0.055, 0.02, 0.05, true), o.frame, face, u, v - h / 2 - 0.018, out + 0.014)
      this.heap(blanket(this.high ? 8 : 6, 5, (s, t) => [s * (w / 2 + 0.008), -h / 2 - 0.008, 0.02 + t * 0.012], (s) => 0.012 + 0.014 * noise(s * 2 + seed * 9, 3), 1.7, 1), face, u, v, out)
    }
    if (o.shutters) for (const s of [-1, 1]) {
      this.put(block(w * 0.5, h * 1.02, 0.016, true), o.shutters, face, u + s * (w * 0.77 + 0.012), v, out + 0.008)
      for (const y of [-0.3, 0.3]) this.put(block(w * 0.44, 0.018, 0.012, true), o.shutters, face, u + s * (w * 0.77 + 0.012), v + y * h, out + 0.019)
    }
    const yaw = YAW[face], size = (w * h) / 0.022, at = this.on(pane(0.01, 0.01), face, u, v, out + 0.03).attributes.position!.array
    const p: Vec = [at[0]!, v, at[2]!], dir: Vec = [Math.sin(yaw), 0, Math.cos(yaw)]
    this.panes.push({
      g: this.on(pane(w, h, arch, seed), face, u, v, out + 0.004), home: o.home ?? false,
      light: { at: p, dir, power: 2.1 * Math.min(1.7, size), order: ALWAYS }, halo: { at: p, dir, size: 0.13 + Math.max(w, h) * 0.95, power: 0.62, order: ALWAYS },
    })
  }

  /** A door on its step, with a wreath and a knob. Its bottom is a little above the snow. */
  door(face: Face, u: number, w: number, h: number, o: { leaf: Paint; frame: Paint; arch?: number; wreath?: boolean; step?: Paint; out?: number; light?: boolean }) {
    const { arch = 0, out = 0 } = o, y = 0.045 + h / 2, pts = opening(w, h, arch)
    const board = sheet(8, 2, (a, b) => {
      const x = (a - 0.5) * w, top = arch ? h / 2 - arch + arch * Math.sqrt(Math.max(0, 1 - (2 * a - 1) ** 2)) : h / 2
      return [x, mix(-h / 2, top, b), 0.004]
    })
    const planks: Paint = (x, py, z, n, c) => {
      o.leaf(x, py, z, n, c)
      c.multiplyScalar(0.94 + 0.1 * Math.sin((x + z) * 190))
    }
    this.put(board, planks, face, u, y, out)
    this.put(ring(pts, 0.032, 0.026), o.frame, face, u, y, out)
    this.put(ball(1, 0.011), '#e9b95a', face, u + w * 0.33, y - h * 0.08, out + 0.02)
    if (o.wreath ?? true) {
      const cy = y + h * 0.17, r = w * 0.24, k = this.high ? 9 : 7
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2
        this.put(ball(1, r * 0.42), wood('#2f5a45', '#6c9a72'), face, u + Math.sin(a) * r, cy + Math.cos(a) * r, out + 0.02)
      }
      for (const [dx, dy] of [[-0.35, -0.75], [0.35, -0.75], [0, -0.9]] as const) this.put(ball(1, r * 0.3), '#d5493f', face, u + dx * r, cy + dy * r, out + 0.036)
    }
    const step = o.step ?? stone('#777d9c', '#b9bfd4')
    this.put(block(w + 0.07, 0.08, 0.09), step, face, u, 0.003, out + 0.045)
    this.put(block(w + 0.13, 0.07, 0.09), step, face, u, -0.022, out + 0.1)
    this.heap(blanket(7, 4, (a, b) => [a * (w / 2 + 0.05), 0.012 - 0.01 * b, 0.125 + b * 0.012], (a) => 0.006 + 0.012 * Math.abs(a), 1.7, 1), face, u, 0, out)
    if (o.light) {
      // A little lantern beside the door is lit from the start.
      const lx = u + w / 2 + 0.05, ly = y + h * 0.22
      this.put(block(0.034, 0.012, 0.034), '#3b4263', face, lx, ly + 0.03, out + 0.024)
      this.panes.push({
        g: this.on(pane(0.03, 0.044, 0, 0.8), face, lx, ly, out + 0.034), home: true,
        light: { at: [0, 0, 0], power: 0.5, order: ALWAYS }, halo: { at: [0, 0, 0], size: 0.15, power: 0.7, order: ALWAYS },
      })
      const last = this.panes.at(-1)!, a = last.g.attributes.position!.array
      last.light.at = last.halo.at = [(a[0]! + a[6]!) / 2, ly, (a[2]! + a[8]!) / 2]
    }
  }

  /**
   * Two slopes of boards or tiles under a thick quilt of snow. `out` is how far it reaches past the side walls, `verge` past
   * the gables, `cover` how much of the slope is still under snow: the rest shows the rows of tiles.
   */
  roof(eave: number, ridge: number, o: { out: number; verge: number; boards: Paint; tiles: [string, string]; barrel?: boolean; cover: number; deep: number; front?: boolean }) {
    const { w, d, i, high } = this, m = (ridge - eave) / (w / 2), X = w / 2 + o.out, L = X * Math.hypot(1, m), tilt = Math.atan(m), thick = 0.03, Z = d / 2 + o.verge
    const nx = Math.sin(tilt), ny = Math.cos(tilt)
    /** A point on the slope: x across from the ridge, z along it, `lift` above the boards. */
    const on = (x: number, z: number, lift: number): Vec => {
      const s = Math.sign(x) || 1, a = Math.abs(x)
      return [x + s * nx * lift, ridge - m * a + ny * lift + 0.012, z]
    }
    for (const s of [-1, 1]) this.add(block(L, thick, Z * 2), o.boards, [s * (X / 2) + s * nx * thick * 0.5, ridge - (m * X) / 2 + ny * thick * 0.5, 0], [0, 0, -s * tilt])
    this.rough.push(...[-1, 1].map((s) => place(block(L, thick + o.deep * 0.8, Z * 2), [s * (X / 2) + s * nx * thick * 0.8, ridge - (m * X) / 2 + ny * thick * 0.8, 0], [0, 0, -s * tilt])))
    const lo = hex(o.tiles[0]), hi = hex(o.tiles[1]), n = Math.round((Z * 2) / (o.barrel ? 0.075 : 0.062)), step = o.barrel ? 0.1 : 0.062, rows = Math.ceil(((1 - o.cover + 0.1) * L) / step)
    for (const s of [-1, 1]) for (let r = 0; r < rows; r++) {
      const shift = o.barrel ? 0 : (r % 2) * 0.5, cut = o.barrel ? 6 : 4
      const row = sheet(n * cut, 2, (u, v) => {
        const k = u * n, wave = o.barrel ? Math.abs(Math.cos(k * Math.PI)) : 1 - Math.abs(Math.sin((k + shift) * Math.PI)) ** 3
        const down = o.barrel ? 0 : wave * 0.02, z = (s > 0 ? 1 - 2 * u : 2 * u - 1) * (Z - 0.004)
        const a = X - (r + v * 1.25) * step * Math.cos(tilt) + (v === 0 ? 0.012 - down : 0)
        return on(s * a, z, v === 0 ? thick * 0.55 : thick + 0.012 * (1 - v) + (o.barrel ? wave * 0.026 : 0) + 0.004)
      })
      paint(row, (_x, y, z, nn, c) => {
        const k = Math.floor(((z / Z + 1) / 2) * n + shift)
        c.copy(lo).lerp(hi, clamp(0.25 + 0.75 * noise(k * 3.7 + r * 9.1 + s * 5 + i * 11, 2.5) + nn.y * 0.15)).multiplyScalar(0.92 + 0.16 * noise(z * 40, y * 40))
      })
      this.solid.push(row)
    }
    const q = i * 7.3
    this.snow.push(blanket(high ? 18 : 13, high ? 15 : 10, (s, t) => {
      const cover = o.cover + 0.13 * (noise(t * 2.2 + q, s > 0 ? 3.5 : 8.5) - 0.5) + 0.06 * (noise(t * 6 + q, s > 0 ? 1.5 : 6.5) - 0.5)
      const x = s * X * cover, a = Math.sqrt(x * x + 0.0022) - 0.034
      const p = on(x, t * (Z - 0.012), thick + 0.006)
      p[1] = ridge - m * a + ny * thick + 0.016 - 0.012 * (1 - t * t)
      return p
    }, (s, t) => o.deep * (0.62 + 0.62 * noise(s * 2.6 + q, t * 1.9 + 4) + 0.12 * (1 - s * s)), 2.0))
    // Icicles where the sun reached the eaves.
    const tips: Vec[] = [], long: number[] = []
    for (const s of [-1, 1]) for (let k = 0; k < (high ? 6 : 3); k++) {
      const z = (this.rand() * 2 - 1) * Z * 0.94, p = on(s * (X + 0.002), z, 0)
      tips.push([p[0], p[1] + 0.012, z])
      long.push(0.03 + this.rand() ** 2 * 0.075)
    }
    this.solid.push(icicles(tips, long))
  }

  /** Three or four stones or bricks that never quite line up, a pot, and snow on top. */
  chimney(x: number, z: number, from: number, to: number, wide: number, p: Paint, smoke = true) {
    const n = Math.max(2, Math.round((to - from) / 0.075)), h = (to - from) / n, r = this.rand
    for (let k = 0; k < n; k++) this.add(block(wide * (0.96 + r() * 0.1), h * 1.02, wide * (0.92 + r() * 0.12)), p, [x + (r() - 0.5) * 0.012, from + (k + 0.5) * h, z + (r() - 0.5) * 0.012], [0, (r() - 0.5) * 0.16, (r() - 0.5) * 0.05])
    this.add(block(wide * 1.3, 0.034, wide * 1.26), p, [x, to + 0.014, z], [0, 0.06, 0.03])
    this.add(tube([[x, to, z], [x, to + 0.03, z], [x, to + 0.075, z]], (t) => wide * mix(0.34, 0.28, t), 2, 7), wood('#8d4f3c', '#d08762'))
    this.snow.push(blanket(8, 8, (s, t) => {
      const k = Math.max(Math.abs(s), Math.abs(t))
      return [x + s * wide * 0.56, to + 0.03 + 0.012 * (1 - k), z + t * wide * 0.54]
    }, (s, t) => 0.026 + 0.012 * noise(s * 2 + x * 9, t * 2 + z * 9)))
    this.rough.push(place(block(wide * 1.1, to - from + 0.05, wide * 1.1), [x, (from + to) / 2 + 0.025, z]))
    if (smoke) this.smoke.push([x, to + 0.1, z])
  }
}

// ---------------------------------------------------------------- half-timbered cottages

const PLASTER = ['#f2e3c4', '#e8b99a', '#dfe3d2', '#efcf95', '#f4e9d8', '#d7a58c', '#cfd9e4', '#f0dcb8']
const DOORS: [string, string][] = [['#2f6b5c', '#5b9c86'], ['#a63e34', '#d86e58'], ['#355f97', '#6f98cb'], ['#c98a2e', '#eabb62'], ['#7a3f5c', '#a96a86']]
const TIMBER: [string, string][] = [['#4a2f28', '#8a5f47'], ['#3d2c33', '#75566a'], ['#523527', '#98694a']]

/** The stones a house stands on, which show where the hill falls away. */
const footing = (w: number, d: number, round = 0.03) => paint(shell(w + 0.03, d + 0.03, -0.35, 0.028, 0.028, round), stone('#666b88', '#b3b6c6'))

function cottage(y: Yard) {
  const { i, rand } = y, side = [0, 0, 1, 0, 1, 0, 0, 1][i]!, face: Face = side ? 'right' : 'front'
  y.w = side ? 0.58 : 0.68 + rand() * 0.06
  y.d = side ? 0.76 : 0.6
  const { w, d } = y, low = 0.35, eave = 0.62 + rand() * 0.04, ridge = eave + (side ? 0.44 : 0.56 + rand() * 0.07), tone = PLASTER[i]!
  const timber = wood(...TIMBER[i % 3]!)
  const frame = wood('#d9cdb6', '#fff6e2'), shutter = wood(...DOORS[(i + 2) % 5]!)
  y.solid.push(paint(shell(w - 0.05, d - 0.05, -0.3, low + 0.02, low + 0.02, 0.03), i % 3 === 1 ? stone('#7d7f97', '#c3c4d2') : plaster(tone, low)))
  y.solid.push(paint(shell(w, d, low, eave, ridge, 0.02), plaster(tone, eave)), footing(w - 0.05, d - 0.05))
  y.rough.push(paint(shell(w - 0.04, d - 0.04, -0.3, eave, ridge, 0.02), '#fff'))
  for (const f of ['front', 'right', 'back', 'left'] as const) {
    const gable = f === 'front' || f === 'back', half = (gable ? w : d) / 2
    y.beam(timber, f, -half - 0.012, low + 0.01, half + 0.012, low + 0.01, 0.05, 0.05)
    y.beam(timber, f, -half, eave - 0.012, half, eave - 0.012, 0.036)
    for (const s of [-1, 1]) {
      y.beam(timber, f, s * (half - 0.014), low, s * (half - 0.014), eave, 0.036)
      y.beam(timber, f, s * (half - 0.03), low + 0.03, s * (half - 0.15), eave - 0.03, 0.028)
      y.beam(timber, f, s * (half - 0.036), -0.05, s * (half - 0.036), low, 0.036, 0.03, -0.022)
    }
    if (gable) {
      const mid = mix(eave, ridge, 0.5)
      for (const s of [-1, 1]) y.beam(timber, f, s * (half - 0.01), eave, s * 0.01, ridge - 0.02, 0.034)
      y.beam(timber, f, -half * 0.52, mid, half * 0.52, mid, 0.03)
      y.beam(timber, f, 0, mid, 0, ridge - 0.03, 0.028)
    }
  }
  const long = (side ? d : w) / 2
  y.door(face, long * -0.42, 0.155, 0.25, { leaf: wood(...DOORS[i % 5]!), frame: timber, arch: i % 2 ? 0.05 : 0, out: -0.022, light: i % 2 === 0 })
  y.window(face, long * 0.42, 0.205, 0.17, 0.15, { frame, bars: [3, 2], shutters: side ? shutter : undefined, out: -0.022, home: true })
  const up = (low + eave) / 2 + 0.012, vh = eave - low - 0.115
  for (const s of [-1, 1]) y.window(face, s * long * 0.4, up, 0.125, vh, { frame, shutters: side ? shutter : undefined })
  if (!side) {
    y.window('front', 0, mix(eave, ridge, 0.27), 0.115, 0.125, { frame, arch: 0.0575, sill: false })
    for (const f of ['right', 'left'] as const) {
      y.window(f, 0.06, up, 0.13, vh, { frame })
      y.window(f, -0.05, 0.2, 0.13, 0.14, { frame, out: -0.022 })
    }
  } else for (const f of ['front', 'back'] as const) {
    y.window(f, 0, up, 0.13, vh, { frame })
    y.window(f, 0, mix(eave, ridge, 0.25), 0.09, 0.1, { frame, sill: false })
    y.window(f, 0.05, 0.2, 0.14, 0.14, { frame, out: -0.022 })
  }
  y.window(side ? 'left' : 'back', 0.1, up, 0.13, vh, { frame })
  y.roof(eave, ridge, { out: 0.075, verge: 0.07, boards: timber, tiles: i % 2 ? ['#6d3f3d', '#a7685a'] : ['#494a66', '#7f83a4'], cover: 0.86, deep: 0.075 })
  const cx = (i % 2 ? 1 : -1) * w * 0.24
  y.chimney(cx, -d * 0.2, ridge - (Math.abs(cx) / (w / 2)) * (ridge - eave) - 0.06, ridge + 0.1, 0.115, i % 2 ? stone('#6f7088', '#b6b8c8') : wood('#8d4a3c', '#c97c60'), i !== 1 && i !== 6)
  y.hook = [0, ridge - 0.02, side ? -d / 2 - 0.07 : d / 2 + 0.07]
  return side ? -Math.PI / 2 : 0
}

/**
 * The decorated top of a front wall, `half` wide at each height from 0 to 1: a sheet either way, a pale rounded coping
 * along the edge, and snow wherever the edge isn't too steep.
 */
function crest(y: Yard, half: (t: number) => number, from: number, tall: number, wall: Paint, coping: Paint) {
  const form = () => sheet(6, 10, (u, v) => [(2 * u - 1) * half(v), v * tall, 0]), n = 12
  y.put(form(), wall, 'front', 0, from, 0.012)
  y.put(place(form(), [0, 0, 0], [0, Math.PI, 0]), wall, 'front', 0, from, -0.035)
  const edge = (t: number, out: number): Vec => {
    // Once up the left side, over the top, and down the right.
    const s = t < 0.5 ? -1 : 1, v = 1 - Math.abs(2 * t - 1), e = 0.02, w = half(v), a = half(Math.max(0, v - e)) - half(Math.min(1, v + e)), l = Math.hypot(a, e * 2 * tall) || 1
    return [s * (w + (out * e * 2 * tall) / l), v * tall + (out * a) / l, 0]
  }
  const line = (from0: number, to: number, out: number) => Array.from({ length: n + 1 }, (_, i) => edge(mix(from0, to, i / n), out))
  y.put(tube(line(0, 1, 0), () => 0.019, y.high ? 26 : 18, 6), coping, 'front', 0, from, -0.01)
  y.heap(tube(line(0.06, 0.94, 0.019), (t) => 0.005 + 0.021 * Math.sin(Math.PI * t) ** 0.4 * (0.6 + 0.8 * noise(t * 9 + y.i, 3)), y.high ? 26 : 18, 6), 'front', 0, from, -0.01)
}

// ---------------------------------------------------------------- tall houses along a canal

const BRICKS = ['#a4513f', '#5f8069', '#cf9d50', '#8c4a44', '#5d7899', '#dcc6a0', '#b96a4c', '#6f8a72', '#7b4b58', '#c98452', '#a4513f'] as const

/** One narrow front: stepped, bell-shaped, or with a neck. */
function narrow(y: Yard, w: number, eave: number, kind: number, tone: string, leaf: [string, string]) {
  const { high, rand } = y, wall = plaster(tone, eave + 0.4), white = wood('#c8c2c4', '#fff8ea'), d = 0.6
  y.w = w
  y.d = d
  const ridge = eave + 0.2
  y.solid.push(paint(shell(w - 0.012, d, -0.3, eave, ridge, 0.012), wall), footing(w - 0.012, d))
  y.rough.push(shell(w - 0.03, d - 0.02, -0.3, eave, ridge + 0.08, 0.012))
  y.roof(eave, ridge, { out: 0.035, verge: -0.012, boards: wood('#40323a', '#7c666c'), tiles: ['#6d3f3d', '#a7685a'], cover: 0.9, deep: 0.06 })
  if (kind === 0) for (let j = 0; j < 4; j++) {
    const tw = w * [1.02, 0.76, 0.5, 0.25][j]!, h = 0.082, v = eave - 0.03 + (j + 0.5) * h
    y.put(block(tw, h + 0.012, 0.055), wall, 'front', 0, v, -0.014)
    y.put(block(tw + 0.022, 0.018, 0.072), white, 'front', 0, v + h / 2, -0.014)
    y.heap(blanket(high ? 9 : 7, 5, (s, t) => [(s * tw) / 2, h / 2 + 0.008, t * 0.02], (s) => 0.012 + 0.022 * noise(s * 3 + j * 5 + y.i, 2), 1.8, 1), 'front', 0, v, -0.014)
  } else if (kind === 1) crest(y, (t) => (w / 2) * (t < 0.55 ? mix(1.02, 0.44, Math.sin((t / 0.55) * Math.PI * 0.5) ** 0.75) : 0.44 * Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2.2))), eave - 0.03, 0.4, wall, white)
  else crest(y, (t) => (w / 2) * (t < 0.2 ? mix(1.02, 0.5, smooth(0, 0.2, t)) : t < 0.7 ? 0.5 : 0.56 * (1 - (t - 0.7) / 0.32)), eave - 0.03, 0.42, wall, white)
  // Loose bricks here and there catch the light.
  const b = wood(hex(tone).lerp(hex('#3a2030'), 0.25).getStyle(), hex(tone).lerp(hex('#ffe6cc'), 0.35).getStyle())
  for (let k = 0; k < (high ? 16 : 7); k++) {
    const side = k % 2 ? 1 : -1, u = side * (w / 2 - 0.03 - rand() * 0.035), v = 0.12 + rand() * (eave - 0.1)
    y.put(block(0.05, 0.02, 0.016, true), b, 'front', u, v, 0.002)
  }
  const floors = eave > 0.85 ? [0.46, 0.75] : [0.48], frame = white, ww = w * 0.27
  y.door('front', -w * 0.23, 0.13, 0.24, { leaf: wood(...leaf), frame: white, light: y.i % 2 === 0, step: stone('#777d9c', '#b9bfd4') })
  y.window('front', w * 0.2, 0.195, w * 0.33, 0.15, { frame, bars: [2, 2], home: true })
  for (const v of floors) {
    y.put(block(w + 0.012, 0.018, 0.03, true), white, 'front', 0, v - 0.135, 0.004)
    for (const s of [-1, 1]) y.window('front', s * w * 0.225, v, ww, 0.17, { frame, bars: [2, 3] })
    y.window('back', 0.05, v, ww * 1.1, 0.15, { frame })
  }
  y.window('front', 0, eave + 0.085, 0.075, 0.1, { frame, arch: 0.0375, sill: false, out: 0.014 })
  // The beam that furniture is hoisted up by.
  y.add(block(0.024, 0.028, 0.13), wood('#4a2f28', '#8a5f47'), [0, eave + 0.185, d / 2 + 0.05])
  y.chimney((y.i % 2 ? 1 : -1) * w * 0.16, -d * 0.24, eave + 0.06, ridge + 0.13, 0.09, wood('#7d4338', '#c07860'), y.i % 3 !== 1)
}

function gabled(y: Yard) {
  const { i } = y, pair = i < 3, w = pair ? 0.4 : 0.52
  const one = (k: number, x: number, eave: number) => {
    const part = new Yard(i * 3 + k, y.high)
    narrow(part, w, eave, (i + k * 2) % 3, BRICKS[(i * 2 + k) % 11]!, DOORS[(i + k * 2) % 5]!)
    y.take(part, [x, 0, k ? 0.02 : 0])
  }
  if (pair) { one(0, -0.203, [0.94, 1.0, 0.74][i]!); one(1, 0.203, [0.76, 0.88, 0.92][i]!) } else one(0, 0, [0, 0, 0, 0.72, 0.62, 0.66, 0.66, 0.98][i]!)
  y.w = pair ? 0.806 : w
  // Side walls look out too.
  for (const f of ['left', 'right'] as const) y.window(f, 0.02, 0.45, 0.12, 0.16, { frame: wood('#c8c2c4', '#fff8ea') })
  y.hook = [pair ? -0.2 : 0, 0.6, 0.38]
  return 0
}

// ---------------------------------------------------------------- log cabins

function cabin(y: Yard) {
  const { i, rand, high } = y, side = [0, 1, 0, 0, 1, 0, 1, 0][i]!, face: Face = side ? 'right' : 'front', r = 0.036, rise = 0.066, rows = i === 1 || i === 0 ? 8 : 7
  y.w = side ? 0.58 : 0.66
  y.d = side ? 0.76 : 0.58
  const { w, d } = y, eave = rows * rise + 0.02, ridge = eave + w * 0.56, lo = hex(['#5b3826', '#6b4330', '#4f3429'][i % 3]!), hi = hex(['#b67c4e', '#c98f5f', '#a5714f'][i % 3]!), cut = hex('#efca95')
  y.solid.push(paint(shell(w - 0.04, d - 0.04, -0.3, eave, ridge, 0.01), wood('#3b2520', '#6d4735')), footing(w + 0.02, d + 0.02))
  y.rough.push(shell(w, d, -0.3, eave, ridge, 0.01))
  const log = (half: number, across: boolean, at: Vec) => {
    const g = rod([[-half, 0, 0], [0, 0.003, 0], [half, 0, 0]], () => r * (0.94 + rand() * 0.1), high ? 7 : 5), tone = rand()
    paint(g, (x, yy, z, n, c) => {
      // The sawn end shows its pale heart.
      if (Math.abs(n.x) > 0.9) return c.copy(cut).multiplyScalar(Math.hypot(yy, z) < r * 0.5 ? 1 : 0.72)
      c.copy(lo).lerp(hi, clamp(0.12 + 0.4 * n.y + 0.2 * Math.abs(n.z) + 0.35 * tone + 0.4 * (noise(x * 9 + tone * 30, yy * 60 + z * 40) - 0.5)))
    })
    y.solid.push(place(g, at, [0, across ? 0 : Math.PI / 2, 0]))
  }
  for (let k = 0; k < rows; k++) for (const s of [-1, 1]) {
    log(w / 2 + 0.05, true, [0, 0.03 + k * rise, s * (d / 2 - 0.012)])
    log(d / 2 + 0.05, false, [s * (w / 2 - 0.012), 0.03 + (k + 0.5) * rise, 0])
  }
  for (let k = rows; ; k++) {
    const v = 0.03 + k * rise, half = ((ridge - v) / (ridge - eave)) * (w / 2) - 0.03
    if (half < 0.05) break
    for (const s of [-1, 1]) log(half, true, [0, v, s * (d / 2 - 0.012)])
  }
  const frame = wood('#cdbb9c', '#fff0d2'), colour = DOORS[[1, 0, 2, 3, 1, 0, 2, 4][i]!]!, shutter = wood(...colour), long = (side ? d : w) / 2, back: Face = side ? 'left' : 'back'
  y.door(face, long * (i % 2 ? 0.44 : -0.44), 0.16, 0.27, { leaf: shutter, frame, out: 0.024, light: true, step: wood('#5d4336', '#a07c60') })
  y.window(face, long * (i % 2 ? -0.32 : 0.36), 0.24, 0.19, 0.16, { frame, shutters: shutter, bars: [3, 2], out: 0.026, home: true })
  y.window(back, 0, 0.25, 0.17, 0.15, { frame, out: 0.026 })
  if (side) {
    for (const f of ['front', 'back'] as const) { y.window(f, 0, 0.25, 0.17, 0.15, { frame, shutters: shutter, out: 0.026 }); y.window(f, 0, eave + 0.08, 0.1, 0.1, { frame, out: 0.026, sill: false }) }
  } else {
    y.window('front', 0, eave + 0.085, 0.15, 0.115, { frame, bars: [3, 2], out: 0.026 })
    for (const f of ['left', 'right'] as const) y.window(f, 0.04, 0.25, 0.17, 0.15, { frame, out: 0.026 })
    // Two posts carry the roof in front.
    for (const s of [-1, 1]) y.add(tube([[s * (w / 2 + 0.03), -0.1, d / 2 + 0.1], [s * (w / 2 + 0.034), 0.2, d / 2 + 0.1], [s * (w / 2 + 0.03), eave - 0.02, d / 2 + 0.1]], () => 0.021, 3, 6), wood('#5b3826', '#b67c4e'))
  }
  y.roof(eave, ridge, { out: 0.12, verge: 0.13, boards: wood('#4a3027', '#8b6147'), tiles: ['#54403a', '#94775f'], cover: 0.88, deep: 0.095 })
  // A stone chimney built up the outside, and firewood stacked on the other side.
  const cs = i % 2 ? -1 : 1, rock = stone('#666b88', '#bfc1cd')
  if (side) y.chimney(cs * w * 0.2, d * 0.16, ridge - 0.2, ridge + 0.13, 0.14, rock, i !== 6)
  else {
    y.chimney(cs * (w / 2 + 0.05), -d * 0.12, -0.3, ridge + 0.1, 0.15, rock, i % 3 !== 2)
    for (let k = 0; k < 9; k++) {
      const row = k < 4 ? 0 : k < 7 ? 1 : 2, u = [k, k - 3.5, k - 6][row]! * 0.062 - 0.12
      const g = rod([[-0.055, 0, 0], [0.055, 0, 0]], () => 0.029, 6)
      y.add(g, (x, _y, _z, n, c) => { c.copy(lo).lerp(cut, Math.abs(n.x) > 0.6 ? 0.75 : clamp(0.2 + n.y * 0.3 + x)) }, [-cs * (w / 2 + 0.085), 0.02 + row * 0.052, u])
    }
    y.snow.push(blanket(7, 9, (s, t) => [-cs * (w / 2 + 0.085) + s * 0.05, 0.15 - 0.085 * Math.abs(t) ** 1.6, -0.025 + t * 0.12], () => 0.022, 1.7, 1))
  }
  if (i % 3 === 0) for (const k of [0, 1]) y.put(block(0.02, 0.36, 0.008), wood('#a93a30', '#ef7a5e'), face, long * 0.86 - k * 0.035, 0.17, 0.05, 0.07 - k * 0.12)
  y.hook = side ? [0, ridge, -d / 2 - 0.12] : [0, ridge - 0.02, d / 2 + 0.13]
  return side ? -Math.PI / 2 : 0
}

// ---------------------------------------------------------------- lime-washed casitas

const WASH: [wall: string, trim: string][] = [['#f6ecd9', '#3f77ad'], ['#e9a98c', '#f3e3c6'], ['#efc46f', '#a34a35'], ['#f3e6d6', '#c65f45'], ['#a9c3d8', '#f4ead6'], ['#f7eedf', '#3f8a80'], ['#ecb69c', '#4a6f9c'], ['#f0d08a', '#7d4a36']]

function casita(y: Yard) {
  const { i, rand, high } = y, flat = i === 2 || i === 4 || i === 5, side = i === 1 || i === 6 || i === 3 ? 1 : 0, face: Face = side ? 'right' : 'front'
  const [wash, trim] = WASH[i]!, wall = plaster(wash, 0.56), accent = plaster(trim), paintwork = wood(hex(trim).lerp(hex('#2a2038'), 0.25).getStyle(), trim), clayPot = wood('#9d4f36', '#e2936a')
  y.w = side ? 0.58 : 0.7
  y.d = side ? 0.8 : 0.6
  const { w, d } = y, eave = flat ? 0.6 : 0.48 + rand() * 0.05, ridge = eave + (flat ? 0 : w * 0.32), round = 0.085
  y.solid.push(paint(shell(w, d, -0.3, eave, ridge, round, 0.022), wall), paint(shell(w + 0.018, d + 0.018, -0.3, 0.085, 0.085, round), accent), footing(w + 0.018, d + 0.018, round))
  y.rough.push(shell(w - 0.02, d - 0.02, -0.3, eave, ridge, round))
  const long = (side ? d : w) / 2, u0 = i % 2 ? 1 : -1
  y.door(face, long * 0.3 * u0, 0.17, 0.29, { leaf: paintwork, frame: plaster(i % 2 ? '#e8b98f' : '#fff4e0'), arch: 0.085, out: 0.018, light: true, step: stone('#9b7f7c', '#dcb9a0') })
  y.window(face, -long * 0.42 * u0, 0.265, 0.14, 0.19, { frame: plaster('#fff2dc'), arch: 0.07, shutters: paintwork, out: 0.012, home: true })
  for (const f of (side ? ['front', 'back', 'left'] : ['right', 'left', 'back']) as Face[]) y.window(f, 0, 0.275, 0.13, 0.18, { frame: plaster('#fff2dc'), arch: 0.065, out: 0.012, shutters: f === 'back' || f === 'left' ? undefined : paintwork })
  if (side) y.window('front', 0, eave + 0.05, 0.075, 0.09, { frame: plaster('#fff2dc'), arch: 0.0375, sill: false, out: 0.004 })
  if (flat) {
    // A flat roof with a rounded wall about it, full of snow, and a curved crest over the door.
    const pts: [number, number][] = []
    for (const [sx, sy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]] as const) for (let k = 0; k <= 3; k++) {
      const a = ((a0 + k * 30) * Math.PI) / 180
      pts.push([sx * (w / 2 - round) + Math.cos(a) * round, sy * (d / 2 - round) + Math.sin(a) * round])
    }
    y.add(ring(pts, 0.062, 0.035), wall, [0, eave - 0.004, 0], [-Math.PI / 2, 0, 0])
    y.snow.push(blanket(high ? 14 : 10, high ? 12 : 9, (s, t) => {
      const k = 1 - 0.09 * (s * t) ** 2
      return [s * (w / 2 - 0.035) * k, eave - 0.008, t * (d / 2 - 0.035) * k]
    }, (s, t) => 0.045 + 0.035 * noise(s * 2 + i, t * 2 + 3)))
    y.snow.push(blanket(high ? 14 : 10, 5, (s, t) => [s * (w / 2 - 0.09), eave + 0.03, d / 2 - 0.004 + t * 0.012], (s) => 0.008 + 0.022 * noise(s * 3 + i * 2, 6), 1.8, 1))
    crest(y, (t) => 0.21 * (t < 0.35 ? mix(1, 0.66, smooth(0, 0.35, t)) : 0.66 * Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.65) ** 2))), eave - 0.02, 0.25, wall, accent)
    y.window('front', 0, eave + 0.075, 0.085, 0.11, { frame: plaster('#fff2dc'), arch: 0.0425, sill: false, out: 0.016 })
    for (const s of [-1, 1]) y.add(tube([[s * (w / 2 - 0.1), eave - 0.075, d / 2 - 0.02], [s * (w / 2 - 0.1), eave - 0.08, d / 2 + 0.03], [s * (w / 2 - 0.1), eave - 0.09, d / 2 + 0.075]], () => 0.017, 2, 6), clayPot)
    y.chimney(u0 * w * 0.27, -d * 0.22, eave - 0.02, eave + 0.2, 0.12, plaster(wash), i !== 4)
  } else {
    y.roof(eave, ridge, { out: 0.075, verge: 0.045, boards: wood('#7d4a36', '#c98a66'), tiles: ['#a9482f', '#ec9468'], barrel: true, cover: 0.7, deep: 0.07 })
    y.chimney(u0 * w * 0.22, -d * 0.2, eave + 0.03, ridge + 0.12, 0.125, plaster(wash), i !== 3)
  }
  // Two clay pots with clipped bushes by the door.
  for (const s of [-1, 1]) {
    const at = y.on(ball(1, 0), face, long * 0.3 * u0 + s * 0.155, 0, 0.085).attributes.position!.array, [px, pz] = [at[0]!, at[2]!]
    if (Math.abs(side ? pz : px) > long + 0.02) continue
    y.add(tube([[px, -0.03, pz], [px, 0.02, pz], [px, 0.066, pz]], (t) => mix(0.024, 0.036, t), 2, 8), clayPot)
    y.add(ball(2, 0.044), wood('#2c5745', '#6f9f75'), [px, 0.098, pz])
    y.snow.push(paint(ball(2, 1, [px, 0.12, pz], [0.041, 0.028, 0.041]), snowPaint))
  }
  y.hook = flat ? [0, eave + 0.2, d / 2 + 0.01] : side ? [0, ridge, -d / 2 - 0.05] : [0, ridge, d / 2 + 0.05]
  return side ? -Math.PI / 2 : 0
}

const STYLES: Record<TownLook['houses'], (y: Yard) => number> = { cottage, gabled, cabin, casita }

// ---------------------------------------------------------------- the street

type Bendable = { [n: number]: number }
/** Every house leans its own way, like things made by hand. */
function crooked(i: number) {
  const a = 0.028 * Math.sin(i * 2.4 + 0.5), b = 0.02 * Math.sin(i * 3.7 + 2), c = 0.05 * Math.sin(i * 1.9 + 1)
  return (p: Bendable, k: number) => {
    const x = p[k]!, y = Math.max(0, p[k + 1]!), z = p[k + 2]!
    p[k] = x * (1 - 0.03 * y) + a * y + 0.007 * Math.sin(y * 7 + i)
    p[k + 1] = p[k + 1]! + c * x * y
    p[k + 2] = z * (1 - 0.03 * y) + b * y
  }
}

/** Bends a finished yard a little and stands it in the town. */
export function stand(y: Yard, at: Vec, yaw: number, size: number, bend: (p: Bendable, k: number) => void) {
  const move = new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeScale(size, size, size)), v = new THREE.Vector3()
  const point = (p: Vec): Vec => {
    const q: Vec = [...p]
    bend(q, 0)
    return v.set(...q).applyMatrix4(move).toArray() as Vec
  }
  const settle = (g: Geo) => {
    const p = g.attributes.position!.array as Float32Array
    for (let k = 0; k < p.length; k += 3) bend(p, k)
    return g.applyMatrix4(move)
  }
  for (const { g, light, halo } of y.panes) {
    settle(g)
    light.at = halo.at = point(light.at)
    if (light.dir) light.dir = halo.dir = v.set(...light.dir).transformDirection(move).toArray() as Vec
    light.power *= size
    halo.size *= size
  }
  for (const r of y.rough) if (r.attributes.color) r.deleteAttribute('color')
  return { solid: settle(merge(y.solid)), snow: settle(merge(y.snow)), rough: settle(merge(y.rough)), smoke: y.smoke.map(point), hook: point(y.hook), panes: y.panes.map((p) => p.g), point }
}

export function* buildHouses(kit: Kit, style: TownLook['houses'], tint?: TownLook['walls']): Slowly<Street> {
  const street: Street = { lights: [], hooks: [] }, all: (Pane & { seen: boolean })[] = [], smoke: Vec[] = [], yards: ReturnType<typeof stand>[] = []
  for (const [i, h] of HOUSES.entries()) {
    const y = new Yard(i, kit.high), turn = STYLES[style](y)
    yield
    // It stands on the snow in front of its door, and its walls go down into the bank behind.
    const ground = snowAt(h.x + Math.sin(h.yaw) * h.r, h.z + Math.cos(h.yaw) * h.r) + 0.012
    const done = stand(y, [h.x, ground, h.z], h.yaw + turn, h.size, crooked(i))
    for (const p of y.panes) all.push({ ...p, seen: !p.light.dir || (i !== 7 && p.light.dir[0] * 0.31 + p.light.dir[2] * 0.95 > 0.25) })
    smoke.push(...done.smoke)
    street.hooks.push(done.hook)
    yards.push(done)
    yield
  }

  // One in each house is on from the start, and one at the back, so the town is never dark from behind. The others follow one by one, now here, now there; those at the back keep pace.
  const rand = rng(1231)
  for (const seen of [true, false]) {
    const later = all.filter((p) => !p.home && p.seen === seen).map((p) => ({ p, k: rand() })).sort((a, b) => a.k - b.k)
    later.forEach(({ p }, k) => { p.light.order = p.halo.order = (k / later.length) * 39 })
  }
  for (const y of yards) {
    const away = (p: Pane) => (p.light.dir ? p.light.dir[0] * 0.31 + p.light.dir[2] * 0.95 : 1)
    const back = all.filter((p) => y.panes.includes(p.g) && !p.home).sort((a, b) => away(a) - away(b))[0]
    if (back && away(back) < -0.25) back.light.order = back.halo.order = ALWAYS
  }
  for (const p of all) setOrder(p.g, p.light.order)
  street.lights = all.map((p) => p.light)

  const near = [...LAMPLIGHT, ...street.lights], coarse = merge(yards.map((y) => y.rough))
  kit.ghost(coarse.clone(), kit.blockers)
  // Those in front come first, so what they hide is never painted.
  const shone: Geo[] = []
  for (const y of yards.map((y, i) => ({ y, z: HOUSES[i]!.z })).sort((a, b) => b.z - a.z).map((one) => one.y)) {
    if (tint) {
      const rgb = { rose: [1.4, .6, .72], jade: [.56, 1.32, 1.04], blue: [.58, .88, 1.6] }[tint]!
      const colors = y.solid.getAttribute('color')
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i, colors.getX(i)*rgb[0]!, colors.getY(i)*rgb[1]!, colors.getZ(i)*rgb[2]!)
    }
    shone.push(shine(y.solid, 0, near), shine(y.snow, 1, near))
    yield
  }
  const solid = merge(shone)
  kit.mesh(solid, stuff(kit), { coarse: shine(paint(coarse, '#fff'), 0) })
  kit.mesh(merge(all.map((p) => p.g)), glass(kit), { cast: false, receive: false })
  buildHalos(kit, all.map((p) => p.halo))
  buildSmoke(kit, smoke)
  return street
}

/** Slow grey puffs that lean with the wind, all moved on the graphics chip. */
export function buildSmoke(kit: Kit, from: readonly Vec[]) {
  const each = kit.high ? 7 : 5, at: number[] = [], corner: number[] = [], idx: number[] = []
  from.forEach((p, i) => {
    for (let k = 0; k < each; k++) {
      const o = at.length / 3
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { at.push(...p); corner.push(x, y, k / each, i * 0.37 + k * 1.7) }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(at), 3))
  g.setAttribute('own', new THREE.BufferAttribute(Float32Array.from(corner), 4))
  g.setIndex(idx)
  const mat = kit.paints.get('smoke', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uClock: lit(kit).uClock },
    vertexShader: `attribute vec4 own; uniform float uClock; varying vec2 vC; varying float vA;
      void main() {
        float age = fract(own.z + uClock * 0.075), seed = own.w;
        vec3 w = position + vec3(0.34 * age * age + 0.035 * sin(age * 7.0 + seed), 0.62 * age, 0.1 * age * age);
        vec4 p = modelViewMatrix * vec4(w, 1.0);
        float turn = seed * 3.0 + age * 1.4, s = sin(turn), c = cos(turn);
        p.xy += mat2(c, s, -s, c) * own.xy * vec2(1.0, 0.82) * mix(0.028, 0.15, sqrt(age));
        vC = own.xy; vA = smoothstep(0.0, 0.12, age) * (1.0 - age) * 0.42;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec2 vC; varying float vA;
      void main() { float a = 1.0 - smoothstep(0.15, 1.0, length(vC) + 0.12 * sin(vC.x * 5.0 + vC.y * 4.0)); gl_FragColor = vec4(mix(vec3(0.42, 0.48, 0.68), vec3(0.76, 0.81, 0.94), 0.5 + 0.4 * vC.y + 0.2 * vC.x), a * vA); }`,
  }))
  const mesh = kit.mesh(g, mat, { cast: false, receive: false })
  mesh.frustumCulled = false
  mesh.renderOrder = 4
}
