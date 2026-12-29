import { recordAction } from '../audience.ts'
import { TOWN_LIMITS } from '../../shared/newyear.ts'
import { buryUntil, momentsIn, parseGift, parseTownLook, roomFor } from '../../shared/newyear-rules.ts'
import { mayVisit, ownerCodes } from '../codes.ts'
import {
  api, enter, friendBucket, friendOf, json, lifetime, owns, Problem, problems, readBody, readText, remember, sentKey, setCookies, visitorCookie,
} from '../index.ts'
import type { Env, Route } from '../index.ts'
import { refund, take } from '../limits.ts'
import { gardenId, randomId, randomKey, sha256 } from '../secrets.ts'
import { langOf } from '../words.ts'
import { countGifts, findTown, friendMark, groupOf, OWNER, refusal, roomIn, TOWN, type TownRow, viewOf } from './town.ts'
import { TOWN_PROBLEMS } from './words.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR

const UNSEEN = /\p{Default_Ignorable_Code_Point}/gu
/** Characters nobody can see could hide a link or an insult from the filter, or make a gift that looks empty. So the text has to pass without them too. */
function readPlain(...[value, ...rest]: Parameters<typeof readText>): string {
  if (typeof value === 'string') readText(value.replace(UNSEEN, ''), ...rest)
  return readText(value, ...rest)
}

async function requireTown(env: Env, id: string): Promise<TownRow> {
  const town = await findTown(env, id)
  if (!town) throw problems.noGarden()
  return town
}

async function requireOwner(request: Request, env: Env, id: string): Promise<TownRow> {
  const town = await requireTown(env, id)
  if (!(await owns(request, town, TOWN))) throw problems.notOwner()
  return town
}

/** Whose gifts are this browser's own. Throws if it may not see the town at all. */
async function requireMark(request: Request, town: TownRow): Promise<string> {
  if (await owns(request, town, TOWN)) return OWNER
  if (!mayVisit(request, town, TOWN)) throw problems.locked()
  return friendMark(request, town.id)
}

async function createTown(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request)
  const name = readPlain(body.name, TOWN_LIMITS.name, 'gardenName')
  const look = parseTownLook(body.look)
  if (!look) throw new Problem(400, 'look', 'bad_request')
  let moments: ReturnType<typeof momentsIn>
  try {
    moments = momentsIn(body.tz as string)
  } catch {
    throw new Problem(400, 'timeZone', 'bad_time_zone')
  }
  const now = Date.now()
  if (moments.opensAt <= now) throw new Problem(400, 'past', 'past')
  // Phone networks put thousands of people behind one address, and all of this happens in a few days.
  if (!(await take(request, env, now, [{ name: 'town', limit: 100, window: DAY }]))) throw new Problem(429, 'manyGardens', 'slow_down')

  const key = randomKey()
  const keyHash = await sha256(key)
  // Two ids can match, though very rarely. Then it simply tries again.
  for (let attempt = 0; attempt < 4; attempt++) {
    const town = await env.DB.prepare(
      `INSERT INTO towns (id, name, look, lang, opens_at, capsule_at, closed, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING id, name`,
    )
      .bind(gardenId(name), name, JSON.stringify(look), langOf(request), moments.opensAt, moments.capsuleAt, keyHash, now)
      .first<{ id: string; name: string }>()
    if (town) await recordAction(env.DB, request, 'town')
    if (town) return remember(setCookies(json({ id: town.id, key }, 201), town.id, key, moments.capsuleAt, TOWN), request, town, true, TOWN)
  }
  throw new Error('No free town id')
}

async function viewTown(request: Request, env: Env, id: string): Promise<Response> {
  const town = await requireTown(env, id)
  const mark = await requireMark(request, town)
  const view = await viewOf(env, town, mark)
  if (mark !== OWNER) return json(view)
  const sent = sentKey(request, id, TOWN)!
  // The page lost its copy of the key, so hand it back to the browser that proved it owns the town.
  if (sent.from === 'cookie') view.key = sent.key
  // A year is longer than some browsers keep a cookie, so each visit starts its time again.
  return remember(setCookies(json(view), id, sent.key, town.capsule_at, TOWN), request, town, true, TOWN)
}

async function sendGift(request: Request, env: Env, id: string): Promise<Response> {
  const body = await readBody(request)
  const town = await requireTown(env, id)
  const before = await requireMark(request, town)
  const isOwner = before === OWNER
  const gift = parseGift(body.kind, body.style)
  if (!gift) throw new Problem(400, 'eggStyle', 'bad_request')
  const group = groupOf(gift.kind)
  const { tally } = await countGifts(env, town, before, Date.now())
  const refused = refusal(town, group, tally, isOwner, Date.now())
  if (refused) throw refused
  const from = readPlain(body.from, TOWN_LIMITS.from, 'eggFrom')
  const message = readPlain(body.message, roomFor(gift.kind), 'eggNote', true)

  const room = roomIn(group, isOwner)
  // The owner has a few capsules and no more, so only friends are counted by connection.
  const taken = isOwner ? [] : await take(request, env, Date.now(), [
    // High, because a phone network can put a whole city behind one connection on New Year's Eve.
    { name: 'gift', limit: 200, window: HOUR },
    // A whole family or party can share one connection, so it can fill a third of a town.
    { name: `${group}-here`, scope: id, limit: Math.ceil(room.all / 3), window: DAY },
  ])
  if (!taken) throw new Problem(429, 'manyEggs', 'slow_down')

  const friend = friendOf(request, id, TOWN) ?? randomKey()
  const mark = isOwner ? OWNER : await friendBucket(id, friend)
  // Read as late as possible, so a gift that was on its way at midnight doesn't arrive after it.
  const now = Date.now()
  // Capsules are taken for a while longer, as if midnight came that much later.
  const deadline = group === 'sky' ? now : now - buryUntil(0)
  // One statement decides everything, so two people sending at once can't both take the last place.
  const row = await env.DB.prepare(
    `INSERT INTO gifts (id, town_id, kind, style, sender, message, friend, created_at)
     SELECT ?1, t.id, ?3, ?4, ?5, ?6, ?7, ?8 FROM towns t
     WHERE t.id = ?2 AND t.opens_at > ?9 AND (t.closed = 0 OR ?7 = '${OWNER}')
       AND (SELECT COUNT(*) FROM gifts WHERE town_id = t.id AND (kind = 'capsule') = (?3 = 'capsule')) < ?10
       AND (SELECT COUNT(*) FROM gifts WHERE town_id = t.id AND (kind = 'capsule') = (?3 = 'capsule') AND friend = ?7) < ?11
     RETURNING id`,
  )
    .bind(randomId(12), id, gift.kind, JSON.stringify(body.showSender === true ? { ...gift.style, showSender: true } : gift.style), from, message, mark, now, deadline, room.all, room.each)
    .first()
  if (!row) {
    if (taken.length) await refund(env, taken)
    const latest = await requireTown(env, id)
    throw refusal(latest, group, (await countGifts(env, latest, mark, now)).tally, isOwner, now) ?? problems.full()
  }
  const { counts, left } = await countGifts(env, town, mark, now)
  const response = json({ ok: true, counts, left }, 201)
  await recordAction(env.DB, request, gift.kind)
  // It outlasts midnight, so the show can point out this friend's own fireworks.
  return isOwner ? response : visitorCookie(response, TOWN.friend, friend, id, lifetime(town.capsule_at, TOWN), TOWN)
}

/**
 * Only what has opened can be removed. Until everything has, one answer covers a gift that's still closed and one that
 * doesn't exist, so asking teaches nothing.
 */
async function removeGift(request: Request, env: Env, id: string, giftId: string): Promise<Response> {
  const town = await requireOwner(request, env, id)
  const now = Date.now()
  if (now < town.opens_at) throw problems.notOpen()
  const allOpen = now >= town.capsule_at
  const removed = await env.DB.prepare(`DELETE FROM gifts WHERE town_id = ? AND id = ? AND (kind != 'capsule' OR ?) RETURNING id`)
    .bind(id, giftId, allOpen ? 1 : 0)
    .first()
  if (!removed) throw allOpen ? problems.noEgg() : problems.notOpen()
  return json({ ok: true })
}

/** Changes only what is sent. The gifts are kept somewhere else and nothing here touches them. */
async function changeTown(request: Request, env: Env, id: string): Promise<Response> {
  await requireOwner(request, env, id)
  const body = await readBody(request)
  const changes: D1PreparedStatement[] = []
  if ('name' in body) {
    const name = readPlain(body.name, TOWN_LIMITS.name, 'gardenName')
    changes.push(env.DB.prepare('UPDATE towns SET name = ? WHERE id = ?').bind(name, id))
  }
  if ('closed' in body) {
    if (typeof body.closed !== 'boolean') throw new Problem(400, 'sayClosed', 'bad_request')
    changes.push(env.DB.prepare('UPDATE towns SET closed = ? WHERE id = ?').bind(body.closed ? 1 : 0, id))
  }
  if ('look' in body) {
    const look = parseTownLook(body.look)
    if (!look) throw new Problem(400, 'look', 'bad_request')
    changes.push(env.DB.prepare('UPDATE towns SET look = ? WHERE id = ?').bind(JSON.stringify(look), id))
  }
  if ('locked' in body) {
    if (typeof body.locked !== 'boolean') throw new Problem(400, 'sayLocked', 'bad_request')
    // A town can't be locked before it has codes to open it with.
    await ownerCodes(env, id, sentKey(request, id, TOWN)!.key, false, TOWN)
    changes.push(env.DB.prepare('UPDATE town_codes SET locked = ? WHERE town_id = ?').bind(body.locked ? 1 : 0, id))
  }
  if (!changes.length) throw new Problem(400, 'noChange', 'bad_request')
  await env.DB.batch(changes)
  return json({ ok: true })
}

async function showCodes(request: Request, env: Env, id: string, fresh: boolean): Promise<Response> {
  await requireOwner(request, env, id)
  return json(await ownerCodes(env, id, sentKey(request, id, TOWN)!.key, fresh, TOWN))
}

async function deleteTown(request: Request, env: Env, id: string): Promise<Response> {
  const town = await requireOwner(request, env, id)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM gifts WHERE town_id = ?').bind(id),
    env.DB.prepare('DELETE FROM town_codes WHERE town_id = ?').bind(id),
    env.DB.prepare('DELETE FROM towns WHERE id = ?').bind(id),
  ])
  return remember(setCookies(json({ ok: true }), id, '', town.capsule_at, TOWN), request, town, false, TOWN)
}

async function login(request: Request, env: Env): Promise<Response> {
  if (!(await take(request, env, Date.now(), [{ name: 'town-login', limit: 12, window: 600000 }]))) {
    throw new Problem(429, 'manyGardens', 'slow_down')
  }
  const { key } = await readBody(request)
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw problems.notOwner()
  const town = await env.DB.prepare('SELECT id, name, capsule_at FROM towns WHERE key_hash = ?')
    .bind(await sha256(key)).first<Pick<TownRow, 'id' | 'name' | 'capsule_at'>>()
  if (!town) throw problems.notOwner()
  return remember(setCookies(json({ id: town.id, name: town.name }), town.id, key, town.capsule_at, TOWN), request, town, true, TOWN)
}

const ROUTES: Route[] = [
  { path: /^\/api\/towns\/owner\/login$/, methods: { POST: login } },
  { path: /^\/api\/towns$/, methods: { POST: createTown } },
  { path: /^\/api\/visit-town$/, methods: { POST: (request, env) => enter(request, env, TOWN) } },
  {
    path: /^\/api\/towns\/([a-z0-9-]+)\/codes$/,
    methods: { GET: (request, env, id) => showCodes(request, env, id, false), POST: (request, env, id) => showCodes(request, env, id, true) },
  },
  { path: /^\/api\/towns\/([a-z0-9-]+)$/, methods: { GET: viewTown, PATCH: changeTown, DELETE: deleteTown } },
  { path: /^\/api\/towns\/([a-z0-9-]+)\/gifts$/, methods: { POST: sendGift } },
  { path: /^\/api\/towns\/([a-z0-9-]+)\/gifts\/([a-z0-9]+)$/, methods: { DELETE: removeGift } },
]

export const townsApi = (request: Request, env: Env, path: string) => api(request, env, path, ROUTES, TOWN_PROBLEMS)

/** Clears away towns whose last opening was more than TOWN_LIMITS.keepDays ago: midnight, or the capsules if there are any. */
export async function sweepTowns(env: Env, now: number): Promise<void> {
  const cutoff = now - TOWN_LIMITS.keepDays * DAY
  const old = `SELECT id FROM towns t WHERE opens_at < ?1
    AND (capsule_at < ?1 OR NOT EXISTS (SELECT 1 FROM gifts g WHERE g.town_id = t.id AND g.kind = 'capsule'))`
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM gifts WHERE town_id IN (${old})`).bind(cutoff),
    env.DB.prepare(`DELETE FROM town_codes WHERE town_id IN (${old})`).bind(cutoff),
    env.DB.prepare(`DELETE FROM towns WHERE id IN (${old})`).bind(cutoff),
  ])
}
