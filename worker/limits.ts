import type { Env } from './index.ts'
import { randomKey, sha256 } from './secrets.ts'

const DAY = 24 * 3_600_000

type Limit = {
  name: string
  /** Counts separately for each scope, e.g. per garden. */
  scope?: string
  limit: number
  window: number
}

/**
 * The salt for today's address hashes. It's random and deleted within a day or so, after which nobody, us included,
 * can work out which address a row came from.
 */
let today: { day: number; salt: string } | undefined
async function dailySalt(env: Env, now: number): Promise<string> {
  const day = Math.floor(now / DAY)
  if (today?.day === day) return today.salt
  await env.DB.prepare('INSERT INTO salts (day, salt) VALUES (?, ?) ON CONFLICT (day) DO NOTHING').bind(day, randomKey()).run()
  const salt = await env.DB.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first<string>('salt')
  if (!salt) throw new Error('No salt for today')
  today = { day, salt }
  return salt
}

/** One connection. An IPv6 home gets a whole /64, so only that half counts. */
function network(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (!ip.includes(':')) return ip
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1)
  const [head = '', tail = ''] = ip.split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const zeros = Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0')
  return [...start, ...zeros, ...end].slice(0, 4).join(':')
}

/** Uses one from each limit and returns the buckets for refund(), or null, using none, if any has run out. */
export async function take(request: Request, env: Env, now: number, limits: Limit[]): Promise<string[] | null> {
  const salt = await dailySalt(env, now)
  const ip = network(request)
  const counted = await Promise.all(
    limits.map(async ({ name, scope = '', limit, window }) => {
      const slot = Math.floor(now / window)
      return { bucket: await sha256([salt, name, scope, slot, ip].join('|')), limit, expires: (slot + 1) * window }
    }),
  )
  const results = await env.DB.batch<{ n: number }>(
    counted.map(({ bucket, expires }) =>
      env.DB.prepare(
        'INSERT INTO hits (bucket, n, expires) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET n = n + 1 RETURNING n',
      ).bind(bucket, expires),
    ),
  )
  const buckets = counted.map(({ bucket }) => bucket)
  if (results.every((result, i) => result.results[0]!.n <= counted[i]!.limit)) return buckets
  await refund(env, buckets)
  return null
}

/** Counts towards a limit that belongs to one browser rather than one connection. Returns its bucket for refund(), or null if it has run out. */
export async function takeOwn(env: Env, bucket: string, limit: number, expires: number): Promise<string[] | null> {
  const n = await env.DB.prepare('INSERT INTO hits (bucket, n, expires) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(bucket, expires)
    .first<number>('n')
  if (n! <= limit) return [bucket]
  await refund(env, [bucket])
  return null
}
export const countOwn = async (env: Env, bucket: string): Promise<number> =>
  (await env.DB.prepare('SELECT n FROM hits WHERE bucket = ?').bind(bucket).first<number>('n')) ?? 0

export async function refund(env: Env, buckets: string[]): Promise<void> {
  await env.DB.batch(buckets.map((bucket) => env.DB.prepare('UPDATE hits SET n = n - 1 WHERE bucket = ?').bind(bucket)))
}

export async function sweepLimits(env: Env, now: number): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM hits WHERE expires <= ?').bind(now),
    env.DB.prepare('DELETE FROM salts WHERE day < ?').bind(Math.floor(now / DAY)),
  ])
}
