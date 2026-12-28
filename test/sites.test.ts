/** Which address each edition lives at, with a domain and without one. First the rules, then the real Worker. */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { DEFAULT_LOOK } from '../shared/garden.ts'
import { DEFAULT_TOWN } from '../shared/newyear.ts'
import { buryUntil, momentsIn } from '../shared/newyear-rules.ts'
import { movedTo, rootOf, seasonOf, sitesFor } from '../shared/sites.ts'
import { shippedWorker } from './worker.ts'

const WINTER = Date.parse('2026-12-29T12:00:00Z')
const SPRING = Date.parse('2027-03-20T12:00:00Z')
const EASTER = 'https://easter.florovo.me'
const TOWNS = 'https://newyear.florovo.me'

/** Where an address leads, or 'stays'. */
const from = (address: string, now = WINTER, setting: unknown = 'florovo.me') => {
  const url = new URL(address)
  const sites = sitesFor(setting, url)
  return (sites && movedTo(sites, url, now)) ?? 'stays'
}

describe('the rules', () => {
  test('Florovo keeps winter on the bare domain and preserves owner links in spring', () => {
    const root = 'https://florovo.app'
    assert.equal(from(root + '/', WINTER, 'florovo.app'), 'stays')
    assert.equal(from(root + '/', SPRING, 'florovo.app'), 'https://easter.florovo.app/')
    assert.equal(from('https://newyear.florovo.app/', WINTER, 'florovo.app'), root + '/')
    for (const now of [WINTER, SPRING]) {
      assert.equal(from(root + '/newyear/t/test', now, 'florovo.app'), 'stays')
      assert.equal(from(root + '/t/test', now, 'florovo.app'), root + '/newyear/t/test')
    }
  })
  test('the setting is read however it was pasted, and anything else counts as none', () => {
    for (const good of ['florovo.me', ' Florovo.ME ', 'https://florovo.me/', 'http://www.florovo.me', 'www.florovo.me', 'florovo.me.', 'florovo.me:443', 'https://florovo.me/newyear?a#b']) {
      assert.equal(rootOf(good), 'florovo.me', good)
    }
    for (const bad of ['', '  ', undefined, null, 5, {}, 'florovo', 'localhost', 'https://', '.me', 'florovo..me', 'flo rovo.me', '127.0.0.1', 'a"b.me']) assert.equal(rootOf(bad), '', String(bad))
  })

  test('without a domain, and at any address that isn’t ours, nothing moves', () => {
    const paths = ['/', '/new', '/es', '/g/maya-pk5ks', '/newyear', '/newyear/t/maya-pk5ks', '/t/maya-pk5ks', '/robots.txt']
    for (const path of paths) {
      for (const host of ['florovo.me', 'newyear.florovo.me', 'easter.florovo.me', 'florovo.someone.workers.dev', 'localhost:5184']) {
        for (const setting of ['', null, 'nonsense']) assert.equal(from(`https://${host}${path}`, WINTER, setting), 'stays')
      }
      for (const host of [
        'florovo.someone.workers.dev', '1a2b3c4d-florovo.someone.workers.dev', 'localhost:5184', '127.0.0.1:8789', 'florovo.tech', 'notflorovo.me', 'florovo.me.example.com',
        'staging.florovo.me', 'a.newyear.florovo.me', 'newyear.florovo.me.example.com',
      ]) assert.equal(from(`https://${host}${path}`), 'stays', host + path)
    }
  })

  test('each address is known in any case, with any port, and with a dot at the end', () => {
    const here = (host: string) => sitesFor('florovo.me', new URL(`https://${host}/`))!.here
    for (const [host, edition] of [
      ['florovo.me', 'front'], ['www.florovo.me', 'front'], ['FLOROVO.me:8443', 'front'], ['Easter.Florovo.Me', 'easter'], ['easter.florovo.me:8443', 'easter'],
      ['easter.florovo.me.', 'easter'], ['NEWYEAR.FLOROVO.ME', 'newyear'], ['newyear.florovo.me:443', 'newyear'], ['new-year.florovo.me', undefined],
    ] as const) assert.equal(here(host), edition, host)
    // What a browser remembers belongs to one exact address, so all of these end up at the same one.
    for (const origin of ['http://newyear.florovo.me', 'https://newyear.florovo.me:8443', 'https://newyear.florovo.me.']) {
      assert.equal(from(`${origin}/newyear/t/maya-pk5ks?a=1`), `${TOWNS}/newyear/t/maya-pk5ks?a=1`)
    }
    assert.equal(from('http://easter.florovo.me/'), `${EASTER}/`)
  })

  test('the town’s address', () => {
    for (const path of ['/newyear', '/newyear/', '/newyear/es', '/newyear/new', '/newyear/t/maya-pk5ks', '/newyear/t/maya-pk5ks/', '/newyear/t/maya-pk5ks?a=1', '/robots.txt', '/newyear-og.jpg']) {
      assert.equal(from(TOWNS + path), 'stays', path)
    }
    for (const [path, address] of [
      ['/', '/newyear'], ['/?from=story', '/newyear?from=story'], ['/es', '/newyear/es'], ['/pt/', '/newyear/pt/'], ['/new', '/newyear/new'], ['/visit', '/newyear/visit'],
      ['/try', '/newyear/try'], ['/t/maya-pk5ks', '/newyear/t/maya-pk5ks'], ['/t/maya-pk5ks/?a=1', '/newyear/t/maya-pk5ks/?a=1'], ['/NewYear/t/maya-pk5ks', '/newyear/t/maya-pk5ks'],
      ['/newyears', '/newyear/newyears'], ['/nothing/here', '/newyear/nothing/here'],
      // A full stop from the end of a sentence doesn't make it a file.
      ['/visit.', '/newyear/visit.'],
    ] as const) assert.equal(from(TOWNS + path), TOWNS + address, path)
    assert.equal(from(`${TOWNS}/g/maya-pk5ks?a=1`), `${EASTER}/g/maya-pk5ks?a=1`)
  })

  test('the garden’s address', () => {
    for (const path of ['/', '/?a=1', '/es', '/pt/', '/new', '/try', '/visit', '/g/maya-pk5ks', '/g/maya-pk5ks/', '/nothing/here', '/newyears', '/og.jpg', '/robots.txt']) assert.equal(from(EASTER + path), 'stays', path)
    for (const [path, address] of [
      ['/newyear', '/newyear'], ['/newyear/', '/newyear/'], ['/newyear/t/maya-pk5ks?a=1&b=%20c', '/newyear/t/maya-pk5ks?a=1&b=%20c'], ['/newyear/es', '/newyear/es'],
      ['/NEWYEAR/visit', '/newyear/visit'], ['/t/maya-pk5ks', '/newyear/t/maya-pk5ks'],
    ] as const) assert.equal(from(EASTER + path), TOWNS + address, path)
  })

  test('the bare domain and www lead to what is in season, and old links to where they belong', () => {
    for (const front of ['https://florovo.me', 'https://www.florovo.me', 'http://florovo.me']) {
      for (const [path, winter, spring] of [
        ['/', `${TOWNS}/newyear`, `${EASTER}/`], ['/?a=1', `${TOWNS}/newyear?a=1`, `${EASTER}/?a=1`], ['/es', `${TOWNS}/newyear/es`, `${EASTER}/es`],
        ['/new', `${TOWNS}/newyear/new`, `${EASTER}/new`], ['/visit/', `${TOWNS}/newyear/visit/`, `${EASTER}/visit/`],
      ] as const) assert.deepEqual([from(front + path), from(front + path, SPRING)], [winter, spring], front + path)
      for (const now of [WINTER, SPRING]) {
        assert.equal(from(`${front}/g/maya-pk5ks?a=1`, now), `${EASTER}/g/maya-pk5ks?a=1`)
        assert.equal(from(`${front}/newyear/t/maya-pk5ks/?a=1`, now), `${TOWNS}/newyear/t/maya-pk5ks/?a=1`)
        assert.equal(from(`${front}/t/maya-pk5ks`, now), `${TOWNS}/newyear/t/maya-pk5ks`)
        assert.equal(from(`${front}/robots.txt`, now), 'stays')
      }
    }
  })

  test('the season turns on December 1, and once the last town on Earth can bury nothing more', () => {
    const last = buryUntil(momentsIn('Etc/GMT+12').opensAt)
    for (const [now, season] of [
      [Date.parse('2026-11-30T23:59:59Z'), 'easter'], [Date.parse('2026-12-01T00:00:00Z'), 'newyear'], [WINTER, 'newyear'], [Date.parse('2027-01-01T12:00:00Z'), 'newyear'],
      [last - 1, 'newyear'], [last, 'easter'], [SPRING, 'easter'], [Date.parse('2027-12-31T12:00:00Z'), 'easter'],
    ] as const) assert.equal(seasonOf(now), season, new Date(now).toISOString())
    assert.equal(new Date(last).toISOString(), '2027-01-15T12:00:00.000Z')
  })

  test('nobody is sent round in circles or away from the site', () => {
    for (const host of ['florovo.me', 'www.florovo.me', 'easter.florovo.me', 'newyear.florovo.me']) {
      for (const path of ['/', '//', '/new', '/t/a', '/g/a', '/g/', '/newyear', '/newyear//a', '//evil.example', '///evil.example/a', '/\\evil.example', '/@evil.example', '/newyear//evil.example', '/g//evil.example', '/%2f%2fevil.example', '/.well-known/a']) {
        for (const now of [WINTER, SPRING]) {
          const address = from(`https://${host}${path}`, now)
          if (address === 'stays') continue
          assert.match(address, /^https:\/\/(?:easter|newyear)\.florovo\.me\//)
          assert.ok([EASTER, TOWNS].includes(new URL(address).origin), address)
          assert.equal(from(address, now), 'stays', address)
        }
      }
    }
  })

  test('florovo.localhost tries it out on one computer', () => {
    assert.equal(from('http://florovo.localhost:4190/', WINTER, 'florovo.localhost'), 'http://newyear.florovo.localhost:4190/newyear')
    assert.equal(from('http://newyear.florovo.localhost:4190/newyear', WINTER, 'florovo.localhost'), 'stays')
  })

  test('the New Year pages never write the garden’s address themselves, because it can be another one', async () => {
    const folder = new URL('../src/newyear/', import.meta.url)
    for (const file of (await readdir(folder, { recursive: true })).filter((name) => name.endsWith('.tsx'))) {
      assert.doesNotMatch(await readFile(new URL(file, folder), 'utf8'), /href="\/(?:new|try|visit|g\/[^"]*)?"/, `${file}: use NEW_GARDEN from ui/spring.tsx`)
    }
  })
})

/** The Worker as it is sent, with the domain filled in. The clock is a header, as in worker.ts. */
const ENTRY = `
import worker from './shipped.js'
import { AsyncLocalStorage } from 'node:async_hooks'
const clock = new AsyncLocalStorage()
const real = Date.now.bind(Date)
Date.now = () => clock.getStore() ?? real()
export default { fetch: (request, env, ctx) => clock.run(Number(request.headers.get('Test-Clock')), () => worker.fetch(request, env, ctx)) }`

describe('the Worker', () => {
  let folder: string
  let shipped: string
  const running: Miniflare[] = []
  async function start(domain: string) {
    const config = JSON.parse((await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).replace(/^\s*\/\/.*$/gm, ''))
    assert.equal(typeof config.vars.ROOT_DOMAIN, 'string')
    const mf = new Miniflare(convertV4MiniflareOptions({
      modules: [{ type: 'ESModule', path: 'entry.js', contents: ENTRY }, { type: 'ESModule', path: 'shipped.js', contents: shipped }],
      modulesRoot: '/',
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: ['nodejs_als'],
      bindings: { ROOT_DOMAIN: domain },
      d1Databases: ['DB'],
      assets: {
        directory: join(folder, 'site'), binding: 'ASSETS', run_worker_first: config.assets.run_worker_first,
        routerConfig: { has_user_worker: true }, assetConfig: { not_found_handling: config.assets.not_found_handling },
      },
    }))
    running.push(mf)
    return mf
  }
  let site: Miniflare
  before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'florovo-sites-'))
    await mkdir(join(folder, 'site'))
    for (const name of ['index.html', 'newyear.html']) {
      await writeFile(join(folder, 'site', name), (await readFile(new URL(`../${name}`, import.meta.url), 'utf8')).replaceAll('%SITE%', 'Florovo'))
    }
    for (const name of ['robots.txt', 'favicon.svg']) await writeFile(join(folder, 'site', name), await readFile(new URL(`../public/${name}`, import.meta.url)))
    shipped = await shippedWorker()
    site = await start('florovo.me')
  })
  after(async () => {
    await Promise.all(running.map((mf) => mf.dispose()))
    if (folder) await rm(folder, { recursive: true, force: true })
  })

  type Options = { at?: number; method?: string; body?: unknown; headers?: Record<string, string>; mf?: Miniflare }
  async function call(address: string, { at = WINTER, method = 'GET', body, headers = {}, mf = site }: Options = {}) {
    const response = await mf.dispatchFetch(address, {
      method, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Test-Clock': String(at), 'Sec-Fetch-Mode': 'navigate', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    })
    return { status: response.status, headers: response.headers, text: await response.text(), location: response.headers.get('Location') }
  }
  /** Follows redirects as a browser would. */
  async function visit(address: string, options: Options = {}): Promise<Awaited<ReturnType<typeof call>> & { address: string }> {
    for (let hops = 0; hops < 4; hops++) {
      const reply = await call(address, options)
      if (!reply.location) return { ...reply, address }
      address = new URL(reply.location, address).href
    }
    throw new Error(`Round in circles at ${address}`)
  }
  const edition = (text: string) => (text.includes('src/newyear/main.tsx') ? 'newyear' : text.includes('src/main.tsx') ? 'easter' : 'none')
  const canonical = (text: string) => /<link rel="canonical" href="([^"]*)"/.exec(text)?.[1]
  const about = (text: string, tag: string) => new RegExp(`property="${tag}" content="([^"]*)"`).exec(text)?.[1]

  test('every page comes from its own address, and says so', async () => {
    for (const [asked, address, which, main] of [
      [`${TOWNS}/`, `${TOWNS}/newyear`, 'newyear', '/newyear'], [`${TOWNS}/es`, `${TOWNS}/newyear/es`, 'newyear', '/newyear/es'], [`${EASTER}/`, `${EASTER}/`, 'easter', '/'],
      [`${EASTER}/pt`, `${EASTER}/pt`, 'easter', '/pt'], [`${EASTER}/new`, `${EASTER}/new`, 'easter', '/'], [`${EASTER}/newyear`, `${TOWNS}/newyear`, 'newyear', '/newyear'],
      ['http://florovo.me/', `${TOWNS}/newyear`, 'newyear', '/newyear'],
    ] as const) {
      const page = await visit(asked)
      assert.deepEqual([page.status, page.address, edition(page.text)], [200, address, which], asked)
      const origin = new URL(address).origin
      assert.deepEqual([canonical(page.text), about(page.text, 'og:url')], [origin + main, origin + main], asked)
      assert.ok(about(page.text, 'og:image')!.startsWith(`${origin}/`), asked)
      assert.equal(page.headers.get('X-Robots-Tag'), null, asked)
      assert.equal(page.headers.get('Content-Security-Policy'), "frame-ancestors 'none'")
      // Only the town's page leads to the other edition.
      assert.equal(/<html[^>]* data-easter="([^"]*)"/.exec(page.text)?.[1], which === 'newyear' ? EASTER : undefined, asked)
    }
    assert.equal((await visit('https://www.florovo.me/', { at: SPRING })).address, `${EASTER}/`)
  })

  test('a redirect is never kept, and only pages are redirected', async () => {
    const reply = await call('https://florovo.me/newyear/t/maya-pk5ks?a=1')
    assert.deepEqual([reply.status, reply.location, reply.headers.get('Cache-Control')], [302, `${TOWNS}/newyear/t/maya-pk5ks?a=1`, 'no-store'])
    assert.equal((await call('https://florovo.me/', { method: 'HEAD' })).status, 302)
    for (const origin of ['https://florovo.me', EASTER, TOWNS]) {
      assert.equal((await call(`${origin}/`, { method: 'POST' })).status, 405)
      const robots = await call(`${origin}/robots.txt`)
      assert.deepEqual([robots.status, robots.text], [200, await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8')])
      assert.equal((await call(`${origin}/favicon.svg`)).status, 200)
      assert.equal((await call(`${origin}/api/none`)).status, 404)
    }
    // For a file that isn't there the garden's page would come, and from the wrong address.
    assert.equal(edition((await visit(`${TOWNS}/none.html`)).text), 'newyear')
    assert.equal(edition((await visit(`${EASTER}/none.txt`)).text), 'easter')
  })

  test('workers.dev and previews work as before and stay out of search engines', async () => {
    for (const origin of ['https://florovo.someone.workers.dev', 'http://localhost:8789']) {
      for (const [path, which] of [['/', 'easter'], ['/new', 'easter'], ['/es', 'easter'], ['/newyear', 'newyear'], ['/newyear/t/none-22222', 'newyear'], ['/g/none-22222', 'easter']] as const) {
        const page = await call(origin + path)
        assert.deepEqual([page.status, edition(page.text), page.headers.get('X-Robots-Tag'), canonical(page.text)], [200, which, 'noindex', undefined], origin + path)
        assert.ok(!page.text.includes('data-easter'))
      }
    }
  })

  test('without a domain nothing is different anywhere', async () => {
    const mf = await start('')
    for (const origin of ['https://florovo.me', TOWNS, EASTER, 'https://florovo.someone.workers.dev']) {
      for (const [path, which] of [['/', 'easter'], ['/new', 'easter'], ['/es', 'easter'], ['/newyear', 'newyear'], ['/newyear/visit', 'newyear'], ['/t/maya-pk5ks', 'easter']] as const) {
        const page = await call(origin + path, { mf })
        assert.deepEqual([page.status, edition(page.text), page.headers.get('X-Robots-Tag'), canonical(page.text)], [200, which, path === '/newyear/visit' ? 'noindex' : null, undefined], origin + path)
        assert.ok(!page.text.includes('data-easter'))
      }
    }
    assert.equal((await call(`${TOWNS}/`, { mf })).text, await readFile(join(folder, 'site', 'index.html'), 'utf8'))
  })

  test('an owner, and a friend with the codes, are known again where they were, and only there', async () => {
    for (const [origin, api, page, thing] of [
      [TOWNS, '/api/towns', '/newyear/t/', { name: 'Maya', look: DEFAULT_TOWN, tz: 'Asia/Dhaka' }],
      [EASTER, '/api/gardens', '/g/', { name: 'Maya', look: DEFAULT_LOOK, tz: 'Asia/Dhaka', holiday: 'easter' }],
    ] as const) {
      const made = await call(origin + api, { method: 'POST', body: thing })
      assert.equal(made.status, 201, made.text)
      const { id, key } = JSON.parse(made.text)
      const cookies = made.headers.getSetCookie()
      // No Domain, so the browser gives them back to this address and no other.
      for (const cookie of cookies) assert.ok(!/domain=/i.test(cookie) && /; Secure; SameSite=Lax$/.test(cookie), cookie)
      const paths = cookies.map((cookie) => /; Path=([^;]*)/.exec(cookie)![1])
      assert.deepEqual(paths, [`${api}/${id}`, `${page}${id}`, '/'])
      const Cookie = cookies.map((cookie) => cookie.split(';')[0]).join('; ')
      const seen = JSON.parse((await call(`${origin}${api}/${id}`, { headers: { Cookie } })).text)
      assert.deepEqual([seen.isOwner, seen.key], [true, key])

      // The page is served at the address the second cookie is for, by the full link, the bare domain's and the other edition's.
      const front = await visit(`https://florovo.me${page}${id}`)
      const other = await visit(`${origin === TOWNS ? EASTER : TOWNS}${page}${id}`)
      for (const { address, status, text, headers } of [front, other]) {
        assert.deepEqual([address, status, headers.get('X-Robots-Tag')], [`${origin}${page}${id}`, 200, 'noindex'])
        assert.deepEqual([canonical(text), about(text, 'og:url')], [address, address])
        assert.match(text, /<title>[^<]*Maya/)
      }
      // And a page made before the domain still has its API and its owner on workers.dev.
      assert.equal(JSON.parse((await call(`https://florovo.someone.workers.dev${api}/${id}`, { headers: { Authorization: `Bearer ${key}` } })).text).isOwner, true)

      const codes = JSON.parse((await call(`${origin}${api}/${id}/codes`, { headers: { Cookie } })).text)
      const entered = await call(`${origin}/api/${origin === TOWNS ? 'visit-town' : 'visit'}`, { method: 'POST', body: codes })
      assert.deepEqual([entered.status, JSON.parse(entered.text)], [200, { id }])
      assert.deepEqual(entered.headers.getSetCookie().map((cookie) => /; Path=([^;]*)/.exec(cookie)![1]), [`${api}/${id}`, `${page}${id}`])
    }
  })
})
