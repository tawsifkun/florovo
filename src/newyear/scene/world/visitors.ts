import * as THREE from 'three'
import type { TownLook } from '../../../../shared/newyear'
import { ball, clamp, clay, dist, egg, type Field, type Geo, hex, type Kit, melt, merge, mix, noise, type Paint, place, sheet, smooth, tube, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { cat as gardenCat, type Density, now, type Part, rabbit as gardenRabbit } from '../../../scene/world/visitor'
import { softLight } from '../gifts'
import { CREST, SHADE, SNOW, snowPaint, stuff } from './ground'
import { shine } from './lamps'
import { snowAt, VISITOR } from './layout'

type Who = TownLook['visitor']
export type TownVisitor = { tick(t: number): void; setMood(m: 'calm' | 'show'): void }
/** `joy` goes from 0 to 1 as the sky lights up. */
type Pose = (t: number, joy: number) => void
type Room = { part: Part; F: Density; kit: Kit; beast: THREE.Group }

/** One of them sits in the snow at the front, and has seen nothing like it when midnight comes. */
export function buildTownVisitor(kit: Kit, look: Who): TownVisitor {
  const root = new THREE.Group(), beast = new THREE.Group()
  const { x, z } = VISITOR, y = snowAt(x, z), e = 0.2, yaw = { fox: -0.34, penguin: -0.3, snowman: -0.22, bear: -0.3, cat: -0.4, rabbit: -0.42 }[look]
  root.position.set(x, y - 0.012, z)
  // The snow falls away towards the rim, and whoever sits on it leans a little with it.
  const lean = new THREE.Vector3((snowAt(x - e, z) - snowAt(x + e, z)) / (2 * e), 1.5, (snowAt(x, z - e) - snowAt(x, z + e)) / (2 * e)).normalize()
  root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw))
  root.scale.setScalar({ fox: 1.14, penguin: 1.12, snowman: 1.06, bear: 1.2, cat: 1.14, rabbit: 1.06 }[look])
  root.add(beast)
  kit.group.add(root)
  const part: Part = (geo, at, { parent = beast, mat = fur(kit), coarse } = {}) => {
    if (mat === fur(kit) || mat === gloss(kit)) {
      plain(geo)
      if (coarse) plain(paint(coarse, '#ffffff'))
    } else if (coarse) paint(coarse, '#ffffff')
    const m = kit.mesh(geo, mat, { parent, coarse })
    if (at) m.position.set(...at)
    return m
  }
  /** Triangle density: phones get about half. */
  const F: Density = (n) => (kit.high ? n : Math.max(2, Math.round(n * 0.68)))
  const pose = { fox, penguin, snowman, bear, cat, rabbit }[look]({ part, F, kit, beast })
  kit.ghost(ball(3, 1, [0, 0.4, 0], [0.27, 0.45, 0.27]), kit.blockers, root)
  trodden(kit, look, yaw, root.scale.x)

  let aim = 0, level = 0, last = -1
  return {
    setMood(m) { aim = m === 'show' ? 1 : 0 },
    tick(t) {
      const dt = last < 0 ? 0 : clamp(t - last, 0, 0.1)
      last = t
      level = aim > level ? Math.min(aim, level + dt) : Math.max(aim, level - dt)
      pose(t, smooth(0, 1, level))
    },
  }
}

// ---------------------------------------------------------------- shared by all of them

const INK = '#2a1a14'

/** The garden animals' coat, with a second colour laid over it that ends in a clean edge however few triangles there are: `aCoat` is that colour and how far inside its edge a point lies. */
function coated(kit: Kit, name: string, roughness: number, shine: number) {
  return kit.paints.get(name, () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, envMapIntensity: shine })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCoat;\nvarying vec4 vCoat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = aCoat;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vCoat;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vCoat.rgb, smoothstep(-1.0, 1.0, vCoat.a / max(0.0038, fwidth(vCoat.a))));')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.16, roughness, smoothstep(0.02, 0.045, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));')
    }
    m.customProgramCacheKey = () => 'fur'
    return m
  })
}
const fur = (kit: Kit) => coated(kit, 'fur', 0.82, 0.85)
/** Feathers that shed water. */
const gloss = (kit: Kit) => coated(kit, 'gloss', 0.4, 1.5)
function plain(g: Geo): Geo {
  const n = g.attributes.position!.count
  if (!g.attributes.aCoat) g.setAttribute('aCoat', new THREE.BufferAttribute(new Float32Array(n * 4).fill(-1), 4))
  return g
}
/** `inside` is the distance to the edge of the second colour, positive within it. */
function twoTone(g: Geo, first: Paint, second: string | Paint, inside: (x: number, y: number, z: number, n: THREE.Vector3) => number): Geo {
  const over = paint(g, second).attributes.color!, p = g.attributes.position!, nor = g.attributes.normal as THREE.BufferAttribute, n = new THREE.Vector3()
  const out = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    out[i * 4] = over.getX(i)
    out[i * 4 + 1] = over.getY(i)
    out[i * 4 + 2] = over.getZ(i)
    out[i * 4 + 3] = inside(p.getX(i), p.getY(i), p.getZ(i), n.fromBufferAttribute(nor, i))
  }
  g.setAttribute('aCoat', new THREE.BufferAttribute(out, 4))
  return paint(g, first)
}
const mixed = (list: Geo[]) => merge(list.map(plain))

/** One bead eye round its own middle, so it can blink and grow wide. The same bead as the garden's animals have. */
const bead = (s: number, r: number, out: number, f: number) => {
  const glint = (x: number, y: number, z: number, size: number) => {
    const l = dist(x, y, z)
    return paint(ball(2, r * size, [(x / l) * r * 0.78 * 0.93, (y / l) * r * 1.06 * 0.93, (z / l) * r * 0.9 * 0.93]), '#ffffff')
  }
  return mixed([paint(ball(f, r, [0, 0, 0], [0.78, 1.06, 0.9]), INK), glint(s * 0.62 * out, 0.62, 0.8, 0.3), glint(-s * 0.5, -0.55, 0.9, 0.15)])
}
/** How far forward a form reaches at (x, y), so that eyes and noses always sit in the face and never float. */
const onto = (f: Field, x: number, y: number) => {
  let z = 0.6
  for (let i = 0; i < 40; i++) {
    const d = f(x, y, z)
    if (d < 0.0008) break
    z -= d
  }
  return z
}
type Eyes = (t: number, joy: number) => void
function eyesOn(room: Room, head: THREE.Object3D, f: Field, x: number, y: number, r: number, out: number, every = 4.7): Eyes {
  const pair = [-1, 1].map((s) => {
    const m = room.part(bead(s, r, out, room.F(5)), [s * x, y, onto(f, x, y) - r * 0.4], { parent: head })
    m.castShadow = false
    m.rotation.y = s * 0.22 * out
    return m
  })
  return (t, joy) => {
    const shut = Math.max(now(t, every, 0.24), now(t, every * 2, 0.22, -0.34)) * (1 - 0.8 * joy), wide = 1 + 0.2 * joy
    for (const m of pair) m.scale.set(wide, wide * (1 - 0.9 * shut), wide)
  }
}
/** The garden's rabbit and cat have their eyes painted on: a second pair grows over the first. */
function widen(room: Room, head: THREE.Object3D, x: number, y: number, z: number, r: number, out: number): Eyes {
  const pair = [-1, 1].map((s) => {
    const m = room.part(bead(s, r, out, room.F(5)), [s * x, y, z], { parent: head })
    m.castShadow = false
    return m
  })
  return (_t, joy) => { for (const m of pair) { m.visible = joy > 0.01; m.scale.setScalar(0.94 + 0.26 * joy) } }
}
/** A small open mouth that only shows when there is something to gasp at. */
function gasp(room: Room, head: THREE.Object3D, at: Vec, r: number) {
  const m = room.part(paint(ball(room.F(4), 1, [0, 0, 0], [r, r * 1.05, r * 0.5]), (_x, y, _z, _n, c) => { c.set('#7a2f33').lerp(hex('#e98a86'), smooth(-0.1 * r, -0.6 * r, y)) }), at, { parent: head })
  m.castShadow = false
  return (joy: number) => { m.visible = joy > 0.02; m.scale.set(0.5 + 0.5 * joy, joy || 0.001, 1) }
}
const smile = (x: number, y: number, f: Field, wide: number, thick = 0.0028, tint = '#6a4a46') => [-1, 1].map((s) =>
  paint(tube(([[0, 0.012], [0.28, -0.004], [0.68, -0.007], [1, 0.004]] as const).map(([k, dy]): Vec => { const px = x + s * wide * k, py = y + dy; return [px, py, onto(f, px, py) + thick * 0.2] }), () => thick, 6, 4), tint))
/** A lick of fur that lifts away from the coat. */
const lick = (pts: Vec[], r: number, f: number, tint: string | THREE.Color) => paint(tube(pts, (t) => Math.max(0.0015, r * Math.sin(Math.PI * mix(0.32, 1, t)) ** 0.8), 5, f), tint)

/** Combs a tube of fur into locks that wind along it. `sides` is what the tube was made with. */
function locks(g: Geo, sides: number, count: number, wind: number, deep: number): Geo {
  const p = g.attributes.position!, rows = Math.floor(p.count / sides), c = new THREE.Vector3(), v = new THREE.Vector3()
  for (let i = 0; i < rows; i++) {
    c.set(0, 0, 0)
    for (let j = 0; j < sides; j++) c.add(v.fromBufferAttribute(p as THREE.BufferAttribute, i * sides + j))
    c.divideScalar(sides)
    for (let j = 0; j < sides; j++) {
      const ridge = 1 - 2 * Math.abs(Math.sin((j / sides) * Math.PI * count + (i / rows) * wind))
      v.fromBufferAttribute(p as THREE.BufferAttribute, i * sides + j).sub(c).multiplyScalar(1 - ridge * deep).add(c)
      p.setXYZ(i * sides + j, v.x, v.y, v.z)
    }
  }
  g.computeVertexNormals()
  return g
}

/** A happy hop: crouch, up, land soft. Returns the height, and squashes `g`. */
function hop(g: THREE.Object3D, t: number, every: number, high: number, joy: number) {
  const p = ((t % every) + every) % every, len = 0.46
  // Two in a row, the second one smaller.
  const one = (at: number, size: number) => {
    const k = (p - at) / len
    if (k < -0.35 || k > 1.4) return [0, 0] as const
    if (k < 0) return [0, -Math.sin((k / -0.35) * Math.PI) * 0.7 * size] as const
    if (k > 1) return [0, -Math.sin(((k - 1) / 0.4) * Math.PI) * size] as const
    return [4 * k * (1 - k) * size, 0.55 * Math.sin(k * Math.PI) * size] as const
  }
  const a = one(0.3, 1), b = one(0.98, 0.7), y = (a[0] + b[0]) * joy, sq = (a[1] + b[1]) * joy * 0.1
  g.position.y = y * high
  g.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55)
  return y
}
/** Looks round slowly, stops, looks back. */
const about = (t: number, speed: number, phase = 0) => smooth(-0.6, 0.6, Math.sin(t * speed + phase)) - 0.5
/** Eyes on the sky, following sparks from one side to the other. */
function gaze(head: THREE.Object3D, t: number, joy: number, x: number, y: number, z: number, up = 0.46) {
  head.rotation.set(x * (1 - joy) - joy * (up + 0.07 * Math.sin(t * 1.3)), mix(y, 0.42 * about(t, 0.9), joy), z + joy * 0.07 * Math.sin(t * 1.7))
}

/** Rows of stitches, a tile of one: grey, for the wool's colour to shine through. */
function knit() {
  const n = 64, c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')!
  g.fillStyle = '#8a8a8a'
  g.fillRect(0, 0, n, n)
  for (const s of [-1, 1]) for (const dy of [-1, 0, 1]) {
    g.save()
    g.translate(n / 2 + s * n * 0.245, n * (0.5 + dy))
    g.rotate(s * 0.42)
    g.scale(n * 0.225, n * 0.6)
    const f = g.createRadialGradient(-0.1, 0.1, 0, 0, 0, 1)
    f.addColorStop(0, '#ffffff')
    f.addColorStop(0.5, '#f6f6f6')
    f.addColorStop(1, '#a6a6a6')
    g.fillStyle = f
    g.beginPath()
    g.arc(0, 0, 1, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}
const wool = (kit: Kit) => kit.paints.get('wool', () => {
  const map = kit.paints.get('knit', knit)
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.7, map, bumpMap: map, bumpScale: 1.6 })
})
/** One stitch, so size of everything knitted agrees. */
const STITCH = 0.0165
const uvs = (g: Geo, at: (i: number) => [number, number]): Geo => {
  const n = g.attributes.position!.count, uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) uv.set(at(i), i * 2)
  return g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
/** Loose yarn: always the bright middle of a stitch. */
const yarn = (g: Geo) => uvs(g, () => [0.255, 0.5])
/** Corners that lie on top of each other along a seam get the same normal. */
function sew(g: Geo, pairs: Iterable<readonly [number, number]>): Geo {
  const n = g.attributes.normal as THREE.BufferAttribute, v = new THREE.Vector3()
  for (const [a, b] of pairs) {
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}

/** A flat, soft strip of knitting along `pts`. `out` is the way its face looks. */
function strip(pts: Vec[], out: (p: THREE.Vector3) => Vec, wide: number, thick: number, segs: number, sides: number, colour: (t: number, c: THREE.Color) => void, closed = false): Geo {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), row = sides + 1
  const across = Math.round((3.4 * (wide + thick)) / STITCH), along = Math.round(curve.getLength() / (STITCH * 0.86))
  const p = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3()
  const pos: number[] = [], idx: number[] = [], col: number[] = [], uv: number[] = [], c = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const k = i / segs, seat = closed && i === segs ? 0 : k
    curve.getPointAt(seat, p)
    curve.getTangentAt(seat, t)
    n.set(...out(p))
    side.crossVectors(t, n).normalize()
    n.crossVectors(side, t).normalize()
    // It gathers here and there, as worn wool does.
    const slack = 1 + 0.16 * (noise(seat * segs * 0.55 + wide * 900, pts[0]![0] * 90) - 0.5) * (closed ? smooth(0, 0.08, Math.min(k, 1 - k)) : 1)
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2 - Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a), w = Math.sign(cs) * Math.abs(cs) ** 0.8 * wide * slack, h = sn * thick * (2 - slack)
      pos.push(p.x + side.x * w + n.x * h, p.y + side.y * w + n.y * h, p.z + side.z * w + n.z * h)
      colour(k, c)
      c.multiplyScalar(mix(0.78, 1.14, clamp(0.5 + sn * 0.8)))
      col.push(c.r, c.g, c.b)
      uv.push((j / sides) * across, k * along)
      if (i < segs && j < sides) {
        const q = i * row + j
        idx.push(q, q + row, q + 1, q + 1, q + row, q + row + 1)
      }
    }
  }
  if (!closed) for (const end of [0, 1]) {
    const o = end * segs * row
    for (let j = 1; j < sides - 1; j++) end ? idx.push(o, o + j + 1, o + j) : idx.push(o, o + j, o + j + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  g.computeVertexNormals()
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
  if (closed) sew(g, Array.from({ length: row }, (_, j) => [j, segs * row + j] as const))
  return sew(g, Array.from({ length: segs + 1 }, (_, i) => [i * row, i * row + sides] as const))
}

type Scarf = { y: number; z: number; rx: number; rz: number; wide: number; thick: number; /** The front hangs this much lower than the back. */ dip: number; main: string; stripe: string; /** Where round the neck it is tied: 0 is the front, positive towards +x. */ knot: number; /** Each end's path, from the knot down. */ ends: Vec[][] }
/** Wound twice round the neck, tied, two fringed ends. */
function scarf(w: Scarf, F: Density): Geo {
  const main = hex(w.main), stripe = hex(w.stripe)
  const ring = (grow: number, lift: number, turn: number) => {
    const pts: Vec[] = Array.from({ length: 16 }, (_, i) => {
      const a = turn + (i / 16) * Math.PI * 2
      return [Math.sin(a) * w.rx * grow, w.y + lift - w.dip * Math.cos(a) + 0.005 * Math.sin(a * 3 + turn), w.z + Math.cos(a) * w.rz * grow]
    })
    return strip(pts, (p) => [p.x, 0.25 * w.rx, p.z - w.z], w.wide, w.thick, F(40), F(9), (_t, c) => { c.copy(main) }, true)
  }
  const kx = Math.sin(w.knot) * w.rx, ky = w.y - w.dip * Math.cos(w.knot), kz = w.z + Math.cos(w.knot) * w.rz
  const ends = w.ends.flatMap((pts) => {
    const band = (t: number) => (t > 0.5 && t < 0.62) || (t > 0.74 && t < 0.86)
    const g = strip(pts, () => [Math.sin(w.knot) * 0.6, 0.15, 1], w.wide * 0.92, w.thick * 0.5, F(18), F(8), (t, c) => { c.copy(band(t) ? stripe : main) })
    const [a, b] = [pts[pts.length - 2]!, pts[pts.length - 1]!], l = dist(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [0, 1, 2].map((k) => (b[k]! - a[k]!) / l), across = dist(d[0]!, d[1]!) || 1
    const fringe = [-0.78, -0.39, 0, 0.39, 0.78].map((k, i) => {
      const x = b[0] - (d[1]! / across) * k * w.wide * 0.9, y = b[1] + (d[0]! / across) * k * w.wide * 0.9, long = 0.026 + 0.006 * Math.sin(i * 2.3 + x * 90)
      return yarn(paint(tube([[x, y, b[2]], [x + d[0]! * long * 0.5, y + d[1]! * long * 0.5, b[2] + d[2]! * long * 0.5], [x + d[0]! * long + 0.002 * k, y + d[1]! * long, b[2] + d[2]! * long + 0.002]], (t) => mix(0.0058, 0.0044, t), 2, 4), stripe))
    })
    return [g, ...fringe]
  })
  const f = F(5), knot = paint(ball(f, (x, y, z) => 1 + 0.06 * Math.sin(x * 5 + y * 3) * Math.sin(z * 4), [kx * 1.12, ky - w.wide * 0.35, w.z + (kz - w.z) * 1.14], [w.wide * 0.86, w.wide * 0.86, w.thick * 1.15]), main), kp = knot.attributes.position!
  uvs(knot, (i) => [(kp.getX(i) - kp.getZ(i)) / STITCH, kp.getY(i) / STITCH])
  return merge([ring(1.04, -w.wide * 0.52, w.knot), ring(0.98, w.wide * 0.6, w.knot + 0.9), ...ends, knot])
}

/** A bobble hat round y = 0: `r` is the head's radius there. */
function bobbleHat(r: number, tall: number, main: string, trim: string, F: Density): Geo {
  const wooly = hex(main), cuff = hex(trim), ribs = Math.round((r * 6.28) / 0.045), n = ribs * (F(3) > 2 ? 3 : 2), slump = 0.16
  const around = Math.round((r * 6.28) / STITCH), rib = (u: number) => Math.cos(u * ribs * Math.PI * 2)
  /** The seam is at the back. */
  const cloth = (rows: number, up: number, fn: (a: number, v: number, u: number) => Vec, colour: (u: number, v: number, c: THREE.Color) => void) =>
    sew(uvs(sheet(n, rows, (u, v) => fn(u * Math.PI * 2 + Math.PI, v, u), colour), (i) => [((i % (n + 1)) / n) * around, (Math.floor(i / (n + 1)) / rows) * up]), Array.from({ length: rows + 1 }, (_, j) => [j * (n + 1), j * (n + 1) + n] as const))
  const dome = cloth(F(9), Math.round((tall * 1.5) / STITCH), (a, v, u) => {
    const k = Math.max(0, Math.cos(v * Math.PI * 0.5)) ** 0.72, w = r * 1.03 * k * (1 + 0.022 * rib(u) * k)
    return [Math.sin(a) * w + r * slump * v * v, Math.sin(v * Math.PI * 0.5) * tall, Math.cos(a) * w - r * 0.12 * v * v]
  }, (u, v, c) => { c.copy(wooly).multiplyScalar((1 + 0.12 * rib(u)) * mix(0.9, 1.15, v)) })
  const brim = cloth(F(8), Math.round((r * 1.1) / STITCH), (a, v, u) => {
    const b = v * Math.PI * 2 + Math.PI, w = r * (1.07 + 0.11 * Math.cos(b) * (1 + 0.2 * rib(u)))
    return [Math.sin(a) * w, r * 0.06 + Math.sin(b) * r * 0.22, Math.cos(a) * w]
  }, (u, v, c) => { c.copy(cuff).multiplyScalar((1 + 0.1 * rib(u)) * (1 + 0.14 * Math.sin(v * Math.PI * 2 + Math.PI))) })
  // Cut yarn, standing out every way.
  const bob = r * 0.4, tuft = (x: number, y: number, z: number) => noise(x * 7 + y * 3 + 9, z * 7 - y * 4 + 4)
  return merge([dome, brim, yarn(paint(ball(F(10), (x, y, z) => bob * (0.84 + 0.3 * tuft(x, y, z)), [r * slump, tall + bob * 0.62, -r * 0.12]), (x, y, z, m, c) => {
    const px = (x - r * slump) / bob, py = (y - tall) / bob - 0.62, pz = z / bob + 0.3
    c.copy(cuff).multiplyScalar(mix(0.55, 1.08, clamp((dist(px, py, pz) - 0.84) / 0.28)) * mix(0.84, 1.04, clamp(m.y * 0.6 + 0.5)))
  }))])
}

/** What its feet and its coming here did to the snow: a lip pushed up round it, and prints. */
function trodden(kit: Kit, look: Who, yaw: number, size: number) {
  const [rx, rz, z0] = ({ fox: [0.24, 0.27, 0.02], penguin: [0.21, 0.21, 0.02], snowman: [0.25, 0.24, 0], bear: [0.245, 0.26, 0.05], cat: [0.22, 0.25, 0], rabbit: [0.22, 0.29, -0.05] } as const)[look]
  /** From its own left and front to the ground's. */
  const spot = (x: number, z: number) => [VISITOR.x + (x * Math.cos(yaw) + z * Math.sin(yaw)) * size, VISITOR.z + (z * Math.cos(yaw) - x * Math.sin(yaw)) * size] as const
  const crumbs = Array.from({ length: kit.high ? 15 : 9 }, (_, i) => {
    const a = i * 2.4 + 0.5 * noise(i, 3), r = 1.02 + 0.32 * noise(i * 1.7, 8), big = 0.016 + 0.03 * noise(i * 2.3, 1.5) ** 1.5, [x, z] = spot(Math.sin(a) * rx * r, z0 + Math.cos(a) * rz * r)
    return ball(3, (p, q, s) => big * (0.75 + 0.5 * noise(p * 2 + i, q * 2 + s * 1.5)), [x, snowAt(x, z) + big * 0.15, z], [1.25, 0.72, 1.1])
  })
  kit.mesh(shine(paint(merge(crumbs), (_x, _y, _z, n, c) => { c.copy(SHADE).lerp(SNOW, clamp(0.62 + 0.5 * n.y)) }), 1), stuff(kit), { cast: false })

  const W = 0.78, N = 256, c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const px = (v: number) => (v / (2 * W) + 0.5) * N
  const dab = (x: number, z: number, w: number, l: number, turn: number, deep: number) => {
    g.save()
    g.translate(px(x), px(z))
    g.rotate(-turn)
    g.scale((w / (2 * W)) * N, (l / (2 * W)) * N)
    // A bright far edge, then the shaded hollow.
    for (const [dy, size, rgb, alpha] of [[0.22, 1.5, '255,255,255', 0.5], [0, 1.18, '78,102,170', deep]] as const) {
      const f = g.createRadialGradient(0, dy, 0, 0, dy, size)
      f.addColorStop(0, `rgba(${rgb},${alpha})`)
      f.addColorStop(0.62, `rgba(${rgb},${alpha * 0.86})`)
      f.addColorStop(1, `rgba(${rgb},0)`)
      g.fillStyle = f
      g.beginPath()
      g.arc(0, dy, size, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  // The shade right under it.
  const [ux, uz] = spot(0, z0 + 0.02)
  dab(ux - VISITOR.x, uz - VISITOR.z, rx * 1.55, rz * 1.55, yaw, 0.5)
  /** `x`, `z` is the middle of a print and `turn` the way it walked. */
  const print = (x: number, z: number, turn: number) => {
    const at = (dx: number, dz: number) => [x + dx * Math.cos(turn) + dz * Math.sin(turn), z - dx * Math.sin(turn) + dz * Math.cos(turn)] as const
    const mark = (dx: number, dz: number, w: number, l: number, a = 0) => dab(...at(dx, dz), w, l, turn + a, 0.62)
    if (look === 'penguin') for (const a of [-0.5, 0, 0.5]) mark(Math.sin(a) * 0.03, Math.cos(a) * 0.03, 0.013, 0.034, a)
    else if (look === 'rabbit') { mark(-0.035, 0.05, 0.018, 0.045); mark(0.035, 0.05, 0.018, 0.045); mark(0.006, -0.03, 0.014, 0.018); mark(-0.008, -0.075, 0.014, 0.018) }
    else if (look === 'snowman') mark(0, 0, 0.034, 0.055)
    else {
      const k = look === 'bear' ? 1.35 : 1
      mark(0, -0.006 * k, 0.022 * k, 0.018 * k)
      for (const a of [-0.75, -0.25, 0.25, 0.75]) mark(Math.sin(a) * 0.036 * k, Math.cos(a) * 0.034 * k - 0.004, 0.0095 * k, 0.011 * k)
    }
  }
  // It came from the path on the left, round to here. In front of it, where it can be seen.
  const steps = look === 'rabbit' ? 4 : look === 'penguin' ? 9 : look === 'bear' || look === 'snowman' ? 5 : 7
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1), a = mix(-1.25, -0.12, k), r = mix(0.68, 0.42, k), s = look === 'rabbit' ? 0 : (i % 2 ? 1 : -1) * (look === 'penguin' ? 0.035 : 0.045)
    print(Math.sin(a) * (r + s), Math.cos(a) * (r + s), a + Math.PI / 2 + 0.25)
  }
  const map = kit.keep(new THREE.CanvasTexture(c))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const cells = kit.high ? 22 : 14
  const cloth = place(sheet(cells, cells, (u, v) => {
    const x = (u * 2 - 1) * W, z = (v * 2 - 1) * W
    return [VISITOR.x + x, snowAt(VISITOR.x + x, VISITOR.z + z) + 0.005, VISITOR.z + z]
  }), [0, 0, 0])
  const uv = new Float32Array((cells + 1) ** 2 * 2)
  for (let j = 0, k = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) { uv[k++] = i / cells; uv[k++] = 1 - j / cells }
  cloth.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  // The sheet lies upside down, so this is the side one sees. For both sides Three.js would draw it twice and look for its shader anew every frame.
  const decal = kit.mesh(cloth, kit.keep(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.BackSide })), { cast: false })
  decal.renderOrder = 1
}

// ---------------------------------------------------------------- fox

function fox(room: Room): Pose {
  const { part, F, kit, beast } = room
  const coat = hex('#dd8147'), back = hex('#b95f31'), white = hex('#fdf3e6'), sock = hex('#5d3a30'), pink = hex('#eba39d')
  const f = melt(0.085, melt(0.12, egg([0, 0.15, -0.09], [0.152, 0.15, 0.17]), egg([0, 0.285, 0.02], [0.108, 0.185, 0.112])), egg([0.102, 0.11, -0.01], [0.07, 0.105, 0.13]), egg([-0.102, 0.11, -0.01], [0.07, 0.105, 0.13]), egg([0, 0.29, 0.085], [0.07, 0.1, 0.055]))
  const limb = (at: Vec, r: Vec, from: number) => paint(ball(F(4), 1, at, r), (_x, y, _z, n, c) => { c.copy(coat).lerp(sock, smooth(from + 0.035, from - 0.02, y)).multiplyScalar(mix(0.84, 1, clamp(n.y + 0.8))) })
  const body = part(mixed([
    twoTone(clay(F(11), [0, 0.2, -0.02], f), (_x, y, z, n, c) => {
      c.copy(coat).lerp(back, clamp(n.y * 0.3 + 0.75 * smooth(0.02, -0.2, z))).multiplyScalar(mix(0.74, 1, smooth(0, 0.13, y)))
    }, (_x, y, _z, _n, c) => { c.copy(white).multiplyScalar(mix(0.8, 1, smooth(0.12, 0.26, y))) }, (x, y, z) => Math.min(0.083 - dist(x, Math.max(0, 0.265 - y) * 0.68), z - 0.04)),
    // The bib is thick and stands off his chest.
    ...([[0, 0.2, 0.138, 0.02], [-0.036, 0.215, 0.132, 0.017], [0.036, 0.215, 0.132, 0.017], [-0.062, 0.25, 0.115, 0.015], [0.062, 0.25, 0.115, 0.015]] as const).map(([x, y, z, r]) => lick([[x * 0.9, y + 0.06, z - 0.004], [x, y + 0.02, z + 0.01], [x * 1.05, y - 0.034, z + 0.008]], r, F(6), white)),
    ...[-1, 1].flatMap((s) => [limb([s * 0.05, 0.13, 0.118], [0.037, 0.145, 0.041], 0.13), limb([s * 0.052, 0.026, 0.146], [0.042, 0.027, 0.056], 0.2), limb([s * 0.125, 0.027, 0.09], [0.044, 0.029, 0.076], 0.0)]),
  ]), undefined, { coarse: clay(5, [0, 0.2, -0.02], f) })
  part(scarf({ y: 0.412, z: 0.028, rx: 0.108, rz: 0.112, wide: 0.033, thick: 0.03, dip: 0.014, main: '#3f8f92', stripe: '#f4e7cf', knot: 0.62, ends: [[[0.068, 0.385, 0.122], [0.082, 0.33, 0.142], [0.094, 0.25, 0.135], [0.106, 0.2, 0.128]], [[0.07, 0.385, 0.12], [0.112, 0.34, 0.122], [0.142, 0.285, 0.105], [0.162, 0.245, 0.092]]] }, F), undefined, { parent: body, mat: wool(kit) })

  // The brush lies round its feet and ends in a white tip, a little lifted.
  const brush: Vec[] = [[0, 0, 0], [0.12, -0.005, -0.045], [0.245, 0.014, 0.075], [0.272, 0.026, 0.235], [0.2, 0.022, 0.372], [0.085, 0.016, 0.428], [-0.02, 0.04, 0.428]]
  const tail = part(twoTone(locks(tube(brush, (t) => {
      const fat = t < 0.6 ? mix(0.032, 0.09, smooth(0, 0.52, t)) : 0.09 * Math.max(0, 1 - ((t - 0.6) / 0.4) ** 1.8)
      return Math.max(0.003, fat)
    }, F(36), F(20)), F(20), 5, 9, 0.085), (_x, y, _z, n, c) => {
      c.copy(coat).lerp(back, clamp(0.4 * n.y + 0.12)).multiplyScalar(mix(0.7, 1, smooth(-0.075, 0.0, y)))
    }, (_x, y, _z, _n, c) => { c.copy(white).multiplyScalar(mix(0.8, 1, smooth(-0.05, 0.01, y))) }, (x, y, z) => Math.min(0.118 - x + 0.02 * Math.cos((y - 0.012) * 92), z - 0.24)), [0, 0.075, -0.205])

  const hf = melt(0.05, egg([0, 0.085, 0.0], [0.146, 0.116, 0.12]), egg([0.088, 0.046, 0.022], [0.074, 0.054, 0.07]), egg([-0.088, 0.046, 0.022], [0.074, 0.054, 0.07]), egg([0.138, 0.028, -0.005], [0.04, 0.026, 0.035]), egg([-0.138, 0.028, -0.005], [0.04, 0.026, 0.035]), egg([0, 0.036, 0.115], [0.046, 0.036, 0.074]))
  const nose = onto(hf, 0, 0.05)
  const head = part(mixed([
    twoTone(clay(F(12), [0, 0.065, 0.03], hf), (x, y, z, n, c) => {
      c.copy(coat).lerp(back, clamp(0.45 * n.y)).lerp(pink, 0.4 * smooth(0.046, 0.012, dist(Math.abs(x) - 0.1, y - 0.062, z - 0.075)))
    }, (x, y, z, _n, c) => {
      c.copy(white).lerp(pink, 0.5 * smooth(0.046, 0.012, dist(Math.abs(x) - 0.1, y - 0.056, z - 0.075))).multiplyScalar(mix(0.86, 1, smooth(-0.03, 0.02, y)))
    }, (x, y, z) => {
      // White cheeks and chin, with the red running down the bridge to the nose.
      const ax = Math.abs(x)
      return Math.min(0.049 + 0.42 * Math.max(0, ax - 0.028) - 1.1 * Math.max(0, ax - 0.09) ** 1.3 - y, z + 0.035)
    }),
    // Two pale brows, and a tuft on each cheek.
    ...[-1, 1].flatMap((s) => [
      paint(place(ball(F(4), 1, [0, 0, 0], [0.021, 0.0125, 0.006]), [s * 0.05, 0.14, onto(hf, 0.05, 0.14) - 0.0025], [-0.62, s * 0.36, s * 0.22]), white),
      lick([[s * 0.105, 0.052, 0.012], [s * 0.158, 0.034, 0.002], [s * 0.208, 0.034, -0.016]], 0.034, F(7), white),
      lick([[s * 0.1, 0.03, 0.012], [s * 0.142, 0.002, 0.002], [s * 0.18, -0.014, -0.014]], 0.032, F(7), white.clone().multiplyScalar(0.95)),
    ]),
    paint(ball(F(4), 1, [0, 0.056, nose - 0.002], [0.021, 0.0165, 0.016]), INK),
    ...smile(0, 0.021, hf, 0.025),
  ]), [0, 0.455, 0.045], { coarse: clay(5, [0, 0.065, 0.03], hf) })
  const eyes = eyesOn(room, head, hf, 0.066, 0.092, 0.0265, 0.45)
  const mouth = gasp(room, head, [0, 0.014, onto(hf, 0, 0.014) - 0.002], 0.016)
  const ear = (s: number) => {
    const shell = (k: number, z: number, inside: boolean) => paint(place(tube([[0, 0, 0], [s * 0.006, 0.08 * k, 0], [s * 0.004, 0.165 * k, 0]], (t) => mix(0.07, 0.006, t ** 0.92) * k * (1 + 0.12 * Math.sin(t * Math.PI)), F(6), F(10)), [0, 0, z], [0, 0, 0], [1, 1, 0.42]), (_x, y, _z, n, c) => {
      if (inside) c.copy(white).lerp(pink, 0.35).multiplyScalar(mix(0.8, 1, smooth(0, 0.06, y)))
      else c.copy(coat).lerp(back, 0.3 * clamp(-n.z)).lerp(sock, smooth(0.085, 0.115, y))
    })
    return part(mixed([shell(1, 0, false), shell(0.7, 0.0165, true)]), [s * 0.086, 0.152, -0.008], { parent: head })
  }
  const L = ear(-1), R = ear(1)
  return (t, joy) => {
    const b = Math.sin(t * 1.7), up = hop(beast, t, 3.3, 0.13, joy)
    body.scale.set(1 + 0.007 * b, 1 + 0.011 * b, 1 + 0.007 * b)
    head.position.y = 0.455 + 0.005 * b
    gaze(head, t, joy, 0.03 + 0.03 * Math.sin(t * 0.7) + 0.06 * now(t, 8.3, 1), 0.55 * about(t, 0.33), 0.06 * Math.sin(t * 0.43) + 0.1 * now(t, 11, 2.2))
    eyes(t, joy)
    mouth(joy)
    L.rotation.set(-0.1 - 0.12 * joy, -0.2, 0.27 - 0.1 * joy + 0.3 * now(t, 6.1, 0.3) + 0.2 * now(t, 6.1, 0.26, -0.36))
    R.rotation.set(-0.1 - 0.12 * joy, 0.2, -0.27 + 0.1 * joy - 0.3 * now(t, 7.7, 0.32, 3))
    tail.rotation.set(-0.02 * joy, 0.035 * Math.sin(t * 0.9) + joy * 0.13 * Math.sin(t * 7), 0.05 * now(t, 5.3, 1.1) + 0.12 * up)
  }
}

// ---------------------------------------------------------------- penguin

function penguin(room: Room): Pose {
  const { part, F, kit, beast } = room
  const navy = hex('#4b5f90'), deep = hex('#2f3f6c'), white = hex('#fbf7f0'), orange = hex('#f2a044'), pink = hex('#f0a79c')
  const down = gloss(kit)
  const f = melt(0.14, egg([0, 0.215, 0], [0.226, 0.215, 0.204]), egg([0, 0.355, 0.0], [0.165, 0.155, 0.152]), egg([0, 0.06, -0.21], [0.05, 0.025, 0.06]))
  const foot = (s: number) => [-0.42, 0, 0.42].map((a) => paint(ball(F(3), 1, [s * 0.082 + Math.sin(a + s * 0.25) * 0.05, 0.016, 0.1 + Math.cos(a) * 0.052], [0.023, 0.017, 0.036]), orange))
  const body = part(mixed([
    twoTone(clay(F(11), [0, 0.22, 0], f), (_x, y, _z, n, c) => {
      c.copy(navy).lerp(deep, clamp(0.5 - 0.5 * n.y)).multiplyScalar(mix(0.76, 1, smooth(0, 0.12, y)))
    }, (_x, y, _z, _n, c) => { c.copy(white).multiplyScalar(mix(0.78, 1, smooth(0.01, 0.17, y))) }, (x, y, z) => Math.min(0.158 - dist(x * (1 + 0.5 * Math.max(0, y - 0.26)), (y - 0.232) * 0.74), z - 0.02)),
    paint(ball(F(4), 1, [-0.082, 0.02, 0.085], [0.05, 0.022, 0.05]), orange), paint(ball(F(4), 1, [0.082, 0.02, 0.085], [0.05, 0.022, 0.05]), orange), ...foot(-1), ...foot(1),
  ]), undefined, { coarse: clay(5, [0, 0.22, 0], f), mat: down })
  const hf = melt(0.07, egg([0, 0.09, 0], [0.166, 0.146, 0.152]), egg([0.07, 0.052, 0.055], [0.082, 0.07, 0.085]), egg([-0.07, 0.052, 0.055], [0.082, 0.07, 0.085]))
  const front = onto(hf, 0, 0.06)
  const head = part(mixed([
    twoTone(clay(F(11), [0, 0.08, 0.01], hf), (_x, _y, _z, n, c) => { c.copy(navy).lerp(deep, clamp(0.4 - 0.4 * n.y)) }, (x, y, z, _n, c) => {
      c.copy(white).lerp(pink, 0.72 * smooth(0.036, 0.008, dist(Math.abs(x) - 0.086, y - 0.044, z - 0.125)))
    }, (x, y, z) => {
      // A white heart for a face.
      const ax = Math.abs(x)
      return Math.min(Math.max(0.067 - dist(ax - 0.062, (y - 0.094) * 1.02), 0.1 - dist(ax * 0.82, (y - 0.026) * 1.05)), z - 0.02)
    }),
    paint(clay(F(6), [0, 0.066, front + 0.012], melt(0.02, egg([0, 0.07, front + 0.006], [0.036, 0.021, 0.03]), egg([0, 0.066, front + 0.032], [0.017, 0.012, 0.018]))), (_x, y, _z, _n, c) => { c.copy(orange).multiplyScalar(mix(0.8, 1.04, smooth(0.05, 0.08, y))) }),
  ]), [0, 0.45, 0.012], { coarse: clay(5, [0, 0.08, 0.01], hf), mat: down })
  const eyes = eyesOn(room, head, hf, 0.066, 0.102, 0.0255, 0.4, 4.1)
  // The lower half of the beak drops when it gasps.
  const jaw = part(paint(ball(F(4), 1, [0, 0, 0.018], [0.027, 0.011, 0.026]), '#d97f33'), [0, 0.054, front - 0.004], { parent: head, mat: down })
  const hat = part(bobbleHat(0.138, 0.14, '#c4504e', '#f6ead6', F), [0, 0.158, -0.014], { parent: head, mat: wool(kit) })
  hat.rotation.set(-0.17, 0, -0.1)
  const wing = (s: number) => {
    const m = part(paint(clay(F(6), [0, -0.1, 0], melt(0.05, egg([0, -0.09, 0], [0.026, 0.115, 0.062]), egg([0, -0.18, -0.012], [0.018, 0.045, 0.036]))), (x, _y, _z, n, c) => {
      c.copy(navy).lerp(deep, 0.35).lerp(white, 0.85 * smooth(0.3, 0.8, -s * n.x) * smooth(0.02, 0.0, s * x))
    }), [s * 0.158, 0.385, 0.0], { mat: down })
    m.rotation.order = 'ZXY'
    return m
  }
  const L = wing(-1), R = wing(1)
  return (t, joy) => {
    const b = Math.sin(t * 1.8), sway = Math.sin(t * 6.2), flap = Math.sin(t * 15) * smooth(-0.2, 0.5, Math.sin(t * 1.9)), up = hop(beast, t, 3.7, 0.1, joy)
    beast.rotation.z = 0.02 * Math.sin(t * 0.8) + joy * 0.06 * sway
    body.scale.set(1 + 0.008 * b, 1 + 0.008 * b, 1 + 0.008 * b)
    head.position.y = 0.45 + 0.004 * b
    gaze(head, t, joy, 0.02 + 0.03 * Math.sin(t * 0.6) + 0.12 * now(t, 9.1, 1.4), 0.6 * about(t, 0.37, 1), 0.07 * Math.sin(t * 0.5), 0.4)
    eyes(t, joy)
    jaw.rotation.x = 0.42 * joy + 0.25 * now(t, 12, 0.5)
    const lift = 0.13 + 0.06 * b + 0.35 * now(t, 7.9, 0.8) + joy * (0.95 + 0.42 * flap + 0.3 * up)
    L.rotation.set(0.05, 0.1, -lift)
    R.rotation.set(0.05, -0.1, lift - 0.3 * now(t, 7.9, 0.8) * (1 - joy))
  }
}

// ---------------------------------------------------------------- snowman

/** A ball of snow patted round by hand: a little squashed, with hollows where the hands pressed. Its colour goes blue in the hollows. */
const patted = (f: number, r: number, at: Vec, squash: Vec, seed: number) => {
  const N = 11, marks = Array.from({ length: N }, (_, i) => {
    const y = 1 - ((i + 0.5) / N) * 2, a = i * 2.4 + seed * 1.7, k = Math.sqrt(1 - y * y)
    return [Math.sin(a) * k, y, Math.cos(a) * k, 0.035 + 0.045 * noise(i * 3.1, seed)] as const
  })
  const press = (x: number, y: number, z: number) => {
    let d = 0
    for (const [mx, my, mz, deep] of marks) d += deep * smooth(0.84, 0.97, x * mx + y * my + z * mz)
    return d
  }
  const g = ball(f, (x, y, z) => r * (1.012 + 0.075 * (noise(x * 2.3 + seed, y * 2.3 + z * 1.9 + 5) - 0.5) - press(x, y, z)), at, squash)
  return paint(g, (x, y, z, n, c) => {
    const px = (x - at[0]) / squash[0], py = (y - at[1]) / squash[1], pz = (z - at[2]) / squash[2], l = dist(px, py, pz)
    // Brighter than the snow it stands in, or it would be lost there.
    c.copy(SHADE).lerp(CREST, clamp(0.86 + 0.24 * n.y - 4.2 * press(px / l, py / l, pz / l) - 0.3 * smooth(-0.4, -1, py / l)))
  })
}

function snowman(room: Room): Pose {
  const { part, F, kit, beast } = room
  const coal = hex('#241d1f'), bark = hex('#7a5443'), snow = stuff(kit), dry = (g: Geo) => shine(g, 0)
  /** An uneven lump of coal. */
  const lump = (r: number, at: Vec, seed: number) => dry(paint(ball(2, (x, y, z) => r * (0.82 + 0.36 * noise(x * 3 + seed, y * 3 + z * 2.5)), at), coal))
  const body = part(merge([shine(patted(F(11), 0.236, [0, 0.172, 0], [1.04, 0.9, 1], 1), 1), lump(0.021, [0, 0.29, 0.2], 1), lump(0.022, [0.007, 0.212, 0.234], 7)]), undefined, { mat: snow })
  const chest = part(merge([shine(patted(F(10), 0.17, [0, 0, 0], [1.03, 0.9, 1], 2), 1), lump(0.019, [-0.004, -0.022, 0.167], 4)]), [0, 0.432, 0.004], { mat: snow })
  part(scarf({ y: 0.115, z: 0.005, rx: 0.112, rz: 0.112, wide: 0.034, thick: 0.032, dip: 0.012, main: '#c24a4c', stripe: '#f6ead6', knot: 0.66, ends: [[[0.075, 0.09, 0.1], [0.09, 0.04, 0.15], [0.1, -0.04, 0.166], [0.108, -0.115, 0.16]], [[0.08, 0.09, 0.098], [0.125, 0.05, 0.126], [0.158, 0.0, 0.118], [0.182, -0.045, 0.108]]] }, F), undefined, { parent: chest, mat: wool(kit) })
  const twig = (s: number) => {
    const wood: Paint = (x, y, z, n, c) => { c.copy(bark).multiplyScalar(0.8 + 0.3 * noise(x * 90, y * 60 + z * 60) + 0.12 * n.y) }
    const m = part(paint(merge([
      tube([[0, 0, 0], [s * 0.09, 0.028, 0.012], [s * 0.165, 0.09, 0.02], [s * 0.225, 0.15, 0.03]], (t) => mix(0.0145, 0.009, t), F(8), F(6), 0.12),
      tube([[s * 0.165, 0.09, 0.02], [s * 0.215, 0.1, 0.035], [s * 0.255, 0.1, 0.04]], (t) => mix(0.009, 0.0055, t), 4, 5, 0.1),
      tube([[s * 0.19, 0.115, 0.024], [s * 0.196, 0.155, 0.02], [s * 0.19, 0.192, 0.014]], (t) => mix(0.008, 0.005, t), 4, 5, 0.1),
    ]), wood), [s * 0.148, 0.03, 0.01], { parent: chest })
    m.rotation.order = 'ZXY'
    return m
  }
  const L = twig(-1), R = twig(1)
  const hf = egg([0, 0.1, 0], [0.139, 0.122, 0.132])
  const pebble = (a: number) => { const x = Math.sin(a) * 0.066, y = 0.088 - Math.cos(a) * 0.05; return lump(0.0105, [x, y, onto(hf, x, y)], a * 5 + 9) }
  const blush = patted(F(10), 0.137, [0, 0.1, 0], [1.03, 0.905, 0.98], 5), bc = blush.attributes.color!, bp = blush.attributes.position!, tone = new THREE.Color(), rose = hex('#f3a9a4')
  for (let i = 0; i < bp.count; i++) tone.fromBufferAttribute(bc as THREE.BufferAttribute, i).lerp(rose, 0.6 * smooth(0.036, 0.01, dist(Math.abs(bp.getX(i)) - 0.088, bp.getY(i) - 0.078, bp.getZ(i) - 0.1))).toArray(bc.array, i * 3)
  const head = part(merge([
    shine(blush, 1),
    dry(paint(place(tube([[0, 0, 0], [0.002, 0.002, 0.04], [-0.005, 0.005, 0.078], [0.004, 0.001, 0.112]], (t) => mix(0.0245, 0.005, t ** 0.9) * (1 + 0.07 * Math.sin(t * 34)), F(12), F(9)), [0, 0.102, onto(hf, 0, 0.102) - 0.012]), (_x, y, z, _n, c) => { c.set('#f08c3e').multiplyScalar(0.92 + 0.12 * Math.sin(z * 210 + y * 60)) })),
    ...[-0.9, -0.46, 0, 0.46, 0.9].map(pebble),
  ]), [0, 0.128, 0.004], { parent: chest, mat: snow })
  const eyes = eyesOn(room, head, hf, 0.05, 0.134, 0.021, 0.3, 5.3)

  // A top hat that has been sat on, with snow on its brim.
  const felt = hex('#4a4660'), band = hex('#3f8f92')
  const n = F(26), crown = (v: number) => mix(0.088, 0.102, smooth(0.1, 1, v))
  const dent = (a: number, y: number) => 1 - 0.24 * smooth(0.85, 0.05, Math.abs(((a - 0.9 + 9.42) % 6.283) - 3.14)) * smooth(0.03, 0.085, y) * smooth(0.165, 0.1, y)
  const hat = part(merge([
    sheet(n, F(10), (u, v) => {
      const a = u * Math.PI * 2
      // Up the side, over a soft edge, in to the middle.
      const y = v < 0.7 ? (v / 0.7) * 0.15 : 0.15 + 0.012 * Math.sin(((v - 0.7) / 0.3) * Math.PI) - 0.014 * smooth(0.8, 1, v), r = (v < 0.7 ? crown(v / 0.7) : crown(1) * Math.max(0, Math.cos(((v - 0.7) / 0.3) * Math.PI * 0.5)) ** 0.6) * dent(a, y)
      return [Math.sin(a) * r + 0.012 * (y / 0.15) ** 2, y + 0.013 * Math.sin(a + 0.6) * (y / 0.15), Math.cos(a) * r]
    }, (u, v, c) => {
      const y = v < 0.7 ? (v / 0.7) * 0.15 : 0.15
      c.copy(y > 0.012 && y < 0.048 ? band : felt).multiplyScalar(0.86 + 0.18 * noise(u * 40, v * 14) + 0.1 * smooth(0.6, 0.8, v))
    }),
    sheet(n, 6, (u, v) => {
      const a = u * Math.PI * 2, b = v * Math.PI * 2, r = 0.122 + 0.04 * Math.cos(b)
      return [Math.sin(a) * r, 0.004 + 0.009 * Math.sin(b) + 0.02 * Math.sin(a) ** 2 * (r / 0.16) - 0.008 * Math.cos(a * 2 + 1), Math.cos(a) * r * 0.96]
    }, (u, v, c) => { c.copy(felt).multiplyScalar((0.9 + 0.14 * noise(u * 40, v * 9)) * mix(0.75, 1.05, 0.5 + 0.5 * Math.sin(v * Math.PI * 2))) }),
    paint(ball(F(5), (x, y, z) => 1 + 0.16 * (noise(x * 2.4 + 4, z * 2.4 + y) - 0.5), [0.006, 0.156, -0.006], [0.074, 0.022, 0.07]), snowPaint),
    paint(ball(F(4), (x, y, z) => 1 + 0.2 * (noise(x * 2.4 + 1, z * 2.4 + y) - 0.5), [-0.115, 0.022, 0.05], [0.04, 0.014, 0.034]), snowPaint),
  ]), [0.004, 0.188, -0.012], { parent: head })
  return (t, joy) => {
    const b = Math.sin(t * 1.1), up = hop(beast, t, 3.5, 0.07, joy), wave = Math.sin(t * 7.5)
    body.scale.set(1 + 0.003 * b, 1 + 0.005 * b, 1 + 0.003 * b)
    chest.position.y = 0.432 + 0.003 * b
    chest.rotation.set(-0.05 * joy, 0.12 * about(t, 0.27), 0.022 * Math.sin(t * 0.7) + joy * 0.07 * Math.sin(t * 3.7))
    gaze(head, t, joy, 0.02 + 0.03 * Math.sin(t * 0.6), 0.5 * about(t, 0.31, 2), 0.09 * Math.sin(t * 0.45), 0.36)
    eyes(t, joy)
    hat.rotation.set(-0.13 - 0.05 * joy, 0, -0.15 + 0.02 * Math.sin(t * 0.8) + 0.05 * joy * wave)
    hat.position.y = 0.188 + 0.05 * up
    L.rotation.set(0, 0.25, 0.12 + 0.05 * Math.sin(t * 0.9) - joy * (0.5 + 0.16 * wave))
    R.rotation.set(0, -0.25, -0.04 + 0.05 * Math.sin(t * 0.8 + 2) + joy * (0.55 + 0.24 * Math.sin(t * 7.5 + 1)) + 0.35 * now(t, 13, 1.8) * (0.7 + 0.3 * wave))
  }
}

// ---------------------------------------------------------------- bear

function bear(room: Room): Pose {
  const { part, F, kit, beast } = room
  const coat = hex('#c08a55'), back = hex('#97653a'), cream = hex('#f3dcb8'), pad = hex('#8a5a48'), pink = hex('#e79a86'), warm = hex('#ffb95e')
  /** Light from the paper lantern on whatever is near it. */
  const lit = (x: number, y: number, z: number, c: THREE.Color, most: number) => c.lerp(warm, most * smooth(0.23, 0.05, dist(x, y - 0.215, z - 0.25)))
  const f = melt(0.13, egg([0, 0.185, -0.04], [0.182, 0.185, 0.168]), egg([0, 0.335, -0.01], [0.13, 0.13, 0.118]))
  const leg = (s: number) => {
    const form = melt(0.06, egg([s * 0.125, 0.075, 0.08], [0.073, 0.072, 0.12]), egg([s * 0.15, 0.082, 0.215], [0.058, 0.07, 0.045]))
    const on = (dx: number, dy: number, w: number, h: number) => { const x = s * 0.152 + dx, y = 0.08 + dy; return paint(ball(F(4), 1, [x, y, onto(form, x, y) - 0.0015], [w, h, 0.0065]), pad) }
    return [
      paint(clay(F(7), [s * 0.14, 0.075, 0.15], form), (x, y, z, _n, c) => { lit(x, y, z, c.copy(coat).lerp(back, 0.45 * smooth(0.06, 0, y)), 0.5) }),
      on(0, -0.014, 0.027, 0.022), on(-0.028, 0.024, 0.0095, 0.0115), on(0, 0.034, 0.0105, 0.0125), on(0.028, 0.024, 0.0095, 0.0115),
    ]
  }
  const body = part(mixed([
    twoTone(clay(F(10), [0, 0.2, -0.02], f), (x, y, z, n, c) => {
      lit(x, y, z, c.copy(coat).lerp(back, clamp(n.y * 0.25 + 0.7 * smooth(0.0, -0.18, z))), 0.7)
      c.multiplyScalar(mix(0.74, 1, smooth(0, 0.12, y)))
    }, (x, y, z, _n, c) => { lit(x, y, z, c.copy(cream), 0.75) }, (x, y, z) => Math.min(0.115 - dist(x, (y - 0.2) * 0.86), z - 0.05)),
    ...leg(-1), ...leg(1), paint(ball(F(4), 0.048, [0, 0.12, -0.21]), back),
  ]), undefined, { coarse: clay(5, [0, 0.2, -0.02], f) })
  part(scarf({ y: 0.405, z: 0.0, rx: 0.112, rz: 0.104, wide: 0.031, thick: 0.03, dip: 0.012, main: '#5f8f6e', stripe: '#f4e7cf', knot: -0.8, ends: [[[-0.08, 0.385, 0.072], [-0.108, 0.34, 0.105], [-0.128, 0.27, 0.118], [-0.138, 0.215, 0.128]]] }, F), undefined, { parent: body, mat: wool(kit) })

  // Both arms and the lantern move as one.
  const arms = part(merge([-1, 1].flatMap((s) => [
    paint(tube([[s * 0.085, 0.022, -0.03], [s * 0.138, -0.012, 0.012], [s * 0.168, -0.062, 0.085], [s * 0.14, -0.118, 0.175], [s * 0.082, -0.128, 0.225]], (t) => mix(0.054, 0.042, t) * Math.sqrt(Math.min(1, 0.12 + t * 6)), F(14), F(10)), (x, y, z, n, c) => { lit(x, y + 0.345, z, c.copy(coat).lerp(back, clamp(0.35 - 0.4 * n.y)), 0.7) }),
    paint(ball(F(5), 1, [s * 0.077, -0.127, 0.232], [0.041, 0.043, 0.044]), (x, y, z, _n, c) => { lit(x, y + 0.345, z, c.copy(coat), 0.8) }),
  ])), [0, 0.345, 0])
  const glow = kit.paints.get('bear-light', () => new THREE.MeshBasicMaterial({ vertexColors: true }))
  const lamp = part(merge([
    paint(ball(F(7), (_x, y) => 1 + 0.03 * Math.cos(y * 22), [0, 0, 0], [0.066, 0.07, 0.066]), (_x, y, _z, n, c) => {
      c.set('#ffdf9a').lerp(hex('#f79a45'), smooth(-0.045, 0.07, y)).multiplyScalar(0.84 + 0.2 * clamp(n.z) + 0.07 * Math.cos((y / 0.07) * 22))
    }),
    ...[-1, 1].map((s) => paint(tube([[0, s * 0.06, 0], [0, s * 0.068, 0], [0, s * 0.076, 0]], () => 0.034, 2, F(10)), '#6b4436')),
  ]), [0, -0.105, 0.258], { parent: arms, mat: glow })
  lamp.castShadow = false
  const air = new THREE.Sprite(kit.paints.get('bear-air', () => new THREE.SpriteMaterial({ map: kit.paints.get('bear-haze', softLight), color: '#ff9f45', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })))
  air.scale.setScalar(0.62)
  lamp.add(air)

  const hf = melt(0.05, egg([0, 0.1, 0], [0.162, 0.142, 0.14]), egg([0.075, 0.062, 0.035], [0.08, 0.07, 0.085]), egg([-0.075, 0.062, 0.035], [0.08, 0.07, 0.085]), egg([0, 0.058, 0.122], [0.06, 0.047, 0.056]))
  const nose = onto(hf, 0, 0.08)
  const head = part(mixed([
    twoTone(clay(F(12), [0, 0.085, 0.03], hf), (x, y, z, n, c) => {
      c.copy(coat).lerp(back, clamp(0.4 * n.y)).lerp(pink, 0.5 * smooth(0.042, 0.012, dist(Math.abs(x) - 0.108, y - 0.06, z - 0.1))).lerp(warm, 0.35 * smooth(0.06, -0.02, y) * smooth(0.02, 0.12, z))
    }, (_x, y, _z, _n, c) => { c.copy(cream).lerp(warm, 0.4 * smooth(0.05, 0.0, y)) }, (x, y, z) => 0.075 - dist(x * 0.94, (y - 0.052) * 1.16, (z - 0.15) * 0.8)),
    paint(ball(F(4), 1, [0, 0.083, nose - 0.004], [0.025, 0.0175, 0.016]), INK),
    ...smile(0, 0.037, hf, 0.027),
    ...[-1, 1].map((s) => {
      const at: Vec = [s * 0.118, 0.208, -0.012], g = ball(F(6), (x, y, z) => 1 - 0.32 * smooth(0.55, 1, z) * smooth(0.9, 0.2, dist(x, y)), [0, 0, 0], [0.06, 0.058, 0.032])
      return place(twoTone(g, (_x, _y, _z, n, c) => { c.copy(coat).lerp(back, 0.15 + 0.3 * clamp(n.y)) }, (x, y, _z, _n, c) => { c.copy(cream).lerp(pink, 0.4 * smooth(0.036, 0.0, dist(x, y + 0.006))) }, (x, y, z) => Math.min(0.037 - dist(x, y + 0.004), z)), at, [-0.08, s * 0.28, s * -0.3])
    }),
  ]), [0, 0.435, 0.012], { coarse: clay(5, [0, 0.085, 0.03], hf) })
  const eyes = eyesOn(room, head, hf, 0.064, 0.108, 0.0235, 0.4, 5.1)
  const mouth = gasp(room, head, [0, 0.03, onto(hf, 0, 0.03) - 0.003], 0.017)
  return (t, joy) => {
    const b = Math.sin(t * 1.5)
    hop(beast, t, 3.9, 0.05, joy)
    beast.rotation.z = joy * 0.07 * Math.sin(t * 3.2)
    body.scale.set(1 + 0.008 * b, 1 + 0.01 * b, 1 + 0.008 * b)
    head.position.y = 0.435 + 0.004 * b
    // Now and then it looks down to see that the light is still burning.
    const down = now(t, 9.4, 2.6)
    gaze(head, t, joy, 0.03 + 0.03 * Math.sin(t * 0.6) + 0.24 * down, 0.5 * about(t, 0.35) * (1 - down), 0.07 * Math.sin(t * 0.47) + joy * 0.05 * Math.sin(t * 3.2))
    eyes(t, joy)
    mouth(joy)
    arms.rotation.x = -0.02 - 0.03 * b - joy * (0.3 + 0.1 * Math.sin(t * 3.2))
    air.material.opacity = 0.62 + 0.07 * Math.sin(t * 5.3) * Math.sin(t * 3.1)
  }
}

// ---------------------------------------------------------------- the garden's own two, dressed for the snow

const plainCoat = ({ part, kit }: Room): Part => (geo, at, o) => part(geo, at, { mat: kit.coat, ...o })

function cat(room: Room): Pose {
  const { part, F, kit, beast } = room
  const tick = gardenCat(plainCoat(room), F), { body, head } = tick
  part(scarf({ y: 0.408, z: 0.03, rx: 0.112, rz: 0.114, wide: 0.032, thick: 0.03, dip: 0.014, main: '#d08a3c', stripe: '#f7ecd8', knot: -0.62, ends: [[[-0.07, 0.385, 0.124], [-0.086, 0.33, 0.146], [-0.096, 0.25, 0.142], [-0.104, 0.195, 0.146]], [[-0.075, 0.385, 0.12], [-0.118, 0.34, 0.122], [-0.146, 0.29, 0.108], [-0.164, 0.245, 0.1]]] }, F), undefined, { parent: body, mat: wool(kit) })
  const hat = part(bobbleHat(0.068, 0.078, '#b8525a', '#f7ecd8', F), [0.0, 0.186, 0.004], { parent: head, mat: wool(kit) })
  hat.rotation.set(0.12, 0, -0.1)
  const eyes = widen(room, head, 0.066, 0.094, 0.114, 0.026, 0.4)
  return (t, joy) => {
    tick(t)
    hop(beast, t, 3.5, 0.12, joy)
    gaze(head, t, joy, head.rotation.x, head.rotation.y, head.rotation.z)
    eyes(t, joy)
  }
}

function rabbit(room: Room): Pose {
  const { part, F, kit, beast } = room
  const tick = gardenRabbit(plainCoat(room), F), { body, head } = tick
  part(scarf({ y: 0.418, z: 0.095, rx: 0.13, rz: 0.128, wide: 0.034, thick: 0.031, dip: 0.02, main: '#b8475a', stripe: '#f9eedb', knot: 0.42, ends: [[[0.055, 0.385, 0.212], [0.062, 0.33, 0.238], [0.068, 0.25, 0.242], [0.074, 0.19, 0.24]], [[0.06, 0.385, 0.208], [0.102, 0.335, 0.214], [0.136, 0.28, 0.196], [0.158, 0.235, 0.184]]] }, F), undefined, { parent: body, mat: wool(kit) })
  const eyes = widen(room, head, 0.108, 0.1, 0.125, 0.033, 0.5)
  return (t, joy) => {
    tick(t)
    hop(beast, t, 2.9, 0.17, joy)
    gaze(head, t, joy, head.rotation.x, head.rotation.y, head.rotation.z, 0.4)
    eyes(t, joy)
  }
}
