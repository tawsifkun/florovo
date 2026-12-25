import * as THREE from 'three'
import type { Look } from '../../../shared/garden'
import { ball, clamp, clay, dist, egg, type Geo, hex, type Kit, melt, merge, mix, paint, place, smooth, tube, type Vec } from './kit'
import { ground, VISITOR } from './layout'

export type Tick = (t: number) => void
/** What the New Year edition's rabbit and cat hang their scarves on, and turn up to the sky. */
export type Joints = { body: THREE.Object3D; head: THREE.Object3D }

/** A pulse that is 0 most of the time and rises to 1 for `len` seconds every `every` seconds. */
export const now = (t: number, every: number, len: number, offset = 0) => {
  const p = (((t + offset) % every) + every) % every
  return p < len ? Math.sin((p / len) * Math.PI) ** 2 : 0
}

export function buildVisitor(kit: Kit, look: Look['visitor']): Tick {
  const root = new THREE.Group()
  root.position.set(VISITOR.x, ground(VISITOR.x, VISITOR.z), VISITOR.z)
  root.rotation.y = { rabbit: -0.42, duck: -0.75, snail: -1.12, hedgehog: -0.5, frog: -0.3, cat: -0.4 }[look]
  root.scale.setScalar({ rabbit: 1.12, duck: 1.12, snail: 1.12, hedgehog: 1.36, frog: 1.34, cat: 1.14 }[look])
  kit.group.add(root)
  const part: Part = (geo, at, { parent = root, mat = kit.coat, coarse } = {}) => {
    const m = kit.mesh(geo, mat, { parent, coarse: coarse && paint(coarse, '#ffffff') })
    if (at) m.position.set(...at)
    kit.blockers.push(m)
    return m
  }
  /** Triangle density: phones get about half. */
  const F = (n: number) => (kit.high ? n : Math.max(2, Math.round(n * 0.68)))
  return { rabbit, duck, snail, hedgehog, frog, cat }[look](part, F, kit)
}

export type Part = (geo: Geo, at?: Vec, o?: { parent?: THREE.Object3D; mat?: THREE.Material; coarse?: Geo }) => THREE.Mesh
export type Density = (n: number) => number

/** Bead eyes with a painted glint; the coat material makes them glossy. */
const eyes = (x: number, y: number, z: number, r: number, out: number, f = 5) => merge([-1, 1].flatMap((s) => [
  paint(ball(f, r, [s * x, y, z], [0.75, 1.05, 0.9]), '#2a1a14'),
  paint(ball(2, r * 0.3, [s * (x + r * 0.42 * out), y + r * 0.5, z + r * (1 - 0.35 * out)]), '#ffffff'),
]))

export function rabbit(part: Part, F: Density): Tick & Joints {
  const coat = hex('#cfa682'), back = hex('#b88a66'), cream = hex('#fbf0df'), pink = hex('#eba9a0')
  const f = melt(0.11, melt(0.13, egg([0, 0.215, -0.08], [0.195, 0.205, 0.235]), egg([0, 0.31, 0.08], [0.145, 0.2, 0.145])), egg([0.12, 0.14, 0.0], [0.092, 0.13, 0.155]), egg([-0.12, 0.14, 0.0], [0.092, 0.13, 0.155]))
  const limb = (at: Vec, r: Vec, tip: number) => paint(ball(F(4), 1, at, r), (_x, y, z, n, c) => {
    c.copy(coat).lerp(cream, smooth(tip - 0.06, tip + 0.05, z - y * 0.5)).multiplyScalar(mix(0.8, 1, clamp(n.y + 0.8)))
  })
  const body = part(merge([
    paint(clay(F(9), [0, 0.2, 0], f), (x, y, z, n, c) => {
      c.copy(coat).lerp(back, clamp(n.y * 0.4 + smooth(0.05, -0.25, z) * 0.35))
      c.lerp(cream, smooth(0.1, 0.045, Math.abs(x)) * smooth(0.1, 0.17, z))
      c.multiplyScalar(mix(0.72, 1, smooth(-0.01, 0.12, y)))
    }),
    paint(ball(F(5), (x, y, z) => 1 + 0.05 * Math.sin(x * 9) * Math.sin(y * 9 + z * 7), [0, 0.19, -0.325], [0.088, 0.086, 0.08]), cream),
    ...[-1, 1].flatMap((s) => [
      limb([s * 0.128, 0.04, 0.135], [0.052, 0.042, 0.112], 0.19),
      limb([s * 0.052, 0.1, 0.178], [0.043, 0.108, 0.05], 0.13),
    ]),
  ]), undefined, { coarse: clay(5, [0, 0.2, 0], f) })
  const hf = melt(0.07, egg([0, 0.08, 0.02], [0.15, 0.14, 0.165]), egg([0.062, 0.035, 0.1], [0.075, 0.066, 0.075]), egg([-0.062, 0.035, 0.1], [0.075, 0.066, 0.075]), egg([0, 0.04, 0.155], [0.05, 0.04, 0.045]))
  const head = part(merge([
    paint(clay(F(11), [0, 0.08, 0.03], hf), (x, y, z, n, c) => {
      c.copy(coat).lerp(back, clamp(n.y * 0.4))
      const muzzle = dist(x * 0.8, (y - 0.03) * 1.05, z - 0.19)
      c.lerp(cream, Math.max(smooth(0.092, 0.066, muzzle), smooth(0.026 - 0.09 * (y - 0.12), 0.01, Math.abs(x)) * smooth(0.21, 0.19, y) * smooth(0.06, 0.12, z)))
      const blush = dist(Math.abs(x) - 0.108, y - 0.04, z - 0.125)
      c.lerp(pink, 0.65 * smooth(0.05, 0.012, blush))
    }),
    paint(ball(3, 0.022, [0, 0.066, 0.2], [1.2, 0.8, 0.7]), '#d9807c'),
    eyes(0.108, 0.1, 0.125, 0.033, 0.5, F(5)),
  ]), [0, 0.45, 0.13], { coarse: clay(5, [0, 0.08, 0.03], hf) })
  const ear = (s: number) => {
    const g = paint(clay(F(7), [0, 0.16, 0], melt(0.05, egg([0, 0.17, 0], [0.052, 0.165, 0.026]), egg([0, 0.02, 0], [0.03, 0.05, 0.026]))), (x, y, _z, n, c) => {
      c.copy(coat).lerp(back, clamp(y * 1.4)).lerp(pink, smooth(0.45, 0.85, n.z) * smooth(0.04, 0.028, Math.abs(x)) * smooth(0.02, 0.07, y))
    })
    // Dish the front and let one tip flop.
    const p = g.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i)
      let z = p.getZ(i)
      if (z > 0) z -= 0.03 * smooth(0.05, 0, Math.abs(x)) * smooth(0, 0.1, y) * smooth(0.33, 0.25, y)
      p.setZ(i, z - 0.5 * y * y + (s > 0 ? 1.1 * Math.max(0, y - 0.19) ** 1.35 : 0))
    }
    g.computeVertexNormals()
    const m = part(g, [s * 0.066, 0.18, -0.02], { parent: head })
    m.rotation.order = 'ZXY'
    return m
  }
  const L = ear(-1), R = ear(1)
  return Object.assign((t: number) => {
    const b = Math.sin(t * 2.1)
    body.scale.set(1 + 0.008 * b, 1 + 0.014 * b, 1 + 0.008 * b)
    const look = smooth(0, 1, Math.sin(t * 0.37) * 1.6 + 0.4) - 0.5
    head.position.y = 0.45 + 0.005 * b
    head.rotation.set(0.04 + 0.03 * Math.sin(t * 0.8) + 0.07 * now(t, 7.3, 0.9), look * 0.55, 0.05 * Math.sin(t * 0.5))
    L.rotation.set(-0.06, 0.25, 0.17 + 0.3 * now(t, 5.2, 0.35) + 0.2 * now(t, 5.2, 0.3, -0.42))
    R.rotation.set(-0.02, -0.25, -0.24 - 0.28 * now(t, 6.7, 0.35, 2))
  }, { body, head })
}

function duck(part: Part, F: Density): Tick {
  const down = hex('#fdf6e6'), shade = hex('#e9d8bb'), bill = hex('#f2a33c')
  const wing = (s: number) => egg([s * 0.175, 0.275, -0.07], [0.06, 0.112, 0.215])
  const f = melt(0.022, melt(0.1, egg([0, 0.23, 0], [0.205, 0.175, 0.27]), egg([0, 0.27, 0.14], [0.155, 0.165, 0.145]), egg([0, 0.355, -0.27], [0.06, 0.05, 0.11]), egg([0, 0.42, 0.15], [0.09, 0.1, 0.09])), wing(1), wing(-1))
  const body = part(merge([
    paint(clay(F(11), [0, 0.26, 0], f), (x, y, z, _n, c) => {
      const w = Math.min(wing(1)(x, y, z), wing(-1)(x, y, z))
      c.copy(down).lerp(shade, 0.75 * smooth(0.03, 0.004, w) * smooth(0.02, -0.26, z) + 0.7 * smooth(0.2, 0.06, y))
      // Three soft feather scallops at the wing tip.
      if (w < 0.012) c.lerp(shade, 0.55 * smooth(0.55, 0.95, Math.sin((z * 1.0 - y * 0.5) * 62)) * smooth(-0.02, -0.16, z))
    }),
    ...[-1, 1].map((s) => paint(ball(4, 1, [s * 0.085, 0.018, 0.13], [0.062, 0.02, 0.088]), bill)),
    // Curled tail feather.
    paint(tube([[0, 0.37, -0.31], [0, 0.44, -0.37], [0, 0.49, -0.33], [0, 0.465, -0.29]], (t) => mix(0.026, 0.008, t), 8, 6), down),
  ]), undefined, { coarse: clay(6, [0, 0.26, 0], f) })
  const hf = melt(0.07, egg([0, 0.03, 0], [0.078, 0.12, 0.078]), egg([0, 0.165, 0.035], [0.122, 0.115, 0.13]))
  const upper = melt(0.03, egg([0, 0.142, 0.18], [0.05, 0.03, 0.045]), egg([0, 0.128, 0.225], [0.056, 0.016, 0.05]))
  const head = part(merge([
    paint(clay(F(9), [0, 0.12, 0.02], hf), (x, y, z, _n, c) => {
      c.copy(down).lerp(shade, 0.35 * smooth(0.04, -0.05, y))
      c.lerp(hex('#f4b7a4'), 0.5 * smooth(0.045, 0.01, dist(Math.abs(x) - 0.095, y - 0.125, z - 0.095)))
    }),
    paint(clay(F(7), [0, 0.135, 0.195], upper), (_x, y, _z, _n, c) => { c.copy(bill).multiplyScalar(mix(0.82, 1.05, smooth(0.115, 0.15, y))) }),
    paint(ball(4, 1, [0, 0.106, 0.19], [0.038, 0.013, 0.055]), '#d9822e'),
    eyes(0.092, 0.19, 0.103, 0.025, 0.55, F(5)),
  ]), [0, 0.45, 0.16], { coarse: clay(5, [0, 0.12, 0.02], hf) })
  return (t) => {
    const b = Math.sin(t * 1.9)
    body.scale.set(1 + 0.008 * b, 1 + 0.01 * b, 1 + 0.005 * b)
    body.rotation.z = 0.03 * now(t, 8.5, 1.4) * Math.sin(t * 16)
    const look = smooth(-0.8, 0.8, Math.sin(t * 0.42)) - 0.5
    head.rotation.set(0.05 * Math.sin(t * 0.9) + 0.28 * now(t, 9.7, 1.3), look * 0.9, 0.1 * Math.sin(t * 0.6))
  }
}

function snail(part: Part, F: Density, kit: Kit): Tick {
  const skin = hex('#e6c7a0'), under = hex('#c99f78')
  const flat = (g: Geo) => {
    const p = g.attributes.position!
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.004) p.setY(i, 0.004)
    g.computeVertexNormals()
    return g
  }
  const tone = (_x: number, y: number, z: number, n: THREE.Vector3, c: THREE.Color) => {
    c.copy(under).lerp(skin, smooth(0.0, 0.09, y)).lerp(hex('#f6e2c4'), 0.5 * clamp(n.y)).multiplyScalar(0.97 + 0.03 * Math.sin(z * 90) * Math.sin(y * 80))
  }
  part(paint(flat(tube(
    [[0, 0.012, -0.5], [0, 0.03, -0.3], [0, 0.055, 0], [0, 0.07, 0.2], [0, 0.13, 0.34], [0, 0.26, 0.42]],
    (t) => t < 0.1 ? mix(0.012, 0.06, Math.sqrt(t * 10)) : t < 0.55 ? mix(0.06, 0.115, smooth(0.1, 0.5, t)) : mix(0.115, 0.072, smooth(0.55, 1, t)), kit.high ? 24 : 16, kit.high ? 12 : 9,
  )), tone))
  const face = part(paint(clay(F(7), [0, 0.02, 0.02], melt(0.05, egg([0, 0.02, 0.02], [0.085, 0.082, 0.098]), egg([0, -0.06, -0.01], [0.07, 0.08, 0.07]))), (x, y, z, n, c) => {
    c.copy(skin).lerp(hex('#f6e2c4'), 0.5 * clamp(n.y))
    c.lerp(hex('#ea9c8c'), 0.55 * smooth(0.036, 0.01, dist(Math.abs(x) - 0.062, y - 0.0, z - 0.078)))
    if (Math.abs(x) < 0.028 && Math.abs(y + 0.014 - x * x * 14) < 0.006 && z > 0) c.set('#8a5a44')
  }), [0, 0.29, 0.43])
  const stalk = (s: number) => part(merge([
    paint(tube([[0, 0, 0], [s * 0.012, 0.09, 0.012], [s * 0.03, 0.18, 0.02]], (t) => mix(0.021, 0.014, t), 5, 7), '#ecd0aa'),
    paint(ball(F(5), 0.031, [s * 0.032, 0.195, 0.022]), '#2a1a14'),
    paint(ball(2, 0.0095, [s * 0.042, 0.21, 0.046]), '#ffffff'),
  ]), [s * 0.04, 0.075, 0.02], { parent: face })
  const L = stalk(-1), R = stalk(1)
  // The shell is a small glazed pot of its own: a tube coiling out on a logarithmic spiral.
  const turns = 2.35, segs = kit.high ? 64 : 46, sides = kit.high ? 14 : 10, k = 0.175
  const pos: number[] = [], idx: number[] = [], col: number[] = []
  const a1 = hex('#dc8f7f'), a2 = hex('#fae6cf'), a3 = hex('#bf6a6c'), c = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * turns * Math.PI * 2, g = Math.exp(k * (th - turns * Math.PI * 2))
    const R0 = 0.2 * g, r = 0.128 * g * (i === segs ? 0.9 : 1), ang = -th + turns * Math.PI * 2 - 1.75
    const oy = Math.sin(ang) * R0, oz = Math.cos(ang) * R0
    for (let j = 0; j < sides; j++) {
      const b = (j / sides) * Math.PI * 2, out = Math.cos(b) * r, side = Math.sin(b) * r * 1.12
      pos.push(side + (side > 0 ? 1 : -1) * 0.1 * (1 - g) * Math.abs(Math.sin(b)), oy + Math.sin(ang) * out, oz + Math.cos(ang) * out)
      const stripe = smooth(-0.25, 0.35, Math.sin(th * 5.5))
      c.copy(a2).lerp(a1, 0.08 + 0.92 * stripe).lerp(a3, 0.55 * smooth(0.55, 1, Math.cos(b)))
      col.push(c.r, c.g, c.b)
      if (i < segs) {
        const p = i * sides + j, q = i * sides + ((j + 1) % sides)
        idx.push(p, p + sides, q, q, p + sides, q + sides)
      }
    }
  }
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  sg.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  sg.setIndex(idx)
  sg.computeVertexNormals()
  const shell = part(sg, [0, 0.36, -0.06], { mat: kit.paints.get('shell', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide })) })
  return (t) => {
    const b = Math.sin(t * 1.3)
    shell.rotation.set(-0.12 + 0.018 * b, 0, 0.02 * Math.sin(t * 0.9))
    shell.position.y = 0.36 + 0.004 * b
    face.rotation.set(0.05 * Math.sin(t * 0.7), 0.22 * Math.sin(t * 0.45), 0.05 * Math.sin(t * 0.6))
    L.rotation.set(0.12 * Math.sin(t * 0.9), 0, 0.2 + 0.1 * Math.sin(t * 0.8 + 1) - 0.1)
    R.rotation.set(0.12 * Math.sin(t * 0.7 + 2), 0, -0.2 + 0.1 * Math.sin(t * 0.75) + 0.1)
    const pull = 1 - 0.45 * now(t, 11, 1.6)
    L.scale.y = pull
    R.scale.y = 1 - 0.35 * now(t, 11, 1.5, -0.25)
  }
}

/** A slim cone from `base` along `dir`, three-sided: one spine. */
function spines(list: { base: THREE.Vector3; dir: THREE.Vector3; len: number; wide: number }[], root: THREE.Color, mid: THREE.Color, tip: THREE.Color): Geo {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
  const u = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color()
  list.forEach(({ base, dir, len, wide }, i) => {
    u.set(dir.z, 0, -dir.x).normalize()
    v.crossVectors(dir, u)
    const o = pos.length / 3
    c.copy(mid).lerp(root, (i * 0.37) % 0.5)
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094, x = u.x * Math.cos(a) + v.x * Math.sin(a), y = u.y * Math.cos(a) + v.y * Math.sin(a), z = u.z * Math.cos(a) + v.z * Math.sin(a)
      pos.push(base.x + x * wide, base.y + y * wide, base.z + z * wide)
      nor.push(x * 0.7 + dir.x * 0.5, y * 0.7 + dir.y * 0.5, z * 0.7 + dir.z * 0.5)
      col.push(c.r, c.g, c.b)
      idx.push(o + k, o + ((k + 1) % 3), o + 3)
    }
    pos.push(base.x + dir.x * len, base.y + dir.y * len, base.z + dir.z * len)
    nor.push(dir.x, dir.y, dir.z)
    col.push(tip.r, tip.g, tip.b)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3))
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  return g
}

function hedgehog(part: Part, F: Density, kit: Kit): Tick {
  const cream = hex('#f3dfc0'), tan = hex('#d9b78e'), pink = hex('#eb9d92'), brown = hex('#7b5b46'), dark = hex('#5a4234')
  const R: Vec = [0.215, 0.195, 0.235], C: Vec = [0, 0.195, -0.05]
  const list: Parameters<typeof spines>[0] = [], count = kit.high ? 620 : 340
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 1.55, a = i * 2.399963, k = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.sin(a) * k, z = Math.cos(a) * k
    // The face and tummy stay bare; the edge of the coat dips to a widow's peak.
    if (z > 0.62 + 0.25 * y - 0.5 * Math.abs(x) * (y > 0 ? 0.3 : 1) || (y < -0.2 && z > 0.1)) continue
    const n = new THREE.Vector3(x / R[0], y / R[1], z / R[2]).normalize(), wob = Math.sin(i * 12.9898) * 0.16
    list.push({
      base: new THREE.Vector3(C[0] + x * R[0] * 0.96, C[1] + y * R[1] * 0.96, C[2] + z * R[2] * 0.96),
      dir: n.add(new THREE.Vector3(wob, 0.12 + wob * 0.5, -0.62)).normalize(), len: 0.088 + 0.022 * Math.sin(i * 7.7), wide: kit.high ? 0.0125 : 0.0165,
    })
  }
  const body = part(merge([
    paint(ball(F(7), 1, C, R), (_x, y, z, _n, c) => { c.copy(brown).lerp(dark, 0.4).lerp(cream, smooth(0.02, 0.13, z) * 0.9 + smooth(0.1, 0.05, y) * 0.6) }),
    spines(list, dark, brown, hex('#f0dcba')),
    ...[[0.09, 0.12], [-0.09, 0.12], [0.11, -0.13], [-0.11, -0.13]].map(([x, z]) => paint(ball(F(4), 1, [x!, 0.022, z!], [0.038, 0.024, 0.052]), '#c99c78')),
  ]), undefined, { coarse: ball(5, 1.12, C, R) })
  const f = melt(0.07, egg([0, 0.015, 0.0], [0.135, 0.125, 0.12]), egg([0, -0.012, 0.11], [0.062, 0.055, 0.075]), egg([0, 0.0, 0.17], [0.03, 0.028, 0.035]))
  const head = part(merge([
    paint(clay(F(9), [0, 0, 0.04], f), (x, y, z, n, c) => {
      c.copy(cream).lerp(tan, clamp(0.55 * smooth(0.02, 0.11, y) + 0.2 * n.y))
      c.lerp(pink, 0.6 * smooth(0.042, 0.01, dist(Math.abs(x) - 0.082, y + 0.012, z - 0.085)))
    }),
    paint(ball(F(5), 1, [0, 0.012, 0.208], [0.026, 0.022, 0.021]), '#2a1a14'),
    ...[-1, 1].map((s) => paint(ball(F(5), 1, [s * 0.1, 0.105, 0.035], [0.036, 0.04, 0.02]), (_x, _y, _z, n, c) => { c.copy(tan).lerp(pink, 0.7 * smooth(0.5, 0.95, n.z)) })),
    eyes(0.068, 0.045, 0.108, 0.021, 0.5, F(5)),
  ]), [0, 0.165, 0.13], { coarse: clay(4, [0, 0, 0.04], f) })
  return (t) => {
    const b = Math.sin(t * 2.3), bristle = now(t, 8.2, 0.7)
    body.scale.set(1 + 0.006 * b + 0.035 * bristle, 1 + 0.012 * b + 0.03 * bristle, 1 + 0.006 * b)
    // Sniffs the air in little bursts.
    const sniff = now(t, 4.6, 1.5) * Math.sin(t * 15)
    head.rotation.set(-0.08 * now(t, 4.6, 1.5) + 0.02 * sniff + 0.04 * Math.sin(t * 0.7), 0.34 * (smooth(-0.6, 0.6, Math.sin(t * 0.4)) - 0.5), 0.04 * Math.sin(t * 0.53))
    head.position.z = 0.13 + 0.004 * sniff
  }
}

function frog(part: Part, F: Density): Tick {
  const green = hex('#6fb68c'), light = hex('#a5d8ae'), deep = hex('#3f8a6a'), belly = hex('#f7f0cf'), pink = hex('#f0a293')
  const f = melt(0.1, egg([0, 0.15, -0.07], [0.165, 0.13, 0.2]), egg([0, 0.2, 0.06], [0.135, 0.145, 0.12]))
  const skin = (x: number, y: number, z: number, n: THREE.Vector3, c: THREE.Color) => {
    c.copy(green).lerp(light, 0.45 * clamp(n.y)).lerp(belly, smooth(0.35, 0.75, n.z - n.y * 0.7) * smooth(0.13, 0.07, Math.abs(x)))
    // Three soft spots down the back.
    for (const [sx, sz, r] of [[0.06, -0.08, 0.036], [-0.055, -0.14, 0.03], [0.01, -0.2, 0.026]] as const) c.lerp(deep, 0.75 * smooth(r, r * 0.6, dist(x - sx, z - sz)) * clamp(n.y * 3))
    c.multiplyScalar(mix(0.8, 1, smooth(0, 0.1, y)))
  }
  const toes = (x: number, z: number, s: number, yaw: number) => [-0.6, 0, 0.6].map((a) => paint(ball(F(3), 1, [x + s * Math.sin(yaw + a) * 0.055, 0.014, z + Math.cos(yaw + a) * 0.055], [0.019, 0.014, 0.019]), light))
  const body = part(merge([
    paint(clay(F(9), [0, 0.16, -0.02], f), skin),
    ...[-1, 1].flatMap((s) => [
      // Folded hind leg, long foot, and a straight arm in front.
      paint(ball(F(5), 1, [s * 0.165, 0.1, -0.09], [0.068, 0.1, 0.135]), skin),
      paint(ball(F(4), 1, [s * 0.195, 0.022, 0.03], [0.036, 0.02, 0.095]), green), ...toes(s * 0.2, 0.09, s, 0.2),
      paint(tube([[s * 0.1, 0.2, 0.09], [s * 0.145, 0.12, 0.14], [s * 0.115, 0.02, 0.17]], (t) => mix(0.04, 0.024, t), 6, 7), green), ...toes(s * 0.115, 0.175, s, 0.1),
    ]),
  ]), undefined, { coarse: clay(5, [0, 0.16, -0.02], f) })
  const lid = (s: number) => egg([s * 0.1, 0.125, 0.015], [0.058, 0.06, 0.056])
  const hf = melt(0.035, egg([0, 0.045, 0.02], [0.185, 0.1, 0.145]), lid(1), lid(-1))
  const smile = Array.from({ length: 9 }, (_, i): Vec => { const a = (i / 8 - 0.5) * 2.1; return [Math.sin(a) * 0.183, 0.03 + 0.03 * a * a, 0.022 + Math.cos(a) * 0.146] })
  const head = part(merge([
    paint(clay(F(11), [0, 0.06, 0.015], hf), (x, y, z, n, c) => {
      c.copy(green).lerp(light, 0.5 * clamp(n.y)).lerp(belly, smooth(0.038, 0.02, y - 1.0 * x * x) * smooth(-0.02, 0.07, z))
      c.lerp(pink, 0.6 * smooth(0.034, 0.01, dist(Math.abs(x) - 0.135, y - 0.052, z - 0.1)))
    }),
    paint(tube(smile, () => 0.0052, 12, 4), '#2f5d49'),
    ...[-1, 1].map((s) => paint(ball(2, 0.006, [s * 0.018, 0.085, 0.152]), '#2f5d49')),
  ]), [0, 0.275, 0.07], { coarse: clay(5, [0, 0.06, 0.015], hf) })
  // Eyes on their own, so they can blink.
  const look = part(eyes(0.112, 0, 0.056, 0.038, 0.35, F(5)), [0, 0.132, 0], { parent: head })
  const throat = part(paint(ball(F(5), 1, [0, 0, 0], [0.1, 0.062, 0.07]), belly), [0, -0.022, 0.07], { parent: head })
  return (t) => {
    const b = Math.sin(t * 1.7), puff = 0.5 + 0.5 * Math.sin(t * 3.4)
    body.scale.set(1 + 0.008 * b, 1 + 0.01 * b, 1)
    throat.scale.setScalar(1 + 0.16 * puff * smooth(-0.3, 0.4, Math.sin(t * 0.5)))
    head.rotation.set(0.03 * Math.sin(t * 0.6) - 0.05, 0.3 * (smooth(-0.7, 0.7, Math.sin(t * 0.33)) - 0.5), 0.05 * Math.sin(t * 0.47))
    look.scale.y = 1 - 0.92 * Math.max(now(t, 4.7, 0.28), now(t, 4.7, 0.28, -0.4))
  }
}

export function cat(part: Part, F: Density): Tick & Joints {
  const coat = hex('#a3a2ad'), stripe = hex('#6f6e7e'), white = hex('#fbf5ec'), pink = hex('#eba39d')
  const f = melt(0.09, melt(0.12, egg([0, 0.15, -0.09], [0.155, 0.15, 0.17]), egg([0, 0.29, 0.02], [0.112, 0.19, 0.115])), egg([0.105, 0.11, -0.01], [0.07, 0.105, 0.13]), egg([-0.105, 0.11, -0.01], [0.07, 0.105, 0.13]))
  const limb = (at: Vec, r: Vec) => paint(ball(F(4), 1, at, r), (_x, y, _z, n, c) => { c.copy(coat).lerp(white, smooth(0.12, 0.06, y)).multiplyScalar(mix(0.84, 1, clamp(n.y + 0.8))) })
  const body = part(merge([
    paint(clay(F(11), [0, 0.2, -0.02], f), (x, y, z, n, c) => {
      const bars = smooth(0.35, 0.75, Math.sin(y * 62 + Math.abs(x) * 16)) * smooth(0.06, -0.03, z)
      c.copy(coat).lerp(stripe, 0.75 * bars).lerp(white, smooth(0.085, 0.045, Math.abs(x)) * smooth(0.02, 0.07, z) * smooth(0.1, 0.18, y))
      c.multiplyScalar(mix(0.78, 1, smooth(0, 0.12, y)) * (1 - 0.06 * clamp(-n.y)))
    }),
    ...[-1, 1].flatMap((s) => [limb([s * 0.052, 0.13, 0.115], [0.04, 0.145, 0.044]), limb([s * 0.054, 0.026, 0.145], [0.044, 0.027, 0.058]), limb([s * 0.128, 0.026, 0.09], [0.045, 0.028, 0.078])]),
  ]), undefined, { coarse: clay(5, [0, 0.2, -0.02], f) })
  const tail = part(paint(tube([[0, 0, 0], [0.04, -0.015, -0.12], [0.13, 0.06, -0.2], [0.17, 0.2, -0.17], [0.12, 0.31, -0.13], [0.15, 0.39, -0.15]], (t) => mix(0.034, 0.03, t) * (t > 0.96 ? 0.6 : 1), F(24), F(9)), (_x, y, z, _n, c) => {
    c.copy(coat).lerp(stripe, 0.75 * smooth(0.2, 0.6, Math.sin((y * 1.2 - z * 0.6) * 58))).lerp(white, smooth(0.32, 0.35, y))
  }), [0, 0.07, -0.22])
  const hf = melt(0.045, egg([0, 0.075, 0.01], [0.15, 0.125, 0.125]), egg([0.04, 0.035, 0.1], [0.05, 0.042, 0.045]), egg([-0.04, 0.035, 0.1], [0.05, 0.042, 0.045]))
  /** A folded triangle with a rosy inside. */
  const ear = (s: number) => {
    const shell = (scale: number, z: number, tint: THREE.Color): Geo => paint(place(tube([[0, 0, 0], [0, 0.06 * scale, 0], [0, 0.125 * scale, 0]], (t) => mix(0.062, 0.004, t ** 0.85) * scale, 5, F(9)), [0, 0, z], [0, 0, 0], [1, 1, 0.42]), tint)
    return place(merge([shell(1, 0, coat), shell(0.72, 0.014, pink)]), [0, 0, 0], [-0.1, s * 0.25, s * -0.24])
  }
  const whisker = (s: number, y: number, tip: number) =>
    paint(tube([[s * 0.075, y, 0.125], [s * 0.14, mix(y, tip, 0.5) + 0.004, 0.13], [s * 0.225, tip, 0.1]], (t) => mix(0.0026, 0.0012, t), 3, 3), white)
  const head = part(merge([
    paint(clay(F(11), [0, 0.07, 0.03], hf), (x, y, z, _n, c) => {
      const brow = smooth(0.3, 0.75, Math.cos(x * 92)) * smooth(0.12, 0.16, y) * smooth(-0.05, 0.02, z) * smooth(0.085, 0.06, Math.abs(x))
      const cheek = smooth(0.4, 0.8, Math.sin(y * 105)) * smooth(0.1, 0.13, Math.abs(x)) * smooth(0.12, 0.08, y)
      c.copy(coat).lerp(stripe, 0.8 * Math.max(brow, cheek))
      const muzzle = dist(x * 0.85, (y - 0.032) * 1.15, z - 0.125)
      c.lerp(white, Math.max(smooth(0.088, 0.064, muzzle), smooth(0.022 - 0.14 * (y - 0.09), 0.006, Math.abs(x)) * smooth(0.135, 0.11, y) * smooth(0.05, 0.1, z)))
    }),
    paint(ball(3, 1, [0, 0.058, 0.142], [0.018, 0.012, 0.011]), pink),
    ...[-1, 1].map((s) => paint(tube([[0, 0.047, 0.147], [s * 0.012, 0.03, 0.149], [s * 0.032, 0.026, 0.147], [s * 0.046, 0.034, 0.143]], () => 0.0032, 6, 4), '#6a4a46')),
    whisker(1, 0.045, 0.062), whisker(1, 0.034, 0.024), whisker(-1, 0.045, 0.062), whisker(-1, 0.034, 0.024),
    eyes(0.066, 0.094, 0.114, 0.026, 0.4, F(5)),
    place(ear(-1), [-0.088, 0.155, 0.0]),
  ]), [0, 0.455, 0.045], { coarse: clay(5, [0, 0.07, 0.03], hf) })
  const flick = part(ear(1), [0.088, 0.155, 0.0], { parent: head })
  return Object.assign((t: number) => {
    const b = Math.sin(t * 1.6)
    body.scale.set(1 + 0.007 * b, 1 + 0.01 * b, 1 + 0.007 * b)
    head.position.y = 0.455 + 0.004 * b
    head.rotation.set(0.03 * Math.sin(t * 0.7), 0.5 * (smooth(-0.5, 0.5, Math.sin(t * 0.31)) - 0.5), 0.06 * Math.sin(t * 0.43))
    flick.rotation.z = -0.35 * now(t, 6.1, 0.3) - 0.25 * now(t, 6.1, 0.26, -0.36)
    tail.rotation.set(0, 0.16 * Math.sin(t * 0.9), 0.13 * Math.sin(t * 0.9 - 0.8))
  }, { body, head })
}

/** Two slow butterflies in one draw call: four wings, each carrying half a body. */
export function buildButterflies(kit: Kit): Tick {
  const pos: number[] = [0, 0, 0], col: number[] = [0.55, 0.42, 0.4], idx: number[] = []
  // Outline of a fore and hind wing on the +x side, lying flat with the head towards +z.
  const rim: [number, number, number][] = [[0.03, 0.07, 1], [0.3, 0.42, 0.75], [0.52, 0.52, 0.6], [0.6, 0.4, 0.6], [0.52, 0.18, 0.85], [0.36, 0.0, 1], [0.46, -0.12, 0.85], [0.44, -0.32, 0.6], [0.28, -0.42, 0.6], [0.12, -0.3, 0.85], [0.02, -0.08, 1]]
  for (const [x, z, v] of rim) { pos.push(x, 0.02 * Math.sin(x * 6), z); col.push(v, v, v) }
  for (let i = 1; i < rim.length; i++) idx.push(0, i, i + 1)
  const wing = new THREE.BufferGeometry()
  wing.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  wing.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  wing.setIndex(idx)
  wing.computeVertexNormals()
  const tints = ['#fbe39a', '#bcd0f0'].map(hex)
  // Thin wings glow with the light above them, seen from either side.
  const mat = kit.paints.get('wing', () => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    }
    m.customProgramCacheKey = () => 'wing'
    return m
  })
  const body = paint(ball(2, 1, [0, 0, 0], [0.028, 0.03, 0.2]), '#3f2a26')
  const wings = kit.instances(merge([wing, body]), mat, 4, false, (i, m, c) => { m.identity(); c.copy(tints[i >> 1]!) })
  wings.receiveShadow = false
  const path = (k: number, t: number, out: THREE.Vector3) => k === 0
    ? out.set(-1.75 + 0.55 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.9), 1.12 + 0.2 * Math.sin(t * 0.47) + 0.035 * Math.sin(t * 3.1), 1.35 + 0.5 * Math.cos(t * 0.26))
    : out.set(1.75 + 0.6 * Math.cos(t * 0.19 + 1), 1.55 + 0.24 * Math.sin(t * 0.39 + 2) + 0.035 * Math.sin(t * 2.7), 0.1 + 0.7 * Math.sin(t * 0.23 + 1))
  const p = new THREE.Vector3(), next = new THREE.Vector3(), at = new THREE.Matrix4(), w = new THREE.Matrix4(), mirror = new THREE.Matrix4().makeScale(-1, 1, 1)
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3()
  return (t) => {
    for (let k = 0; k < 2; k++) {
      path(k, t, p)
      path(k, t + 0.05, next)
      const glide = smooth(0.2, 0.8, Math.sin(t * 0.6 + k * 2)), flap = mix(0.35 + 0.75 * Math.sin(t * 9 + k), 0.45, glide * 0.8)
      at.compose(p, q.setFromEuler(e.set(-0.25, Math.atan2(next.x - p.x, next.z - p.z), 0)), size.setScalar(0.2 - k * 0.02))
      for (let side = 0; side < 2; side++) {
        w.makeRotationZ(side ? -flap : flap)
        if (side) w.multiply(mirror)
        wings.setMatrixAt(k * 2 + side, w.premultiply(at))
      }
    }
    wings.instanceMatrix.needsUpdate = true
  }
}
