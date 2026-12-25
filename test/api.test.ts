/** Runs the real Worker in workerd with its own throwaway D1. Hunts are opened by moving opens_at in that database. */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { DEFAULT_LOOK, LIMITS, readMine } from '../shared/garden.ts'
import { opensAt } from '../shared/rules.ts'

const DAY = 86_400_000
const ORIGIN = 'https://eggs.test'
const PAGE = `<!doctype html><html><head><title>Florovo</title>
<meta name="description" content="Default"><meta property="og:title" content="Florovo">
<meta property="og:description" content="Default"><meta property="og:url" content="/">
<meta property="og:image" content="/og.jpg"></head><body><div id="app"></div></body></html>`

let mf: Miniflare
let db: Awaited<ReturnType<Miniflare['getD1Database']>>
let folder: string

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'egg-garden-'))
  await mkdir(join(folder, 'site'))
  await writeFile(join(folder, 'site', 'index.html'), PAGE)
  const root = fileURLToPath(new URL('..', import.meta.url))
  const bundle = await build({
    entryPoints: [join(root, 'worker/index.ts')], bundle: true, format: 'esm', target: 'es2023', write: false, logLevel: 'warning',
  })
  const config = await readFile(join(root, 'wrangler.jsonc'), 'utf8')
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0]!.text,
    compatibilityDate: /"compatibility_date": "([\d-]+)"/.exec(config)![1]!,
    d1Databases: ['DB'],
    d1Persist: join(folder, 'd1'),
    assets: {
      directory: join(folder, 'site'),
      binding: 'ASSETS',
      run_worker_first: ['/api/*', '/g/*', '/es', '/pt'],
      routerConfig: { has_user_worker: true },
      assetConfig: { not_found_handling: 'single-page-application' },
    },
  }))
  db = await mf.getD1Database('DB')
})

after(async () => {
  await mf?.dispose()
  if (folder) await rm(folder, { recursive: true, force: true })
})

let lastIp = 0
/** Every caller gets an address of its own unless the test is about sharing one. */
const newIp = () => `10.0.${lastIp >> 8}.${lastIp++ & 255}`

type Options = { body?: unknown; key?: string; ip?: string; headers?: Record<string, string>; raw?: string }
async function call(method: string, path: string, { body, key, ip = newIp(), headers = {}, raw }: Options = {}) {
  const response = await mf.dispatchFetch(ORIGIN + path, {
    method,
    headers: {
      'CF-Connecting-IP': ip,
      ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  })
  const text = await response.text()
  return { status: response.status, headers: response.headers, text, data: JSON.parse(text) as any }
}

const newGarden = { name: 'Maya', look: DEFAULT_LOOK, tz: 'Asia/Dhaka', holiday: 'easter' }
async function plant(extra: object = {}): Promise<{ id: string; key: string; path: string }> {
  const { status, data } = await call('POST', '/api/gardens', { body: { ...newGarden, ...extra } })
  assert.equal(status, 201)
  return { ...data, path: `/api/gardens/${data.id}` }
}
const egg = (x = 0, z = 0, extra: object = {}) => ({
  from: 'Secretive Sam', message: 'Hidden words', style: { pattern: 'dots', base: 'yolk', mark: 'cream' }, spot: { x, y: 0.1, z }, ...extra,
})
const startHunt = (id: string) => db.prepare('UPDATE gardens SET opens_at = ? WHERE id = ?').bind(Date.now() - 1000, id).run()

describe('planting', () => {
  test('gives back an id and a key, and stores only a hash of the key', async () => {
    const { id, key } = await plant()
    assert.match(id, /^maya-[bcdfghjkmnpqrstvwxyz2-9]{5}$/)
    assert.match(key, /^[\w-]{43}$/)
    const row = await db.prepare('SELECT * FROM gardens WHERE id = ?').bind(id).first()
    assert.match(String(row!.key_hash), /^[0-9a-f]{64}$/)
    assert.ok(!JSON.stringify(row).includes(key))
  })

  test('makes a readable link from any name', async () => {
    for (const [name, id] of [['Zoë & Sam’s', /^zoe-sams-.{5}$/], ['রাইসা', /^[a-z0-9]{8}$/], ['--', /^[a-z0-9]{8}$/]] as const) {
      const garden = await plant({ name })
      assert.match(garden.id, id)
      assert.equal((await call('GET', garden.path)).data.name, name)
    }
  })

  test('refuses bad input with a sentence', async () => {
    for (const bad of [{ name: ' ' }, { name: 'www.spam.example' }, { look: {} }, { tz: 'Nowhere/Land' }, { tz: 5 }, { holiday: 'toString' }]) {
      const { status, data } = await call('POST', '/api/gardens', { body: { ...newGarden, ...bad } })
      assert.equal(status, 400, JSON.stringify(bad))
      assert.match(data.error, /\.$/)
    }
  })

  test('refuses bodies that are not small JSON objects', async () => {
    const post = (options: Options) => call('POST', '/api/gardens', options)
    assert.equal((await post({ raw: '{}', headers: { 'Content-Type': 'text/plain' } })).status, 415)
    assert.equal((await post({ raw: '{nope' })).status, 400)
    assert.equal((await post({ raw: '[]' })).status, 400)
    assert.equal((await post({ body: { ...newGarden, name: 'x'.repeat(9000) } })).status, 413)
  })

  test('shows the garden to anyone, with no caching', async () => {
    const { path, id } = await plant({ name: '  Maya  <b> ' })
    const { status, data, headers } = await call('GET', path)
    assert.equal(status, 200)
    assert.equal(headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(data, {
      id, name: 'Maya <b>', look: DEFAULT_LOOK, holiday: 'easter', opensAt: opensAt('easter', 'Asia/Dhaka'),
      open: false, closed: false, locked: false, count: 0, isOwner: false, mine: 0,
    })
  })

  test('unknown gardens, paths and methods', async () => {
    assert.equal((await call('GET', '/api/gardens/zzzzzzzz')).status, 404)
    assert.equal((await call('POST', '/api/gardens/zzzzzzzz/eggs', { body: egg() })).status, 404)
    assert.equal((await call('GET', '/api/nope')).status, 404)
    const wrong = await call('PUT', '/api/gardens')
    assert.equal(wrong.status, 405)
    assert.equal(wrong.headers.get('Allow'), 'POST')
  })
})

describe('before the hunt', () => {
  test('nothing about the eggs gets out, to the owner or anyone else', async () => {
    const { path, key, id } = await plant()
    const hidden = await call('POST', `${path}/eggs`, { body: egg(1.234, -1.567) })
    assert.equal(hidden.status, 201)
    assert.deepEqual(hidden.data, { ok: true, count: 1 })
    const eggId = await db.prepare('SELECT id FROM eggs WHERE garden_id = ?').bind(id).first<string>('id')

    const replies = [
      hidden,
      await call('GET', path),
      await call('GET', path, { key }),
      await call('GET', path, { key: 'wrong' }),
      await call('GET', `${path}?open=1&now=9999999999999`, { key, headers: { Date: 'Mon, 29 Mar 2027 00:00:00 GMT' } }),
      await call('POST', `${path}/eggs/${eggId}/found`, { key }),
      await call('DELETE', `${path}/eggs/${eggId}`, { key }),
      await call('POST', `${path}/eggs`, { body: egg(1.3, -1.567) }),
    ]
    for (const { text } of replies) {
      for (const secret of ['Sam', 'Hidden', '1.234', '1.567', 'spot"', 'yolk', '"eggs"', eggId!]) assert.ok(!text.includes(secret), `${secret} in ${text}`)
    }
    assert.equal(replies[2]!.data.isOwner, true)
    assert.equal(replies[2]!.data.count, 1)
    assert.equal(replies[3]!.data.isOwner, false)
    assert.equal(replies[5]!.status, 403)
    assert.equal(replies[6]!.status, 403)
    // The same answer for an egg that doesn't exist.
    assert.deepEqual((await call('DELETE', `${path}/eggs/bbbb`, { key })).data, replies[6]!.data)
    assert.equal(await db.prepare('SELECT found FROM eggs WHERE id = ?').bind(eggId).first('found'), 0)
  })

  test('two eggs cannot share a spot', async () => {
    const { path } = await plant()
    await call('POST', `${path}/eggs`, { body: egg(0) })
    const near = await call('POST', `${path}/eggs`, { body: egg(LIMITS.minGap - 0.01) })
    assert.equal(near.status, 409)
    assert.deepEqual(near.data, { error: 'Someone already hid an egg right there. Try another spot.', code: 'taken' })
    assert.equal((await call('POST', `${path}/eggs`, { body: egg(LIMITS.minGap + 0.01) })).status, 201)
    // Another garden isn't affected.
    assert.equal((await call('POST', `${(await plant()).path}/eggs`, { body: egg(0) })).status, 201)
  })

  test('two people hiding in one spot at the same moment: one wins', async () => {
    const { path } = await plant()
    const replies = await Promise.all(Array.from({ length: 6 }, () => call('POST', `${path}/eggs`, { body: egg(1) })))
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [201, 409, 409, 409, 409, 409])
  })

  test('bad eggs are refused', async () => {
    const { path } = await plant()
    for (const bad of [
      { from: '' }, { message: ' \n ' }, { message: 'see https://example.com' }, { message: 'kys' },
      { style: { pattern: 'dots', base: 'red', mark: 'cream' } }, { spot: { x: 9, y: 0, z: 0 } }, { spot: null },
    ]) assert.equal((await call('POST', `${path}/eggs`, { body: egg(0, 0, bad) })).status, 400, JSON.stringify(bad))
    assert.equal((await call('GET', path)).data.count, 0)
  })

  test('a full garden stays at the cap, even when people race for the last place', async () => {
    const { path, id } = await plant()
    await db.batch(Array.from({ length: LIMITS.eggs - 1 }, (_, i) =>
      db.prepare(`INSERT INTO eggs VALUES (?, ?, 'a', 'b', '{}', 50, ?, 0, 0, 0)`).bind(`${id}${i}`, id, i)))
    const replies = await Promise.all([-2, -1, 0, 1, 2].map((x) => call('POST', `${path}/eggs`, { body: egg(x) })))
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [201, 409, 409, 409, 409])
    assert.ok(replies.every(({ status, data }) => status === 201 || data.code === 'full'))
    assert.equal((await call('GET', path)).data.count, LIMITS.eggs)
  })

  test('only the owner can close and reopen the garden', async () => {
    const { path, key } = await plant()
    assert.equal((await call('PATCH', path, { body: { closed: true } })).status, 403)
    assert.equal((await call('PATCH', path, { key: 'wrong', body: { closed: true } })).status, 403)
    assert.equal((await call('PATCH', path, { key, body: { closed: 'yes' } })).status, 400)
    assert.equal((await call('PATCH', path, { key, body: { closed: true, opens_at: 0, opensAt: 0 } })).status, 200)
    const view = (await call('GET', path)).data
    assert.equal(view.closed, true)
    assert.equal(view.open, false)
    const refused = await call('POST', `${path}/eggs`, { body: egg() })
    assert.deepEqual([refused.status, refused.data.code], [409, 'closed'])
    await call('PATCH', path, { key, body: { closed: false } })
    assert.equal((await call('POST', `${path}/eggs`, { body: egg() })).status, 201)
  })
})

describe('once the hunt is open', () => {
  test('the owner sees, finds and removes eggs; nobody else can', async () => {
    const { path, key, id } = await plant()
    await call('POST', `${path}/eggs`, { body: egg(1.2345, 0, { message: 'one\n\ntwo' }) })
    await startHunt(id)

    const late = await call('POST', `${path}/eggs`, { body: egg(-1) })
    assert.equal(late.status, 409)
    assert.match(late.data.error, /^The hunt has started/)

    for (const visitor of [await call('GET', path), await call('GET', path, { key: 'wrong' })]) {
      assert.equal(visitor.data.open, true)
      assert.equal(visitor.data.count, 1)
      assert.ok(!('eggs' in visitor.data))
      assert.ok(!visitor.text.includes('Sam'))
    }

    const { eggs } = (await call('GET', path, { key })).data
    assert.equal(eggs.length, 1)
    const eggId = eggs[0].id
    assert.deepEqual(eggs[0], {
      id: eggId, from: 'Secretive Sam', message: 'one\ntwo', style: egg().style, spot: { x: 1.235, y: 0.1, z: 0 }, found: false,
    })

    assert.equal((await call('POST', `${path}/eggs/${eggId}/found`)).status, 403)
    assert.equal((await call('POST', `${path}/eggs/${eggId}/found`, { key })).status, 200)
    assert.equal((await call('GET', path, { key })).data.eggs[0].found, true)

    // A key opens its own garden only.
    const other = await plant()
    await startHunt(other.id)
    assert.equal((await call('DELETE', `${path}/eggs/${eggId}`, { key: other.key })).status, 403)
    assert.equal((await call('DELETE', `${other.path}/eggs/${eggId}`, { key: other.key })).status, 404)

    assert.equal((await call('DELETE', `${path}/eggs/${eggId}`, { key })).status, 200)
    assert.equal((await call('DELETE', `${path}/eggs/${eggId}`, { key })).status, 404)
    assert.deepEqual((await call('GET', path, { key })).data.eggs, [])
  })
})

test('the owner can delete the garden and everything in it', async () => {
  const { path, key, id } = await plant()
  await call('POST', `${path}/eggs`, { body: egg() })
  assert.equal((await call('DELETE', path)).status, 403)
  assert.equal((await call('DELETE', path, { key })).status, 200)
  assert.equal((await call('GET', path, { key })).status, 404)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM eggs WHERE garden_id = ?').bind(id).first('n'), 0)
})

describe('limits', () => {
  test('20 gardens a day from one address', async () => {
    const plantFrom = (ip: string) => call('POST', '/api/gardens', { ip, body: newGarden })
    const ip = newIp()
    for (let i = 0; i < 20; i++) assert.equal((await plantFrom(ip)).status, 201)
    const refused = await plantFrom(ip)
    assert.deepEqual([refused.status, refused.data.code], [429, 'slow_down'])
    assert.equal((await plantFrom(newIp())).status, 201)
  })

  test('20 eggs a day from one connection in one garden and 30 an hour overall; a taken spot costs nothing', async () => {
    const ip = '2001:db8:1:2::1'
    const gardens = [await plant(), await plant(), await plant()]
    const hide = (garden: number, i: number, from = ip) =>
      call('POST', `${gardens[garden]!.path}/eggs`, { ip: from, body: egg(-2 + (i % 5), -1.5 + Math.floor(i / 5) * 0.8) })
    assert.equal((await hide(0, 0)).status, 201)
    for (let i = 0; i < 5; i++) assert.equal((await hide(0, 0)).data.code, 'taken')
    for (let i = 1; i < 20; i++) assert.equal((await hide(0, i)).status, 201)
    assert.equal((await hide(0, 20)).status, 429)
    // The same home on another IPv6 address, then a neighbour.
    assert.equal((await hide(0, 20, '2001:db8:1:2:ffff::9')).status, 429)
    assert.equal((await hide(0, 20, '2001:db8:1:3::1')).status, 201)
    for (let i = 0; i < 10; i++) assert.equal((await hide(1, i)).status, 201)
    assert.equal((await hide(2, 0)).status, 429)
  })

  test('the front page can tell which gardens are yours, and the key never shows up in that cookie', async () => {
    const jar = (headers: { getSetCookie(): string[] }) => headers.getSetCookie().find((c) => c.startsWith('mine='))?.split(';')[0]
    const make = (Cookie: string) => call('POST', '/api/gardens', { headers: { Cookie }, body: { ...newGarden, name: 'Zoë, “Z”' } })
    const first = await make('')
    const second = await make(jar(first.headers)!)
    const both = jar(second.headers)!
    assert.deepEqual(readMine(both), [{ id: second.data.id, name: 'Zoë, “Z”' }, { id: first.data.id, name: 'Zoë, “Z”' }])
    assert.ok(!both.includes(second.data.key))
    // Lost, then opened again by its owner. A stranger's visit adds nothing.
    const path = `/api/gardens/${first.data.id}`
    const again = await call('GET', path, { headers: { Cookie: `garden_${first.data.id}=${first.data.key}` } })
    assert.deepEqual(readMine(jar(again.headers)!).map((g) => g.id), [first.data.id])
    assert.equal(jar((await call('GET', path)).headers), undefined)
    const gone = await call('DELETE', path, { key: first.data.key, headers: { Cookie: both } })
    assert.deepEqual(readMine(jar(gone.headers)!).map((g) => g.id), [second.data.id])
    for (const bad of ['mine=%', 'mine=[[1,2],["../x","y"]]', 'mine={}', '']) assert.deepEqual(readMine(bad), [])
  })

  test('5 eggs from one friend in each garden, wherever they connect from', async () => {
    const [a, b] = [await plant(), await plant()]
    let Cookie = ''
    const hide = async (path: string, i: number, headers: Record<string, string> = { Cookie }) => {
      const answer = await call('POST', `${path}/eggs`, { headers, body: egg(-1 + i * 0.4, 1) })
      Cookie ||= answer.headers.getSetCookie()[0]!.split(';')[0]!
      return answer
    }
    for (let i = 0; i < 5; i++) assert.equal((await hide(a.path, i)).status, 201)
    assert.equal((await hide(a.path, 4)).data.code, 'enough')
    assert.deepEqual([(await hide(a.path, 5)).status, (await hide(a.path, 5)).data.code], [409, 'enough'])
    const view = (await call('GET', a.path, { headers: { Cookie } })).data
    assert.deepEqual([view.count, view.mine], [5, 5])
    assert.equal((await call('GET', a.path)).data.mine, 0)
    assert.equal((await hide(b.path, 0)).status, 201, 'another garden has its own count')
    assert.equal((await hide(a.path, 6, {})).status, 201, 'and so does another friend')
  })

  test('nobody can feel around for eggs forever', async () => {
    const { path } = await plant()
    await call('POST', `${path}/eggs`, { body: egg() })
    const ip = newIp()
    for (let i = 0; i < 45; i++) assert.equal((await call('POST', `${path}/eggs`, { ip, body: egg() })).status, 409)
    assert.equal((await call('POST', `${path}/eggs`, { ip, body: egg() })).status, 429)
  })

  test('addresses are never stored', async () => {
    const ip = '203.0.113.77'
    await call('POST', '/api/gardens', { ip, body: newGarden })
    const tables = await db.batch(['gardens', 'eggs', 'hits', 'salts'].map((table) => db.prepare(`SELECT * FROM ${table}`)))
    assert.ok(tables[2]!.results.length > 0)
    assert.ok(!JSON.stringify(tables).includes(ip))
  })
})

test('the daily job clears old gardens, their eggs and old limits, and nothing else', async () => {
  const [old, recent] = [await plant(), await plant()]
  for (const { path } of [old, recent]) await call('POST', `${path}/eggs`, { body: egg() })
  const opened = (id: string, days: number) => db.prepare('UPDATE gardens SET opens_at = ? WHERE id = ?').bind(Date.now() - days * DAY, id).run()
  await opened(old.id, LIMITS.keepDays + 1)
  await opened(recent.id, LIMITS.keepDays - 1)
  await db.batch([
    db.prepare(`INSERT INTO hits VALUES ('old', 1, 5)`),
    db.prepare(`INSERT INTO salts VALUES (1, 'old')`),
  ])
  const worker = await mf.getWorker()
  assert.equal((await worker.scheduled({ cron: '17 3 * * *' })).outcome, 'ok')

  assert.equal((await call('GET', old.path)).status, 404)
  assert.equal((await call('GET', recent.path, { key: recent.key })).data.eggs.length, 1)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM eggs WHERE garden_id = ?').bind(old.id).first('n'), 0)
  assert.equal(await db.prepare(`SELECT COUNT(*) AS n FROM hits WHERE bucket = 'old'`).first('n'), 0)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM salts').first('n'), 1)
})

describe('the shared page', () => {
  const page = async (path: string) => {
    const response = await mf.dispatchFetch(ORIGIN + path)
    return { status: response.status, headers: response.headers, html: await response.text() }
  }

  test('names the garden in its title and preview', async () => {
    const { id } = await plant()
    const { status, headers, html } = await page(`/g/${id}`)
    assert.equal(status, 200)
    assert.match(headers.get('Content-Type') ?? '', /text\/html/)
    assert.equal(headers.get('Content-Security-Policy'), "frame-ancestors 'none'")
    assert.ok(html.includes('<title>Hide an egg in Maya’s garden</title>'))
    assert.ok(html.includes('property="og:title" content="Hide an egg in Maya’s garden"'))
    assert.ok(html.includes('Maya goes hunting on Easter, March 28.'))
    assert.ok(html.includes(`property="og:url" content="${ORIGIN}/g/${id}"`))
    assert.ok(html.includes(`property="og:image" content="${ORIGIN}/og.jpg"`))
  })

  test('escapes names', async () => {
    const { id } = await plant({ name: '"><script>x</script>' })
    const { html } = await page(`/g/${id}`)
    assert.ok(!html.includes('<script>'))
    assert.ok(html.includes('content="Hide an egg in &quot;&gt;&lt;script'))
    const { id: second } = await plant({ name: '&quot;</title>' })
    const other = (await page(`/g/${second}`)).html
    assert.ok(other.includes('content="Hide an egg in &amp;quot;'))
    assert.equal(other.split('</title>').length, 2)
  })

  test('still loads for a garden that is not there', async () => {
    for (const path of ['/g/zzzzzzzz', '/g/', '/g/a/b']) {
      const { status, html } = await page(path)
      assert.equal(status, 200, path)
      assert.ok(html.includes('<title>Florovo</title>'))
      assert.ok(html.includes(`content="${ORIGIN}/og.jpg"`))
    }
  })
})

describe('the cookie that backs up the key', () => {
  const cookieFor = (id: string, key: string) => ({ Cookie: `other=1; garden_${id}=${key}` })

  test('is set for that garden only, out of reach of scripts', async () => {
    const { headers, data } = await call('POST', '/api/gardens', { body: newGarden })
    const cookie = headers.getSetCookie()[0]!
    assert.ok(cookie.startsWith(`garden_${data.id}=${data.key};`))
    for (const part of [`Path=/api/gardens/${data.id};`, 'HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(cookie.includes(part), part)
  })

  test('visitors get the garden inside the page, and owners do not', async () => {
    const { id, key, path } = await plant({ name: 'A</script><b>' })
    await call('POST', `${path}/eggs`, { body: egg() })
    const page = async (headers = {}) => (await mf.dispatchFetch(`${ORIGIN}/g/${id}`, { headers })).text()
    const html = await page()
    const data = JSON.parse(/id="garden-data">(.*?)<\/script>/.exec(html)![1]!)
    assert.equal(data.name, 'A</script><b>')
    assert.equal(data.count, 1)
    assert.equal(data.isOwner, false)
    for (const secret of ['Secretive Sam', 'Hidden words', key, 'eggs']) assert.ok(!JSON.stringify(data).includes(secret), secret)
    assert.ok(!(await page({ Cookie: `garden_${id}=1` })).includes('garden-data'))
  })

  test('recognises the owner and gives the key back', async () => {
    const { id, key, path } = await plant()
    const { data } = await call('GET', path, { headers: cookieFor(id, key) })
    assert.equal(data.isOwner, true)
    assert.equal(data.key, key)
    assert.equal('eggs' in data, false)
  })

  test('never gives a key to anyone else', async () => {
    const { id, key, path } = await plant()
    const wrong = await call('GET', path, { headers: cookieFor(id, 'x'.repeat(43)) })
    assert.equal(wrong.data.isOwner, false)
    assert.equal('key' in wrong.data, false)
    assert.equal('key' in (await call('GET', path)).data, false)
    // A wrong key from the page is not rescued by the cookie, so a bad private link is still reported.
    assert.equal((await call('GET', path, { key: 'wrong', headers: cookieFor(id, key) })).data.isOwner, false)
  })
})

describe('changing a garden', () => {
  const next = { ...DEFAULT_LOOK, tree: 'wisteria', extra: 'pond', sky: 'dusk' }
  test('keeps every egg exactly as it was, before and during the hunt', async () => {
    const { id, key, path } = await plant()
    await call('POST', `${path}/eggs`, { body: egg(1, 1) })
    await call('POST', `${path}/eggs`, { body: egg(-1, 1) })
    const all = () => db.prepare('SELECT * FROM eggs WHERE garden_id = ? ORDER BY id').bind(id).all()
    const before = (await all()).results
    assert.equal((await call('PATCH', path, { key, body: { look: next } })).status, 200)
    assert.deepEqual((await call('GET', path)).data.look, next)
    await startHunt(id)
    assert.equal((await call('PATCH', path, { key, body: { look: DEFAULT_LOOK } })).status, 200)
    assert.deepEqual((await all()).results, before)
  })
  test('is for the owner only, and refuses made-up looks', async () => {
    const { key, path } = await plant()
    const other = await plant()
    assert.equal((await call('PATCH', path, { body: { look: next } })).status, 403)
    assert.equal((await call('PATCH', path, { key: other.key, body: { look: next } })).status, 403)
    assert.equal((await call('PATCH', path, { key, body: { look: { ...next, tree: 'palm' } } })).status, 400)
    assert.equal((await call('PATCH', path, { key, body: {} })).status, 400)
    assert.deepEqual((await call('GET', path)).data.look, DEFAULT_LOOK)
  })
})

describe('codes', () => {
  const codesOf = async ({ path, key }: { path: string; key: string }) => (await call('GET', `${path}/codes`, { key })).data as { tree: string; access: string }
  const visit = (body: object, ip?: string) => call('POST', '/api/visit', { body, ip })
  const cookieFrom = (headers: { getSetCookie(): string[] }) => headers.getSetCookie()[0]!.split(';')[0]!

  test('are shown to the owner only, stay the same, and only a hash of the access code is stored', async () => {
    const garden = await plant()
    const codes = await codesOf(garden)
    for (const code of [codes.tree, codes.access]) assert.match(code, /^[bcdfghjkmnpqrstvwxyz2-9]{8}$/)
    assert.deepEqual(await codesOf(garden), codes)
    for (const key of [undefined, (await plant()).key]) assert.equal((await call('GET', `${garden.path}/codes`, { key })).status, 403)
    assert.equal((await call('POST', `${garden.path}/codes`, { body: {} })).status, 403)
    const row = JSON.stringify(await db.prepare('SELECT * FROM codes WHERE garden_id = ?').bind(garden.id).first())
    assert.ok(!row.includes(codes.access))
    const seen = (await call('GET', garden.path)).text + (await (await mf.dispatchFetch(`${ORIGIN}/g/${garden.id}`)).text())
    assert.ok(!seen.includes(codes.tree) && !seen.includes(codes.access))
  })

  test('open the garden as a visitor, never as the owner', async () => {
    const garden = await plant()
    const { tree, access } = await codesOf(garden)
    const typed = await visit({ tree: ` ${tree.slice(0, 4).toUpperCase()}-${tree.slice(4)}`, access: access.toUpperCase() })
    assert.equal(typed.status, 200)
    assert.deepEqual(typed.data, { id: garden.id })
    const Cookie = cookieFrom(typed.headers)
    const view = (await call('GET', garden.path, { headers: { Cookie } })).data
    assert.equal(view.isOwner, false)
    assert.equal(view.key, undefined)
    assert.equal((await call('GET', `${garden.path}/codes`, { headers: { Cookie } })).status, 403)
    assert.equal((await call('PATCH', garden.path, { headers: { Cookie }, body: { locked: true } })).status, 403)
    await startHunt(garden.id)
    assert.equal((await call('GET', garden.path, { headers: { Cookie } })).data.eggs, undefined)
  })

  test('give one answer for any wrong pair, and limit guesses', async () => {
    const { tree, access } = await codesOf(await plant())
    const other = await codesOf(await plant())
    const answers = await Promise.all([{ tree, access: other.access }, { tree: 'bcdfghjk', access }, { tree: 5 }, {}].map((body) => visit(body)))
    for (const answer of answers) assert.deepEqual([answer.status, answer.text], [404, answers[0]!.text])
    for (let i = 0; i < 20; i++) await visit({ tree, access: 'wrong' }, '10.9.9.9')
    assert.equal((await visit({ tree, access }, '10.9.9.9')).status, 429)
    assert.equal((await visit({ tree, access })).status, 200)
  })

  test('lock a garden, and new codes shut out the old ones', async () => {
    const garden = await plant({ name: 'Quiet Quinn' })
    const { path, key, id } = garden
    assert.equal((await call('PATCH', path, { key, body: { locked: true } })).status, 200)
    const page = async (Cookie = '') => (await mf.dispatchFetch(`${ORIGIN}/g/${id}`, { headers: { Cookie } })).text()
    const shut = await call('GET', path)
    assert.deepEqual([shut.status, shut.data.code], [403, 'locked'])
    assert.ok(!shut.text.includes('Quinn'))
    for (const Cookie of ['', `garden_${id}=1`, `visit_${id}=guess`]) assert.ok(!(await page(Cookie)).includes('Quinn'))
    assert.equal((await call('POST', `${path}/eggs`, { body: egg() })).status, 403)
    assert.equal((await call('GET', path, { key })).data.locked, true)

    const old = await codesOf(garden)
    const Cookie = cookieFrom((await visit(old)).headers)
    assert.equal((await call('GET', path, { headers: { Cookie } })).status, 200)
    assert.ok((await page(Cookie)).includes('Quinn'))
    assert.equal((await call('POST', `${path}/eggs`, { headers: { Cookie }, body: egg() })).status, 201)

    const fresh = (await call('POST', `${path}/codes`, { key, body: {} })).data
    assert.notEqual(fresh.tree, old.tree)
    assert.notEqual(fresh.access, old.access)
    assert.equal((await visit(old)).status, 404)
    assert.equal((await call('GET', path, { headers: { Cookie } })).status, 403)
    assert.equal((await visit(fresh)).status, 200)
    assert.equal((await call('GET', path)).status, 403, 'still locked')
  })
})

describe('other languages', () => {
  const spanish = { 'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8' }
  const page = async (path: string, headers = {}) => (await mf.dispatchFetch(ORIGIN + path, { headers })).text()

  test('problems come in the language asked for, with the same code', async () => {
    const asked = (language: string) => call('GET', '/api/gardens/zzzzzzzz', { headers: { 'Accept-Language': language } })
    assert.match((await asked('es-MX')).data.error, /^No encontramos/)
    assert.match((await asked('pt-BR,pt;q=0.9')).data.error, /^Não encontramos/)
    assert.match((await asked('fr, *')).data.error, /^We can’t find/)
    assert.equal((await asked('es')).data.code, 'not_found')
  })

  test('a garden’s preview is in the language it was made in, and that is forgotten with it', async () => {
    const { data } = await call('POST', '/api/gardens', { body: newGarden, headers: spanish })
    const html = await page(`/g/${data.id}`)
    assert.ok(html.includes('<html lang="es">'))
    assert.ok(html.includes('<title>Esconde un huevito en el jardín de Maya</title>'))
    assert.ok(html.includes('Maya sale a buscarlos en Pascua, el 28 de marzo.'))
    assert.ok((await page(`/g/${(await plant()).id}`, spanish)).includes('Hide an egg in Maya’s garden'))
    await call('DELETE', `/api/gardens/${data.id}`, { key: data.key })
    assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM languages WHERE garden_id = ?').bind(data.id).first('n'), 0)
  })

  test('/es and /pt preview the front page', async () => {
    assert.ok((await page('/es')).includes('<title>Florovo: esconde huevitos en el jardín de alguien</title>'))
    const html = await page('/pt')
    assert.ok(html.includes('<html lang="pt">'))
    assert.ok(html.includes(`property="og:url" content="${ORIGIN}/pt"`))
  })
})

describe('reviews', () => {
  const review = { page: 'easter', rating: 5, name: 'Zoe', message: 'The rabbit!' }
  const send = (extra: object = {}, options: Options = {}) => call('POST', '/api/reviews', { body: { ...review, ...extra }, ...options })
  const saved = (name: string) => db.prepare('SELECT * FROM reviews WHERE name = ?').bind(name).first()

  test('are kept with the page and language they came from', async () => {
    const { status, data } = await send({}, { headers: { 'Accept-Language': 'pt' } })
    assert.equal(status, 201)
    assert.deepEqual(data, { ok: true })
    const { id, created_at, ...row } = (await saved('Zoe'))!
    assert.ok(id && Math.abs(Date.now() - Number(created_at)) < 60_000)
    assert.deepEqual(row, { ...review, lang: 'pt' })
    assert.equal((await send({ page: 'newyear', name: 'Newyear' })).status, 201)
  })

  test('need only a rating', async () => {
    assert.equal((await send({ name: '', message: undefined, rating: 1 })).status, 201)
    for (const rating of [0, 6, 2.5, '5', null, undefined]) {
      const { status, data } = await send({ rating })
      assert.equal(status, 400, String(rating))
      assert.equal(data.code, 'bad_rating')
    }
    assert.equal((await send({ page: 'other' })).status, 400)
  })

  test('take no links or cruelty, and are cut to length', async () => {
    assert.equal((await send({ message: 'see www.spam.example' })).data.code, 'bad_text')
    assert.equal((await send({ name: 'kys' })).data.code, 'bad_text')
    await send({ name: 'Long', message: 'a'.repeat(2000) })
    assert.equal(String((await saved('Long'))!.message).length, LIMITS.review)
  })

  test('can’t be read from the site, and one connection can send only a few', async () => {
    assert.equal((await call('GET', '/api/reviews')).status, 405)
    const ip = newIp()
    for (let i = 0; i < 5; i++) assert.equal((await send({}, { ip })).status, 201)
    assert.equal((await send({}, { ip })).status, 429)
  })
})
