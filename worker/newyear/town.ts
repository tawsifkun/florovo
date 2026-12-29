import { type Counts, DEFAULT_TOWN, type Gift, type GiftKind, type GiftStyle, type SkyGift, TOWN_LIMITS, type TownLook, type TownView } from '../../shared/newyear.ts'
import { buryUntil, readMyTowns, writeMyTowns } from '../../shared/newyear-rules.ts'
import { friendBucket, friendOf, Problem, problems } from '../index.ts'
import type { Env, Place } from '../index.ts'

/** Where a town's rows, pages and cookies are, for the helpers it shares with the garden. */
export const TOWN: Place = {
  table: 'towns', codes: 'town_codes', ref: 'town_id',
  // A capsule may still be buried, so everything that must outlive the town lasts as if one had been.
  opens: 'capsule_at', keepDays: TOWN_LIMITS.keepDays,
  api: '/api/towns', page: '/newyear/t',
  key: 'town', friend: 'town-friend', visit: 'town-visit',
  readMine: readMyTowns, writeMine: writeMyTowns,
}

export type TownRow = {
  id: string
  name: string
  look: string
  /** The language it was made in. */
  lang: string
  opens_at: number
  capsule_at: number
  closed: number
  key_hash: string
  /** Only people who have used the codes may visit. */
  locked: number
  /** What such a visitor's cookie must hold. */
  pass: string | null
}

export function findTown(env: Env, id: string): Promise<TownRow | null> {
  return env.DB.prepare('SELECT t.*, COALESCE(c.locked, 0) AS locked, c.pass FROM towns t LEFT JOIN town_codes c ON c.town_id = t.id WHERE t.id = ?')
    .bind(id)
    .first<TownRow>()
}

/** Marks what the owner buried. Friends' marks are hashes, so none can be this. */
export const OWNER = 'owner'

/** What this browser's gifts are marked with, or nothing if it hasn't sent any. */
export async function friendMark(request: Request, id: string): Promise<string> {
  const friend = friendOf(request, id, TOWN)
  return friend ? friendBucket(id, friend) : ''
}

/** Fireworks and lanterns share one set of limits, capsules have another. */
export type Group = 'sky' | 'capsules'
export const groupOf = (kind: GiftKind): Group => (kind === 'capsule' ? 'capsules' : 'sky')

/** How many of a group fit in a town, and how many of them one person can send. */
export const roomIn = (group: Group, isOwner: boolean) =>
  group === 'sky'
    ? { all: TOWN_LIMITS.sky, each: isOwner ? 0 : TOWN_LIMITS.eachSky }
    : { all: TOWN_LIMITS.capsules, each: isOwner ? TOWN_LIMITS.ownCapsules : TOWN_LIMITS.eachCapsules }

type Tally = Record<Group, { all: number; own: number }>

/** Why this browser can't send one of these now, or null if it can. The database checks it all again as it saves the gift. */
export function refusal(town: TownRow, group: Group, tally: Tally, isOwner: boolean, now: number): Problem | null {
  if (group === 'sky' && isOwner) return new Problem(403, 'ownerSky', 'owner')
  if (group === 'sky' && now >= town.opens_at) return problems.started()
  if (group === 'capsules' && now >= buryUntil(town.opens_at)) return new Problem(409, 'tooLate', 'too_late')
  if (town.closed && !isOwner) return problems.closed()
  const room = roomIn(group, isOwner)
  if (tally[group].all >= room.all) return group === 'sky' ? problems.full() : new Problem(409, 'capsulesFull', 'full')
  if (tally[group].own < room.each) return null
  return group === 'sky' ? problems.enough() : new Problem(409, isOwner ? 'ownEnough' : 'capsulesEnough', 'enough')
}

type CountRow = { kind: GiftKind; n: number; own: number }
const counting = (env: Env, id: string, mark: string) =>
  env.DB.prepare('SELECT kind, COUNT(*) AS n, SUM(friend = ?2) AS own FROM gifts WHERE town_id = ?1 GROUP BY kind').bind(id, mark)

/** All that anyone may know about a town's gifts before they open. */
function countUp(town: TownRow, rows: CountRow[], mark: string, now: number) {
  const isOwner = mark === OWNER
  const counts: Counts = { firework: 0, lantern: 0, capsule: 0 }
  const tally: Tally = { sky: { all: 0, own: 0 }, capsules: { all: 0, own: 0 } }
  for (const { kind, n, own } of rows) {
    counts[kind] = n
    tally[groupOf(kind)].all += n
    tally[groupOf(kind)].own += own
  }
  const left = (group: Group) => {
    const room = roomIn(group, isOwner)
    return refusal(town, group, tally, isOwner, now) ? 0 : Math.min(room.all - tally[group].all, room.each - tally[group].own)
  }
  return { counts, tally, left: { sky: left('sky'), capsules: left('capsules') } }
}

/** `mark` is a friend's, or OWNER for someone who has proved it. */
export async function countGifts(env: Env, town: TownRow, mark: string, now: number) {
  return countUp(town, (await counting(env, town.id, mark).all<CountRow>()).results, mark, now)
}

type GiftRow = { id: string; kind: GiftKind; style: string; sender: string; message: string; mine: number }
const styled = ({ kind, style }: GiftRow) => {
  const parsed = JSON.parse(style)
  delete parsed.showSender
  return { kind, style: parsed } as GiftStyle
}

/** What one person may know about a town at this moment, and the only place where gifts leave the database. */
export async function viewOf(env: Env, town: TownRow, mark: string): Promise<TownView> {
  const now = Date.now()
  const isOwner = mark === OWNER
  const open = now >= town.opens_at
  const capsulesOpen = open && now >= town.capsule_at

  const questions = [counting(env, town.id, mark)]
  if (open && isOwner) {
    questions.push(
      env.DB.prepare(`SELECT id, kind, style, sender, message FROM gifts WHERE town_id = ? AND (kind != 'capsule' OR ?) ORDER BY created_at, id`)
        .bind(town.id, capsulesOpen ? 1 : 0),
    )
  } else if (open) {
    questions.push(
      env.DB.prepare(`SELECT kind, style, friend = ? AS mine FROM gifts WHERE town_id = ? AND kind != 'capsule' ORDER BY created_at, id`).bind(mark, town.id),
    )
  }
  // Prior clients promised sealed names. Only gifts with the new notice opt in to early attribution.
  if (isOwner) questions.push(env.DB.prepare(`SELECT kind, sender AS "from" FROM gifts
    WHERE town_id = ? AND (json_extract(style, '$.showSender') = 1 OR (kind != 'capsule' AND ?) OR ?)
    ORDER BY created_at, id`).bind(town.id, open ? 1 : 0, capsulesOpen ? 1 : 0))
  const results = await env.DB.batch(questions)
  const [counted, opened] = results
  const { counts, left } = countUp(town, counted!.results as CountRow[], mark, now)

  const view: TownView = {
    id: town.id,
    name: town.name,
    // Towns made before an option existed get its default.
    look: { ...DEFAULT_TOWN, ...(JSON.parse(town.look) as Partial<TownLook>) },
    opensAt: town.opens_at,
    capsuleAt: town.capsule_at,
    now,
    open,
    capsulesOpen,
    closed: town.closed === 1,
    locked: town.locked === 1,
    counts,
    isOwner,
    left,
  }
  if (isOwner && results.at(-1)!.results.length) view.senders = results.at(-1)!.results as TownView['senders']
  const rows = (open ? opened!.results : []) as GiftRow[]
  if (open && isOwner) {
    const gifts = rows.map((row): Gift => ({ ...styled(row), id: row.id, from: row.sender, message: row.message }))
    view.gifts = gifts.filter((gift) => gift.kind !== 'capsule')
    if (capsulesOpen) view.capsules = gifts.filter((gift) => gift.kind === 'capsule')
  } else if (open) {
    view.sky = rows.map((row): SkyGift => (row.mine ? { ...styled(row), mine: true } : styled(row)))
  }
  return view
}
