import type * as THREE from 'three'
import { rng } from '../../../../scene/util'
import { ball, clamp, dist, type Geo, hex, type Kit, mix, noise, place, sheet, slab, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { blanket } from '../ground'
import { EXTRA, snowAt } from '../layout'
import { addPeg, FOLK, marvel } from './people'
import { type Alive, bulb, clayOf, dab, drifts, footing, garland, glows, type Halo, halos, heap, hoop, join, type Lamp, light, moods, patch, puffs, Rig, snowPaint, turned, warmed, wash, washes, wood } from './parts'

const { x: X, z: Z } = EXTRA
type Wares = 'hearts' | 'oranges' | 'drinks' | 'wreaths'
/** Four stalls round a small square that opens towards the viewer. */
const STALLS: readonly { x: number; z: number; yaw: number; stripe: string; sells: Wares }[] = [
  { x: X - 0.5, z: Z - 0.26, yaw: 0.74, stripe: '#c23f3a', sells: 'hearts' },
  { x: X + 0.07, z: Z - 0.5, yaw: 0.14, stripe: '#d98a2b', sells: 'oranges' },
  { x: X + 0.56, z: Z - 0.1, yaw: -0.62, stripe: '#2f7a62', sells: 'drinks' },
  { x: X - 0.55, z: Z + 0.33, yaw: 1.32, stripe: '#3f62a8', sells: 'wreaths' },
]
const COUNTER = 0.128

export function market(kit: Kit): Alive {
  const parts: Geo[] = [], snow: Geo[] = [], solid: Geo[] = [], shine: Halo[] = [], lamps: Lamp[] = [], light0: Lamp[] = [], ends: Vec[] = []
  for (const s of STALLS) {
    const y = snowAt(s.x, s.z), c = Math.cos(s.yaw), n = Math.sin(s.yaw), at: Vec = [s.x, y, s.z]
    const out = (p: Vec): Vec => [s.x + p[0] * c + p[2] * n, y + p[1], s.z - p[0] * n + p[2] * c]
    const lamp: Lamp = { at: [0, 0.33, 0.05], power: 2.7, reach: 0.48 }, own = stall(kit, s.stripe, s.sells)
    for (const g of own.parts) parts.push(place(warmed(g, [lamp], 0.35), at, [0, s.yaw, 0]))
    for (const g of own.frame) solid.push(place(g, at, [0, s.yaw, 0]))
    snow.push(place(own.snow, at, [0, s.yaw, 0]), ...([[-0.25, -0.02], [0.24, -0.08], [0, -0.16]] as const).map(([a, b], i) => { const p = out([a, 0, b]); return heap(p[0], p[2], 0.1 + 0.05 * (i === 2 ? 1 : 0), 0.05, s.x * 9 + i) }))
    shine.push({ at: out(lamp.at), r: 0.2, power: 0.5 })
    lamps.push({ ...lamp, at: out(lamp.at) })
    ends.push(out([s.sells === 'wreaths' ? -0.25 : 0.25, 0.404, 0.19]))
  }

  // A pole in the middle with a star on it, and strings of bulbs from there to everything round it.
  const px = X + 0.02, pz = Z + 0.12, py = snowAt(px, pz), top: Vec = [px, py + 0.74, pz], pole = wood('#5e4334', '#a57e5e')
  solid.push(paint(tube([[px, py - 0.02, pz], [px + 0.006, py + 0.4, pz], top], (t) => mix(0.018, 0.012, t), 5, 7, 0.05), pole))
  parts.push(solid.at(-1)!.clone())
  const star: [number, number][] = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.027 : 0.06, a = (i / 10) * Math.PI * 2; return [Math.sin(a) * r, 0.06 + Math.cos(a) * r] })
  parts.push(place(glows(paint(slab(star, 0.022, 0.12), '#ffd58c'), 1.35), [top[0], top[1] - 0.012, top[2]], [0, 0.32, 0]))
  shine.push({ at: [top[0], top[1] + 0.05, top[2]], r: 0.25, power: 0.7 })
  const posts = ([[0.6, 0.46], [-0.2, 0.76]] as const).map(([dx, dz]): Vec => {
    const x = X + dx, z = Z + dz, y = snowAt(x, z)
    solid.push(paint(tube([[x, y - 0.02, z], [x - 0.004, y + 0.2, z], [x + 0.008, y + 0.41, z]], () => 0.0125, 4, 6, 0.05), pole))
    parts.push(solid.at(-1)!.clone(), paint(ball(2, 1, [x + 0.008, y + 0.415, z], [0.02, 0.013, 0.02]), snowPaint))
    snow.push(heap(x, z, 0.08, 0.04, dx * 9))
    return [x + 0.008, y + 0.4, z]
  })
  for (const [i, to] of [...ends, ...posts].entries()) {
    const list = garland(kit, parts, top, to, 0.075, kit.high ? 6 : 5, 0.0155)
    list.forEach((at, k) => { shine.push({ at, r: 0.09, power: 0.42 }); if (k % 2 === i % 2) light0.push({ at, power: 0.5, reach: 0.35 }) })
  }
  snow.push(heap(px, pz, 0.11, 0.045, 2))
  // A barrel by the drinks, crates behind the oranges.
  const bx = X + 0.36, bz = Z - 0.42, by = snowAt(bx, bz)
  parts.push(place(warmed(paint(turned(kit.high ? 12 : 8, [[0.05, 0], [0.061, 0.045], [0.061, 0.075], [0.05, 0.12], [0.045, 0.12], [0, 0.114]]), (x, y, z, n, c) => {
    c.set('#8a5f41').multiplyScalar(0.8 + 0.25 * Math.sin(Math.atan2(x, z) * 9) * 0.5 + 0.2 * n.y)
    if (Math.abs(y - 0.03) < 0.012 || Math.abs(y - 0.092) < 0.012) c.set('#4b4d60')
  }), [{ at: [0.2, 0.3, 0.2], power: 1, reach: 0.6 }]), [bx, by, bz]))
  snow.push(place(paint(trim(ball(3, 1), (_x, y) => y > -0.2), snowPaint), [bx, by + 0.116, bz], [0, 0.4, 0], [0.052, 0.026, 0.05]), heap(bx, bz, 0.1, 0.035, 4))

  drifts(kit, snow, lamps.map((l) => ({ ...l, power: 0.7 })))
  kit.mesh(join(parts.map((g) => warmed(g, light0, 0.3))), clayOf(kit), { coarse: join(solid) })
  halos(kit, shine)
  // Light spills over each counter onto the trodden square.
  const glow = (x: number, z: number) => {
    let k = 0.3 * smooth(1.08, 0.5, dist(x - X, z - Z))
    for (const s of STALLS) k += 0.62 * smooth(0.42, 0.04, dist(x - s.x - Math.sin(s.yaw) * 0.24, z - s.z - Math.cos(s.yaw) * 0.24))
    return Math.min(0.82, k)
  }
  washes(kit, [
    // Not over the awnings' snow, only over what lies on the ground.
    wash(patch(X, Z, 1.08, kit.high ? 48 : 30, kit.high ? 12 : 8), '#ffb469', glow), ...snow.filter((g) => (g.computeBoundingBox(), g.boundingBox!.max.y < 0.4)).map((g) => wash(g, '#ffb469', glow)),
    ...STALLS.map((s) => footing(s.x, s.z, 0.3, 0.19, s.yaw, '#6d4a58')), footing(px, pz, 0.05), footing(bx, bz, 0.085),
    ...CROWD.map((p) => footing(p.x, p.z, 0.07, 0.06)),
  ])
  for (const s of STALLS) {
    const y = snowAt(s.x, s.z), box = slab([[-0.25, 0], [0.25, 0], [0.25, 0.5], [-0.25, 0.5]], 0.32, 0.01)
    kit.ghost(place(box, [s.x, y, s.z], [0, s.yaw, 0]), kit.blockers)
  }

  // ---- people
  const rig = new Rig(kit)
  const crowd = CROWD.map(({ who, x, z, yaw, lift }) => {
    const near = lamps.map((l): Lamp => {
      const dx = l.at[0] - x, dz = l.at[2] - z, c = Math.cos(yaw), s = Math.sin(yaw)
      return { at: [dx * c - dz * s, l.at[1] - snowAt(x, z) - lift, dx * s + dz * c], power: 1.7, reach: 0.62 }
    })
    const peg = addPeg(rig, kit, FOLK[who]!, { lamps: near })
    peg.root.position.set(x, snowAt(x, z) + lift, z)
    return peg
  })
  rig.build(clayOf(kit, true), true)
  const steam = puffs(kit, 5, '#a88f95', '#f3e3d4'), hot = STALLS[2]!, hx = hot.x + Math.cos(hot.yaw) * -0.12 + Math.sin(hot.yaw) * 0.045, hz = hot.z + Math.sin(hot.yaw) * 0.12 + Math.cos(hot.yaw) * 0.045, hy = snowAt(hot.x, hot.z) + COUNTER + 0.1

  const mood = moods()
  return {
    setMood: mood.set,
    tick(t) {
      mood.step(t)
      light.uTime.value = t
      light.uGlow.value = 1 + 0.03 * Math.sin(t * 0.9)
      light.uCast.value = 1 + 0.03 * Math.sin(t * 0.7 + 1)
      crowd.forEach((p, i) => {
        const { yaw, does } = CROWD[i]!, b = Math.sin(t * 1.2 + i * 1.7), look = Math.sin(t * 0.37 + i * 2.3)
        p.root.rotation.y = yaw
        p.body.rotation.set(0.03 + 0.02 * b, 0.12 * look, 0.035 * Math.sin(t * 0.6 + i))
        p.head.rotation.set(0.02 + 0.04 * b, 0.45 * smooth(0.1, 0.8, look) - 0.45 * smooth(-0.1, -0.8, look), 0.05 * b)
        p.left.rotation.set(-0.12, 0, -0.16)
        p.right.rotation.set(-0.12, 0, 0.16)
        p.scarf.rotation.set(0.1 + 0.05 * b, 0, 0)
        p.tip.rotation.set(0.06, 0, 0.05 * b)
        if (does === 'sell') {
          p.right.rotation.set(-1.15 + 0.22 * Math.sin(t * 0.8), 0, 0.12)
          p.left.rotation.set(-0.95 - 0.15 * Math.sin(t * 0.8 + 1), 0, -0.12)
        } else if (does === 'wish') {
          // On tiptoe now and then, for the hearts hanging just out of reach.
          const up = smooth(0.35, 0.9, Math.sin(t * 0.7))
          p.root.position.y = snowAt(CROWD[i]!.x, CROWD[i]!.z) + 0.014 * up * (1 - mood.k)
          p.head.rotation.x = -0.32
          p.right.rotation.set(-1.7 - 0.75 * up, 0, 0.1)
        } else if (does === 'buy') p.right.rotation.set(-1.25 + 0.1 * b, 0, 0)
        else p.left.rotation.set(-1.05, 0, 0.5)
        marvel(p, t, mood.k, i + 1)
      })
      for (let i = 0; i < 5; i++) {
        const life = ((t * 0.22 + i / 5) % 1 + 1) % 1
        steam(i, hx + 0.02 * Math.sin(t * 0.9 + i * 2) * life, hy + life * 0.36, hz + 0.02 * Math.cos(t * 0.8 + i) * life, 0.016 + 0.045 * life, 0.42 * smooth(0, 0.15, life) * smooth(1, 0.4, life))
      }
    },
  }
}

const by = (i: number, side: number, front: number) => {
  const s = STALLS[i]!
  return { x: s.x + Math.cos(s.yaw) * side + Math.sin(s.yaw) * front, z: s.z - Math.sin(s.yaw) * side + Math.cos(s.yaw) * front }
}
const CROWD: readonly { who: number; x: number; z: number; yaw: number; lift: number; does: 'sell' | 'wish' | 'buy' | 'stroll' }[] = [
  { who: 4, ...by(2, 0.06, -0.035), yaw: -0.62, lift: 0.045, does: 'sell' }, { who: 2, ...by(0, 0.05, 0.27), yaw: 0.74 + Math.PI - 0.3, lift: 0, does: 'wish' },
  { who: 1, ...by(2, -0.02, 0.27), yaw: -0.62 + Math.PI + 0.35, lift: 0, does: 'buy' }, { who: 0, x: X + 0.03, z: Z + 0.42, yaw: 0.75, lift: 0, does: 'stroll' },
]

// ---------------------------------------------------------------- one stall

/** Facing +z, with its middle on the ground at the origin. `frame` is a lighter twin for the shadow. */
function stall(kit: Kit, tone: string, sells: Wares) {
  const parts: Geo[] = [], board = wood('#7b5439', '#c4946a'), pale = wood('#a97b55', '#e2b98c'), cream = '#f5ead2', hi = kit.high
  for (const x of [-0.212, 0.212]) for (const [z, h] of [[0.1, 0.388], [-0.1, 0.46]] as const) parts.push(paint(tube([[x, -0.02, z], [x * 1.004, h / 2, z], [x, h, z]], () => 0.0115, 2, hi ? 6 : 5, 0.05), board))
  // Counter: boards in front, a thick top.
  for (let i = 0; i < 3; i++) parts.push(place(paint(slab([[-0.214, 0], [0.214, 0], [0.214, 0.037], [-0.214, 0.037]], 0.014, 0.02), board), [0, 0.004 + i * 0.04, 0.1], [0, 0, (i - 1) * 0.008]))
  for (const k of [-1, 1]) parts.push(place(paint(slab([[-0.095, 0], [0.095, 0], [0.095, 0.115], [-0.095, 0.115]], 0.014, 0.02), board), [k * 0.212, 0.004, 0], [0, Math.PI / 2, 0]))
  parts.push(place(paint(slab([[-0.232, 0], [0.232, 0], [0.232, 0.014], [-0.232, 0.014]], 0.14, 0.016), pale), [0, COUNTER - 0.014, 0.055]))
  // The back wall, plank by plank.
  for (let i = 0; i < 6; i++) parts.push(place(paint(slab([[-0.034, 0], [0.034, 0], [0.034, 0.43], [-0.034, 0.43]], 0.012, 0.03), i % 2 ? board : wood('#8a6043', '#cf9f74')), [-0.178 + i * 0.0712, 0, -0.104]))
  // The awning: each stripe its own strip of cloth, sagging a little, with a tongue hanging over the front.
  const n = 9, half = 0.262, on = (s: number, v: number): Vec => [s * half, mix(0.505, 0.392, v) - 0.016 * Math.sin(v * Math.PI) + 0.008 * Math.cos(s * 3), mix(-0.145, 0.205, v)]
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 - 1, b = ((i + 1) / n) * 2 - 1, cloth = dab(i % 2 ? cream : tone, 0.8)
    parts.push(paint(sheet(2, 4, (u, v) => { const p = on(mix(a, b, u), 1 - v); return [p[0], p[1] + (u === 0.5 ? 0.004 : 0), p[2]] }), cloth))
    const tongue = (back: boolean) => sheet(hi ? 6 : 4, 1, (u, v) => { const q = back ? 1 - u : u, p = on(mix(a, b, q), 1); return [p[0], p[1] - (1 - v) * (0.02 + 0.03 * Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), p[2] + 0.004 * (1 - v) - (back ? 0.001 : 0)] })
    parts.push(paint(tongue(false), cloth), paint(tongue(true), cloth))
  }
  for (const k of [-1, 1]) parts.push(paint(tube([on(k, 0), on(k, 0.5), on(k, 1)], () => 0.0065, 3, 5), dab(tone, 0.6)))
  const frame = [paint(sheet(2, 2, (u, v) => { const p = on(u * 2 - 1, 1 - v); return [p[0], p[1], p[2]] }), cream), paint(slab([[-0.22, 0], [0.22, 0], [0.22, 0.13], [-0.22, 0.13]], 0.22, 0.02), cream)]
  // Snow on the upper half, sliding towards the edge.
  const snow = blanket(hi ? 14 : 9, hi ? 9 : 7, (s, t) => on(s * 0.985, mix(-0.02, 0.6 + 0.13 * Math.sin(s * 5 + tone.charCodeAt(3)) + 0.08 * Math.sin(s * 11), (t + 1) / 2)), (s, t) => 0.012 + 0.03 * (1 - s ** 6) * (1 - t ** 6) * (0.7 + 0.6 * noise(s * 3 + tone.charCodeAt(2), t * 2)))
  parts.push(bulb(kit, [0, 0.33, 0.05], 0.019, 1), paint(turned(8, [[0.03, 0.344], [0.02, 0.358], [0.006, 0.364], [0, 0.365]]), '#3b3f58'))
  parts.push(...wares[sells](kit).map((g) => place(g, [0, COUNTER, 0.05])))
  return { parts, frame, snow }
}

/** What is for sale, laid out on the counter top with its middle at the origin. */
const wares: Record<Wares, (kit: Kit) => Geo[]> = {
  oranges(kit) {
    const out: Geo[] = [], rand = rng(21), f = kit.high ? 2 : 1
    for (const [cx, tone, stalk] of [[-0.125, '#f08a28', '#5f8a3f'], [0.02, '#c93a31', '#4a3626'], [0.15, '#f3b234', '#5f8a3f']] as const) {
      const w = cx === 0.02 ? 0.056 : 0.062
      for (const [x, z, a, b] of [[0, 0.044, w, 0.006], [0, -0.044, w, 0.006], [-w, 0, 0.006, 0.047], [w, 0, 0.006, 0.047]] as const) out.push(place(paint(slab([[-a, 0], [a, 0], [a, 0.028], [-a, 0.028]], b * 2, 0.01), wood('#a97b55', '#e2b98c')), [cx + x, 0, z]))
      const r = 0.0185, put = (x: number, y: number, z: number) => out.push(paint(ball(f, r * (0.93 + rand() * 0.14), [cx + x, y, z], [1, 0.94, 1]), (_x, py, _z, n, c) => { c.set(tone).multiplyScalar(mix(0.7, 1.05, clamp(0.55 + n.y * 0.5))); if (py > y + r * 0.86) c.set(stalk) }))
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) put((i - 1) * 0.036, 0.024, (j - 0.5) * 0.038)
      put(-0.018, 0.05, 0.002)
      put(0.019, 0.051, -0.002)
    }
    return out
  },
  hearts(kit) {
    const out: Geo[] = [], n = kit.high ? 14 : 10
    const line: [number, number][] = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [-0.0019 * 16 * Math.sin(a) ** 3, 0.034 + 0.0019 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))] })
    const heart = (at: Vec, s: number, tilt: number, lean = 0) => {
      const own = [paint(slab([...line].reverse(), 0.012, 0.05), dab('#a8602c', 0.7)), paint(tube([...line, line[0]!].map(([x, y]): Vec => [x * 0.78, 0.034 + (y - 0.034) * 0.78, 0.0065]), () => 0.0021, n + 4, 3), '#fff6e6'), paint(ball(1, 0.004, [0, 0.032, 0.0065]), '#d8433f')]
      for (const g of own) out.push(place(g, at, [lean, 0, tilt], s))
    }
    // Hung from the front of the awning on ribbons, and a few on the counter.
    for (let i = 0; i < 5; i++) {
      const x = -0.168 + i * 0.084, low = 0.112 + 0.012 * Math.sin(i * 2.2)
      heart([x, low, 0.118], 0.95, 0.12 * Math.sin(i * 1.9))
      out.push(paint(tube([[x, low + 0.05, 0.118], [x, low + 0.09, 0.118], [x, 0.255, 0.118]], () => 0.0022, 1, 3), '#d8433f'))
    }
    for (const [x, t] of [[-0.16, 0.1], [-0.105, -0.06], [0.16, -0.1]] as const) heart([x, 0, 0.018], 0.82, t, -0.3)
    out.push(place(paint(turned(kit.high ? 14 : 9, [[0.02, 0], [0.056, 0.006], [0.06, 0.012], [0.05, 0.011], [0, 0.009]]), '#dfe6f2'), [0.03, 0, 0.005]))
    for (let i = 0; i < 6; i++) out.push(paint(ball(2, 1, [0.03 + (i < 5 ? 0.03 * Math.sin(i * 1.257) : 0), i < 5 ? 0.02 : 0.037, 0.005 + (i < 5 ? 0.03 * Math.cos(i * 1.257) : 0)], [0.0175, 0.0125, 0.0175]), (_x, y, _z, _n, c) => { c.set('#c9853f').lerp(hex('#fff3dd'), smooth(0.024, 0.03, y - (i < 5 ? 0 : 0.017))) }))
    return out
  },
  drinks(kit) {
    const out: Geo[] = [], s = kit.high ? 14 : 9
    // A copper pot over a small flame, and mugs waiting.
    out.push(place(paint(turned(s, [[0.03, 0], [0.05, 0.012], [0.055, 0.04], [0.05, 0.066], [0.056, 0.072], [0.05, 0.074], [0.044, 0.062], [0, 0.06]]), (x, y, z, n, c) => { c.set('#c8733f').multiplyScalar(mix(0.6, 1.15, clamp(0.5 + 0.4 * n.y + 0.25 * Math.sin(Math.atan2(x, z) * 5)))); if (y < 0.063 && dist(x, z) < 0.045) c.set('#7a2030') }), [-0.12, 0.004, -0.005]))
    out.push(paint(tube([[-0.11, 0.05, 0], [-0.095, 0.1, 0.008], [-0.085, 0.13, 0.012]], () => 0.0042, 2, 5), '#5a3a28'))
    const mug = (x: number, z: number, tone: string, turn: number, h = 0) => {
      const own = [paint(turned(kit.high ? 10 : 7, [[0.012, 0], [0.0165, 0.002], [0.0175, 0.032], [0.015, 0.033], [0.0145, 0.026], [0, 0.0255]]), (px, y, pz, _n, c) => { c.set(tone); if (Math.abs(y - 0.017) < 0.008) c.set('#fbf3e2'); if (y < 0.0275 && y > 0.02 && dist(px, pz) < 0.0148) c.set('#6b2230') }), paint(tube([[0.016, 0.026, 0], [0.029, 0.024, 0], [0.028, 0.01, 0], [0.0155, 0.007, 0]], () => 0.003, 5, 4), tone)]
      for (const g of own) out.push(place(g, [x, h, z], [0, turn, 0], 1.12))
    }
    mug(-0.028, 0.03, '#c23f3a', 0.4); mug(0.022, 0.036, '#2f7a62', 2.1); mug(0.074, 0.028, '#c23f3a', 1.2); mug(0.125, 0.034, '#e0a23a', 0.1); mug(0.176, 0.024, '#2f7a62', 2.8)
    mug(0.152, -0.02, '#c23f3a', 1.7); mug(0.102, -0.022, '#3f62a8', 0.8)
    // Spare ones hang on the wall.
    if (kit.high) for (let i = 0; i < 4; i++) mug(-0.13 + i * 0.086, -0.136, ['#c23f3a', '#e0a23a', '#3f62a8', '#2f7a62'][i]!, 0.3, 0.14)
    out.push(place(paint(slab([[-0.19, 0], [0.19, 0], [0.19, 0.01], [-0.19, 0.01]], 0.05, 0.02), wood('#a97b55', '#e2b98c')), [0, 0.128, -0.134]))
    return out
  },
  wreaths(kit) {
    const out: Geo[] = [], fir = hex('#2f6046'), tip = hex('#6f9f6a'), rand = rng(5)
    const green = (_x: number, y: number, _z: number, n: THREE.Vector3, c: THREE.Color) => { c.copy(fir).lerp(tip, clamp(0.35 + n.y * 0.4 + 0.5 * (noise(_x * 90, y * 90 + _z * 60) - 0.4))) }
    const wreath = (at: Vec, r: number, turn = 0) => {
      const own = [place(paint(hoop(r, r * 0.34, [0, 0, 0], kit.high ? 18 : 12, kit.high ? 6 : 4, (a) => 1 + 0.16 * Math.sin(a * 11) + 0.1 * Math.sin(a * 7 + 1)), green), [0, 0, 0], [Math.PI / 2, 0, 0])]
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; own.push(paint(ball(1, r * 0.13, [Math.sin(a) * r, Math.cos(a) * r, r * 0.3]), i % 2 ? '#e0b04a' : '#cf3d38')) }
      for (const k of [-1, 1]) own.push(place(paint(ball(2, 1), dab('#cf3d38')), [k * r * 0.26, -r * 0.98, r * 0.38], [0, 0, k * 0.5], [r * 0.28, r * 0.17, r * 0.12]))
      for (const g of own) out.push(place(g, at, [0, turn, 0]))
    }
    wreath([-0.13, 0.15, -0.134], 0.042)
    wreath([0, 0.165, -0.134], 0.05)
    wreath([0.13, 0.15, -0.134], 0.042)
    if (kit.high) wreath([-0.212, 0.13, 0.068], 0.036)
    wreath([0.212, 0.13, 0.068], 0.036)
    // Little firs in pots, and candles.
    for (const [x, z, s] of [[-0.16, 0.012, 1], [-0.085, 0.0, 0.8], [0.165, 0.01, 1.1]] as const) {
      const own = [paint(turned(8, [[0.013, 0], [0.018, 0.02], [0.0195, 0.024], [0, 0.024]]), dab('#b9603f')), paint(turned(kit.high ? 9 : 7, [[0.018, 0.026], [0.032, 0.03], [0.019, 0.054], [0.026, 0.056], [0.013, 0.077], [0.018, 0.079], [0.006, 0.1], [0, 0.108]], (a) => 1 + 0.1 * Math.sin(a * 5 + rand())), green), glows(paint(ball(1, 0.0052, [0, 0.111, 0]), '#ffd58c'), 1.4)]
      for (const g of own) out.push(place(g, [x, 0, z], [0, x * 20, 0], s))
    }
    for (const [x, h] of [[-0.03, 0.036], [0.008, 0.052], [0.045, 0.03]] as const) out.push(paint(tube([[x, 0, 0.022], [x, h / 2, 0.022], [x, h, 0.022]], () => 0.0085, 1, 7), '#fbf0da'), glows(paint(ball(2, 1, [x, h + 0.0115, 0.022], [0.0045, 0.0105, 0.0045]), '#ffc468'), 1.6))
    return out
  },
}
