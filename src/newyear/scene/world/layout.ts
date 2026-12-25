import { rng, SOIL_R } from '../../../scene/util'
import { clamp, dist, mix, noise, smooth } from '../../../scene/world/kit'
import type { TownLook } from '../../../../shared/newyear'

/** Where everything stands. The bowl's soil is a disc of radius 3 round the origin, y is up, the camera looks from +z and a little from +x. */
export type Extra = TownLook['extra']

export const TOWER = { x: -0.3, z: -1.25, r: 0.46 }
/** Eight plots. `size` scales a house, `look` lets a style vary them. They face the open middle. */
export const HOUSES = [
  { x: -1.42, z: -1.36, r: 0.44, yaw: 0.5, size: 1.08 },
  { x: 0.66, z: -1.6, r: 0.46, yaw: -0.06, size: 1.16 },
  { x: 1.75, z: -0.85, r: 0.44, yaw: -0.6, size: 1.04 },
  { x: -2.06, z: -0.22, r: 0.4, yaw: 0.9, size: 0.97 },
  { x: -1.15, z: -0.45, r: 0.36, yaw: 0.52, size: 0.86 },
  { x: 0.75, z: -0.55, r: 0.36, yaw: -0.2, size: 0.87 },
  { x: 2.06, z: 0.36, r: 0.36, yaw: -0.85, size: 0.86 },
  { x: -0.12, z: -2.13, r: 0.36, yaw: 0.05, size: 0.92 },
] as const
export const TREES = [
  { x: -2.12, z: 0.66, r: 0.26, size: 0.95 },
  { x: 1.42, z: -1.66, r: 0.3, size: 1.25 },
  { x: -0.95, z: -1.98, r: 0.3, size: 1.2 },
  { x: 2.24, z: -0.3, r: 0.24, size: 0.9 },
  { x: -2.02, z: -0.92, r: 0.26, size: 1.0 },
  { x: 2.05, z: 0.98, r: 0.22, size: 0.72 },
] as const
/** Front right, like the garden's. */
export const VISITOR = { x: 1.5, z: 1.45, r: 0.46 }
/** The one special thing, front left of the middle, on a level terrace. The train is the exception: it runs round TRACK. */
export const EXTRA = { x: -0.95, z: 0.95, r: 0.86 }
/** Everything else stays inside its inner edge. */
export const TRACK = { r: 2.68, wide: 0.12 }
/** In front of the extra but low enough not to hide it, and clear of the track. */
export const SIGN = { x: -0.55, z: 2.195, yaw: 0.14, w: 0.47 }
export const LAMPS = [{ x: 0.98, z: 0.42 }, { x: -0.02, z: 0.02 }, { x: 0.12, z: 1.62 }, { x: 1.18, z: 2.12 }] as const
/** The cleared path, from the front edge up to the tower's door. */
export const PATH: [number, number][] = [[0.62, 2.82], [0.5, 2.1], [0.62, 1.4], [0.42, 0.75], [0.22, 0.1], [-0.12, -0.6]]

export function fromPath(x: number, z: number) {
  let best = 9
  for (let i = 1; i < PATH.length; i++) {
    const [ax, az] = PATH[i - 1]!, [bx, bz] = PATH[i]!
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
    best = Math.min(best, dist(x - ax - (bx - ax) * t, z - az - (bz - az) * t))
  }
  return best
}

const WALLS = [{ ...TOWER, yaw: 0.2 }, ...HOUSES]
/** Snow the wind has piled against the walls, more in some places than others. The side with the door stays clear. */
function banked(x: number, z: number) {
  let y = 0
  for (const h of WALLS) {
    const dx = x - h.x, dz = z - h.z, d = dist(dx, dz)
    if (d > h.r + 0.34) continue
    const front = (dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) / (d || 1)
    y = Math.max(y, smooth(h.r + 0.34, h.r - 0.12, d) * (0.05 + 0.1 * noise(x * 1.7 + 2, z * 1.7 + 8)) * (1 - smooth(0.35, 0.85, front)))
  }
  return y
}

/** Height of the snow. A hill rises towards the back, so the houses stand above one another and the tower above them all. */
export function snowAt(x: number, z: number) {
  const r = Math.min(1, dist(x, z) / SOIL_R)
  const edge = 1 - r ** 4
  const hill = 0.62 * Math.exp(-((x + 0.25) ** 2 + (z + 1.2) ** 2) / 2.6)
  const drift = 0.13 * (noise(x * 0.9 + 7, z * 0.9 + 3) - 0.35) + 0.045 * (noise(x * 2.3 + 1, z * 2.3 + 5) - 0.5)
  // Ripples the wind has left, all running one way.
  const ripple = 0.03 * (noise(x * 2.4 - z * 1.3 + 3, z * 4.4 + x * 1.7) - 0.5)
  const y = 0.03 + edge * (0.17 + hill + drift + ripple + banked(x, z))
  // Trodden in, with a soft bank on either side where the snow was thrown.
  const p = fromPath(x, z), path = 0.02 * Math.exp(-(((p - 0.27) / 0.08) ** 2)) - 0.05 * smooth(0.24, 0.1, p)
  // A level terrace for the extra, whichever it is and even without one, so nothing else depends on it.
  return mix(0.3, y + path * edge, smooth(EXTRA.r, EXTRA.r * 1.45, dist(x - EXTRA.x, z - EXTRA.z)))
}

type Disc = { x: number; z: number; r: number }
const always: Disc[] = [TOWER, ...HOUSES, ...TREES.map((t) => ({ ...t, r: t.r * 0.8 })), { ...VISITOR, r: 0.36 }, ...LAMPS.map((l) => ({ ...l, r: 0.07 }))]
/** True where something stands: nothing may be put down here. */
export function insideSolid(x: number, z: number, pad: number, extra: Extra, sign: boolean) {
  if (always.some((s) => dist(x - s.x, z - s.z) < s.r + pad)) return true
  if (extra === 'train' && Math.abs(dist(x, z) - TRACK.r) < TRACK.wide + pad) return true
  if (extra !== 'none' && extra !== 'train' && dist(x - EXTRA.x, z - EXTRA.z) < EXTRA.r + pad) return true
  if (!sign) return false
  const [side, front] = fromSign(x, z)
  return Math.abs(side) < SIGN.w + pad && Math.abs(front) < 0.12 + pad
}
/** How far along the sign's board and how far in front of it a point is. */
export function fromSign(x: number, z: number): [side: number, front: number] {
  const dx = x - SIGN.x, dz = z - SIGN.z, s = Math.sin(SIGN.yaw), c = Math.cos(SIGN.yaw)
  return [dx * c - dz * s, dx * s + dz * c]
}

export type Place = { x: number; y: number; z: number; /** Turn about y, and a small lean. */ yaw: number; lean: number }
/**
 * Up to `n` free places in the snow for rockets, lanterns and capsules, always in the same order, so one more gift never
 * moves the others. The first ones are out in the open at the front, where they are seen.
 */
export function freePlaces(n: number, extra: Extra, sign: boolean): Place[] {
  const rand = rng(2027)
  const tried: (Place & { back: number })[] = []
  const gap = 0.2
  for (let i = 0; i < 6000 && tried.length < 130; i++) {
    const a = rand() * Math.PI * 2, r = 2.76 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r
    const yaw = rand() * Math.PI * 2, lean = (rand() - 0.5) * 0.36, back = rand()
    if (insideSolid(x, z, 0.09, extra, sign) || fromPath(x, z) < 0.17) continue
    // Nothing tall in front of the sign.
    const [side, front] = fromSign(x, z)
    if (sign && front > 0 && front < 0.7 && Math.abs(side - 0.1) < SIGN.w + 0.12) continue
    if (tried.some((p) => dist(p.x - x, p.z - z) < gap)) continue
    tried.push({ x, y: snowAt(x, z), z, yaw, lean, back: back * 1.2 - z })
  }
  return tried.sort((a, b) => a.back - b.back).slice(0, n)
}
