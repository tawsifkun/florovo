import type * as THREE from 'three'
import type { Look } from '../../shared/garden'

/** Returned by buildWorld(look, quality) in src/scene/world.ts. */
export type World = {
  group: THREE.Group
  /** Eggs can rest here: lawn, bushes, canopy. May include invisible proxy meshes. */
  hideable: THREE.Object3D[]
  /** Solid things that hide an egg from view or refuse one: trunk, rocks, bowl, visitor, fence. */
  blockers: THREE.Object3D[]
  /** Change to another look or name, rebuilding only the parts that differ. hideable and blockers are updated in place. */
  update(look: Look, name?: string): void
  /** Called every frame with elapsed seconds, for the visitor's idle movement. */
  tick(time: number): void
  dispose(): void
}
export type Quality = 'high' | 'low'
export type BuildWorld = (look: Look, quality: Quality, name?: string) => World
