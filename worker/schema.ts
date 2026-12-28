import { audienceSchema } from './audience.ts'
import { TOWN_TABLES } from './newyear/schema.ts'

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS gardens (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    look TEXT NOT NULL,
    holiday TEXT NOT NULL,
    opens_at INTEGER NOT NULL,
    closed INTEGER NOT NULL DEFAULT 0,
    key_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS gardens_by_opening ON gardens (opens_at)',
  `CREATE TABLE IF NOT EXISTS eggs (
    id TEXT PRIMARY KEY,
    garden_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    message TEXT NOT NULL,
    style TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL NOT NULL,
    found INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS eggs_by_garden ON eggs (garden_id)',
  // Beside the garden, not in it, so gardens made before codes existed need no change.
  `CREATE TABLE IF NOT EXISTS codes (
    garden_id TEXT PRIMARY KEY,
    tree_code TEXT NOT NULL UNIQUE,
    access_hash TEXT NOT NULL,
    pass TEXT NOT NULL,
    version INTEGER NOT NULL,
    locked INTEGER NOT NULL DEFAULT 0
  )`,
  // Which language a garden was made in, for its link preview. English gardens have no row.
  'CREATE TABLE IF NOT EXISTS languages (garden_id TEXT PRIMARY KEY, lang TEXT NOT NULL)',
  // What people thought of the site. Read them with `npm run reviews`; the site itself never shows them.
  `CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    page TEXT NOT NULL,
    rating INTEGER NOT NULL,
    name TEXT NOT NULL,
    message TEXT NOT NULL,
    lang TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  'CREATE TABLE IF NOT EXISTS hits (bucket TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS hits_by_expiry ON hits (expires)',
  'CREATE TABLE IF NOT EXISTS salts (day INTEGER PRIMARY KEY, salt TEXT NOT NULL)',
]

// A flag, not a shared promise: a request in Workers can't wait on another request's database call.
let ready = false

/** Creates the tables the first time this isolate needs them. */
export async function prepareSchema(db: D1Database): Promise<void> {
  if (ready) return
  await db.batch([...STATEMENTS, ...TOWN_TABLES, audienceSchema].map((sql) => db.prepare(sql)))
  ready = true
}
