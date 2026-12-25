import { type Counts, DEFAULT_TOWN, type TownLook } from '../../shared/newyear'
import { parseTownLook, readMyTowns, writeMyTowns } from '../../shared/newyear-rules'
import { local, type Owned } from '../ui/store'

/*
 * What this browser remembers about its towns. The same storage as the garden's, under names of its own.
 */
const TOWNS = 'florovo:towns'
const SEEN = 'florovo:seen'
const DUG = 'florovo:dug:'
const LEFT = 'florovo:left:'

/** Newest first. */
function ownedTowns(): Owned[] {
  const list = local.get<Owned[]>(TOWNS)
  return Array.isArray(list) ? list.filter((town) => typeof town?.id === 'string' && typeof town.key === 'string') : []
}
export const ownedTown = (id: string) => ownedTowns().find((town) => town.id === id)

/** Every town this browser is known to own, newest first, including ones only the server's cookie still remembers. */
export function myTowns(): { id: string; name: string }[] {
  const saved = ownedTowns()
  return [...saved, ...readMyTowns(document.cookie).filter((town) => !saved.some(({ id }) => id === town.id))]
}
export function saveTown(town: Owned) {
  local.set(TOWNS, [town, ...ownedTowns().filter(({ id }) => id !== town.id)])
}
export function forgetTown(id: string) {
  local.set(TOWNS, ownedTowns().filter((town) => town.id !== id))
  local.remove(DUG + id)
  local.remove(LEFT + id)
  const { [id]: _, ...others } = all()
  local.set(SEEN, others)
  const list = readMyTowns(document.cookie)
  if (list.some((town) => town.id === id)) document.cookie = writeMyTowns(list.filter((town) => town.id !== id))
}

/** A town as its owner last saw it, so the front page can have it standing there when they come back. */
export type Left = { look: TownLook; counts: Counts }
export const saveLeft = (id: string, left: Left) => local.set(LEFT + id, left)
export function leftAs(id: string): Left | undefined {
  const left = local.get<Left>(LEFT + id)
  // Saved by an older version, it may lack the newer choices.
  const look = left && parseTownLook({ ...DEFAULT_TOWN, ...left.look })
  const number = (n: unknown) => (typeof n === 'number' && n > 0 ? n : 0)
  return look ? { look, counts: { firework: number(left.counts?.firework), lantern: number(left.counts?.lantern), capsule: number(left.counts?.capsule) } } : undefined
}

/** How far this browser has come with a town's wishes: `seen` once midnight has been watched or skipped, `read` once there is nothing new left in it. */
export type Progress = '' | 'seen' | 'read'
const all = () => local.get<Record<string, Progress>>(SEEN) ?? {}
export const progressOf = (id: string): Progress => all()[id] ?? ''
export const saveProgress = (id: string, progress: Progress) => local.set(SEEN, { ...all(), [id]: progress })

/** Capsules already opened here, by town, so nobody has to dig them all up again after a reload. */
export const dug = (id: string): string[] => {
  const list = local.get<string[]>(DUG + id)
  return Array.isArray(list) ? list : []
}
export const saveDug = (id: string, capsules: string[]) => local.set(DUG + id, capsules)
