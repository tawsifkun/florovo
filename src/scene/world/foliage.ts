import * as THREE from 'three'
import { ball, clamp, dist, type Geo, type Kit, merge, mix, paint, trim } from './kit'

export type Puff = { x: number; y: number; z: number; r: number }

const Z = new THREE.Vector3(0, 0, 1)

/**
 * Covers overlapping spheres with small cards that face outwards. Each card is lit by the direction of its
 * sphere, not its own plane, so the whole reads as one soft cloud. `shade` gets the card's depth into the
 * creases (0 deep, 1 open) and its height in the whole crown (0 bottom, 1 top).
 */
export function foliage(
  kit: Kit, geo: Geo, puffs: Puff[], count: number, rand: () => number,
  size: [number, number], heart: (puff: number) => { x: number; y: number; z: number }, shade: (open: number, high: number, puff: number, out: THREE.Color) => unknown,
  /** How far cards stray from their sphere: 0 for a trimmed crown, 1 for an airy one. */
  loose = 0,
) {
  const total = puffs.reduce((s, p) => s + p.r * p.r, 0)
  const lo = Math.min(...puffs.map((p) => p.y - p.r)), hi = Math.max(...puffs.map((p) => p.y + p.r))
  // Even coverage: each sphere gets a jittered golden spiral, and cards buried in a neighbour are dropped.
  const pick: [puff: number, along: number][] = []
  puffs.forEach((p, i) => {
    const n = Math.round((count * 1.55 * p.r * p.r) / total)
    for (let k = 0; k < n; k++) pick.push([i, (k + 0.5) / n])
  })
  const n = new THREE.Vector3(), face = new THREE.Vector3(), pos = new THREE.Vector3(), scale = new THREE.Vector3()
  const q = new THREE.Quaternion(), roll = new THREE.Quaternion()
  const mesh = kit.instances(geo, kit.leaf, pick.length, true, (i, m, c, aN) => {
    const [which, along] = pick[i]!, p = puffs[which]!
    const y = clamp(1 - along * 2 + (rand() - 0.5) * 0.1, -1, 1), a = i * 2.399963 + (rand() - 0.5) * 0.5, s = Math.sqrt(1 - y * y)
    // Nobody can look up from under the garden, so the underside needs only a few.
    if (y < -0.6 && rand() < 0.7) return false
    n.set(Math.cos(a) * s, y, Math.sin(a) * s)
    const r = p.r * (0.9 + rand() * 0.13 + (rand() < 0.12 ? 0.09 : 0) + (rand() - 0.6) * 0.75 * loose)
    pos.set(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
    let open = 1
    for (const o of puffs) if (o !== p) {
      open = Math.min(open, (dist(pos.x - o.x, pos.y - o.y, pos.z - o.z) - o.r * 0.88) / 0.3)
      if (open < -loose) return false
    }
    face.set(n.x + (rand() - 0.5) * 0.9, n.y + (rand() - 0.5) * 0.9, n.z + (rand() - 0.5) * 0.9).normalize()
    q.setFromUnitVectors(Z, face).multiply(roll.setFromAxisAngle(Z, rand() * 6.283))
    m.compose(pos, q, scale.setScalar(mix(size[0], size[1], rand())))
    const high = (pos.y - lo) / (hi - lo)
    shade(clamp(open), high, which, c)
    c.multiplyScalar(mix(0.74, 1, clamp(open)) * mix(0.8, 1.02, clamp(n.y * 0.55 + 0.6)))
    // Half the sphere it sits on, half the whole crown: the balls melt into one cloud.
    const h = heart(which)
    aN.set(pos.x - h.x, pos.y - h.y, pos.z - h.z).normalize().multiplyScalar(0.8).add(n)
    aN.y += 0.2
    aN.normalize()
  })
  return mesh
}

function cards(pos: number[], col: number[], idx: number[]): Geo {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A five-petalled blossom, about 1 across, facing +z: three triangles a petal, or two on phones. */
export function blossom(high: boolean): Geo {
  const rim = high ? [[-0.17, 0.3, 0.09], [-0.115, 0.51, 0.13], [0.115, 0.51, 0.13], [0.17, 0.3, 0.09]] : [[-0.185, 0.37, 0.1], [0, 0.535, 0.13], [0.185, 0.37, 0.1]]
  const pos: number[] = [0, 0, 0], col: number[] = [0.9, 0.5, 0.58], idx: number[] = []
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), start = pos.length / 3
    for (const [x, y, z] of rim) {
      pos.push(x! * c + y! * s, -x! * s + y! * c, z!)
      col.push(1, 0.98, 0.99)
    }
    for (let j = 0; j < rim.length - 1; j++) idx.push(0, start + j + 1, start + j)
  }
  return cards(pos, col, idx)
}

/** A sprig of leaves, about 1 across, facing +z, four triangles a leaf. `slim` below 1 makes them narrower. */
export function sprig(slim = 1, leaves = 3): Geo {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  for (let k = 0; k < leaves; k++) {
    const a = (k / leaves) * Math.PI * 2 + 0.3, s = Math.sin(a), c = Math.cos(a), len = 0.56 - k * 0.035, o = pos.length / 3
    const add = (x: number, v: number, lift: number, tone: number) => {
      const y = v * len
      pos.push(x * slim * c + y * s, -x * slim * s + y * c, 0.16 * Math.sin(v * 2.2) + lift + k * 0.02)
      col.push(tone, tone, tone)
    }
    // Light is worked out per card, so one darker side is all it takes to read as a fold down the middle.
    add(0, 0, 0, 0.74)
    add(-0.145, 0.3, 0.05, 0.84)
    add(0.145, 0.3, 0.05, 0.98)
    add(-0.15, 0.64, 0.05, 0.9)
    add(0.15, 0.64, 0.05, 1.05)
    add(0, 1.04, 0.02, 1.08)
    idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3, o + 3, o + 4, o + 5)
  }
  return cards(pos, col, idx)
}

/** Dark solid hearts for the puffs, with everything buried in a neighbour cut away. */
export function hearts(puffs: Puff[], size: number, lo: THREE.Color, hi: THREE.Color): Geo {
  return merge(puffs.map((p) => paint(trim(ball(4, p.r * size, [p.x, p.y, p.z]), (x, y, z) =>
    puffs.every((o) => o === p || dist(x - o.x, y - o.y, z - o.z) > o.r * size)), (_x, _y, _z, n, c) => { c.copy(lo).lerp(hi, clamp(n.y * 0.5 + 0.38)) })))
}

/** What an egg rests on inside leaves, and what stops a ray behind it. */
export function perch(kit: Kit, puffs: Puff[]) {
  kit.ghost(merge(puffs.map((p) => ball(4, p.r * 0.93, [p.x, p.y, p.z]))), kit.hideable)
  kit.ghost(merge(puffs.map((p) => ball(2, p.r * 0.86, [p.x, p.y, p.z]))), kit.blockers)
}
