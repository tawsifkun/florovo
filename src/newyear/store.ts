import { readMyTowns, writeMyTowns } from '../../shared/newyear-rules'
import { local, type Owned } from '../ui/store'

/*
 * What this browser remembers about its towns. The same storage as the garden's, under names of its own.
 */
const TOWNS = 'florovo:towns'
const SEEN = 'florovo:seen'
const DUG = 'florovo:dug:'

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
  const { [id]: _, ...others } = all()
  local.set(SEEN, others)
  const list = readMyTowns(document.cookie)
  if (list.some((town) => town.id === id)) document.cookie = writeMyTowns(list.filter((town) => town.id !== id))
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
