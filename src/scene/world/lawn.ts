import * as THREE from 'three'
import { rng, SOIL_R, windy } from '../util'
import { clamp, dist, hex, type Kit, merge, mix, noise, sheet, smooth, spike } from './kit'
import { edgeDistance, edgeOfExtra, ground, insideSolid, mown, onStone, openness, type Plot, POND } from './layout'

/** 0 in mown lawn, 1 in the middle of a tuft. */
function tuft(x: number, z: number, plot: Plot) {
  const wild = smooth(0.52, 0.8, noise(x * 1.35 + 11, z * 1.35 + 4) * 0.75 + noise(x * 3.1 + 3, z * 3.1 + 8) * 0.25)
  return clamp(wild + 0.75 * (1 - smooth(0.02, 0.3, edgeDistance(x, z, plot)))) * mown(x, z, plot)
}

export function buildLawn(kit: Kit, plot: Plot) {
  const rings = kit.high ? 28 : 20, segs = kit.high ? 64 : 44
  const deep = hex('#567a4a'), fresh = hex('#83a262'), warm = hex('#a5ab6c'), soil = hex('#5b4433')
  const geo = sheet(segs, rings, (u, v) => {
    const a = -u * Math.PI * 2, r = v * 3.075
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    let y = r > SOIL_R ? -0.03 : ground(x, z)
    // The bed of the pond, hollowed out under the water.
    if (plot.extra === 'pond') y = mix(y, Math.min(y, POND.y - 0.07), smooth(0.15, 0.04, edgeOfExtra(x, z, 'pond')))
    return [x, y, z]
  }, (u, v, c) => {
    const a = -u * Math.PI * 2, r = v * 3.075
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    c.copy(deep).lerp(fresh, noise(x * 1.6 + 5, z * 1.6)).lerp(warm, 0.35 * noise(x * 0.8, z * 0.8 + 9))
    c.lerp(soil, smooth(2.86, 2.98, r + 0.08 * noise(x * 5, z * 5)))
    c.multiplyScalar(openness(x, z, plot))
  })
  kit.hideable.push(kit.mesh(geo, kit.matt, { cast: false }))
  buildGrass(kit, plot)
}

function buildGrass(kit: Kit, plot: Plot) {
  const rand = rng(4021)
  // One instance is a pinch of three blades, each curving its own way. The tall one gets the smoothest curve.
  const rows = kit.high ? [3, 2, 2] : [2, 2, 1]
  const blades = [0, 1, 2].map((b) => {
    const yaw = b * 2.2 + 0.4, tall = [1, 0.8, 0.64][b]!, lean = [0.05, 0.085, 0.07][b]!, off = b ? 0.026 : 0
    const s = Math.sin(yaw), c = Math.cos(yaw)
    return spike(rows[b]!, (u, v) => {
      const w = (u - 0.5) * 0.036 * (1 - v ** 1.8 * 0.93), f = off + lean * v * v
      return [w * c + f * s, v * tall, -w * s + f * c]
    }, (_, v, out) => out.setRGB(mix(0.4, 1.12, v), mix(0.48, 1.08, v), mix(0.46, 1.02, v)))
  })
  const mat = kit.paints.get('grass', () => windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.028))
  const count = kit.high ? 4700 : 2300
  const cool = hex('#6c9359'), fresh = hex('#98b46e'), warm = hex('#c3c184')
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  kit.instances(merge(blades), mat, count, true, (i, m, c, n) => {
    const r = 2.97 * Math.sqrt((i + 0.5) / count), a = i * 2.399963 + rand() * 0.5
    const x = Math.sin(a) * r + (rand() - 0.5) * 0.07, z = Math.cos(a) * r + (rand() - 0.5) * 0.07
    // Drawn before anything is skipped, so making room for one thing never reshuffles the rest of the lawn.
    const r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand(), r5 = rand(), r6 = rand(), r7 = rand(), r8 = rand()
    if (dist(x, z) > 2.98 || onStone(x, z, 0.015) || insideSolid(x, z, 0, plot.extra, plot.sign)) return false
    const t = tuft(x, z, plot), h = mix(0.115, 0.31, t) * (0.82 + r1 * 0.36)
    const wide = (kit.high ? 1 : 1.4) * (0.9 + r2 * 0.35) * (1 + t * 0.25)
    p.set(x, ground(x, z) - 0.012, z)
    m.compose(p, q.setFromAxisAngle(up, r3 * 6.283), s.set(wide, Math.min(0.345, h), wide))
    c.copy(cool).lerp(fresh, clamp(noise(x * 1.6 + 5, z * 1.6) * 1.1 + (r4 - 0.5) * 0.3))
    c.lerp(warm, 0.55 * noise(x * 0.8, z * 0.8 + 9) * r5 + t * 0.12)
    c.multiplyScalar((0.92 + r6 * 0.16) * mix(0.72, 1, openness(x, z, plot)))
    n.set((r7 - 0.5) * 0.7 + x * 0.06, 1, (r8 - 0.5) * 0.7 + z * 0.06).normalize()
  })
}
