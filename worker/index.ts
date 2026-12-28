import { recordAction } from './audience.ts'
import { DEFAULT_LOOK, LIMITS, readMine, REVIEW_PAGES, writeMine } from '../shared/garden.ts'
import type { Egg, EggStyle, GardenView, Look, ReviewPage } from '../shared/garden.ts'
import { cleanText, isHoliday, opensAt, parseLook, parseSpot, parseStyle, textProblem, tidyCode } from '../shared/rules.ts'
import { isFile, movedTo, sitesFor } from '../shared/sites.ts'
import { mayVisit, openWithCodes, ownerCodes } from './codes.ts'
import { findGarden } from './gardens.ts'
import type { GardenRow } from './gardens.ts'
import { countOwn, refund, sweepLimits, take, takeOwn } from './limits.ts'
import { sweepTowns, townsApi } from './newyear/api.ts'
import { townPage } from './newyear/page.ts'
import type { TownProblem } from './newyear/words.ts'
import { frontPage, gardenPage, homePage } from './page.ts'
import { prepareSchema } from './schema.ts'
import { gardenId, randomId, randomKey, sameHash, sha256 } from './secrets.ts'
import { langOf, type ProblemName, PROBLEMS } from './words.ts'

export type Env = {
  DB: D1Database
  ASSETS: Fetcher
  /** The site's own domain, or empty while it has none. See shared/sites.ts. */
  ROOT_DOMAIN?: string
}

type EggRow = { id: string; sender: string; message: string; style: string; x: number; y: number; z: number; found: number }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const MAX_BODY = 8 * 1024

/** Where a garden's rows, pages and cookies are. The New Year edition has a place of its own, so the two never mix. */
export type Place = {
  /** Tables, the column of `codes` that points at the other, and the column with the last moment it opens. */
  table: string
  codes: string
  ref: string
  opens: string
  keepDays: number
  api: string
  page: string
  /** What its cookies' names begin with: the owner's key, a friend, and a visitor who has used the codes. */
  key: string
  friend: string
  visit: string
  readMine: typeof readMine
  writeMine: typeof writeMine
}
export const GARDEN: Place = {
  table: 'gardens', codes: 'codes', ref: 'garden_id', opens: 'opens_at', keepDays: LIMITS.keepDays,
  api: '/api/gardens', page: '/g', key: 'garden', friend: 'friend', visit: 'visit', readMine, writeMine,
}

/** An error meant for the person using the site. Its message names a sentence in words.ts. */
class Problem extends Error {
  readonly status: number
  readonly said: ProblemName | TownProblem
  readonly code: string | undefined
  constructor(status: number, said: ProblemName | TownProblem, code?: string) {
    super(said)
    this.said = said
    this.status = status
    this.code = code
  }
}

const problems = {
  noGarden: () => new Problem(404, 'noGarden', 'not_found'),
  noEgg: () => new Problem(404, 'noEgg', 'not_found'),
  notOwner: () => new Problem(403, 'notOwner', 'not_owner'),
  locked: () => new Problem(403, 'locked', 'locked'),
  notOpen: () => new Problem(403, 'notOpen', 'not_open'),
  started: () => new Problem(409, 'started', 'open'),
  closed: () => new Problem(409, 'closed', 'closed'),
  full: () => new Problem(409, 'full', 'full'),
  enough: () => new Problem(409, 'enough', 'enough'),
  taken: () => new Problem(409, 'taken', 'taken'),
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...headers,
    },
  })
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (type !== 'application/json') throw new Problem(415, 'notJson', 'bad_request')

  const chunks: Uint8Array[] = []
  let size = 0
  if (request.body) {
    // Counted as it arrives, because Content-Length can be missing or wrong.
    for await (const chunk of request.body as ReadableStream<Uint8Array>) {
      size += chunk.byteLength
      if (size > MAX_BODY) throw new Problem(413, 'tooBig', 'too_big')
      chunks.push(chunk)
    }
  }
  let body: unknown
  try {
    body = JSON.parse(await new Blob(chunks).text())
  } catch {
    body = null
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new Problem(400, 'badBody', 'bad_request')
  }
  return body as Record<string, unknown>
}

/** Cleans a piece of typed text and refuses it if it's unkind, or empty when `missing` says what should be there. */
function readText(value: unknown, max: number, missing?: ProblemName, keepLines = false): string {
  const text = cleanText(value, max, keepLines)
  if (!text && missing) throw new Problem(400, missing, 'bad_text')
  const problem = textProblem(text)
  if (problem) throw new Problem(400, problem, 'bad_text')
  return text
}

async function requireGarden(env: Env, id: string): Promise<GardenRow> {
  const garden = await findGarden(env, id)
  if (!garden) throw problems.noGarden()
  return garden
}

/**
 * The owner's key comes from the page, or from a cookie that backs it up. Safari clears what a page
 * saves after a week without a visit, but keeps cookies set by the server. A key sent by the page wins.
 */
function sentKey(request: Request, id: string, at = GARDEN): { key: string; from: 'page' | 'cookie' } | undefined {
  const header = request.headers.get('Authorization')
  if (header !== null) {
    const key = /^Bearer ([\w-]{1,128})$/i.exec(header)?.[1]
    return key ? { key, from: 'page' } : undefined
  }
  const key = new RegExp(`(?:^|;\\s*)${at.key}_${id}=([\\w-]{1,128})(?:;|$)`).exec(request.headers.get('Cookie') ?? '')?.[1]
  return key ? { key, from: 'cookie' } : undefined
}

/** Seconds until the garden itself is cleared away. Browsers keep a cookie for 400 days at most. */
const lifetime = (opens: number, at = GARDEN) => Math.min(400 * 86400, Math.max(0, Math.ceil((opens + at.keepDays * DAY - Date.now()) / 1000)))

/** An empty key removes the cookie. */
function keyCookie(id: string, key: string, opens: number, at: Place): string {
  return `${at.key}_${id}=${key}; Path=${at.api}/${id}; Max-Age=${key ? lifetime(opens, at) : 0}; HttpOnly; Secure; SameSite=Lax`
}

/** Tells the garden's page, which never sees the key, that this browser may be the owner's. */
const ownerHint = (id: string, on: boolean, opens: number, at: Place) =>
  keyCookie(id, on ? '1' : '', opens, at).replace(`Path=${at.api}/${id}`, `Path=${at.page}/${id}`)

function setCookies(response: Response, id: string, key: string, opens: number, at = GARDEN): Response {
  response.headers.append('Set-Cookie', keyCookie(id, key, opens, at))
  response.headers.append('Set-Cookie', ownerHint(id, key !== '', opens, at))
  return response
}

/** A visitor's cookie, for the garden's page as well as its API. */
function visitorCookie(response: Response, name: string, value: string, id: string, seconds: number, at = GARDEN): Response {
  for (const path of [`${at.api}/${id}`, `${at.page}/${id}`]) {
    response.headers.append('Set-Cookie', `${name}_${id}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`)
  }
  return response
}

/** Lets the front page say "Go to my garden" even after the browser has cleared what the page saved. */
function remember(response: Response, request: Request, garden: { id: string; name: string }, keep = true, at = GARDEN): Response {
  const list = at.readMine(request.headers.get('Cookie') ?? '')
  const known = list.some((g) => g.id === garden.id)
  if (known === keep) return response
  response.headers.append('Set-Cookie', at.writeMine(keep ? [garden, ...list] : list.filter((g) => g.id !== garden.id)))
  return response
}

async function owns(request: Request, garden: Pick<GardenRow, 'id' | 'key_hash'>, at = GARDEN): Promise<boolean> {
  const sent = sentKey(request, garden.id, at)
  return sent !== undefined && sameHash(await sha256(sent.key), garden.key_hash)
}

async function requireOwner(request: Request, env: Env, id: string): Promise<GardenRow> {
  const garden = await requireGarden(env, id)
  if (!(await owns(request, garden))) throw problems.notOwner()
  return garden
}

/** The owner, once the hunt is on. Checked before any egg is looked up, so an early call learns nothing about eggs. */
async function requireHunt(request: Request, env: Env, id: string): Promise<void> {
  const garden = await requireOwner(request, env, id)
  if (Date.now() < garden.opens_at) throw problems.notOpen()
}

/**
 * Friends have no account, so a cookie that only this garden sees tells how many eggs a browser has hidden. Clearing it
 * starts a new count, which is why each connection and the garden itself have limits too.
 */
function friendOf(request: Request, id: string, at = GARDEN): string | undefined {
  return new RegExp(`(?:^|;\\s*)${at.friend}_${id}=([\\w-]{43})(?:;|$)`).exec(request.headers.get('Cookie') ?? '')?.[1]
}
const friendBucket = (id: string, friend: string) => sha256(`friend|${id}|${friend}`)
export async function eggsFrom(request: Request, env: Env, id: string): Promise<number> {
  const friend = friendOf(request, id)
  return friend ? countOwn(env, await friendBucket(id, friend)) : 0
}

export async function countEggs(env: Env, gardenId: string): Promise<number> {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM eggs WHERE garden_id = ?').bind(gardenId).first<number>('n')) ?? 0
}

async function createGarden(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request)
  const name = readText(body.name, LIMITS.name, 'gardenName')
  const look = parseLook(body.look)
  if (!look) throw new Problem(400, 'look', 'bad_request')
  if (!isHoliday(body.holiday)) throw new Problem(400, 'holiday', 'bad_request')
  let opens: number
  try {
    opens = opensAt(body.holiday, body.tz as string)
  } catch {
    throw new Problem(400, 'timeZone', 'bad_time_zone')
  }
  const now = Date.now()
  if (opens <= now) throw new Problem(400, 'past', 'past')

  const taken = await take(request, env, now, [{ name: 'garden', limit: 20, window: DAY }])
  if (!taken) throw new Problem(429, 'manyGardens', 'slow_down')

  const key = randomKey()
  const keyHash = await sha256(key)
  // Two ids can match, though very rarely. Then it simply tries again.
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await env.DB.prepare(
      `INSERT INTO gardens (id, name, look, holiday, opens_at, closed, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING id`,
    )
      .bind(gardenId(name), name, JSON.stringify(look), body.holiday, opens, keyHash, now)
      .first<{ id: string }>()
    if (row) {
      const lang = langOf(request)
      if (lang !== 'en') await env.DB.prepare('INSERT OR REPLACE INTO languages (garden_id, lang) VALUES (?, ?)').bind(row.id, lang).run()
      await recordAction(env.DB, request, 'garden')
      return remember(setCookies(json({ id: row.id, key }, 201), row.id, key, opens), request, { id: row.id, name })
    }
  }
  throw new Error('No free garden id')
}

/** What anyone with the link may know. */
export function publicView(garden: GardenRow, count: number): GardenView {
  return {
    id: garden.id,
    name: garden.name,
    // Gardens planted before an option existed get its default.
    look: { ...DEFAULT_LOOK, ...(JSON.parse(garden.look) as Partial<Look>) },
    holiday: garden.holiday,
    opensAt: garden.opens_at,
    open: Date.now() >= garden.opens_at,
    closed: garden.closed === 1,
    locked: garden.locked === 1,
    count,
    isOwner: false,
  }
}

async function viewGarden(request: Request, env: Env, id: string): Promise<Response> {
  const garden = await requireGarden(env, id)
  const isOwner = await owns(request, garden)
  if (!isOwner && !mayVisit(request, garden)) throw problems.locked()
  const view = { ...publicView(garden, 0), isOwner }
  // The only place eggs leave the database. Everyone else gets a number.
  if (isOwner && view.open) {
    const { results } = await env.DB.prepare(
      'SELECT id, sender, message, style, x, y, z, found FROM eggs WHERE garden_id = ? ORDER BY created_at, id',
    )
      .bind(id)
      .all<EggRow>()
    view.eggs = results.map(
      (egg): Egg => ({
        id: egg.id,
        from: egg.sender,
        message: egg.message,
        style: JSON.parse(egg.style) as EggStyle,
        spot: { x: egg.x, y: egg.y, z: egg.z },
        found: egg.found === 1,
      }),
    )
    view.count = view.eggs.length
  } else {
    view.count = await countEggs(env, id)
    if (!isOwner) view.mine = await eggsFrom(request, env, id)
  }
  const sent = isOwner ? sentKey(request, id) : undefined
  // The page lost its copy of the key, so hand it back to the browser that proved it owns the garden.
  if (sent?.from === 'cookie') view.key = sent.key
  if (!sent) return json(view)
  const response = json(view)
  return remember(sent.from === 'page' ? setCookies(response, id, sent.key, garden.opens_at) : response, request, garden)
}

/** Throws if the garden can't take an egg from anyone at the moment. */
async function requireRoom(request: Request, env: Env, id: string): Promise<GardenRow> {
  const garden = await requireGarden(env, id)
  if (!mayVisit(request, garden) && !(await owns(request, garden))) throw problems.locked()
  if (Date.now() >= garden.opens_at) throw problems.started()
  if (garden.closed) throw problems.closed()
  if ((await countEggs(env, id)) >= LIMITS.eggs) throw problems.full()
  return garden
}

async function hideEgg(request: Request, env: Env, id: string): Promise<Response> {
  const body = await readBody(request)
  const garden = await requireRoom(request, env, id)
  const from = readText(body.from, LIMITS.from, 'eggFrom')
  const message = readText(body.message, LIMITS.message, 'eggNote', true)
  const style = parseStyle(body.style)
  if (!style) throw new Problem(400, 'eggStyle', 'bad_request')
  const spot = parseSpot(body.spot)
  if (!spot) throw new Problem(400, 'spot', 'bad_spot')

  const now = Date.now()
  // "Already an egg there" gives a little away, so guesses are limited as well as eggs.
  const tries = await take(request, env, now, [{ name: 'try', scope: id, limit: 45, window: HOUR }])
  const eggs = tries && (await take(request, env, now, [
    { name: 'egg', limit: 30, window: HOUR },
    // A whole family or classroom can share one connection.
    { name: 'egg-here', scope: id, limit: 20, window: DAY },
  ]))
  if (!eggs) throw new Problem(429, 'manyEggs', 'slow_down')

  const friend = friendOf(request, id) ?? randomKey()
  const own = await takeOwn(env, await friendBucket(id, friend), LIMITS.each, garden.opens_at)
  if (!own) {
    await refund(env, eggs)
    throw problems.enough()
  }

  // One statement decides everything, so two people hiding at once can't both take the last place or the same spot.
  const row = await env.DB.prepare(
    `INSERT INTO eggs (id, garden_id, sender, message, style, x, y, z, found, created_at)
     SELECT ?1, g.id, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9 FROM gardens g
     WHERE g.id = ?2 AND g.closed = 0 AND g.opens_at > ?9
       AND (SELECT COUNT(*) FROM eggs WHERE garden_id = g.id) < ?10
       AND NOT EXISTS (
         SELECT 1 FROM eggs e WHERE e.garden_id = g.id
         AND (e.x - ?6) * (e.x - ?6) + (e.y - ?7) * (e.y - ?7) + (e.z - ?8) * (e.z - ?8) < ?11
       )
     RETURNING id`,
  )
    .bind(randomId(12), id, from, message, JSON.stringify(style), spot.x, spot.y, spot.z, now, LIMITS.eggs, LIMITS.minGap ** 2)
    .first()
  if (!row) {
    await refund(env, [...eggs, ...own])
    await requireRoom(request, env, id)
    throw problems.taken()
  }
  const response = json({ ok: true, count: await countEggs(env, id) }, 201)
  await recordAction(env.DB, request, 'egg')
  return visitorCookie(response, GARDEN.friend, friend, id, Math.max(0, Math.ceil((garden.opens_at - now) / 1000)))
}

async function changeEgg(request: Request, env: Env, id: string, eggId: string, sql: string): Promise<Response> {
  await requireHunt(request, env, id)
  if (!(await env.DB.prepare(sql).bind(id, eggId).first())) throw problems.noEgg()
  return json({ ok: true })
}

const findEgg = 'UPDATE eggs SET found = 1 WHERE garden_id = ? AND id = ? RETURNING id'
const removeEgg = 'DELETE FROM eggs WHERE garden_id = ? AND id = ? RETURNING id'

/** Changes only what is sent. The eggs are kept somewhere else and nothing here touches them. */
async function changeGarden(request: Request, env: Env, id: string): Promise<Response> {
  await requireOwner(request, env, id)
  const body = await readBody(request)
  const changes: D1PreparedStatement[] = []
  if ('closed' in body) {
    if (typeof body.closed !== 'boolean') throw new Problem(400, 'sayClosed', 'bad_request')
    changes.push(env.DB.prepare('UPDATE gardens SET closed = ? WHERE id = ?').bind(body.closed ? 1 : 0, id))
  }
  if ('look' in body) {
    const look = parseLook(body.look)
    if (!look) throw new Problem(400, 'look', 'bad_request')
    changes.push(env.DB.prepare('UPDATE gardens SET look = ? WHERE id = ?').bind(JSON.stringify(look), id))
  }
  if ('locked' in body) {
    if (typeof body.locked !== 'boolean') throw new Problem(400, 'sayLocked', 'bad_request')
    // A garden can't be locked before it has codes to open it with.
    await ownerCodes(env, id, sentKey(request, id)!.key)
    changes.push(env.DB.prepare('UPDATE codes SET locked = ? WHERE garden_id = ?').bind(body.locked ? 1 : 0, id))
  }
  if (!changes.length) throw new Problem(400, 'noChange', 'bad_request')
  await env.DB.batch(changes)
  return json({ ok: true })
}

async function showCodes(request: Request, env: Env, id: string, fresh: boolean): Promise<Response> {
  await requireOwner(request, env, id)
  return json(await ownerCodes(env, id, sentKey(request, id)!.key, fresh))
}

/** Lets a friend in with the two codes, to a garden or to a town. */
async function enter(request: Request, env: Env, at: Place): Promise<Response> {
  const body = await readBody(request)
  const tries = await take(request, env, Date.now(), [{ name: 'codes', limit: 20, window: HOUR }])
  if (!tries) throw new Problem(429, 'manyTries', 'slow_down')
  const opened = await openWithCodes(env, tidyCode(body.tree), tidyCode(body.access), at)
  if (!opened) throw new Problem(404, 'badCodes', 'bad_codes')
  await refund(env, tries)
  return visitorCookie(json({ id: opened.id }), at.visit, opened.pass, opened.id, lifetime(opened.opens_at, at), at)
}
const visitWithCodes = (request: Request, env: Env) => enter(request, env, GARDEN)

async function deleteGarden(request: Request, env: Env, id: string): Promise<Response> {
  const garden = await requireOwner(request, env, id)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM eggs WHERE garden_id = ?').bind(id),
    env.DB.prepare('DELETE FROM codes WHERE garden_id = ?').bind(id),
    env.DB.prepare('DELETE FROM languages WHERE garden_id = ?').bind(id),
    env.DB.prepare('DELETE FROM gardens WHERE id = ?').bind(id),
  ])
  return remember(setCookies(json({ ok: true }), id, '', garden.opens_at), request, garden, false)
}

async function leaveReview(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request)
  const page = body.page as ReviewPage
  if (!REVIEW_PAGES.includes(page)) throw new Problem(400, 'badBody', 'bad_request')
  const rating = body.rating as number
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Problem(400, 'rating', 'bad_rating')
  const name = readText(body.name, LIMITS.from)
  const message = readText(body.message, LIMITS.review, undefined, true)
  const now = Date.now()
  if (!(await take(request, env, now, [{ name: 'review', limit: 5, window: DAY }]))) throw new Problem(429, 'manyReviews', 'slow_down')
  await env.DB.prepare('INSERT INTO reviews (id, page, rating, name, message, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(randomId(12), page, rating, name, message, langOf(request), now)
    .run()
  return json({ ok: true }, 201)
}

type Handler = (request: Request, env: Env, id: string, eggId: string) => Promise<Response>
export type Route = { path: RegExp; methods: Record<string, Handler> }
const ROUTES: Route[] = [
  { path: /^\/api\/gardens$/, methods: { POST: createGarden } },
  { path: /^\/api\/visit$/, methods: { POST: visitWithCodes } },
  { path: /^\/api\/reviews$/, methods: { POST: leaveReview } },
  {
    path: /^\/api\/gardens\/([a-z0-9-]+)\/codes$/,
    methods: { GET: (request, env, id) => showCodes(request, env, id, false), POST: (request, env, id) => showCodes(request, env, id, true) },
  },
  { path: /^\/api\/gardens\/([a-z0-9-]+)$/, methods: { GET: viewGarden, PATCH: changeGarden, DELETE: deleteGarden } },
  { path: /^\/api\/gardens\/([a-z0-9-]+)\/eggs$/, methods: { POST: hideEgg } },
  {
    path: /^\/api\/gardens\/([a-z0-9-]+)\/eggs\/([a-z0-9]+)$/,
    methods: { DELETE: (request, env, id, eggId) => changeEgg(request, env, id, eggId, removeEgg) },
  },
  {
    path: /^\/api\/gardens\/([a-z0-9-]+)\/eggs\/([a-z0-9]+)\/found$/,
    methods: { POST: (request, env, id, eggId) => changeEgg(request, env, id, eggId, findEgg) },
  },
]

type Sentences = Record<keyof typeof PROBLEMS, Partial<Record<ProblemName | TownProblem, string>>>
async function api(request: Request, env: Env, path: string, routes = ROUTES, words: Sentences = PROBLEMS): Promise<Response> {
  const say = words[langOf(request)]
  try {
    for (const route of routes) {
      const match = route.path.exec(path)
      if (!match) continue
      const handler = Object.hasOwn(route.methods, request.method) ? route.methods[request.method] : undefined
      if (!handler) {
        return json({ error: say.badMethod, code: 'bad_method' }, 405, {
          Allow: Object.keys(route.methods).join(', '),
        })
      }
      await prepareSchema(env.DB)
      return await handler(request, env, match[1] ?? '', match[2] ?? '')
    }
    return json({ error: say.nothing, code: 'not_found' }, 404)
  } catch (error) {
    if (error instanceof Problem) return json({ error: say[error.said], code: error.code }, error.status)
    console.error(error)
    return json({ error: say.server, code: 'server' }, 500)
  }
}

/** Clears away gardens whose hunt opened more than LIMITS.keepDays ago, with their eggs. */
async function sweep(env: Env, now: number): Promise<void> {
  await prepareSchema(env.DB)
  const cutoff = now - LIMITS.keepDays * DAY
  await env.DB.batch([
    env.DB.prepare('DELETE FROM eggs WHERE garden_id IN (SELECT id FROM gardens WHERE opens_at < ?)').bind(cutoff),
    env.DB.prepare('DELETE FROM codes WHERE garden_id IN (SELECT id FROM gardens WHERE opens_at < ?)').bind(cutoff),
    env.DB.prepare('DELETE FROM languages WHERE garden_id IN (SELECT id FROM gardens WHERE opens_at < ?)').bind(cutoff),
    env.DB.prepare('DELETE FROM gardens WHERE opens_at < ?').bind(cutoff),
  ])
  await sweepTowns(env, now)
  await sweepLimits(env, now)
}

/** What worker/newyear shares with the garden. */
export { api, enter, friendBucket, friendOf, json, lifetime, owns, Problem, problems, readBody, readText, remember, sentKey, setCookies, visitorCookie }

/** Not kept by browsers: where the bare domain leads changes with the season. */
const sendTo = (address: string) =>
  new Response(null, { status: 302, headers: { Location: address, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { pathname } = url
    if (/^\/api\/(?:towns(?:\/|$)|visit-town$)/.test(pathname)) return townsApi(request, env, pathname)
    if (pathname === '/api' || pathname.startsWith('/api/')) return api(request, env, pathname)
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request)

    const sites = sitesFor(env.ROOT_DOMAIN, url)
    // Keep the static information page outside seasonal app routing.
    if (pathname === '/about' || pathname === '/about/' || pathname === '/about/index.html') {
      if (pathname !== '/about/' || (sites?.here && url.hostname !== env.ROOT_DOMAIN)) {
        return Response.redirect(new URL('/about/', sites?.here ? `https://${env.ROOT_DOMAIN}` : url.origin).href, 301)
      }
      const info = await env.ASSETS.fetch(request)
      if (!sites || sites.here) return info
      const preview = new Response(info.body, info)
      preview.headers.set('X-Robots-Tag', 'noindex')
      return preview
    }
    const address = sites && movedTo(sites, url, Date.now())
    if (address) return sendTo(address)
    let page: Response
    if (pathname === '/' && url.hostname === 'florovo.app' && sites?.here === 'front') page = await townPage(request, env)
    else if (pathname.startsWith('/g/')) page = await gardenPage(request, env)
    else if (/^\/newyear(?:\/|$)/.test(pathname)) page = await townPage(request, env)
    else if (pathname === '/es' || pathname === '/pt') page = await frontPage(request, env, pathname === '/es' ? 'es' : 'pt')
    else if (sites?.here === 'easter' && !isFile(pathname)) page = await homePage(request, env)
    else page = await env.ASSETS.fetch(request)
    // There is no such file, so the garden's page came instead, and this isn't its address.
    if ((sites?.here === 'newyear' || sites?.here === 'front') && page.headers.get('Content-Type')?.startsWith('text/html') && isFile(pathname)) return sendTo(`${url.origin}/`)
    if (!sites || sites.here) return page
    // The site has a domain and this isn't it, so it's workers.dev or a preview. It works, but search engines should list the real one.
    page = new Response(page.body, page)
    page.headers.set('X-Robots-Tag', 'noindex')
    return page
  },
  async scheduled(_controller, env) {
    await sweep(env, Date.now())
  },
} satisfies ExportedHandler<Env>
