import { codeOf, randomId, randomKey, sameHash, sha256 } from './secrets.ts'
import type { Codes } from '../shared/garden.ts'
import type { GardenRow } from './gardens.ts'
import { GARDEN } from './index.ts'
import type { Env } from './index.ts'

/**
 * The two codes let a friend in as a visitor, never as the owner.
 * The tree code finds the garden. The access code is worked out from the owner's key, so the database holds only its
 * hash and the owner can still see it again on any device that has the key.
 */
const accessCode = (key: string, version: number) => codeOf(key, `access code ${version}`)
const hashOf = (id: string, access: string) => sha256(`${id}|${access}`)

/** The garden's codes, made the first time they're asked for. `fresh` replaces them, and everyone who used the old ones must ask again. */
export async function ownerCodes(env: Env, id: string, key: string, fresh = false, at = GARDEN): Promise<Codes> {
  const find = () => env.DB.prepare(`SELECT tree_code AS tree, version FROM ${at.codes} WHERE ${at.ref} = ?`).bind(id).first<{ tree: string; version: number }>()
  const before = await find()
  if (before && !fresh) return { tree: before.tree, access: await accessCode(key, before.version) }

  const version = (before?.version ?? 0) + 1
  const access = await accessCode(key, version)
  const hash = await hashOf(id, access)
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await env.DB.prepare(
      `INSERT INTO ${at.codes} (${at.ref}, tree_code, access_hash, pass, version, locked) SELECT ?1, ?2, ?3, ?4, ?5, 0
       WHERE NOT EXISTS (SELECT 1 FROM ${at.codes} WHERE tree_code = ?2)
       ON CONFLICT (${at.ref}) DO UPDATE SET tree_code = ?2, access_hash = ?3, pass = ?4, version = ?5 WHERE version < ?5
       RETURNING tree_code AS tree`,
    )
      .bind(id, randomId(8), hash, randomKey(), version)
      .first<{ tree: string }>()
    if (row) return { tree: row.tree, access }
    // Another tab of the owner's got there first.
    const now = await find()
    if (now && now.version >= version) return { tree: now.tree, access: await accessCode(key, now.version) }
  }
  throw new Error('No free tree code')
}

export type Opened = { id: string; pass: string; opens_at: number }

/** The garden both codes belong to, or null. It never says which of the two was wrong. */
export async function openWithCodes(env: Env, tree: string, access: string, at = GARDEN): Promise<Opened | null> {
  const row = await env.DB.prepare(
    `SELECT g.id, g.${at.opens} AS opens_at, c.pass, c.access_hash FROM ${at.codes} c JOIN ${at.table} g ON g.id = c.${at.ref} WHERE c.tree_code = ?`,
  )
    .bind(tree)
    .first<Opened & { access_hash: string }>()
  const hash = await hashOf(row?.id ?? '', access)
  return row && sameHash(hash, row.access_hash) ? { id: row.id, pass: row.pass, opens_at: row.opens_at } : null
}

/** True if a visitor may see this garden: it's open to anyone with the link, or this browser has used the codes. */
export function mayVisit(request: Request, garden: Pick<GardenRow, 'id' | 'locked' | 'pass'>, at = GARDEN): boolean {
  if (!garden.locked) return true
  const pass = new RegExp(`(?:^|;\\s*)${at.visit}_${garden.id}=([\\w-]{1,128})(?:;|$)`).exec(request.headers.get('Cookie') ?? '')?.[1]
  return pass !== undefined && garden.pass !== null && sameHash(pass, garden.pass)
}
