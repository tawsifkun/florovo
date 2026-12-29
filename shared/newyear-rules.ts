/** Checks for the New Year edition, shared by the browser and the Worker. Pure functions, like rules.ts. */

import { MINE, readMine, writeMine } from './garden.ts'
import {
  CAPSULE_CASES, CAPSULE_DAY, FIREWORK_SHAPES, type GiftKind, type GiftStyle, LANTERN_FORMS, LANTERN_PATTERNS, MY_TOWNS, NEW_YEAR,
  type Paper, PAPERS, type Spark, SPARKS, TOWN_LIMITS, TOWN_LOOKS, type TownLook, type TownLookKey,
} from './newyear.ts'
import { record, startOfDay } from './rules.ts'

const DAY = 86_400_000

/** The two moments of a town, as they come where its owner lives. Throws a RangeError if the zone isn't one. */
export const momentsIn = (timeZone: string) => ({ opensAt: startOfDay(NEW_YEAR, timeZone), capsuleAt: startOfDay(CAPSULE_DAY, timeZone) })
/** Capsules are taken for a while after the show too, so nobody has to choose between watching and burying. */
export const buryUntil = (opensAt: number) => opensAt + TOWN_LIMITS.buryDays * DAY
/** When a town is cleared away. */
export const clearedAt = (town: { opensAt: number; capsuleAt: number }, capsules: number) =>
  (capsules > 0 ? town.capsuleAt : town.opensAt) + TOWN_LIMITS.keepDays * DAY

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined => list.find((option) => option === value)
const keyOf = <T extends string>(names: Record<T, unknown>, value: unknown): value is T => typeof value === 'string' && Object.hasOwn(names, value)

export function parseTownLook(value: unknown): TownLook | null {
  const given = record(value)
  if (!given) return null
  const look: Partial<Record<TownLookKey, string>> = {}
  for (const key of Object.keys(TOWN_LOOKS) as TownLookKey[]) {
    const choice = oneOf<string>(TOWN_LOOKS[key], given[key])
    if (!choice) return null
    look[key] = choice
  }
  const options = { time: ['dusk', 'late'], snow: ['none', 'light', 'heavy'], walls: ['rose', 'jade', 'blue'],
    bulbs: ['festive', 'ice'], paper: Object.keys(PAPERS), spark: Object.keys(SPARKS), shape: FIREWORK_SHAPES }
  for (const [key, list] of Object.entries(options)) {
    if (!(key in given)) continue
    const value = oneOf(list, given[key])
    if (!value) return null
    Object.assign(look, { [key]: value })
  }
  return look as TownLook
}

/** The kind and style of a gift, with nothing but known names in it, or null. */
export function parseGift(kind: unknown, value: unknown): GiftStyle | null {
  const given = record(value)
  if (!given) return null
  if (kind === 'firework') {
    const shape = oneOf(FIREWORK_SHAPES, given.shape)
    if (!shape || !keyOf<Spark>(SPARKS, given.main) || !keyOf<Spark>(SPARKS, given.second)) return null
    return { kind, style: { shape, main: given.main, second: given.second } }
  }
  if (kind === 'lantern') {
    const form = oneOf(LANTERN_FORMS, given.form)
    const pattern = oneOf(LANTERN_PATTERNS, given.pattern)
    if (!form || !pattern || !keyOf<Paper>(PAPERS, given.paper)) return null
    return { kind, style: { form, pattern, paper: given.paper } }
  }
  if (kind === 'capsule') {
    const box = oneOf(CAPSULE_CASES, given.case)
    return box ? { kind, style: { case: box } } : null
  }
  return null
}

/** Longest text each kind can hold. */
export const roomFor = (kind: GiftKind) => (kind === 'capsule' ? TOWN_LIMITS.prediction : TOWN_LIMITS.message)

/** This browser's own towns, newest first. The same list as readMine's, in a cookie of its own. */
export const readMyTowns: typeof readMine = (cookies) =>
  readMine(`${MINE}=${new RegExp(`(?:^|;\\s*)${MY_TOWNS}=([^;]*)`).exec(cookies)?.[1] ?? ''}`)
export const writeMyTowns: typeof writeMine = (towns) => writeMine(towns).replace(MINE, MY_TOWNS)
