import type * as THREE from 'three'
import { ball, clamp, type Geo, hex, type Kit, mix, noise, place, sheet, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { dab, hoop, join, type Lamp, type Rig, seamless, turned, warmed } from './parts'

/** A peg doll about 0.2 tall, wrapped up for the cold. */
export type PegLook = {
  coat: string; hat: string; scarf: string; skin: string; hair: string
  /** Knitted with a bobble, a long soft point that flops, or earflaps. */
  cap: 'bobble' | 'point' | 'flaps'
  /** 1 is a grown-up. Children are about 0.75. */
  size?: number
}
export type Peg = {
  /** Stands on the ground, facing +z. Move and turn this one. */
  root: THREE.Bone
  body: THREE.Bone; head: THREE.Bone
  /** Arms hang down at rest. Positive z lifts the right one sideways, negative z the left one; negative x swings either forward. */
  left: THREE.Bone; right: THREE.Bone
  /** The scarf's loose end hangs down behind. Positive x lets it fly out. */
  scarf: THREE.Bone; tip: THREE.Bone
}

const SKIN = { fair: '#f6d3b6', warm: '#dba47a', brown: '#a9714c', deep: '#7d5038' }
/** A crowd that looks like one: take them in order. */
export const FOLK: readonly PegLook[] = [
  { coat: '#c4453c', hat: '#f1e6d0', scarf: '#f1e6d0', skin: SKIN.fair, hair: '#6b4128', cap: 'bobble' },
  { coat: '#2f7a78', hat: '#e2a63e', scarf: '#e2a63e', skin: SKIN.brown, hair: '#2c2019', cap: 'bobble', size: 1.06 },
  { coat: '#e0a23a', hat: '#b43f45', scarf: '#b43f45', skin: SKIN.warm, hair: '#3a261c', cap: 'point', size: 0.76 },
  { coat: '#6d4f8f', hat: '#cfe0ea', scarf: '#e88f7c', skin: SKIN.deep, hair: '#1f1613', cap: 'flaps', size: 0.98 },
  { coat: '#e9dcc3', hat: '#3f6aa5', scarf: '#c4453c', skin: SKIN.fair, hair: '#c98b4a', cap: 'bobble', size: 0.92 },
  { coat: '#486f4c', hat: '#c4453c', scarf: '#f1e6d0', skin: SKIN.warm, hair: '#4a2f22', cap: 'point', size: 0.8 },
]

export type PegOptions = {
  /** Lamps in the doll's own space, whose light is painted onto it. Only for dolls that stay where they are. */
  lamps?: readonly Lamp[]
  /** Sitting with its legs out in front, or astride something. The root is then the seat. */
  seated?: 'bench' | 'saddle'
  skates?: boolean
  /** Something in the right hand, given in the arm's own space: the hand is at y -0.056. */
  holds?: Geo
  /** Something on its back or its lap, in the doll's own space. */
  carries?: Geo
}

/** Adds one doll to a rig. */
export function addPeg(rig: Rig, kit: Kit, look: PegLook, { lamps, seated, skates, holds, carries }: PegOptions = {}, parent?: THREE.Object3D): Peg {
  const hi = kit.high, s = look.size ?? 1, child = s < 0.85
  const root = rig.bone([0, 0, 0], parent), body = rig.bone([0, 0, 0], root)
  root.scale.setScalar(s)
  // Children's heads are bigger for their height.
  const neck = 0.106, h = child ? 0.045 : 0.0405
  const head = rig.bone([0, neck, 0.002], body)
  const left = rig.bone([-0.034, 0.093, 0.002], body), right = rig.bone([0.034, 0.093, 0.002], body)
  const scarf = rig.bone([0.014, 0.1, -0.026], body), tip = rig.bone([0, -0.032, 0], scarf)
  const add = (geo: Geo, bone: THREE.Bone, at: Vec) => {
    rig.hang(lamps ? warmed(geo, lamps.map((l) => ({ ...l, at: [l.at[0] / s - at[0], l.at[1] / s - at[1], l.at[2] / s - at[2]] as Vec, reach: l.reach / s }))) : geo, bone)
  }

  // The coat, a soft bell with a rolled hem and a row of buttons.
  const cloth = dab(look.coat, 0.66), trimming = dab(look.scarf, 0.74), W = hi ? 13 : 9
  const coat: Geo[] = [
    paint(turned(W, [[0.03, 0.014], [0.05, 0.017], [0.0535, 0.027], [0.0485, 0.046], [0.0425, 0.066], [0.0375, 0.084], [0.029, 0.099], [0.014, 0.108]],
      (a, y) => 1 + 0.035 * Math.sin(a * 3 + 1) * smooth(0.07, 0.02, y) + (seated ? 0.22 * Math.max(0, Math.cos(a)) * smooth(0.06, 0.02, y) : 0)), cloth),
    paint(hoop(0.0245, 0.0125, [0, 0.106, 0.001], hi ? 11 : 8, hi ? 6 : 4, (a) => 1 + 0.12 * Math.sin(a * 4 + 1)), (x, y, z, n, c) => {
      trimming(x, y, z, n, c)
      if (Math.sin(Math.atan2(x, z) * 9 + y * 90) > 0.35) c.multiplyScalar(0.86)
    }),
  ]
  if (hi) for (const b of [0.04, 0.059, 0.078]) coat.push(paint(ball(1, 0.0042, [0.004, b, 0.0555 - b * 0.24]), '#f6e8c8'))
  const boot = '#4b332a'
  for (const k of [-1, 1]) {
    if (seated) {
      const leg: Vec[] = seated === 'bench' ? [[k * 0.021, 0.02, 0.03], [k * 0.023, 0.021, 0.06], [k * 0.024, 0.012, 0.079], [k * 0.024, -0.024, 0.084]] : [[k * 0.024, 0.024, 0.008], [k * 0.046, 0.014, 0.016], [k * 0.054, -0.016, 0.02], [k * 0.054, -0.042, 0.02]]
      const foot = leg[3]!
      coat.push(paint(tube(leg, () => 0.0135, hi ? 6 : 4, hi ? 7 : 5), dab('#56495e')), paint(ball(2, 1, [foot[0], foot[1] - 0.007, foot[2] + 0.01], [0.0155, 0.0135, 0.023]), boot))
    }
    else coat.push(paint(ball(2, 1, [k * 0.021, 0.012, 0.009], [0.0155, 0.0145, 0.0235]), skates ? '#efe6d6' : boot))
    if (skates) coat.push(place(paint(ball(1, 1), '#cfd8e4'), [k * 0.021, 0.0005, 0.01], [0, 0, 0], [0.0032, 0.0055, 0.031]))
  }
  if (carries) coat.push(carries)
  add(join(coat), body, [0, 0, 0])

  // The face is on +z. A tilt and a size of its own for every doll come from its colours.
  const wonk = noise(look.coat.charCodeAt(2) * 0.7, look.hat.charCodeAt(3) * 0.9) - 0.5
  const skin = hex(look.skin), blush = hex(look.skin).lerp(hex('#e2574c'), 0.55), y0 = h * 0.86
  const face: Geo[] = [
    paint(ball(hi ? 5 : 3, h, [0, y0, 0], [1.02, 0.94, 0.97]), (x, y, z, n, c) => {
      c.copy(skin).multiplyScalar(mix(0.8, 1.02, clamp(n.y * 0.5 + 0.65)))
      const cheek = Math.sqrt((Math.abs(x) - h * 0.6) ** 2 + (y - y0 + h * 0.2) ** 2 + (z - h * 0.72) ** 2)
      c.lerp(blush, 0.85 * smooth(h * 0.42, h * 0.12, cheek))
    }),
    // Hair shows below the hat, all round but the face.
    paint(trim(ball(hi ? 4 : 3, (_x, y, z) => h * (1.075 + 0.05 * smooth(0.2, -0.6, y) - 0.3 * smooth(0.15, 0.62, z + y * 0.15) - 0.2 * smooth(0.28, 0.5, y)), [0, y0, -h * 0.04]), (_x, y, z) => z < h * 0.52 && y > y0 - h * 0.78), dab(look.hair, 0.7)),
  ]
  for (const k of [-1, 1]) face.push(paint(ball(hi ? 2 : 1, h * 0.105, [k * h * 0.36, y0 - h * 0.02, h * 0.9], [0.9, 1.2, 0.6]), '#1d120e'))
  if (hi) face.push(
    paint(tube([[-h * 0.17, y0 - h * 0.31, h * 0.915], [0, y0 - h * 0.385, h * 0.905], [h * 0.17, y0 - h * 0.31, h * 0.915]], () => h * 0.03, 5, 3), '#7c3530'),
    paint(ball(1, h * 0.085, [0, y0 - h * 0.13, h * 0.96]), blush),
  )
  // The hat sits a little back and a little crooked.
  const knit = hex(look.hat), hat: Geo[] = [], brim = h * 0.3
  const ribs = (x: number, _y: number, z: number, n: THREE.Vector3, c: THREE.Color) => { c.copy(knit).multiplyScalar(mix(0.78, 1.04, clamp(0.55 + n.y * 0.5)) * (0.94 + 0.08 * Math.sin(Math.atan2(x, z) * 14))) }
  if (look.cap === 'point') {
    const rows = hi ? 8 : 5
    hat.push(paint(seamless(sheet(W, rows, (u, v) => {
      const a = u * Math.PI * 2, r = h * 1.06 * (1 - v) ** 0.72, flop = v * v
      return [Math.sin(a) * r + flop * h * 0.95, h * (1.62 * v - 1.05 * v ** 4), Math.cos(a) * r - flop * h * 0.55]
    }), W, rows), ribs), paint(ball(hi ? 3 : 2, (x, y, z) => h * 0.27 * (1 + 0.12 * Math.sin(x * 9) * Math.sin(y * 9 + z * 8)), [h * 0.98, h * 0.5, -h * 0.57]), dab(look.scarf)))
  } else {
    hat.push(paint(trim(ball(hi ? 4 : 3, h * 1.075, [0, -h * 0.06, 0], [1, 1.02, 1]), (_x, y) => y > -h * 0.1), ribs),
      paint(ball(hi ? 3 : 2, (x, y, z) => h * 0.36 * (1 + 0.13 * Math.sin(x * 10) * Math.sin(y * 9 + z * 8)), [0, h * 1.2, 0]), dab(look.cap === 'flaps' ? look.hat : look.scarf)))
    if (look.cap === 'flaps') for (const k of [-1, 1]) hat.push(paint(ball(hi ? 3 : 2, 1, [k * h * 0.97, -h * 0.36, 0], [h * 0.17, h * 0.5, h * 0.36]), ribs))
  }
  hat.push(paint(hoop(h * 1.03, h * 0.17, [0, 0.0, 0], hi ? 15 : 9, hi ? 6 : 4), look.cap === 'flaps' ? dab('#efe6d6') : (x, y, z, n, c) => ribs(x * 0.5, y, z, n, c)))
  face.push(place(join(hat), [0, y0 + brim, -h * 0.05], [-0.17, 0, wonk * 0.32]))
  add(join(face), head, [0, neck, 0])

  // Sleeves with mittens.
  for (const [bone, k] of [[left, -1], [right, 1]] as const) {
    const arm = [
      paint(tube([[0, 0.004, 0], [k * 0.007, -0.02, 0.003], [k * 0.01, -0.046, 0.006]], (t) => mix(0.0135, 0.0155, t), hi ? 5 : 3, hi ? 7 : 5), cloth),
      paint(ball(2, 1, [k * 0.0105, -0.056, 0.007], [0.0125, 0.0145, 0.0135]), trimming),
    ]
    if (k > 0 && holds) arm.push(holds)
    add(join(arm), bone, [k * 0.034, 0.093, 0])
  }
  // The scarf's loose end, two joints long, with a fringe of darker wool.
  const tail = sheet(2, hi ? 6 : 4, (u, v) => [(u - 0.5) * mix(0.02, 0.026, v), -0.066 * v, -0.005 * Math.sin(v * 3) - 0.004 * (u === 0.5 ? 1 : 0)])
  const wool = hex(look.scarf)
  paint(tail, (_x, y, _z, _n, c) => { c.copy(wool).multiplyScalar(y < -0.056 ? 0.72 : Math.sin(y * 330) > 0.4 ? 0.86 : 1) })
  const back = tail.clone(), i = back.index!.array
  for (let q = 0; q < i.length; q += 3) { const a = i[q]!; i[q] = i[q + 1]!; i[q + 1] = a }
  back.computeVertexNormals()
  const both = join([tail, back])
  rig.hang(lamps ? warmed(both, lamps.map((l) => ({ ...l, at: [l.at[0] / s, l.at[1] / s - 0.1, l.at[2] / s] as Vec, reach: l.reach / s }))) : both, scarf, tip, (_x, y) => smooth(-0.018, -0.046, y))
  return { root, body, head, left, right, scarf, tip }
}

/** Looks up at the sky and is delighted. `k` runs from 0, whatever the doll was doing, to 1. Each `seed` has its own way of it. */
export function marvel(p: Peg, t: number, k: number, seed: number) {
  if (k <= 0) return
  const sway = Math.sin(t * 1.5 + seed * 2.1), way = seed % 3, to = (b: THREE.Bone, x: number, y: number, z: number) => {
    b.rotation.set(mix(b.rotation.x, x, k), mix(b.rotation.y, y, k), mix(b.rotation.z, z, k))
  }
  to(p.body, -0.07, 0.1 * Math.sin(t * 0.5 + seed), 0.055 * sway)
  to(p.head, -0.5 + 0.05 * Math.sin(t * 0.8 + seed * 3), 0.32 * Math.sin(t * 0.42 + seed * 1.7), -0.05 * sway)
  // Both arms up, one arm pointing, or mittens at the cheeks.
  if (way === 0) {
    to(p.left, -0.35, 0, -2.45 - 0.16 * sway)
    to(p.right, -0.35, 0, 2.45 - 0.16 * sway)
  } else if (way === 1) {
    to(p.left, 0, 0, -0.35)
    to(p.right, -2.35 + 0.08 * sway, 0, 0.35)
  } else {
    to(p.left, -2.05, 0, 0.42)
    to(p.right, -2.05, 0, -0.42)
  }
  to(p.scarf, 0.12 + 0.05 * sway, 0, 0)
  to(p.tip, 0.05, 0, 0)
}
