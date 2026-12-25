import { rng, SOIL_R } from '../../../scene/util'
import { clamp, dist, noise, smooth } from '../../../scene/world/kit'
import type { TownLook } from '../../../../shared/newyear'

/** Where everything stands. The bowl's soil is a disc of radius 3 round the origin, y is up, the camera looks from +z and a little from +x. */
export type Extra = TownLook['extra']

export const TOWER = { x: -0.3, z: -1.25, r: 0.46 }
/** Eight plots. `size` scales a house, `look` lets a style vary them. They face the open middle. */
export const HOUSES = [
  { x: -1.55, z: -1.3, r: 0.44, yaw: 0.55, size: 1 },
  { x: 0.8, z: -1.55, r: 0.46, yaw: -0.18, size: 1.08 },
  { x: 1.75, z: -0.85, r: 0.44, yaw: -0.8, size: 0.96 },
  { x: -2.1, z: -0.25, r: 0.4, yaw: 1.0, size: 0.9 },
  { x: -1.15, z: -0.45, r: 0.36, yaw: 0.6, size: 0.8 },
  { x: 0.75, z: -0.55, r: 0.36, yaw: -0.4, size: 0.82 },
  { x: 2.12, z: 0.25, r: 0.36, yaw: -1.15, size: 0.8 },
  { x: -0.1, z: -2.25, r: 0.36, yaw: 0.05, size: 0.86 },
] as const
export const TREES = [
  { x: -2.3, z: 0.72, r: 0.26, size: 0.95 },
  { x: 1.6, z: -1.85, r: 0.3, size: 1.25 },
  { x: -1.0, z: -2.1, r: 0.3, size: 1.2 },
  { x: 2.45, z: -0.42, r: 0.24, size: 0.9 },
  { x: -2.35, z: -1.0, r: 0.26, size: 1.0 },
  { x: 2.35, z: 0.95, r: 0.22, size: 0.72 },
] as const
/** Front right, like the garden's. */
export const VISITOR = { x: 1.5, z: 1.45, r: 0.46 }
/** The one special thing, front left of the middle. The train is the exception: it runs round TRACK. */
export const EXTRA = { x: -0.95, z: 0.95, r: 0.86 }
export const TRACK = { r: 2.68, wide: 0.12 }
export const SIGN = { x: -1.5, z: 2.14, yaw: -0.02, w: 0.55 }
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

/** Height of the snow. A hill rises towards the back, so the houses stand above one another and the tower above them all. */
export function snowAt(x: number, z: number) {
  const r = Math.min(1, dist(x, z) / SOIL_R)
  const edge = 1 - r ** 4
  const hill = 0.62 * Math.exp(-((x + 0.25) ** 2 + (z + 1.2) ** 2) / 2.6)
  const drift = 0.1 * (noise(x * 0.9 + 7, z * 0.9 + 3) - 0.35)
  const y = edge * (0.2 + hill + drift)
  // The path is trodden in, the rink is level.
  return y - 0.045 * smooth(0.24, 0.1, fromPath(x, z)) * edge
}

type Disc = { x: number; z: number; r: number }
const always: Disc[] = [TOWER, ...HOUSES, ...TREES.map((t) => ({ ...t, r: t.r * 0.8 })), { ...VISITOR, r: 0.36 }, ...LAMPS.map((l) => ({ ...l, r: 0.07 }))]
/** True where something stands: nothing may be put down here. */
export function insideSolid(x: number, z: number, pad: number, extra: Extra, sign: boolean) {
  if (always.some((s) => dist(x - s.x, z - s.z) < s.r + pad)) return true
  if (extra === 'train' && Math.abs(dist(x, z) - TRACK.r) < TRACK.wide + pad) return true
  if (extra !== 'none' && extra !== 'train' && dist(x - EXTRA.x, z - EXTRA.z) < EXTRA.r + pad) return true
  return sign && Math.abs(x - SIGN.x) < SIGN.w + pad && Math.abs(z - SIGN.z) < 0.12 + pad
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
    if (sign && z > SIGN.z && z < SIGN.z + 0.7 && Math.abs(x - SIGN.x - 0.2) < SIGN.w + 0.2) continue
    if (tried.some((p) => dist(p.x - x, p.z - z) < gap)) continue
    tried.push({ x, y: snowAt(x, z), z, yaw, lean, back: back * 1.2 - z })
  }
  return tried.sort((a, b) => a.back - b.back).slice(0, n)
}
