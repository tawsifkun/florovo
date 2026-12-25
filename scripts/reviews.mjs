/** Prints the newest reviews. `npm run reviews` reads the live site, `npm run reviews -- --local` the one on this computer. */
import { spawnSync } from 'node:child_process'

const where = process.argv.includes('--local') ? '--local' : '--remote'
const sql = `SELECT datetime(created_at / 1000, 'unixepoch') AS sent, page, rating, name, message, lang FROM reviews ORDER BY created_at DESC LIMIT 200`
const { status } = spawnSync('npx', ['wrangler', 'd1', 'execute', 'egg-garden', where, '--command', sql], { stdio: 'inherit' })
process.exit(status ?? 1)
