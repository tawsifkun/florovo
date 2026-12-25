import { Group, MeshStandardMaterial } from 'three'
import type { TownLook } from '../../../shared/newyear'
import { buildBowl } from '../../scene/world/bowl'
import { Kit, Paints } from '../../scene/world/kit'
import type { Quality, Town } from './types'
import { decoration } from './world/brushes'
import { buildTownExtra } from './world/extras'
import { buildGround } from './world/ground'
import { buildHouses, type Street } from './world/houses'
import { buildLamps, buildStrings, LAMPLIGHT, lit } from './world/lamps'
import { buildTownSign } from './world/sign'
import { buildTower, type Tower } from './world/tower'
import { buildTrees, TREELIGHT } from './world/trees'
import { buildTownVisitor } from './world/visitors'

type Mood = Parameters<Town['setMood']>[0]
/** What a part can do besides standing there. */
type Alive = { tick?(time: number): void; setMood?(mood: Mood): void }
type Part = {
  /** The part is rebuilt when this changes. Null leaves it out. */
  key: (look: TownLook, sign: boolean) => string | null
  build: (kit: Kit, look: TownLook, sign: boolean) => Alive | void
}
type Live = Alive & { key: string | null; kit?: Kit }

export function buildTown(first: TownLook, quality: Quality, firstName?: string): Town {
  const group = new Group(), blockers: Kit['blockers'] = [], paints = new Paints()
  let write: ((name: string) => void) | undefined
  let street: Street = { lights: [], hooks: [] }, tower: Tower | undefined

  // The order counts: snow and strings of bulbs need to know where the windows are.
  const parts: Part[] = [
    { key: (l) => `${l.bowl} ${l.paint}`, build: (k, l) => {
      buildBowl(k, l.bowl, decoration(l.paint))
      // Moonlight alone turns every glaze to blue or mud, so each gives back a little of its own colour.
      const glaze = k.paints.get('glaze', () => new MeshStandardMaterial())
      glaze.emissiveMap = glaze.map
      glaze.emissive.set('#ffffff')
      glaze.emissiveIntensity = 0.12
    } },
    { key: (l) => l.houses, build: (k, l) => { street = buildHouses(k, l.houses) } },
    {
      key: (l) => l.tower,
      build: (k, l) => {
        tower = buildTower(k, l.tower)
        tower.setClock(left)
        return tower
      },
    },
    {
      key: (l, s) => `${l.houses} ${l.tower} ${l.extra} ${l.trees === 'lights'} ${s}`,
      build: (k, l, s) => buildGround(k, l.extra, s, [...LAMPLIGHT, ...street.lights, ...tower!.lights, ...(l.trees === 'lights' ? TREELIGHT : [])]),
    },
    { key: (l) => `${l.houses} ${l.tower}`, build: (k) => buildStrings(k, tower!.hook, street.hooks) },
    { key: () => 'lamps', build: buildLamps },
    { key: (l) => `${l.trees} ${l.houses}`, build: (k, l) => buildTrees(k, l.trees, street.lights) },
    { key: (l) => l.visitor, build: (k, l) => buildTownVisitor(k, l.visitor) },
    { key: (l) => (l.extra === 'none' ? null : l.extra), build: (k, l) => buildTownExtra(k, l.extra) },
    { key: (_, s) => (s ? 'sign' : null), build: (k) => { write = buildTownSign(k) } },
  ]
  const live: Live[] = parts.map(() => ({ key: null }))
  const { uLit, uClock } = lit(new Kit(true, paints))
  let clock = 0, left = 300_000, mood: Mood = 'calm', gifts = 0

  function update(look: TownLook, name?: string) {
    const label = name?.trim() ?? '', sign = label !== ''
    parts.forEach((part, i) => {
      const key = part.key(look, sign), old = live[i]!
      if (key === old.key) return
      const next: Live = { key }
      if (key !== null) {
        const kit = (next.kit = new Kit(quality === 'high', paints)), made = part.build(kit, look, sign)
        if (made) {
          next.tick = made.tick?.bind(made)
          next.setMood = made.setMood?.bind(made)
          if (mood !== 'calm') next.setMood?.(mood)
        }
        group.add(kit.group)
      }
      for (const o of old.kit?.blockers ?? []) blockers.splice(blockers.indexOf(o), 1)
      blockers.push(...(next.kit?.blockers ?? []))
      old.kit?.dispose()
      live[i] = next
    })
    if (label) write?.(label)
    for (const p of live) p.tick?.(clock)
  }
  update(first, firstName)

  return {
    group, blockers, update,
    tick(time) {
      const dt = Math.min(0.1, Math.max(0, time - clock))
      clock = uClock.value = time
      // Half a second for one more window. When many have come at once they follow each other quickly.
      if (uLit.value !== gifts) {
        const step = dt * Math.max(2, Math.abs(gifts - uLit.value) * 1.6)
        uLit.value = uLit.value < gifts ? Math.min(gifts, uLit.value + step) : Math.max(gifts, uLit.value - step)
      }
      for (const p of live) p.tick?.(time)
    },
    setClock(ms) {
      left = ms
      tower?.setClock(ms)
    },
    toll: () => tower?.toll(),
    setLit: (n) => { gifts = Math.min(40, Math.max(0, n)) },
    setMood(next) {
      mood = next
      for (const p of live) p.setMood?.(next)
    },
    dispose() {
      for (const p of live) p.kit?.dispose()
      paints.dispose()
      group.removeFromParent()
      blockers.length = 0
    },
  }
}
