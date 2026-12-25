import * as THREE from 'three'
import { GIFT_KINDS, type Counts, type GiftKind } from '../../../shared/newyear'
import { foldedLanternGeometry, giftMaterial, moundGeometry, ROCKET_TINTS, rocketGeometry } from './gifts'
import type { Puffs } from './snowfall'
import { type Extra, freePlaces, type Place } from './world/layout'

/** Which gift stands in which place, over and over. A gift's place depends only on its number, so one more never moves the others. */
const TURNS: readonly GiftKind[] = ['firework', 'lantern', 'firework', 'capsule', 'firework', 'firework', 'lantern', 'firework']
const FOLDED_TINTS = ['#ffffff', '#ffe2b8', '#ffd3c6', '#dfeaff', '#e6f5dc']
const HIT = 0.5, SETTLE = 0.95
/** A little larger than life, so they are seen on a phone as well. */
export const SIZE = 1.28

/** `since` is when it starts to fall, in ms. 0 stands still. */
type Stand = { seat: number; since: number; landed: boolean; shown: boolean }

export type Waiting = {
  group: THREE.Group
  /** Works out the places again. The sign and the extra take up room. */
  seat(extra: Extra, sign: boolean): void
  set(counts: Counts, arrive: boolean): void
  /** The place the next gift of this kind will have, or null when the snow is full. Until land() it stays empty. */
  next(kind: GiftKind): { nth: number; place: Place } | null
  /** Puts one that is still on its way anywhere at all. */
  carry(kind: GiftKind, nth: number, to: THREE.Matrix4): void
  land(kind: GiftKind, nth: number): void
  /** One leaves the snow for good. `out` becomes the place it left. */
  leave(kind: GiftKind, nth: number, out: THREE.Vector3): THREE.Vector3
  /** Everything that stands in the snow now, and where. */
  each(tell: (kind: GiftKind, nth: number, place: Place) => void): void
  /** Everything that left is back. */
  restore(): void
  /** Moves what is moving. True while anything is. */
  step(now: number): boolean
  /** How many have come, whether or not there was room for all of them. Those still in the air don't count yet. */
  readonly total: number
  dispose(): void
}

export function createWaiting(high: boolean, calm: boolean, puffs: Puffs, landed: (kind: GiftKind, nth: number) => void, shade: () => void): Waiting {
  const group = new THREE.Group()
  const matt = giftMaterial()
  const make = (geo: THREE.BufferGeometry, most: number) => {
    const mesh = new THREE.InstancedMesh(geo, matt, most)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const meshes: Record<GiftKind, THREE.InstancedMesh> = {
    firework: make(rocketGeometry(high), 64), lantern: make(foldedLanternGeometry(high), 64), capsule: make(moundGeometry(high), 44),
  }
  const stands: Record<GiftKind, Stand[]> = { firework: [], lantern: [], capsule: [] }
  /** Numbers still on their way down from plant(). */
  const awaited = new Set<string>()
  let places: Place[] = []
  /** What was asked for. The snow may hold fewer, and before the first seat() it holds none. */
  let wanted: Counts = { firework: 0, lantern: 0, capsule: 0 }

  const o = new THREE.Object3D(), colour = new THREE.Color(), at = new THREE.Vector3()
  o.rotation.order = 'YXZ'

  /** Each kind takes its own turns first, then what is left from the far end. */
  function seats(counts: Counts) {
    const own: Record<GiftKind, number[]> = { firework: [], lantern: [], capsule: [] }
    places.forEach((_, i) => own[TURNS[i % TURNS.length]!].push(i))
    const used = new Set<number>()
    for (const kind of GIFT_KINDS) {
      own[kind].length = Math.min(own[kind].length, counts[kind])
      for (const i of own[kind]) used.add(i)
    }
    let last = places.length - 1
    for (const kind of GIFT_KINDS) {
      const most = Math.min(counts[kind], meshes[kind].instanceMatrix.count)
      while (own[kind].length < most) {
        while (used.has(last)) last--
        if (last < 0) break
        used.add(last)
        own[kind].push(last)
      }
    }
    return own
  }

  function pose(kind: GiftKind, nth: number, now: number) {
    const s = stands[kind][nth]!, p = places[s.seat]!, t = s.since ? (now - s.since) / 1000 : SETTLE + 1
    o.position.set(p.x, p.y, p.z)
    o.rotation.set(0, p.yaw, kind === 'capsule' ? 0 : p.lean)
    o.scale.setScalar(s.shown && t >= 0 ? SIZE : 0)
    if (s.shown && s.since && t >= 0) {
      const after = t - HIT
      if (kind === 'capsule') {
        // Nothing falls: the snow bulges where something was put into it.
        const k = Math.min(1, t / 0.7)
        o.scale.set(0.6 + 0.4 * k, Math.max(0.001, 1 - (1 - k) ** 3 + 0.16 * Math.sin(k * Math.PI) * (1 - k)), 0.6 + 0.4 * k).multiplyScalar(SIZE)
      } else if (after < 0) {
        o.position.y += 4.8 * (1 - (t / HIT) ** 2)
        o.rotation.z += 0.5 * (1 - t / HIT)
        o.scale.setScalar(Math.min(1, t * 9) * SIZE)
      } else {
        const fade = Math.exp(-after * 5.2)
        o.position.y -= 0.05 * Math.sin(Math.min(1, after * 6) * Math.PI)
        o.rotation.z += 0.3 * Math.sin(after * 26) * fade
        o.rotation.x += 0.16 * Math.sin(after * 21 + 1) * fade
      }
    }
    o.updateMatrix()
    meshes[kind].setMatrixAt(nth, o.matrix)
    meshes[kind].instanceMatrix.needsUpdate = true
  }

  function set(counts: Counts, arrive: boolean) {
    const now = performance.now(), chosen = seats(counts)
    let fresh = 0
    const gap = Math.min(150, 2200 / Math.max(1, GIFT_KINDS.reduce((n, kind) => n + Math.max(0, chosen[kind].length - stands[kind].length), 0)))
    for (const kind of GIFT_KINDS) {
      const list = stands[kind], mesh = meshes[kind], before = list.length
      list.length = Math.min(list.length, chosen[kind].length)
      chosen[kind].forEach((seat, nth) => {
        const coming = awaited.has(`${kind}${nth}`)
        const falls = arrive && !calm && nth >= before && !coming
        if (list[nth]) list[nth].seat = seat
        else list[nth] = { seat, since: falls ? now + 120 + fresh++ * gap : 0, landed: !falls && !coming, shown: !coming }
        const tints = kind === 'firework' ? ROCKET_TINTS : FOLDED_TINTS
        mesh.setColorAt(nth, kind === 'capsule' ? colour.set('#ffffff') : colour.set(tints[(seat * 5 + (seat >> 3)) % tints.length]!))
        pose(kind, nth, now)
      })
      mesh.instanceColor!.needsUpdate = true
      mesh.count = list.length
      mesh.visible = list.length > 0
    }
    shade()
  }

  return {
    group,
    seat(extra, sign) {
      places = freePlaces(140, extra, sign)
      set(wanted, false)
    },
    set(next, arrive) {
      if (!GIFT_KINDS.some((kind) => wanted[kind] !== next[kind])) return
      wanted = { ...next }
      set(wanted, arrive)
    },
    next(kind) {
      const nth = wanted[kind], more = { ...wanted, [kind]: nth + 1 }
      if (seats(more)[kind][nth] === undefined) return null
      awaited.add(`${kind}${nth}`)
      set((wanted = more), false)
      return { nth, place: places[stands[kind][nth]!.seat]! }
    },
    carry(kind, nth, to) {
      meshes[kind].setMatrixAt(nth, to)
      meshes[kind].instanceMatrix.needsUpdate = true
    },
    land(kind, nth) {
      awaited.delete(`${kind}${nth}`)
      if (wanted[kind] <= nth) set((wanted = { ...wanted, [kind]: nth + 1 }), false)
      const s = stands[kind][nth]
      if (!s) return
      s.shown = true
      s.landed = true
      // It came down by another way, so only the wobble is left.
      s.since = calm ? 0 : performance.now() - (kind === 'capsule' ? 0 : HIT * 1000)
      pose(kind, nth, performance.now())
      shade()
    },
    leave(kind, nth, out) {
      const list = stands[kind], n = list.length ? nth % list.length : 0, s = list[n]
      if (!s) return out.set(0.35 + 0.3 * Math.sin(nth * 2.4), 0.3, 0.9 + 0.5 * Math.cos(nth * 2.4))
      const p = places[s.seat]!
      s.since = 0
      s.shown = false
      s.landed = true
      pose(kind, n, 0)
      shade()
      return out.set(p.x, p.y, p.z)
    },
    each(tell) {
      for (const kind of GIFT_KINDS) stands[kind].forEach((s, nth) => { if (s.shown && s.landed) tell(kind, nth, places[s.seat]!) })
    },
    restore() {
      for (const kind of GIFT_KINDS) stands[kind].forEach((s, nth) => {
        if (awaited.has(`${kind}${nth}`)) return
        s.shown = s.landed = true
        s.since = 0
        pose(kind, nth, 0)
      })
      shade()
    },
    step(now) {
      let busy = false
      for (const kind of GIFT_KINDS) {
        const list = stands[kind]
        for (let nth = 0; nth < list.length; nth++) {
          const s = list[nth]!
          if (!s.since) continue
          busy = true
          const t = (now - s.since) / 1000
          if (t < 0) continue
          if (!s.landed && t >= (kind === 'capsule' ? 0.1 : HIT)) {
            s.landed = true
            const p = places[s.seat]!
            puffs.snow(at.set(p.x, p.y + 0.02, p.z), kind === 'capsule' ? 0.8 : 1)
            landed(kind, nth)
            if (!high) shade()
          }
          if (t > HIT + SETTLE) s.since = 0
          pose(kind, nth, now)
          if (high || !s.since) shade()
        }
      }
      return busy
    },
    get total() {
      return GIFT_KINDS.reduce((n, kind) => n + wanted[kind] - stands[kind].filter((s) => !s.landed).length, 0)
    },
    dispose() {
      for (const kind of GIFT_KINDS) {
        meshes[kind].geometry.dispose()
        meshes[kind].dispose()
      }
      matt.dispose()
      group.removeFromParent()
    },
  }
}
