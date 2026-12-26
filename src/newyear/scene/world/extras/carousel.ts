import type * as THREE from 'three'
import { ball, clamp, clay, dist, egg, type Geo, hex, type Kit, melt, mix, noise, place, sheet, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { EXTRA, snowAt } from '../layout'
import { addPeg, FOLK, marvel, type Peg } from './people'
import { type Alive, bulb, clayOf, dab, drifts, footing, glows, type Halo, halos, hoop, join, type Lamp, light, moods, patch, Rig, seamless, snowPaint, turned, warmed, wash, washes } from './parts'

const { x: X, z: Z } = EXTRA, TURN = Math.PI * 2
/** Heights above the snow: the floor that turns, the eaves, the foot and the tip of the canopy. */
const FLOOR = 0.082, EAVES = 0.585, CROWN = 0.65, TIP = 0.875
const WIDE = 0.66, RIDE = 0.435, GORES = 16
const RED = '#b93a3d', CREAM = '#f7ecd4', GOLD = '#e8b04b', TEAL = '#2f7471'
const HORSES = [
  { coat: '#f6eee0', mane: '#d9a95a', cloth: '#b93a3d' }, { coat: '#8d5b3f', mane: '#33221c', cloth: '#e3a63c' }, { coat: '#cfd6e4', mane: '#f7f3ea', cloth: '#2f7471' },
  { coat: '#f6eee0', mane: '#a9583b', cloth: '#3f62a8' }, { coat: '#4c3a3c', mane: '#1f191d', cloth: '#b93a3d' }, { coat: '#d9b27c', mane: '#f7ecd4', cloth: '#6d4f8f' },
] as const

/** Height of the canopy at `q`, 0 in the middle and 1 at the eaves: a tent, drawn up to its tip. */
const tent = (q: number) => CROWN + (TIP - CROWN) * (1 - q) ** 1.35

export function carousel(kit: Kit): Alive {
  const y0 = snowAt(X, Z), hi = kit.high, base: Geo[] = [], snow: Geo[] = []
  // The step it stands on stays still, and so does the snow against it.
  base.push(place(paint(turned(hi ? 48 : 28, [[0.735, -0.05], [0.735, 0.026], [0.722, 0.036], [0.6, 0.036]]), (x, y, z, n, c) => {
    c.set('#6f4d3c').lerp(hex('#b0835e'), clamp(n.y)).multiplyScalar(0.92 + 0.12 * noise(x * 30, z * 30 + y * 20))
  }), [X, y0, Z]))
  // Swept up against it all round, but for where people step on.
  const segs = hi ? 56 : 32, rows = 5
  snow.push(paint(seamless(sheet(segs, rows, (u, v) => {
    const a = u * TURN, t = 1 - v, x = X + Math.sin(a) * (0.68 + t * 0.21), z = Z + Math.cos(a) * (0.68 + t * 0.21), way = smooth(0.16, 0.42, Math.abs(Math.atan2(Math.sin(a - 0.86), Math.cos(a - 0.86))))
    const high = way * (0.02 + 0.075 * noise(Math.sin(a) * 2.6 + 5, Math.cos(a) * 2.6 + 9)) * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) * (0.9 + 0.3 * noise(x * 14, z * 14))
    return [x, mix(y0 + 0.03 + 0.012 * way, snowAt(x, z) - 0.01, smooth(0.25, 0.9, t)) + high, z]
  }), segs, rows), snowPaint))
  drifts(kit, snow, [{ at: [X, y0 + 0.75, Z], power: 0.9, reach: 1.4 }])
  kit.mesh(join(base.map((g) => warmed(g, [{ at: [X, y0 + 0.62, Z], power: 2.2, reach: 1.3 }], 0.6))), clayOf(kit))
  const glow = (x: number, z: number) => 0.62 * smooth(1.25, 0.72, dist(x - X, z - Z))
  washes(kit, [
    wash(patch(X, Z, 1.25, segs, hi ? 9 : 7), '#ffb469', glow),
    ...snow.map((g) => wash(g, '#ffb469', glow)),
    footing(GUEST.x, GUEST.z, 0.07, 0.06),
  ])

  const rig = new Rig(kit), table = rig.bone([X, y0, Z]), shine: Halo[] = [], top: Geo[] = []
  const inside: Lamp[] = Array.from({ length: 6 }, (_, i) => ({ at: [Math.sin(i * 1.047 + 0.5) * 0.3, 0.5, Math.cos(i * 1.047 + 0.5) * 0.3], power: 1.25, reach: 0.62 }))
  floor(kit, top)
  column(kit, top)
  canopy(kit, top, shine)
  for (let i = 0; i < 6; i++) {
    // Brass poles with a slow twist in them.
    const a = i * 1.047, x = Math.sin(a) * RIDE, z = Math.cos(a) * RIDE
    top.push(paint(tube([[x, FLOOR - 0.01, z], [x, 0.3, z], [x, EAVES + 0.03, z]], () => 0.0085, hi ? 16 : 8, 6, 0.0), (px, y, pz, n, c) => {
      c.set(GOLD).multiplyScalar(0.72 + 0.3 * Math.sin(Math.atan2(px - x, pz - z) + y * 70) + 0.15 * n.z)
    }))
  }
  rig.hang(join(top.map((g) => warmed(g, inside, 0.35))), table)
  halos(kit, shine, table)

  const horses = HORSES.map((look, i) => {
    const a = i * 1.047, bone = rig.bone([Math.sin(a) * RIDE, 0.2, Math.cos(a) * RIDE], table)
    bone.rotation.y = a + Math.PI / 2
    // In a horse's own space the middle of the carousel lies to its left, where the light comes from.
    const lamps: Lamp[] = [{ at: [0.22, 0.26, 0], power: 2.4, reach: 0.62 }, { at: [-0.24, 0.36, 0], power: 1.9, reach: 0.66 }]
    rig.hang(warmed(horse(kit, look), lamps, 0.4), bone)
    return bone
  })
  const near: Lamp[] = [{ at: [0.2, 0.24, 0], power: 2.2, reach: 0.62 }, { at: [-0.2, 0.3, 0.1], power: 1.8, reach: 0.64 }]
  const riders = ([[0, 2], [2, 5], [3, 3]] as const).map(([h, who], i): Peg => {
    const p = addPeg(rig, kit, { ...FOLK[who]!, size: Math.min(0.8, FOLK[who]!.size ?? 1) }, { seated: 'saddle', lamps: near }, horses[h])
    p.root.position.set(0, 0.031, -0.012)
    p.root.userData.seed = i
    return p
  })
  // Somebody waits for the next round.
  const guest = addPeg(rig, kit, FOLK[1]!, { lamps: [{ at: [0, 0.45, 0.35], power: 2, reach: 0.8 }] })
  guest.root.position.set(GUEST.x, snowAt(GUEST.x, GUEST.z), GUEST.z)
  guest.root.rotation.y = Math.atan2(X - GUEST.x, Z - GUEST.z) + 0.35
  // Round as it is, its shadow is the same wherever it stands.
  rig.build(clayOf(kit, true), true)
  for (const [r, y, h] of [[0.7, 0.3, 0.6], [0.66, 0.72, 0.24]] as const) kit.ghost(place(turned(14, [[r, -h / 2], [h < 0.3 ? 0.1 : r, h / 2], [0, h / 2]]), [X, y0 + y, Z]), kit.blockers)

  const mood = moods()
  return {
    setMood: mood.set,
    tick(t) {
      mood.step(t)
      light.uTime.value = t
      light.uGlow.value = 1 + 0.025 * Math.sin(t * 0.8)
      light.uCast.value = 1 + 0.025 * Math.sin(t * 0.8 + 0.5)
      // It never stops for a firework, it only takes its time.
      const go = mood.going + (t - mood.going) * 0.5, k = mood.k
      table.rotation.y = go * 0.27
      horses.forEach((h, i) => {
        const q = go * 1.35 + i * 2.094
        h.position.y = FLOOR + 0.137 + 0.03 * Math.sin(q)
        h.rotation.x = -0.07 * Math.cos(q)
      })
      for (const p of riders) {
        const s = p.root.userData.seed as number, b = Math.sin(go * 1.35 + s * 2)
        p.body.rotation.set(0.05 - 0.05 * b, 0, 0.03 * b)
        p.head.rotation.set(-0.02 + 0.05 * b, -0.3 * smooth(-0.4, 0.7, Math.sin(t * 0.5 + s * 2)), 0)
        p.right.rotation.set(-1.15, 0, -0.12)
        p.left.rotation.set(-1.15, 0, 0.12)
        p.scarf.rotation.set(0.75 + 0.1 * Math.sin(t * 2.4 + s), 0.1 * Math.sin(t * 1.7 + s), 0)
        p.tip.rotation.set(0.2 * Math.sin(t * 2.4 + s - 1), 0, 0)
        marvel(p, t, k, s + 1)
      }
      const b = Math.sin(t * 1.1), wave = smooth(0.2, 0.7, Math.sin(t * 0.55))
      guest.body.rotation.set(0.02, 0.08 * Math.sin(t * 0.4), 0.03 * b)
      guest.head.rotation.set(-0.12, 0.25 * Math.sin(t * 0.45), 0.04 * b)
      guest.right.rotation.set(-0.3 * wave, 0, mix(0.2, 2.5 + 0.22 * Math.sin(t * 4.2), wave))
      guest.left.rotation.set(0, 0, -0.18)
      guest.scarf.rotation.set(0.12, 0, 0.04 * b)
      marvel(guest, t, k, 0)
    },
  }
}
const GUEST = { x: X + 0.62, z: Z + 0.52 }

// ---------------------------------------------------------------- the parts that turn, round their own middle

function floor(kit: Kit, out: Geo[]) {
  const segs = kit.high ? 64 : 36, n = 32
  // Boards like slices of a cake, a painted skirt below, a gold edge.
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TURN, a1 = ((i + 1) / n) * TURN, on = (u: number, r: number, y: number): Vec => [Math.sin(mix(a0, a1, u)) * r, y, Math.cos(mix(a0, a1, u)) * r], board = hex(i % 2 ? '#c99a6c' : '#b98a60').multiplyScalar(0.92 + 0.16 * noise(i * 3.1, 2))
    out.push(paint(sheet(2, 3, (u, v) => on(u, mix(0.614, 0.1, v), FLOOR)), board), paint(sheet(2, 1, (u, v) => on(u, 0.62, mix(0.028, FLOOR - 0.008, v))), i % 2 ? CREAM : RED))
  }
  out.push(paint(hoop(0.617, 0.0095, [0, FLOOR - 0.004, 0], segs, 5), dab(GOLD, 0.65)))
}

function column(kit: Kit, out: Geo[]) {
  const n = 8, h = kit.high
  for (let i = 0; i < n; i++) {
    // Tall mirrors that hold the light, between painted panels.
    const a0 = (i / n) * TURN, a1 = ((i + 1) / n) * TURN, r = 0.125, mirror = i % 2 === 0
    const g = sheet(2, 6, (u, v) => { const a = mix(a0, a1, u); return [Math.sin(a) * r * (1 - 0.05 * (u === 0.5 ? 1 : 0)), mix(FLOOR, EAVES + 0.03, v), Math.cos(a) * r * (1 - 0.05 * (u === 0.5 ? 1 : 0))] })
    out.push(mirror
      ? glows(paint(g, (_x, y, _z, _n, c) => { c.set('#ffcf8a').lerp(hex('#ff9d45'), 0.6 * Math.abs((y - 0.34) / 0.26)) }), (_x, y) => 0.95 - 0.5 * Math.abs((y - 0.34) / 0.26))
      : paint(g, (_x, y, _z, _n, c) => { c.set(Math.abs(y - 0.33) < 0.14 ? CREAM : TEAL) }))
    out.push(paint(tube([[Math.sin(a0) * r, FLOOR, Math.cos(a0) * r], [Math.sin(a0) * r, 0.3, Math.cos(a0) * r], [Math.sin(a0) * r, EAVES + 0.02, Math.cos(a0) * r]], () => 0.0065, 2, 5), dab(GOLD, 0.65)))
  }
  for (const [r, y, t] of [[0.13, FLOOR + 0.012, 0.014], [0.13, 0.19, 0.007], [0.13, 0.47, 0.007], [0.14, EAVES - 0.005, 0.016]] as const) out.push(paint(hoop(r, t, [0, y, 0], h ? 24 : 14, 5), dab(GOLD, 0.62)))
}

function canopy(kit: Kit, out: Geo[], shine: Halo[]) {
  const hi = kit.high, nu = hi ? 4 : 2, nv = hi ? 6 : 4
  const at = (a: number, r: number, y: number): Vec => [Math.sin(a) * r, y, Math.cos(a) * r]
  for (let i = 0; i < GORES; i++) {
    const a0 = (i / GORES) * TURN, a1 = ((i + 1) / GORES) * TURN, cloth = dab(i % 2 ? CREAM : RED, 0.72), other = dab(i % 2 ? RED : CREAM, 0.72)
    // Cloth hangs a little between its ribs, and the light underneath comes through.
    out.push(glows(paint(sheet(nu, nv, (u, v) => { const q = mix(1, 0.03, v), sag = 0.02 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) ** 0.8; return at(mix(a0, a1, u), q * WIDE * 1.02, tent(q) - sag) }), cloth), (x, _y, z) => 0.2 * smooth(0.1, 0.7, dist(x, z))))
    // The board round the eaves, and a scallop of cloth under it.
    out.push(paint(sheet(nu, 1, (u, v) => at(mix(a0, a1, u), WIDE, mix(EAVES, CROWN, v))), i % 2 ? dab(TEAL, 0.72) : dab(CREAM, 0.85)))
    const fringe = (back: boolean) => sheet(hi ? 8 : 5, 1, (u, v) => { const q = back ? 1 - u : u; return at(mix(a0, a1, q), WIDE - 0.004 - (back ? 0.002 : 0), EAVES - (1 - v) * (0.012 + 0.05 * Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2)))) })
    out.push(glows(paint(fringe(false), other), 0.28), paint(fringe(true), other))
    // A small gold boss in the middle of every board.
    out.push(place(paint(ball(hi ? 2 : 1, 1), dab(i % 2 ? GOLD : RED, 0.7)), at((a0 + a1) / 2, WIDE + 0.001, (EAVES + CROWN) / 2), [0, (a0 + a1) / 2, 0], [0.017, 0.017, 0.007]))
    const p = at(a0, WIDE + 0.012, (EAVES + CROWN) / 2)
    out.push(bulb(kit, p, 0.0165, i))
    shine.push({ at: p, r: 0.13, power: 0.6 })
    out.push(paint(tube([at(a0, WIDE * 1.02, tent(1)), at(a0, WIDE * 0.6, tent(0.588) + 0.003), at(a0, WIDE * 0.1, tent(0.098) + 0.003)], () => 0.0045, hi ? 7 : 4, 4), dab(GOLD, 0.65)))
  }
  const segs = hi ? 64 : 32
  for (const y of [EAVES, CROWN]) out.push(paint(hoop(WIDE + 0.004, 0.0085, [0, y, 0], segs, 5), dab(GOLD, 0.62)))
  // Warm boards overhead, for whoever looks up from below.
  out.push(glows(paint(sheet(segs / 2, 1, (u, v) => at(-u * TURN, mix(WIDE - 0.01, 0.1, v), EAVES + 0.02)), '#e9b878'), 0.45))
  // Snow on top, run down between the ribs.
  const edge = (a: number) => 0.56 + 0.1 * Math.cos(a * GORES) + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5)
  const rows = hi ? 7 : 5
  out.push(paint(seamless(sheet(segs, rows, (u, v) => {
    const a = u * TURN, q = edge(a) * (1 - v), k = 1 - v
    return at(a, q * WIDE, tent(q) + (v === 0 ? -0.012 : 0.006 + 0.03 * (1 - k ** 5) * (0.8 + 0.5 * noise(Math.sin(a) * 3 + 5, Math.cos(a) * 3 + q * 3))))
  }), segs, rows), snowPaint))
  out.push(place(paint(turned(hi ? 12 : 8, [[0.03, 0], [0.018, 0.02], [0.012, 0.04], [0.024, 0.052], [0.027, 0.066], [0.018, 0.082], [0.006, 0.092], [0.004, 0.13], [0, 0.132]]), dab(GOLD, 0.55)), [0, TIP + 0.012, 0]))
  shine.push({ at: [0, TIP + 0.075, 0], r: 0.11, power: 0.3 })
}

/** A galloping horse about 0.24 long, looking along +z, its pole through the middle. */
function horse(kit: Kit, { coat, mane, cloth }: (typeof HORSES)[number]): Geo {
  const hi = kit.high, own: Geo[] = [], skin = hex(coat), dark = hex(coat).multiplyScalar(0.7), rug = hex(cloth), gold = hex(GOLD), hair = dab(mane, 0.68), f = hi ? 6 : 4
  const hide = (n: THREE.Vector3, c: THREE.Color) => c.copy(dark).lerp(skin, clamp(0.6 + n.y * 0.55))
  const body = melt(0.05, egg([0, 0, 0], [0.034, 0.036, 0.07]), egg([0, 0.01, 0.052], [0.03, 0.038, 0.034]), egg([0, 0.008, -0.05], [0.034, 0.037, 0.036]))
  own.push(paint(clay(f, [0, 0.004, 0], body), (_x, _y, _z, n, c) => { hide(n, c) }))
  // The saddle cloth, with a gold hem.
  const nu = hi ? 10 : 6, nv = hi ? 6 : 4
  own.push(sheet(nu, nv, (u, v) => { const a = mix(-1.95, 1.95, u); return [Math.sin(a) * 0.0375, Math.cos(a) * 0.04 + 0.003, mix(0.032, -0.042, v)] }, (u, v, c) => { c.copy(u === 0 || u === 1 || v === 0 || v === 1 ? gold : rug).multiplyScalar(0.8 + 0.25 * Math.sin(u * Math.PI)) }))
  own.push(paint(tube([[0, 0.012, 0.05], [0, 0.052, 0.08], [0, 0.088, 0.092], [0, 0.108, 0.1]], (t) => mix(0.029, 0.0165, t), hi ? 6 : 4, hi ? 8 : 6), (_x, _y, _z, n, c) => { hide(n, c) }))
  own.push(place(paint(ball(hi ? 4 : 3, (_x, _y, z) => 1 - 0.18 * smooth(-0.1, 0.8, z)), (_x, _y, z, n, c) => { hide(n, c).lerp(hex('#e9c4b0'), 0.55 * smooth(0.6, 0.95, z)) }), [0, 0.104, 0.117], [0.62, 0, 0], [0.0165, 0.0185, 0.037]))
  for (const k of [-1, 1]) {
    own.push(place(paint(ball(1, 1), dab(coat)), [k * 0.011, 0.128, 0.098], [-0.2, 0, -k * 0.25], [0.0052, 0.0135, 0.0045]), paint(ball(1, 0.0037, [k * 0.0142, 0.109, 0.118]), '#1d120e'))
    // Reins back to the saddle.
    own.push(paint(tube([[k * 0.0135, 0.092, 0.134], [k * 0.024, 0.066, 0.09], [k * 0.02, 0.047, 0.03]], () => 0.0019, 4, 3), rug))
  }
  own.push(place(paint(hoop(0.0142, 0.0026, [0, 0, 0], 9, 3), gold), [0, 0.0925, 0.133], [0.62 + Math.PI / 2, 0, 0]))
  for (let i = 0; i < (hi ? 6 : 4); i++) { const t = i / (hi ? 5 : 3); own.push(place(paint(ball(hi ? 2 : 1, 1), hair), [0.004 * Math.sin(i * 2), mix(0.128, 0.05, t), mix(0.094, 0.044, t)], [-0.75, 0, 0.12 * Math.sin(i * 3)], [0.0095, 0.0175, 0.0135])) }
  own.push(paint(tube([[0, 0.024, -0.078], [0, 0.036, -0.104], [0, 0.004, -0.13], [0, -0.04, -0.122]], (t) => 0.007 + 0.0085 * Math.sin(Math.min(1, t * 1.2) * Math.PI), hi ? 7 : 4, 6), hair))
  const legs: Vec[][] = [
    [[0.019, -0.012, 0.055], [0.021, -0.036, 0.092], [0.02, -0.066, 0.076]], [[-0.019, -0.012, 0.055], [-0.02, -0.05, 0.078], [-0.02, -0.068, 0.112]],
    [[0.02, -0.01, -0.055], [0.022, -0.052, -0.062], [0.021, -0.082, -0.1]], [[-0.02, -0.01, -0.055], [-0.022, -0.05, -0.038], [-0.021, -0.092, -0.056]],
  ]
  for (const leg of legs) {
    const [a, b, foot] = leg as [Vec, Vec, Vec]
    own.push(paint(tube([a, b, foot], (t) => mix(0.0165, 0.0078, Math.min(1, t * 1.5)), hi ? 6 : 4, 6), (_x, _y, _z, n, c) => { hide(n, c) }), paint(ball(1, 1, foot, [0.0098, 0.0085, 0.0105]), '#3a2a28'))
  }
  own.push(paint(trim(ball(hi ? 4 : 3, 1, [0, 0.031, -0.01], [0.024, 0.013, 0.031]), (_x, y) => y > 0.028), dab('#7a3f2c', 0.6)))
  own.push(paint(ball(2, 1, [0, 0.14, 0.106], [0.0055, 0.015, 0.0075]), dab(cloth)))
  return join(own)
}
