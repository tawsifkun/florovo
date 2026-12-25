import type { Look } from '../../shared/garden'
import { Group } from 'three'
import { buildBowl } from './world/bowl'
import { buildExtra, lightLanterns } from './world/extras'
import { buildFlowers } from './world/flowers'
import { Kit, Paints } from './world/kit'
import { buildLawn } from './world/lawn'
import type { Plot } from './world/layout'
import { buildFixed } from './world/props'
import { buildSign } from './world/sign'
import { buildTree } from './world/tree'
import { buildButterflies, buildVisitor } from './world/visitor'
import type { BuildWorld } from './world.types'

type Part = {
  /** The part is rebuilt when this changes. Null leaves it out. */
  key: (look: Look, plot: Plot) => string | null
  build: (kit: Kit, look: Look, plot: Plot) => ((time: number) => void) | void
}
type Live = { key: string | null; kit?: Kit; tick?: (time: number) => void }

export const buildWorld: BuildWorld = (first, quality, firstName) => {
  const group = new Group(), hideable: Kit['hideable'] = [], blockers: Kit['blockers'] = []
  const paints = new Paints()
  let write: ((name: string) => void) | undefined

  const room = (p: Plot) => `${p.extra} ${p.sign}`
  const parts: Part[] = [
    { key: () => 'fixed', build: buildFixed },
    { key: () => 'butterflies', build: buildButterflies },
    { key: (l) => `${l.bowl} ${l.paint}`, build: (k, l) => buildBowl(k, l.bowl, l.paint) },
    { key: (_, p) => room(p), build: (k, _, p) => buildLawn(k, p) },
    // Only trees that drop petals care what stands on the lawn.
    { key: (l, p) => (l.tree === 'cherry' || l.tree === 'wisteria' ? `${l.tree} ${room(p)}` : l.tree), build: (k, l, p) => buildTree(k, l.tree, p) },
    { key: (l, p) => `${l.flowers} ${room(p)}`, build: (k, l, p) => buildFlowers(k, l.flowers, p) },
    { key: (l) => l.visitor, build: (k, l) => buildVisitor(k, l.visitor) },
    { key: (l) => (l.extra === 'none' ? null : l.extra), build: (k, l) => buildExtra(k, l.extra) },
    { key: (_, p) => (p.sign ? 'sign' : null), build: (k) => { write = buildSign(k) } },
  ]
  const live: Live[] = parts.map(() => ({ key: null }))
  let clock = 0

  const swap = (list: Kit['blockers'], out: Kit['blockers'] | undefined, into: Kit['blockers'] | undefined) => {
    for (const o of out ?? []) list.splice(list.indexOf(o), 1)
    list.push(...(into ?? []))
  }
  function update(look: Look, name?: string) {
    const label = name?.trim() ?? '', plot: Plot = { extra: look.extra, sign: label !== '' }
    lightLanterns(look.sky)
    parts.forEach((part, i) => {
      const key = part.key(look, plot), old = live[i]!
      if (key === old.key) return
      const next: Live = { key }
      if (key !== null) {
        next.kit = new Kit(quality === 'high', paints)
        next.tick = part.build(next.kit, look, plot) || undefined
        group.add(next.kit.group)
      }
      swap(hideable, old.kit?.hideable, next.kit?.hideable)
      swap(blockers, old.kit?.blockers, next.kit?.blockers)
      old.kit?.dispose()
      live[i] = next
    })
    if (label) write?.(label)
    for (const p of live) p.tick?.(clock)
  }
  update(first, firstName)

  return {
    group, hideable, blockers, update,
    tick(time) {
      clock = time
      for (const p of live) p.tick?.(time)
    },
    dispose() {
      for (const p of live) p.kit?.dispose()
      paints.dispose()
      group.removeFromParent()
      hideable.length = blockers.length = 0
    },
  }
}
