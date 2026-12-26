import * as THREE from 'three'
import { rng } from '../../../../scene/util'
import { ball, clamp, clay, dist, egg, type Geo, hex, type Kit, melt, mix, noise, place, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { EXTRA, snowAt } from '../layout'
import { addPeg, FOLK, marvel, type Peg } from './people'
import { type Alive, clayOf, dab, drifts, footing, type Halo, halos, heap, join, type Lamp, light, moods, patch, puffs, Rig, glows, snowPaint, sawn, turned, warmed, wash, washes } from './parts'

const { x: X, z: Z } = EXTRA
/** Log benches in a horseshoe, open towards the viewer. Zero is the front, right is positive. */
const BENCHES = [{ a: 1.5, len: 0.36 }, { a: 2.56, len: 0.44 }, { a: 3.98, len: 0.44 }, { a: 5.02, len: 0.32 }]
const ROUND = 0.57, SEAT = 0.088
const DOG = { x: X - 0.13, z: Z + 0.4 }
/** Who sits where: a bench, how far along it, and what they are doing. */
const SITTING = [
  { bench: 0, side: 0.02, who: 1, does: 'toast' }, { bench: 1, side: -0.105, who: 0, does: 'toast' }, { bench: 1, side: 0.1, who: 4, does: 'play' },
  { bench: 2, side: -0.09, who: 2, does: 'toast' }, { bench: 2, side: 0.08, who: 3, does: 'warm' },
] as const

export function bonfire(kit: Kit): Alive {
  const y0 = snowAt(X, Z), parts: Geo[] = [], snow: Geo[] = [], rand = rng(512)
  const fire: Lamp[] = [{ at: [X, y0 + 0.17, Z], power: 1.9, reach: 1.25 }]

  // The hearth: ash, embers, a ring of stones the snow has melted back from.
  parts.push(glows(paint(place(turned(kit.high ? 24 : 16, [[0.2, 0.0], [0.17, 0.012], [0.1, 0.02], [0, 0.026]], (a) => 1 + 0.07 * Math.sin(a * 5) + 0.04 * Math.sin(a * 3 + 1)), [X, y0 + 0.004, Z]), (x, _y, z, _n, c) => {
    const d = dist(x - X, z - Z)
    c.set('#4a4552').lerp(hex('#b8401a'), smooth(0.14, 0.04, d))
  }), (x, _y, z) => 1.6 * smooth(0.13, 0.02, dist(x - X, z - Z))))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (rand() - 0.5) * 0.12, r = 0.182 + rand() * 0.012, s = 0.036 + rand() * 0.013, k = rand() * 9, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r, grey = hex('#8f8d9b'), soot = hex('#322d38')
    parts.push(warmed(paint(place(ball(kit.high ? 3 : 2, (u, v, w) => s * (1 + 0.14 * Math.sin(u * 3 + k) * Math.cos(w * 2.6 + k) - 0.06 * v)), [x, y0 + 0.016, z], [0, a, 0], [1.15, 0.8, 0.95]), (px, _y, pz, n, c) => {
      const inner = -((px - x) * Math.sin(a) + (pz - z) * Math.cos(a)) / s
      c.copy(grey).multiplyScalar(mix(0.7, 1.05, clamp(0.5 + n.y * 0.5))).lerp(soot, 0.75 * smooth(-0.1, 0.7, inner))
    }), fire, 0.1))
    if (i % 3 === 0) parts.push(paint(place(trim(ball(kit.high ? 3 : 2, 1), (_x, y) => y > -0.3), [x + Math.sin(a) * 0.006, y0 + 0.036, z + Math.cos(a) * 0.006], [0, a, 0], [s * 0.85, s * 0.35, s * 0.6]), snowPaint))
  }
  // Logs leaning together, charred where the fire has them and glowing in the cracks.
  const bark = hex('#7a563d'), char = hex('#231a1b')
  const log = (from: Vec, to: Vec, r: number, burnt: (t: number) => number) => {
    const m: Vec = [(from[0] + to[0]) / 2 + (rand() - 0.5) * 0.012, (from[1] + to[1]) / 2 + 0.004, (from[2] + to[2]) / 2 + (rand() - 0.5) * 0.012], l = dist(to[0] - from[0], to[1] - from[1], to[2] - from[2])
    const g = tube([from, m, to], (t) => r * (1 - 0.12 * t), kit.high ? 7 : 4, kit.high ? 8 : 6, 0.07), at = (x: number, y: number, z: number) => clamp(((x - from[0]) * (to[0] - from[0]) + (y - from[1]) * (to[1] - from[1]) + (z - from[2]) * (to[2] - from[2])) / (l * l))
    const cracked = (t: number, x: number, y: number, z: number) => burnt(t) > 0.4 && noise(x * 46 + 3, z * 46 + y * 60) > 0.62
    paint(g, (x, y, z, _n, c) => {
      const t = at(x, y, z)
      c.copy(bark).multiplyScalar(0.7 + 0.5 * noise(x * 70 + z * 50, y * 40)).lerp(char, burnt(t) * 0.93)
      if (cracked(t, x, y, z)) c.set('#e2450f')
    })
    return glows(g, (x, y, z) => (cracked(at(x, y, z), x, y, z) ? 0.8 : 0))
  }
  for (let i = 0; i < 6; i++) {
    const a = 0.35 + i * 1.047 + (rand() - 0.5) * 0.2, out = 0.135, tip = 0.03
    parts.push(warmed(log([X + Math.sin(a) * out, y0 + 0.014, Z + Math.cos(a) * out], [X - Math.sin(a + 0.4) * tip, y0 + 0.2 + rand() * 0.035, Z - Math.cos(a + 0.4) * tip], 0.0205, (t) => smooth(0.1, 0.5, t)), [{ ...fire[0]!, power: 0.7 }], 0.4))
  }

  // Benches of split logs, half sunk in, with snow left on the ends nobody sits on.
  const seats = BENCHES.map(({ a, len }, i) => {
    const x = X + Math.sin(a) * ROUND, z = Z + Math.cos(a) * ROUND, y = snowAt(x, z), c = Math.cos(a), s = Math.sin(a)
    const on = (side: number): Vec => [x + c * side, y, z - s * side]
    const trunk = tube([-len / 2, 0, len / 2].map((d): Vec => [d, 0, 0]), () => 0.056, kit.high ? 5 : 3, kit.high ? 12 : 8, 0.04), p = trunk.attributes.position!
    // Sawn flat on top.
    for (let k = 0; k < p.count; k++) p.setY(k, Math.min(p.getY(k), 0.034))
    trunk.computeVertexNormals()
    const top = hex('#cf9f70'), rough = hex('#6d4a36')
    paint(trunk, (px, py, pz, _n, col) => {
      col.copy(rough).multiplyScalar(0.75 + 0.4 * noise(px * 60, py * 50 + pz * 50)).lerp(top, py > 0.032 ? 0.9 : 0)
    })
    const ends = [-1, 1].map((k) => {
      const e = place(sawn(kit, 0.056, i + k), [0, 0, 0], [0, k * Math.PI / 2, 0]), q = e.attributes.position!
      for (let j = 0; j < q.count; j++) q.setXYZ(j, q.getX(j) + k * len / 2, Math.min(q.getY(j), 0.034), q.getZ(j))
      return e
    })
    for (const g of [trunk, ...ends]) parts.push(warmed(place(g, [x, y + SEAT - 0.034, z], [0, a, 0]), fire, 0.15))
    snow.push(heap(x + s * 0.05, z + c * 0.05, 0.13, 0.032, i + 1), heap(...([on(len / 2 + 0.02), on(-len / 2 - 0.02)][i % 2]!.filter((_, k) => k !== 1) as [number, number]), 0.085, 0.04, i + 5))
    if (i === 3) snow.push(place(paint(trim(ball(kit.high ? 5 : 3, (px, _y, pz) => 1 + 0.08 * Math.sin(px * 5) + 0.06 * Math.sin(pz * 7)), (_x, py) => py > -0.25), snowPaint), [x, y + SEAT + 0.002, z], [0, a, 0], [len * 0.44, 0.027, 0.046]))
    return on
  })
  // Firewood for later, stacked under its own snow.
  const wx = X - 0.52, wz = Z + 0.46, wy = snowAt(wx, wz), turn = 0.85
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0
    const from = -0.085 + rand() * 0.02, to = 0.085 + rand() * 0.02, g = tube([[k * 0.052, 0, from], [k * 0.052, 0, 0], [k * 0.052, 0, to]], () => 0.026, 2, kit.high ? 9 : 6)
    paint(g, (x, y, _z, _n, c) => { c.copy(bark).multiplyScalar(0.8 + 0.3 * noise(x * 90, y * 90)) })
    for (const part of [g, place(sawn(kit, 0.026, i), [k * 0.052, 0, to]), place(sawn(kit, 0.026, i), [k * 0.052, 0, from], [0, Math.PI, 0])]) parts.push(warmed(place(part, [wx, wy + 0.024 + row * 0.044, wz], [0, turn, 0]), fire, 0.2))
  }
  snow.push(place(paint(trim(ball(kit.high ? 5 : 3, (x, _y, z) => 1 + 0.1 * Math.sin(x * 4 + 1) * Math.cos(z * 3)), (_x, y) => y > -0.3), snowPaint), [wx, wy + 0.128, wz], [0, turn, 0], [0.056, 0.028, 0.092]), heap(wx, wz, 0.15, 0.035, 8))
  // A kettle keeps warm on the stones.
  const steel = dab('#5b7f8c', 0.5), kx = X + 0.235, kz = Z + 0.125
  for (const g of [
    paint(turned(kit.high ? 12 : 8, [[0.03, 0], [0.038, 0.006], [0.04, 0.022], [0.032, 0.042], [0.018, 0.05], [0.006, 0.054], [0, 0.056]]), steel), paint(ball(2, 0.006, [0, 0.06, 0]), '#2a2430'),
    paint(tube([[0.034, 0.02, 0], [0.052, 0.03, 0], [0.06, 0.046, 0]], (t) => mix(0.009, 0.0055, t), 4, 5), steel),
    paint(tube([[-0.024, 0.044, 0], [-0.018, 0.078, 0], [0.018, 0.078, 0], [0.024, 0.044, 0]], () => 0.0035, 7, 4), '#2a2430'),
  ]) parts.push(warmed(place(g, [kx, snowAt(kx, kz) + 0.012, kz], [0, 2.3, 0], 1.15), fire, 0.2))

  kit.mesh(join(parts), clayOf(kit))

  // ---- light on the snow, with everybody's shadow in it
  const spots = SITTING.map(({ bench, side }) => { const p = seats[bench]!(side); return Math.atan2(p[0] - X, p[2] - Z) })
  const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  const glow = (x: number, z: number) => {
    const d = dist(x - X, z - Z), a = Math.atan2(x - X, z - Z)
    let k = 0.82 * smooth(1.5, 0.1, d)
    if (d > ROUND) {
      let shade = 0
      for (const b of BENCHES) shade = Math.max(shade, 0.5 * smooth(b.len * 0.98, b.len * 0.72, apart(a, b.a)) * smooth(1.15, 0.6, d))
      for (const s of spots) shade = Math.max(shade, 0.8 * smooth(0.17, 0.06, apart(a, s)))
      k *= 1 - shade * smooth(ROUND, ROUND + 0.05, d)
    }
    return k
  }
  washes(kit, [
    wash(patch(X, Z, 1.5, kit.high ? 84 : 48, kit.high ? 13 : 9), '#ffa85c', glow), ...snow.map((g) => wash(g, '#ffa85c', glow)),
    footing(X, Z, 0.3), ...BENCHES.map((b) => footing(X + Math.sin(b.a) * (ROUND + 0.03), Z + Math.cos(b.a) * (ROUND + 0.03), b.len * 0.68, 0.13, b.a)),
    footing(wx, wz, 0.13, 0.16, turn), footing(kx, kz, 0.07), footing(DOG.x + 0.01, DOG.z + 0.01, 0.17, 0.1, 0.05),
  ])
  drifts(kit, snow, [])
  halos(kit, [{ at: [X, y0 + 0.2, Z], r: 0.72, power: 0.5, tint: '#ff8a3a' }, { at: [X, y0 + 0.13, Z], r: 0.3, power: 0.4, tint: '#ffa04a' }] satisfies Halo[])
  flames(kit, y0)
  embers(kit, y0)
  const smoke = puffs(kit, 7, '#8a7f96', '#b9c1de')

  const stand = new THREE.CylinderGeometry(0.62, 0.68, 0.2, 16).deleteAttribute('uv')
  kit.ghost(stand.translate(X, y0 + 0.09, Z), kit.blockers)

  // ---- everybody round it
  const rig = new Rig(kit)
  const sitting = SITTING.map(({ bench, side, who, does }, i) => {
    const at = seats[bench]!(side), away = dist(at[0] - X, at[2] - Z)
    const peg = addPeg(rig, kit, FOLK[who]!, {
      seated: 'bench', lamps: [{ at: [0, 0.12, away], power: 2.7, reach: 1.15 }],
      holds: does === 'toast' ? toast(kit, i) : undefined, carries: does === 'play' ? guitar(kit) : undefined,
    })
    peg.root.position.set(at[0], at[1] + SEAT - 0.012, at[2])
    peg.root.rotation.y = Math.atan2(X - at[0], Z - at[2])
    return { peg, does, seed: i }
  })
  const dog = addDog(rig, kit)
  rig.build(clayOf(kit, true), true)

  const mood = moods()
  return {
    setMood: mood.set,
    tick(t) {
      mood.step(t)
      const k = mood.k
      light.uTime.value = t
      light.uGlow.value = 1 + 0.06 * Math.sin(t * 2.3)
      // The whole circle breathes with the fire: three slow waves that never quite meet.
      light.uCast.value = 1 + 0.075 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 3.4 + 1) + 0.03 * Math.sin(t * 5.1 + 2)
      for (const s of sitting) sit(s.peg, s.does, s.seed, t, k)
      dog(t, k)
      for (let i = 0; i < 7; i++) {
        const life = ((t * 0.16 + i / 7) % 1 + 1) % 1, up = life * 0.95
        smoke(i, X + 0.05 * Math.sin(t * 0.7 + i * 2) * life + life * life * 0.24, y0 + 0.36 + up, Z + 0.05 * Math.cos(t * 0.6 + i) * life - life * 0.06, 0.035 + life * 0.115, 0.3 * smooth(0, 0.2, life) * smooth(1, 0.45, life))
      }
    },
  }
}

function sit(p: Peg, does: (typeof SITTING)[number]['does'], seed: number, t: number, k: number) {
  const b = Math.sin(t * 1.3 + seed * 1.9), slow = Math.sin(t * 0.43 + seed * 2.7)
  p.body.rotation.set(0.06 + 0.02 * b, 0.05 * slow, 0.025 * b)
  p.head.rotation.set(0.08 + 0.04 * b, 0.3 * smooth(0.2, 0.9, slow) - 0.3 * smooth(-0.2, -0.9, slow), 0.04 * Math.sin(t * 0.7 + seed))
  p.scarf.rotation.set(0.12, 0, 0.03 * b)
  p.tip.rotation.set(0.05, 0, 0)
  if (does === 'toast') {
    p.right.rotation.set(-1.32 + 0.05 * Math.sin(t * 0.9 + seed), -0.12, 0)
    p.left.rotation.set(-0.95, 0, 0.2)
  } else if (does === 'play') {
    p.body.rotation.z = 0.07 * Math.sin(t * 1.7)
    p.right.rotation.set(-0.95 + 0.16 * Math.sin(t * 3.4), 0, -0.42)
    p.left.rotation.set(-1.0, 0, -0.5)
  } else {
    // Hands held out to the fire.
    p.right.rotation.set(-1.4 + 0.05 * b, 0, -0.1)
    p.left.rotation.set(-1.4 - 0.05 * b, 0, 0.1)
  }
  marvel(p, t, k, seed)
}

/** A stick with a marshmallow on it, along the arm and a little up. */
function toast(kit: Kit, seed: number): Geo {
  return join([
    paint(tube([[0.0105, -0.04, 0.006], [0.014, -0.17, 0.022], [0.012, -0.31, 0.034]], () => 0.0032, 4, 4), '#8a6446'),
    paint(ball(kit.high ? 3 : 2, (x, y, z) => 0.0165 / (Math.abs(x) ** 3 + Math.abs(y) ** 3 + Math.abs(z) ** 3) ** (1 / 3), [0.012, -0.318, 0.034]), (_x, y, _z, _n, c) => { c.set('#fff3df').lerp(hex('#c9823e'), (0.4 + 0.12 * seed) * smooth(-0.315, -0.335, y)) }),
  ])
}

function guitar(kit: Kit): Geo {
  const n = kit.high ? 4 : 3, honey = dab('#c8803c', 0.6)
  return place(join([
    paint(ball(n, 1, [0, 0, 0], [0.03, 0.034, 0.011]), honey), paint(ball(n, 1, [0, 0.036, 0], [0.023, 0.024, 0.0105]), honey),
    paint(ball(2, 1, [0, 0.014, 0.008], [0.0095, 0.0095, 0.004]), '#2b1a14'),
    paint(tube([[0, 0.05, 0.005], [0, 0.1, 0.004], [0, 0.134, 0.002]], () => 0.0055, 2, 5), '#5a3a28'), paint(ball(2, 1, [0, 0.14, 0], [0.01, 0.013, 0.005]), '#3a261c'),
  ]), [0.012, 0.05, 0.062], [-0.12, 0, 1.12])
}

/** An old dog asleep by the fire, who opens up for a firework like everybody else. */
function addDog(rig: Rig, kit: Kit) {
  const { x, z } = DOG, yaw = 1.62, lamps: Lamp[] = [{ at: [0.4, 0.16, 0.06], power: 2.2, reach: 1.1 }]
  const root = rig.bone([x, snowAt(x, z) - 0.004, z]), head = rig.bone([0.052, 0.052, 0.062], root), tail = rig.bone([-0.05, 0.024, -0.088], root)
  root.rotation.y = yaw
  root.scale.setScalar(1.1)
  const tan = hex('#c98f56'), cream = hex('#f6e5c9'), dark = hex('#8f5c36')
  const body = melt(0.05, egg([0, 0.04, -0.03], [0.056, 0.045, 0.072]), egg([0.026, 0.044, 0.04], [0.045, 0.042, 0.05]), egg([-0.036, 0.026, -0.05], [0.04, 0.028, 0.045]))
  const fur = (c: THREE.Color, y: number, n: THREE.Vector3) => c.copy(tan).lerp(dark, 0.55 * clamp(n.y)).lerp(cream, smooth(0.03, 0.01, y)).multiplyScalar(mix(0.8, 1, clamp(n.y + 0.7)))
  rig.hang(warmed(join([
    paint(clay(kit.high ? 7 : 5, [0.005, 0.04, 0], body), (_x, y, _z, n, c) => { fur(c, y, n) }),
    paint(ball(2, 1, [0.028, 0.012, 0.105], [0.013, 0.011, 0.034]), cream), paint(ball(2, 1, [0.066, 0.012, 0.094], [0.013, 0.011, 0.034]), cream),
  ]), lamps), root)
  const skull = melt(0.03, egg([0, 0.012, 0.012], [0.037, 0.034, 0.038]), egg([0, 0.0, 0.052], [0.02, 0.017, 0.028]))
  rig.hang(warmed(join([
    paint(clay(kit.high ? 6 : 4, [0, 0.008, 0.022], skull), (x, y, pz, n, c) => { fur(c, y + 0.03, n).lerp(cream, Math.max(smooth(0.045, 0.06, pz), smooth(0.011, 0.004, Math.abs(x)) * smooth(0.02, 0.04, pz))) }),
    paint(ball(2, 1, [0, 0.008, 0.078], [0.0075, 0.006, 0.006]), '#1d120e'),
    ...[-1, 1].flatMap((s) => [paint(ball(1, 1, [s * 0.017, 0.02, 0.043], [0.0052, 0.0062, 0.004]), '#1d120e'), place(paint(ball(2, 1, [0, -0.02, 0], [0.009, 0.026, 0.018]), dark), [s * 0.034, 0.032, 0.006], [0, 0, s * 0.35])]),
  ]), lamps), head)
  rig.hang(warmed(paint(tube([[0, 0, 0], [-0.03, 0.006, -0.03], [-0.066, 0.004, -0.02], [-0.08, 0.002, 0.018]], (t) => mix(0.017, 0.009, t) + 0.006 * Math.sin(t * 3), 7, 6), (_x, y, pz, n, c) => { fur(c, y + 0.03, n).lerp(cream, smooth(-0.01, 0.012, pz)) }), lamps), tail)
  return (t: number, k: number) => {
    const b = Math.sin(t * 1.25)
    root.scale.set(1.1 + 0.012 * b, 1.1 + 0.028 * b, 1.1)
    head.position.y = mix(0.034, 0.082, k)
    head.rotation.set(mix(0.12, -0.55, k) + 0.02 * b, mix(0.35, 0.1 + 0.3 * Math.sin(t * 0.5), k), mix(0.16, 0, k))
    tail.rotation.y = 0.35 * k * Math.sin(t * 6) + 0.1 * Math.max(0, Math.sin(t * 0.7)) ** 6 * Math.sin(t * 7)
  }
}

// ---------------------------------------------------------------- fire

const NOISE = `float hash(vec2 p) { p = fract(p * vec2(127.34, 311.71)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`

/** Seven soft sheets, one behind another, that always face the viewer but stay upright. Each is one tongue with a life of its own. */
function flames(kit: Kit, y: number) {
  //                side  front  wide  tall  seed
  const tongues = [[0.0, -0.06, 0.25, 0.6, 0.3], [-0.07, -0.03, 0.17, 0.44, 1.7], [0.075, -0.02, 0.175, 0.48, 3.1], [-0.02, 0.0, 0.21, 0.54, 4.6], [0.05, 0.05, 0.16, 0.36, 6.2], [-0.06, 0.07, 0.15, 0.32, 7.9], [0.01, 0.1, 0.15, 0.26, 9.4]]
  const raw: number[] = [], idx: number[] = []
  tongues.forEach((q, i) => {
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) raw.push(X, y + 0.022, Z, u!, v!, ...q)
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const b = new THREE.InterleavedBuffer(Float32Array.from(raw), 10), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0))
  g.setAttribute('corner', new THREE.InterleavedBufferAttribute(b, 2, 3))
  g.setAttribute('shape', new THREE.InterleavedBufferAttribute(b, 4, 5))
  g.setAttribute('seed', new THREE.InterleavedBufferAttribute(b, 1, 9))
  g.setIndex(idx)
  const m = kit.mesh(g, kit.paints.get('town-flame', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: light,
    vertexShader: `attribute vec2 corner; attribute vec4 shape; attribute float seed; uniform float uTime; varying vec2 vC; varying float vS;
      void main() {
        vC = corner; vS = seed;
        vec3 side = normalize(vec3(viewMatrix[0].x, 0.0, viewMatrix[2].x)), front = vec3(-side.z, 0.0, side.x);
        float tall = 1.14 * shape.w * (1.0 + 0.1 * sin(uTime * 1.7 + seed) + 0.06 * sin(uTime * 2.9 + seed * 2.0));
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz + side * (shape.x + corner.x * shape.z * 1.12) + front * shape.y + vec3(0.0, corner.y * tall, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vC; varying float vS;
      ${NOISE}
      void main() {
        float y = vC.y, t = uTime * 0.95 + vS * 3.0;
        // It leans and curls more the higher it gets.
        float x = vC.x + (soft(vec2(vS, y * 1.7 - t)) - 0.5) * 1.25 * y + (soft(vec2(vS + 4.0, y * 4.2 - t * 1.9)) - 0.5) * 0.42 * y;
        float wide = 0.66 * pow(y + 0.015, 0.3) * pow(1.0 - y, 0.85);
        float lick = soft(vec2(x * 2.6 + vS, y * 2.4 - t * 1.7));
        float d = wide - abs(x) - lick * 0.34 * y;
        float body = smoothstep(0.0, 0.2, d) * smoothstep(0.0, 0.1, y) * smoothstep(1.0, 0.82, y);
        float heat = clamp(d * 2.3 + 0.3 * (1.0 - y) - 0.12, 0.0, 1.0);
        vec3 c = mix(vec3(0.93, 0.27, 0.07), vec3(1.0, 0.56, 0.13), smoothstep(0.0, 0.4, heat));
        c = mix(c, vec3(1.0, 0.83, 0.4), smoothstep(0.32, 0.72, heat));
        c = mix(c, vec3(1.0, 0.96, 0.8), smoothstep(0.68, 1.0, heat));
        gl_FragColor = vec4(c, body * mix(0.8, 1.0, smoothstep(0.0, 0.5, heat)));
      }`,
  })), { cast: false, receive: false })
  m.frustumCulled = false
  m.renderOrder = 6
}

/** Sparks that drift up from the fire and go out. They move on the graphics chip. */
function embers(kit: Kit, y: number) {
  const n = kit.high ? 34 : 20, raw: number[] = [], idx: number[] = [], rand = rng(77)
  for (let i = 0; i < n; i++) {
    const s = [rand(), rand(), rand(), rand()]
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) raw.push(X, y + 0.12, Z, u!, v!, ...s)
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const b = new THREE.InterleavedBuffer(Float32Array.from(raw), 9), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0))
  g.setAttribute('corner', new THREE.InterleavedBufferAttribute(b, 2, 3))
  g.setAttribute('own', new THREE.InterleavedBufferAttribute(b, 4, 5))
  g.setIndex(idx)
  const m = kit.mesh(g, kit.paints.get('town-ember', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: light,
    vertexShader: `attribute vec2 corner; attribute vec4 own; uniform float uTime; varying vec2 vC; varying float vLife;
      void main() {
        vC = corner;
        float life = fract(uTime * (0.13 + 0.12 * own.y) + own.x), a = own.z * 6.283 + life * 3.0 * (own.w - 0.3);
        vLife = life;
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        w += vec3(sin(a), 0.0, cos(a)) * (0.03 + 0.2 * life * (0.4 + own.w)) + vec3(0.16 * life * life + 0.02 * sin(uTime * 1.6 + own.x * 40.0), life * (0.55 + 0.75 * own.y), 0.0);
        vec4 p = viewMatrix * vec4(w, 1.0);
        p.xy += corner * mix(0.0135, 0.006, life) * (0.7 + 0.6 * own.w);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec2 vC; varying float vLife;
      void main() {
        float a = max(0.0, 1.0 - length(vC));
        gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.42), vec3(1.0, 0.36, 0.12), smoothstep(0.1, 0.8, vLife)), smoothstep(0.0, 0.45, a) * smoothstep(0.0, 0.06, vLife) * smoothstep(1.0, 0.6, vLife));
      }`,
  })), { cast: false, receive: false })
  m.frustumCulled = false
  m.renderOrder = 7
}
