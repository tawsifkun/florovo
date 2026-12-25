import type { Holiday } from '../shared/garden.ts'
import type { Env } from './index.ts'

export type GardenRow = {
  id: string
  name: string
  look: string
  holiday: Holiday
  opens_at: number
  closed: number
  key_hash: string
  /** Only people who have used the codes may visit. */
  locked: number
  /** What such a visitor's cookie must hold. */
  pass: string | null
  /** The language it was made in. */
  lang: string | null
}

export function findGarden(env: Env, id: string): Promise<GardenRow | null> {
  return env.DB.prepare(
    `SELECT g.id, g.name, g.look, g.holiday, g.opens_at, g.closed, g.key_hash, COALESCE(c.locked, 0) AS locked, c.pass, l.lang
     FROM gardens g LEFT JOIN codes c ON c.garden_id = g.id LEFT JOIN languages l ON l.garden_id = g.id WHERE g.id = ?`,
  )
    .bind(id)
    .first<GardenRow>()
}
