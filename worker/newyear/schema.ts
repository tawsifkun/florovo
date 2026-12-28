/** Beside the garden's tables and never joined to them. worker/schema.ts creates both sets. */
export const TOWN_TABLES = [
  `CREATE TABLE IF NOT EXISTS towns (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    look TEXT NOT NULL,
    lang TEXT NOT NULL,
    opens_at INTEGER NOT NULL,
    capsule_at INTEGER NOT NULL,
    closed INTEGER NOT NULL DEFAULT 0,
    key_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS towns_by_owner ON towns (key_hash)',
  'CREATE INDEX IF NOT EXISTS towns_by_opening ON towns (opens_at)',
  // `friend` is a hash of the sender's cookie, or "owner". It can be matched to a browser that comes back, never traced to one.
  `CREATE TABLE IF NOT EXISTS gifts (
    id TEXT PRIMARY KEY,
    town_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    style TEXT NOT NULL,
    sender TEXT NOT NULL,
    message TEXT NOT NULL,
    friend TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS gifts_by_town ON gifts (town_id)',
  `CREATE TABLE IF NOT EXISTS town_codes (
    town_id TEXT PRIMARY KEY,
    tree_code TEXT NOT NULL UNIQUE,
    access_hash TEXT NOT NULL,
    pass TEXT NOT NULL,
    version INTEGER NOT NULL,
    locked INTEGER NOT NULL DEFAULT 0
  )`,
]
