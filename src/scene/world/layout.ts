import type { Look } from '../../../shared/garden'
import { heightAt } from '../util'
import { clamp, dist, smooth } from './kit'

export type Extra = Look['extra']
/** What besides the fixed things stands on this lawn. */
export type Plot = { extra: Extra; sign: boolean }

/** Where everything stands. One place, so lawn, grass and flowers can make room and gather shade. */
export const TREE = { x: -0.5, z: -0.7 }
export const VISITOR = { x: 1.5, z: 1.5, r: 0.46 }
export const BUSHES = [
  { x: 2.02, z: -0.85, r: 0.56 },
  { x: -2.2, z: 0.3, r: 0.48 },
  { x: 0.95, z: -2.12, r: 0.52 },
]
export const ROCKS = [
  { x: -1.32, z: 1.42, r: 0.36, seed: 1 },
  { x: -0.93, z: 1.72, r: 0.19, seed: 5 },
  { x: 2.42, z: 0.42, r: 0.27, seed: 9 },
  { x: -1.75, z: -1.75, r: 0.33, seed: 14 },
]
export const STONES = [
  { x: 0.62, z: 2.42, r: 0.27 },
  { x: 0.38, z: 1.82, r: 0.24 },
  { x: 0.56, z: 1.24, r: 0.25 },
  { x: 0.3, z: 0.7, r: 0.22 },
  { x: 0.42, z: 0.14, r: 0.2 },
]
export const FENCE = { r: 2.74, from: -1.12, to: 0.4 }
/** Water level is a little under the lawn around it; the pebble edge hides the step. */
export const POND = { x: -0.82, z: 0.49, rx: 0.73, rz: 0.5, y: heightAt(-0.82, 0.49) - 0.05 }
export const LANTERNS = [{ x: 1.12, z: -1.2 }, { x: 2.66, z: 0.0 }] as const
export const BIRDHOUSE = { x: 1.36, z: -0.2 }
export const PICNIC = { x: 1.4, z: 0.36, w: 0.58, d: 0.44, yaw: 0.16 }
export const SIGN = { x: -1.5, z: 2.14, yaw: -0.02, w: 0.55 }

type Disc = { x: number; z: number; r: number }
const always: Disc[] = [{ ...TREE, r: 0.24 }, ...BUSHES.map((b) => ({ x: b.x, z: b.z, r: b.r * 0.8 })), ...ROCKS, { ...VISITOR, r: 0.3 }]
const posts: Record<Extra, Disc[]> = {
  none: [], pond: [], picnic: [],
  lanterns: LANTERNS.map((p) => ({ ...p, r: 0.06 })),
  birdhouse: [{ ...BIRDHOUSE, r: 0.07 }],
}

/** How far a point is outside the pond's or blanket's edge (negative inside). */
export function edgeOfExtra(x: number, z: number, extra: Extra) {
  if (extra === 'pond') {
    const dx = x - POND.x, dz = z - POND.z, a = Math.atan2(dz, dx)
    const k = dist(dx / POND.rx, dz / POND.rz) / (1 + 0.05 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 2))
    return (k - 1) * Math.min(POND.rx, POND.rz) * (k > 1 ? 1.15 : 1)
  }
  if (extra === 'picnic') {
    const dx = x - PICNIC.x, dz = z - PICNIC.z, s = Math.sin(PICNIC.yaw), c = Math.cos(PICNIC.yaw)
    return Math.max(Math.abs(dx * c - dz * s) - PICNIC.w, Math.abs(dx * s + dz * c) - PICNIC.d)
  }
  return 9
}
/** Distance to the board of the sign, and how far in front of it (positive) the point is. */
export function fromSign(x: number, z: number) {
  const dx = x - SIGN.x, dz = z - SIGN.z, s = Math.sin(SIGN.yaw), c = Math.cos(SIGN.yaw)
  const across = Math.max(0, Math.abs(dx * c - dz * s) - SIGN.w), ahead = dx * s + dz * c
  return { gap: dist(across, ahead), across, ahead }
}

/** True where something as tall as a flower would stand between the sign and its readers, who mostly look from a little to the right. */
export function blocksSign(x: number, z: number) {
  const dx = x - SIGN.x, dz = z - SIGN.z
  return dz > -0.05 && dz < 1 && dx - 0.62 * dz < SIGN.w + 0.16 && dx > -SIGN.w - 0.16
}

/** 1 in the open, falling towards 0 close to anything standing on the lawn. */
export function openness(x: number, z: number, plot?: Plot) {
  let o = 1
  const near = (s: Disc) => { o *= 0.45 + 0.55 * smooth(s.r * 0.75, s.r * 1.7 + 0.12, dist(x - s.x, z - s.z)) }
  always.forEach(near)
  if (!plot) return o
  posts[plot.extra].forEach(near)
  o *= 0.62 + 0.38 * smooth(-0.02, 0.14, edgeOfExtra(x, z, plot.extra))
  if (plot.sign) o *= 0.7 + 0.3 * smooth(0, 0.16, fromSign(x, z).gap)
  return o
}
export const onStone = (x: number, z: number, pad = 0) => STONES.some((s) => dist(x - s.x, z - s.z) < s.r + pad)
/** True where something solid stands: nothing may grow or be put down here. */
export function insideSolid(x: number, z: number, pad = 0, extra: Extra = 'none', sign = false) {
  const hit = (s: Disc) => dist(x - s.x, z - s.z) < s.r * 0.82 + pad
  return always.some(hit) || posts[extra].some(hit) || edgeOfExtra(x, z, extra) < pad + (extra === 'pond' ? 0.075 : 0) || (sign && fromSign(x, z).gap < 0.05 + pad)
}
/** Distance to the nearest rock, bush, trunk or fence: tall grass gathers there. */
export function edgeDistance(x: number, z: number, plot: Plot) {
  let d = 9
  for (const s of always) if (s.x !== VISITOR.x) d = Math.min(d, dist(x - s.x, z - s.z) - s.r)
  for (const s of posts[plot.extra]) d = Math.min(d, dist(x - s.x, z - s.z) - s.r)
  const a = Math.atan2(x, -z)
  if (a > FENCE.from && a < FENCE.to) d = Math.min(d, Math.abs(dist(x, z) - FENCE.r))
  return d
}
/** Where grass is kept short: by the visitor's feet, round the blanket and the pond, before the sign. 0 is mown. */
export function mown(x: number, z: number, plot: Plot) {
  let m = smooth(0.5, 0.95, dist(x - VISITOR.x + 0.06, z - VISITOR.z - 0.12))
  m = Math.min(m, smooth(0.04, 0.32, edgeOfExtra(x, z, plot.extra)))
  if (plot.sign) {
    const s = fromSign(x, z)
    m = Math.min(m, clamp(smooth(0.05, 0.3, s.across) + (s.ahead < -0.1 ? 1 : 0) + smooth(0.5, 0.9, s.ahead)))
  }
  return m
}
export const ground = heightAt
