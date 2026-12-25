import * as THREE from 'three'
import type { Spot } from '../../shared/garden'
import { heightAt, SOIL_R } from './util'
import type { World } from './world.types'
import { type Extra, insideSolid, TREE } from './world/layout'

const GAP = 0.22
const ray = new THREE.Raycaster()
const near: THREE.Vector3[] = []
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) near.push(new THREE.Vector3(x, y, z).normalize())

/**
 * Where an egg lies in the garden as it looks now. The owner can change the garden after eggs are hidden, so the crown
 * an egg sat in may be gone, or a pond may be in its place. Then it moves to the closest place that makes sense.
 * An egg whose spot still works never moves, and the stored spot never changes: undo the change and it is back.
 */
export function reseat(spot: Spot, world: World, extra: Extra, taken: readonly Spot[]): Spot {
  const free = (s: Spot) => taken.every((t) => Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z) >= GAP)
  const onLawn = spot.y - heightAt(spot.x, spot.z) < 0.16
  if (onLawn) {
    const covered = insideSolid(spot.x, spot.z, 0.06, extra, true) && !insideSolid(spot.x, spot.z, 0.06)
    return covered ? besides(spot, extra, free) : spot
  }

  const from = new THREE.Vector3(spot.x, spot.y, spot.z)
  world.group.updateMatrixWorld()
  const all = [...world.hideable, ...world.blockers]
  const held = near.some((way) => {
    ray.set(from, way)
    ray.far = 0.2
    return ray.intersectObjects(all, true).length > 0
  })
  ray.far = Infinity
  if (held) return spot

  // Look in from outside at the same side of the tree, first at the same height and then further up and down.
  const side = Math.atan2(spot.x - TREE.x, spot.z - TREE.z)
  for (const turn of [0, 0.25, -0.25, 0.5, -0.5]) {
    const out = new THREE.Vector3(Math.sin(side + turn), 0, Math.cos(side + turn))
    for (const lift of [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8, -1.2, 1.2]) {
      const y = spot.y + lift
      ray.set(new THREE.Vector3(TREE.x, y, TREE.z).addScaledVector(out, 5), out.clone().negate())
      const hit = ray.intersectObjects(world.hideable, true)[0]
      if (!hit) continue
      const p = hit.point.addScaledVector(out, 0.05)
      const there = { x: p.x, y: p.y, z: p.z }
      if (p.y > heightAt(p.x, p.z) + 0.2 && Math.hypot(p.x, p.z) < 3.08 && free(there)) return there
    }
  }
  return besides(spot, extra, free)
}

/** The closest open grass. */
function besides(spot: Spot, extra: Extra, free: (s: Spot) => boolean): Spot {
  for (let r = 0; r < SOIL_R; r += 0.08) {
    const n = r ? Math.ceil(r * 40) : 1
    for (let i = 0; i < n; i++) {
      const x = spot.x + Math.cos((i / n) * Math.PI * 2) * r
      const z = spot.z + Math.sin((i / n) * Math.PI * 2) * r
      const there = { x, y: heightAt(x, z) + 0.1, z }
      if (Math.hypot(x, z) < SOIL_R - 0.25 && !insideSolid(x, z, 0.08, extra, true) && free(there)) return there
    }
  }
  return spot
}
