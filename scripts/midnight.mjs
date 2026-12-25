// Moves towns in the LOCAL database close to midnight, so the show can be watched today. Never touches the real one.
//
//   npm run midnight                          every town, 20 seconds before midnight
//   npm run midnight -- maya-x7k2q --in 30    one town, 30 seconds before
//   npm run midnight -- --capsules            midnight has passed and the capsules open too
//   npm run midnight -- --back                the true moments again
//
// None of this is in the built site or the Worker. The button is a plugin of the dev server alone.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'

const run = promisify(execFile)
const root = fileURLToPath(new URL('..', import.meta.url))
/** Where `npm run newyear:api` keeps its database, then `npm run newyear:start`. */
const STORES = ['.wrangler/newyear', '.wrangler/newyear-built']

/** Read by the database as it makes the change, so the seconds wrangler needs to start aren't taken from the countdown. */
const NOW = `CAST(unixepoch('subsec') * 1000 AS INTEGER)`
const TRUE = 'FROM true_moments m WHERE m.id = towns.id'

function statements(what, town, seconds) {
  const which = town ? ` WHERE id = '${town}'` : ''
  const change = {
    midnight: [`UPDATE towns SET opens_at = ${NOW} + ${seconds * 1000}, capsule_at = (SELECT capsule_at ${TRUE})${which}`],
    capsules: [`UPDATE towns SET opens_at = MIN(opens_at, ${NOW}), capsule_at = ${NOW} + ${seconds * 1000}${which}`],
    back: [`UPDATE towns SET opens_at = (SELECT opens_at ${TRUE}), capsule_at = (SELECT capsule_at ${TRUE})${which}`, `DELETE FROM true_moments${which}`],
  }[what]
  return [
    'CREATE TABLE IF NOT EXISTS true_moments (id TEXT PRIMARY KEY, opens_at INTEGER NOT NULL, capsule_at INTEGER NOT NULL)',
    // Only the first move finds the true moments, so later ones leave them alone.
    `INSERT OR IGNORE INTO true_moments SELECT id, opens_at, capsule_at FROM towns${which}`,
    ...change,
    `SELECT id, name, opens_at AS opensAt, capsule_at AS capsuleAt, ${NOW} AS now FROM towns${which} ORDER BY created_at`,
  ]
}

/** Returns the towns it moved. Throws an Error with a sentence in it. */
async function move({ what = 'midnight', town, seconds = what === 'midnight' ? 20 : 0, store = STORES[0] }) {
  if (!['midnight', 'capsules', 'back'].includes(what)) throw new Error('Ask for midnight, capsules or back.')
  if (town && !/^[a-z0-9-]{1,64}$/.test(town)) throw new Error('That isn’t a town’s id.')
  if (!(seconds >= 0 && seconds <= 86_400)) throw new Error('Give a number of seconds, up to a day.')
  const wrangler = [
    'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'egg-garden', '--local', '--persist-to', store, '--json', '--yes',
    '--command', statements(what, town, seconds).join('; '),
  ]
  for (let tries = 1; ; tries++) {
    try {
      const { stdout } = await run(process.execPath, wrangler, { cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } })
      return JSON.parse(stdout).at(-1).results
    } catch ({ message, stdout = message, stderr = '' }) {
      if (stdout.includes('no such table: towns')) return []
      // The running API was writing at that very moment.
      if (stdout.includes('SQLITE_BUSY') && tries < 5) continue
      throw new Error(`The local database didn’t take the change.\n${stdout}${stderr}`)
    }
  }
}

/** POST /__midnight?town=<id>&in=20&what=midnight|capsules|back on the dev site. @returns {import('vite').Plugin} */
export const midnightButton = () => ({
  name: 'midnight-button',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__midnight', async (request, response) => {
      const asked = new URL(request.url ?? '', 'http://localhost').searchParams
      const answer = (status, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify(body))
      }
      if (request.method !== 'POST') return answer(405, { error: 'Send a POST.' })
      try {
        const towns = await move({
          what: asked.get('what') ?? undefined,
          town: asked.get('town') ?? undefined,
          seconds: asked.has('in') ? Number(asked.get('in')) : undefined,
        })
        answer(towns.length ? 200 : 404, towns.length ? { ok: true, towns } : { error: 'There’s no such town in the local database.' })
      } catch (error) {
        answer(400, { error: error.message })
      }
    })
  },
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { in: { type: 'string' }, capsules: { type: 'boolean' }, back: { type: 'boolean' } },
  })
  const what = values.back ? 'back' : values.capsules ? 'capsules' : 'midnight'
  const clock = (time) => new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })
  try {
    for (const store of STORES.filter((folder) => existsSync(root + folder))) {
      const towns = await move({ what, town: positionals[0], seconds: values.in === undefined ? undefined : Number(values.in), store })
      console.log(`${store}: ${towns.length ? '' : positionals[0] ? 'no such town' : 'no towns yet'}`)
      for (const town of towns) console.log(`  ${town.id}  midnight ${clock(town.opensAt)}, capsules ${clock(town.capsuleAt)}`)
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
