/** The New Year edition's API and pages. Each request says what time it is, see worker.ts, so nothing here waits for midnight. */
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { after, before, describe, test } from 'node:test'
import { DEFAULT_LOOK, LIMITS, readMine } from '../shared/garden.ts'
import { DEFAULT_TOWN, TOWN_LIMITS } from '../shared/newyear.ts'
import { buryUntil, clearedAt, momentsIn, readMyTowns } from '../shared/newyear-rules.ts'
import { ORIGIN, shippedWorker, startWorker } from './worker.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const CHRISTMAS = Date.parse('2026-12-25T12:00:00Z')
/** Where every town here is unless it says otherwise. */
const TZ = 'Asia/Dhaka'
const { opensAt, capsuleAt } = momentsIn(TZ)
const YEAR_COOKIE = 400 * 86400

let worker: Awaited<ReturnType<typeof startWorker>>
before(async () => {
  const page = async (name: string) => (await readFile(new URL(`../${name}`, import.meta.url), 'utf8')).replaceAll('%SITE%', 'Florovo')
  worker = await startWorker({ 'index.html': await page('index.html'), 'newyear.html': await page('newyear.html') })
})
after(() => worker?.stop())
const rows = async (sql: string, ...values: unknown[]) => (await worker.db.prepare(sql).bind(...values).all<any>()).results

let lastIp = 0
/** Every caller gets an address of its own unless the test is about sharing one. */
const newIp = () => `10.1.${lastIp >> 8}.${lastIp++ & 255}`

/** `at` is what the server's clock says. It's null in the tests that use the real one. */
type Options = { at?: number | number[] | null; body?: unknown; key?: string; cookie?: string; ip?: string; headers?: Record<string, string>; raw?: string }
async function call(method: string, path: string, { at = CHRISTMAS, body, key, cookie, ip = newIp(), headers = {}, raw }: Options = {}) {
  const response = await worker.mf.dispatchFetch(ORIGIN + path, {
    method,
    headers: {
      'CF-Connecting-IP': ip,
      ...(at === null ? {} : { 'Test-Clock': String(at) }),
      ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  })
  const text = await response.text()
  const data: any = response.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : undefined
  return { status: response.status, headers: response.headers, text, data, /** All of it, as it came over the wire. */ raw: `${JSON.stringify([...response.headers])}\n${text}` }
}
/** "name=value" of a cookie that was set. */
const cookieFrom = ({ headers }: { headers: { getSetCookie(): string[] } }, name: string) =>
  headers.getSetCookie().find((cookie) => cookie.startsWith(name))?.split(';')[0]

type Town = { id: string; key: string; path: string }
const newTown = { name: 'Maya', look: DEFAULT_TOWN, tz: TZ }
async function build(extra: object = {}, options: Options = {}): Promise<Town> {
  const { status, data, text } = await call('POST', '/api/towns', { body: { ...newTown, ...extra }, ...options })
  assert.equal(status, 201, text)
  return { ...data, path: `/api/towns/${data.id}` }
}

const FIREWORK = { kind: 'firework', style: { shape: 'willow', main: 'orchid', second: 'copper' }, from: 'Secretive Sam', message: 'Whispered wishes' }
const LANTERN = { kind: 'lantern', style: { form: 'globe', pattern: 'petals', paper: 'plum' }, from: 'Lurking Lena', message: 'Quiet hopes' }
const CAPSULE = { kind: 'capsule', style: { case: 'chest' }, from: 'Prophetic Pia', message: 'Buried prediction' }
const send = (town: Town, gift: object, options: Options = {}) => call('POST', `${town.path}/gifts`, { body: gift, ...options })
const mustSend = async (town: Town, gift: object, options: Options = {}) => {
  const reply = await send(town, gift, options)
  assert.equal(reply.status, 201, reply.text)
  return { ...reply, cookie: cookieFrom(reply, 'town-friend_')! }
}
const view = async (town: Town, options: Options = {}) => (await call('GET', town.path, options)).data
const refusal = ({ status, data }: { status: number; data: any }) => [status, data.code]
const times = <T>(count: number, make: (i: number) => Promise<T>) => Promise.all(Array.from({ length: count }, (_, i) => make(i)))
/** Fills a town up without asking the Worker. */
const fill = (town: Town, kind: string, count: number) =>
  rows(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
    INSERT INTO gifts SELECT ?2 || ?3 || i, ?2, ?3, '{}', 'a', 'b', 'someone' || i, 0 FROM n`, count, town.id, kind)

describe('making a town', () => {
  test('gives back an id and a key, and stores only a hash of the key', async () => {
    const { id, key } = await build()
    assert.match(id, /^maya-[bcdfghjkmnpqrstvwxyz2-9]{5}$/)
    assert.match(key, /^[\w-]{43}$/)
    const [row] = await rows('SELECT * FROM towns WHERE id = ?', id)
    assert.match(row.key_hash, /^[0-9a-f]{64}$/)
    assert.ok(!JSON.stringify(row).includes(key))
  })

  test('anyone may see it, exactly as TownView says', async () => {
    const town = await build({ name: '  Maya  <b> ' })
    const { status, headers, data } = await call('GET', town.path)
    assert.equal(status, 200)
    assert.equal(headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(headers.getSetCookie(), [])
    const seen = {
      id: town.id, name: 'Maya <b>', look: DEFAULT_TOWN, opensAt, capsuleAt, now: CHRISTMAS, open: false, capsulesOpen: false, closed: false, locked: false,
      counts: { firework: 0, lantern: 0, capsule: 0 }, isOwner: false, left: { sky: 5, capsules: 2 },
    }
    assert.deepEqual(data, seen)
    assert.deepEqual(await view(town, { key: town.key }), { ...seen, isOwner: true, left: { sky: 0, capsules: 5 } })
  })

  test('its moments come where its owner lives, wherever that is', async () => {
    await Promise.all([
      ['UTC', 'Z'], ['Pacific/Kiritimati', '+14:00'], ['Pacific/Pago_Pago', '-11:00'], ['Asia/Kathmandu', '+05:45'], ['Asia/Dhaka', '+06:00'],
      ['America/Sao_Paulo', '-03:00'], ['America/St_Johns', '-03:30'],
    ].map(async ([tz, offset]) => {
      const midnight = Date.parse(`2027-01-01T00:00:00${offset}`)
      const town = await build({ tz })
      const seen = await view(town, { at: midnight - 1 })
      assert.deepEqual([seen.opensAt, seen.capsuleAt, seen.open], [midnight, Date.parse(`2027-12-31T00:00:00${offset}`), false], tz)
      assert.equal((await view(town, { at: midnight })).open, true, tz)
      // A town can be made until its own midnight and not after.
      await build({ tz }, { at: midnight - 1 })
      assert.deepEqual(refusal(await call('POST', '/api/towns', { at: midnight, body: { ...newTown, tz } })), [400, 'past'], tz)
    }))
  })

  test('refuses bad input with a sentence', async () => {
    await Promise.all([
      { name: ' ' }, { name: 'www.spam.example' }, { name: 5 }, { look: {} }, { look: DEFAULT_LOOK }, { look: { ...DEFAULT_TOWN, tower: 'eiffel' } },
      { tz: 'Nowhere/Land' }, { tz: '' }, { tz: '+06:00' }, { tz: 5 }, { tz: null }, { tz: ['UTC'] }, { tz: 'x'.repeat(5000) },
    ].map(async (bad) => {
      const { status, data } = await call('POST', '/api/towns', { body: { ...newTown, ...bad } })
      assert.equal(status, 400, JSON.stringify(bad))
      assert.match(data.error, /\.$/)
      assert.doesNotMatch(data.error, /garden|egg/)
    }))
    assert.equal((await call('POST', '/api/towns', { raw: '{nope' })).status, 400)
    assert.equal((await call('POST', '/api/towns', { raw: '{}', headers: { 'Content-Type': 'text/plain' } })).status, 415)
    assert.equal((await call('POST', '/api/towns', { body: { ...newTown, name: 'x'.repeat(9000) } })).status, 413)
  })

  test('the owner can’t choose the moment, then or later', async () => {
    const town = await build({ opensAt: 5, opens_at: 5, capsuleAt: 5, now: 5 })
    await call('PATCH', town.path, { key: town.key, body: { closed: false, tz: 'Pacific/Kiritimati', opensAt: 5, opens_at: 5, capsule_at: 5 } })
    const seen = await view(town)
    assert.deepEqual([seen.opensAt, seen.capsuleAt], [opensAt, capsuleAt])
    assert.equal((await call('PATCH', town.path, { key: town.key, body: { tz: 'Pacific/Kiritimati' } })).status, 400)
  })

  test('100 a day from one connection, counted apart from gardens', async () => {
    const ip = newIp()
    for (let i = 0; i < 5; i++) await times(20, () => build({}, { ip }))
    assert.deepEqual(refusal(await call('POST', '/api/towns', { ip, body: newTown })), [429, 'slow_down'])
    assert.equal((await call('POST', '/api/gardens', { ip, body: { name: 'Maya', look: DEFAULT_LOOK, tz: TZ, holiday: 'easter' } })).status, 201)
    await build({}, { ip, at: CHRISTMAS + DAY })
  })

  test('unknown towns, paths and methods', async () => {
    assert.deepEqual(refusal(await call('GET', '/api/towns/zzzzzzzz')), [404, 'not_found'])
    assert.equal((await call('POST', '/api/towns/zzzzzzzz/gifts', { body: FIREWORK })).status, 404)
    for (const path of ['/api/towns/', '/api/towns/x/nope', '/api/townsfolk', '/api/towns/x/gifts/y/z']) assert.equal((await call('GET', path)).status, 404, path)
    const wrong = await call('PUT', '/api/towns')
    assert.deepEqual([wrong.status, wrong.headers.get('Allow')], [405, 'POST'])
    assert.equal((await call('GET', '/api/visit-town')).status, 405)
  })
})

/** One of each kind from friends and a capsule from the owner, with everything about them that must stay secret. */
async function busyTown(extra: object = {}) {
  const town = await build(extra)
  const sam = await mustSend(town, FIREWORK, { at: CHRISTMAS + 1 })
  const lena = await mustSend(town, LANTERN, { at: CHRISTMAS + 2 })
  const pia = await mustSend(town, CAPSULE, { at: CHRISTMAS + 3, cookie: sam.cookie })
  const own = await mustSend(town, { ...CAPSULE, from: 'Own Olga', message: 'Private forecast', style: { case: 'jar' } }, { at: CHRISTMAS + 4, key: town.key })
  const ids: Record<string, string> = {}
  for (const row of await rows('SELECT id, sender FROM gifts WHERE town_id = ?', town.id)) ids[row.sender] = row.id
  const words = {
    names: ['Secretive', 'Lurking', 'Prophetic', 'Olga'],
    messages: ['Whispered', 'wishes', 'Quiet', 'hopes', 'Buried', 'prediction', 'Private', 'forecast'],
    ids: Object.values(ids),
    sky: ['willow', 'orchid', 'copper', 'globe', 'petals', 'plum'],
    capsules: ['chest', '"jar"', '"case"'],
  }
  return { town, sam, lena, pia, own, ids, words }
}
const mustNotSay = (replies: { raw: string }[], secrets: string[]) => {
  for (const { raw } of replies) for (const secret of secrets) assert.ok(!raw.includes(secret), `"${secret}" in ${raw}`)
}
const COUNTS = { firework: 1, lantern: 1, capsule: 2 }

describe('the lock', () => {
  test('before midnight nobody is told anything but the counts, whoever they are and however they ask', async () => {
    const { town, sam, lena, pia, own, ids, words } = await busyTown()
    const { path, key, id } = town
    const askers: Options[] = [
      {}, { key }, { cookie: `town_${id}=${key}` }, { cookie: sam.cookie }, { cookie: lena.cookie }, { cookie: `${sam.cookie}; town_${id}=${key}` },
      { key: 'wrong' }, { key: key.slice(0, -1) }, { key: key.toLowerCase() }, { cookie: `town_${id}=wrong` }, { cookie: `garden_${id}=${key}` }, { headers: { Authorization: 'Basic x' } },
      { cookie: `town-friend_${id}=${'owner'.padEnd(43, 'x')}` },
    ]
    const odd = {
      Date: 'Fri, 01 Jan 2027 00:00:00 GMT', 'If-Modified-Since': 'Fri, 01 Jan 2027 00:00:00 GMT', 'X-Now': '9999999999999', 'X-Forwarded-For': '127.0.0.1', 'X-HTTP-Method-Override': 'DELETE',
    }
    const replies: { raw: string }[] = [sam, lena, pia, own]
    for (const at of [CHRISTMAS + DAY, opensAt - 1]) {
      for (const who of askers) {
        const views = await Promise.all([
          call('GET', path, { at, ...who }),
          call('GET', `${path}?open=1&now=9999999999999&opensAt=0&isOwner=true&gifts=1&capsules=1&sky=1&key=${key}`, { at, ...who, headers: { ...odd, ...who.headers } }),
        ])
        for (const { status, data } of views) {
          assert.equal(status, 200)
          assert.deepEqual(data.counts, COUNTS)
          assert.deepEqual(['sky', 'gifts', 'capsules'].filter((name) => name in data), [])
        }
        replies.push(...views, ...(await Promise.all([
          call('GET', `/newyear/t/${id}`, { at, ...who }),
          call('POST', `${path}/gifts`, { at, ...who, body: { ...FIREWORK, message: '' } }),
          call('GET', `${path}/gifts`, { at, ...who }),
          call('GET', `${path}/codes`, { at, ...who }),
          ...[ids['Secretive Sam'], ids['Prophetic Pia'], 'bbbbbbbbbbbb'].map((gift) => call('DELETE', `${path}/gifts/${gift}`, { at, ...who })),
        ])))
      }
      replies.push(await call('PATCH', path, { at, key, body: { look: DEFAULT_TOWN, closed: false, locked: false } }))
    }
    mustNotSay(replies, Object.values(words).flat())
    assert.equal((await rows('SELECT id FROM gifts WHERE town_id = ?', id)).length, 4)
  })

  test('from midnight visitors get kinds and styles in order, their own marked, and never a name, a word or an id', async () => {
    const { town, sam, lena, words } = await busyTown()
    const { path, key, id } = town
    const [firework, lantern] = [FIREWORK, LANTERN].map(({ kind, style }) => ({ kind, style }))
    const replies: { raw: string }[] = []
    for (const at of [opensAt, opensAt + 3 * DAY, capsuleAt - 1, capsuleAt, capsuleAt + DAY]) {
      const askers: [Options, unknown[]][] = [
        [{}, [firework, lantern]], [{ key: 'wrong' }, [firework, lantern]], [{ cookie: `town_${id}=wrong` }, [firework, lantern]],
        [{ cookie: sam.cookie }, [{ ...firework, mine: true }, lantern]], [{ cookie: lena.cookie }, [firework, { ...lantern, mine: true }]],
      ]
      for (const [who, sky] of askers) {
        const reply = await call('GET', `${path}?isOwner=true`, { at, ...who })
        assert.deepEqual(reply.data.sky, sky)
        assert.deepEqual(reply.data.counts, COUNTS)
        assert.deepEqual([reply.data.open, reply.data.capsulesOpen, reply.data.isOwner], [true, at >= capsuleAt, false])
        assert.deepEqual(['gifts', 'capsules', 'key'].filter((name) => name in reply.data), [])
        replies.push(reply, await call('GET', `/newyear/t/${id}`, { at, ...who }))
      }
      // A page the owner opens asks for its own view, so it holds nothing at all.
      const own = await call('GET', `/newyear/t/${id}`, { at, cookie: `town_${id}=1` })
      assert.ok(!own.text.includes('town-data'))
      replies.push(own)
    }
    mustNotSay(replies, [...words.names, ...words.messages, ...words.ids, ...words.capsules, key])
  })

  test('from midnight the owner reads everything but the capsules, which wait for their own day', async () => {
    const { town, ids, words } = await busyTown()
    const { path, key, id } = town
    const gifts = [{ ...FIREWORK, id: ids['Secretive Sam'] }, { ...LANTERN, id: ids['Lurking Lena'] }]
    for (const who of [{ key }, { cookie: `town_${id}=${key}` }]) {
      const waiting = []
      for (const at of [opensAt, opensAt + 20 * DAY, capsuleAt - 1]) {
        const reply = await call('GET', path, { at, ...who })
        assert.deepEqual(reply.data.gifts, gifts)
        assert.deepEqual([reply.data.capsulesOpen, 'capsules' in reply.data, 'sky' in reply.data], [false, false, false])
        waiting.push(reply)
        for (const gift of [ids['Prophetic Pia'], ids['Own Olga']]) waiting.push(await call('DELETE', `${path}/gifts/${gift}`, { at, ...who }))
      }
      mustNotSay(waiting, [...words.capsules, 'Prophetic', 'Olga', 'Buried', 'prediction', 'Private', 'forecast', ids['Prophetic Pia']!, ids['Own Olga']!])

      const last = await call('GET', path, { at: capsuleAt, ...who })
      assert.deepEqual(last.data.gifts, gifts)
      assert.deepEqual(last.data.capsules, [
        { ...CAPSULE, id: ids['Prophetic Pia'] },
        { kind: 'capsule', style: { case: 'jar' }, id: ids['Own Olga'], from: 'Own Olga', message: 'Private forecast' },
      ])
    }
  })

  test('the database can’t say who sent what either', async () => {
    const { town, sam, pia } = await busyTown()
    const stored = JSON.stringify(await rows('SELECT * FROM gifts WHERE town_id = ?', town.id))
    assert.ok(!stored.includes(sam.cookie.split('=')[1]!))
    assert.equal(pia.cookie, sam.cookie, 'a friend keeps the same cookie')
    const marks = (await rows('SELECT friend FROM gifts WHERE town_id = ? ORDER BY created_at', town.id)).map((row) => row.friend)
    assert.equal(marks[0], marks[2])
    assert.notEqual(marks[0], marks[1])
    assert.equal(marks[3], 'owner')
  })
})

describe('the moment itself', () => {
  test('a firework is taken until the stroke and refused at it', async () => {
    const town = await build()
    await mustSend(town, FIREWORK, { at: opensAt - 1000 })
    await mustSend(town, LANTERN, { at: opensAt - 1 })
    for (const gift of [FIREWORK, LANTERN]) for (const at of [opensAt, opensAt + 1, opensAt + 90 * DAY]) assert.deepEqual(refusal(await send(town, gift, { at })), [409, 'open'])
    const seen = await view(town, { at: opensAt })
    assert.deepEqual([seen.counts.firework, seen.counts.lantern, seen.left], [1, 1, { sky: 0, capsules: 2 }])
  })

  test('capsules are taken for two weeks more, from friends and the owner alike', async () => {
    const town = await build()
    const end = buryUntil(opensAt)
    for (const at of [opensAt, end - 1]) for (const who of [{}, { key: town.key }]) await mustSend(town, CAPSULE, { at, ...who })
    for (const at of [end, capsuleAt]) {
      for (const who of [{}, { key: town.key }]) {
        assert.deepEqual(refusal(await send(town, CAPSULE, { at, ...who })), [409, 'too_late'])
        assert.deepEqual((await view(town, { at, ...who })).left, { sky: 0, capsules: 0 })
      }
    }
  })

  test('midnight can strike halfway through sending, and the gift still isn’t taken', async () => {
    const town = await build()
    const late = buryUntil(opensAt)
    for (const [gift, stroke, code] of [[FIREWORK, opensAt, 'open'], [CAPSULE, late, 'too_late']] as const) {
      // One more look at the clock before the stroke each time, until the whole request fits in front of it.
      const replies = await times(9, (looks) => send(town, gift, { at: [...Array<number>(looks).fill(stroke - 1), stroke] }))
      const refused = replies.filter(({ status }) => status !== 201)
      assert.ok(refused.length >= 3 && refused.length < 9, `${refused.length} refused`)
      for (const reply of refused) assert.deepEqual(refusal(reply), [409, code])
      assert.deepEqual(await rows('SELECT id FROM gifts WHERE town_id = ? AND kind = ? AND created_at >= ?', town.id, gift.kind, stroke), [])
    }
  })

  test('nothing slips in while midnight passes', async () => {
    const town = await build()
    const stroke = Date.now() + 700
    await worker.db.prepare('UPDATE towns SET opens_at = ? WHERE id = ?').bind(stroke, town.id).run()
    const sent = await times(40, async (i) => {
      await new Promise((resolve) => setTimeout(resolve, i * 35))
      return send(town, FIREWORK, { at: null })
    })
    const first = await view(town, { at: null })
    const taken = sent.filter(({ status }) => status === 201).length
    assert.ok(taken > 0 && taken < 40, `${taken} taken`)
    assert.ok(sent.every(({ status, data }) => status === 201 || data.code === 'open'))
    assert.deepEqual([first.open, first.sky.length], [true, taken])
    assert.deepEqual(await rows('SELECT id FROM gifts WHERE town_id = ? AND created_at >= ?', town.id, stroke), [])
  })
})

describe('what people send', () => {
  test('is tidied, keeps its lines and has a longer page for a prediction', async () => {
    const town = await build()
    await mustSend(town, { ...FIREWORK, from: '  Zoë \n R. ', message: ' one\r\n\r\n two   three' + 'x'.repeat(300), extra: 1, style: { ...FIREWORK.style, opensAt: 0 } }, { at: CHRISTMAS })
    await mustSend(town, { ...CAPSULE, message: 'y'.repeat(300) }, { at: CHRISTMAS + 1 })
    const seen = await view(town, { key: town.key, at: capsuleAt })
    assert.equal(seen.gifts[0].from, 'Zoë R.')
    assert.ok(seen.gifts[0].message.startsWith('one\ntwo threexxx'))
    assert.equal(seen.gifts[0].message.length, TOWN_LIMITS.message)
    assert.deepEqual(seen.gifts[0].style, FIREWORK.style)
    assert.equal(seen.capsules[0].message.length, TOWN_LIMITS.prediction)
  })

  test('is refused when it’s empty, unkind, a link or made up', async () => {
    const town = await build()
    await Promise.all([
      { from: '' }, { from: 'bit.ly/abc' }, { message: ' \n ' }, { message: 'see https://example.com' }, { message: 'kys' }, { message: 'Te voy a matar' }, { message: 5 },
      { kind: 'rocket' }, { kind: 'lantern' }, { style: { ...FIREWORK.style, main: 'red' } }, { style: null }, { kind: 'capsule', style: { case: 'box' } },
    ].map(async (bad) => {
      const { status, data } = await send(town, { ...FIREWORK, ...bad })
      assert.equal(status, 400, JSON.stringify(bad))
      assert.match(data.error, /\.$/)
    }))
    assert.deepEqual((await view(town)).counts, { firework: 0, lantern: 0, capsule: 0 })
  })

  test('can’t hide anything behind characters nobody sees, while emoji and other scripts keep theirs', async () => {
    const town = await build()
    for (const message of ['evil.\u200Dcom', 'evil.\uFE0Fcom', 'evil.c\u034Fom', 'evil.c\u{E0020}om', 'k\uFE0Fys', '\uFE0F', '\u{E0020}\u034F']) {
      assert.equal((await send(town, { ...FIREWORK, message })).status, 400, JSON.stringify(message))
    }
    assert.equal((await send(town, { ...FIREWORK, from: '\uFE0F' })).status, 400)
    const kind = 'Love \u2764\uFE0F from all of us \u{1F469}\u200D\u{1F467}'
    await mustSend(town, { ...FIREWORK, message: kind })
    assert.equal((await view(town, { key: town.key, at: opensAt })).gifts[0].message, kind)
  })
})

describe('limits', () => {
  test('5 for the sky and 2 capsules from one friend, wherever they connect from', async () => {
    const [town, other] = [await build(), await build()]
    const { cookie, data } = await mustSend(town, FIREWORK)
    assert.deepEqual(data, { ok: true, counts: { firework: 1, lantern: 0, capsule: 0 }, left: { sky: 4, capsules: 2 } })
    for (const gift of [LANTERN, FIREWORK, LANTERN]) await mustSend(town, gift, { cookie })
    assert.deepEqual((await mustSend(town, FIREWORK, { cookie })).data.left, { sky: 0, capsules: 2 })
    for (const gift of [FIREWORK, LANTERN]) assert.deepEqual(refusal(await send(town, gift, { cookie })), [409, 'enough'])
    await mustSend(town, CAPSULE, { cookie })
    assert.deepEqual((await mustSend(town, CAPSULE, { cookie })).data, { ok: true, counts: { firework: 3, lantern: 2, capsule: 2 }, left: { sky: 0, capsules: 0 } })
    assert.deepEqual(refusal(await send(town, CAPSULE, { cookie })), [409, 'enough'])
    assert.deepEqual((await view(town, { cookie })).left, { sky: 0, capsules: 0 })
    assert.deepEqual((await view(town)).left, { sky: 5, capsules: 2 }, 'another friend has a count of their own')
    await mustSend(other, FIREWORK, { cookie })
  })

  test('the owner buries up to 5 capsules and sends nothing to their own sky', async () => {
    const town = await build()
    const { key } = town
    for (const gift of [FIREWORK, LANTERN]) {
      for (const at of [CHRISTMAS, opensAt]) assert.deepEqual(refusal(await send(town, gift, { key, at })), [403, 'owner'])
      assert.deepEqual(refusal(await send(town, gift, { cookie: `town_${town.id}=${key}` })), [403, 'owner'])
    }
    for (let left = 4; left >= 0; left--) {
      const reply = await send(town, CAPSULE, { key })
      assert.deepEqual([reply.status, reply.data.left], [201, { sky: 0, capsules: left }])
      assert.equal(cookieFrom(reply, 'town-friend_'), undefined)
    }
    assert.deepEqual(refusal(await send(town, CAPSULE, { key })), [409, 'enough'])
    await mustSend(town, CAPSULE)
  })

  test('one friend sending everything at the same moment still gets only 5', async () => {
    const town = await build()
    const { cookie } = await mustSend(town, FIREWORK)
    const replies = await times(10, (i) => send(town, i % 2 ? FIREWORK : LANTERN, { cookie }))
    assert.deepEqual(replies.map(({ status }) => status).sort(), [201, 201, 201, 201, 409, 409, 409, 409, 409, 409])
    assert.ok(replies.every(({ status, data }) => status === 201 || data.code === 'enough'))
    const capsules = await times(9, () => send(town, CAPSULE, { key: town.key }))
    assert.equal(capsules.filter(({ status }) => status === 201).length, TOWN_LIMITS.ownCapsules)
  })

  test('a town holds 60 for the sky and 40 capsules, counted apart, even when people race for the last place', async () => {
    const town = await build()
    await fill(town, 'firework', 30)
    await fill(town, 'lantern', TOWN_LIMITS.sky - 31)
    await fill(town, 'capsule', TOWN_LIMITS.capsules - 1)
    assert.deepEqual((await view(town)).left, { sky: 1, capsules: 1 })
    for (const [gifts, name] of [[[FIREWORK, LANTERN], 'sky'], [[CAPSULE], 'capsules']] as const) {
      const replies = await times(6, (i) => send(town, gifts[i % gifts.length]!))
      assert.deepEqual(replies.map(({ status }) => status).sort(), [201, 409, 409, 409, 409, 409], name)
      assert.ok(replies.every(({ status, data }) => status === 201 || data.code === 'full'))
    }
    const { counts, left } = await view(town)
    assert.deepEqual([counts.firework + counts.lantern, counts.capsule, left], [TOWN_LIMITS.sky, TOWN_LIMITS.capsules, { sky: 0, capsules: 0 }])
    assert.deepEqual(refusal(await send(town, CAPSULE, { key: town.key })), [409, 'full'])
  })

  test('one connection can fill a third of a town and send 200 an hour, and a gift that isn’t taken costs nothing', async () => {
    const used = async () => (await rows('SELECT COALESCE(SUM(n), 0) AS n FROM hits'))[0].n
    const ip = '2001:db8:7:7::1'
    const towns = [await build(), await build()]
    await times(20, () => mustSend(towns[0]!, FIREWORK, { ip }))
    assert.deepEqual(refusal(await send(towns[0]!, LANTERN, { ip })), [429, 'slow_down'])
    assert.equal((await send(towns[0]!, LANTERN, { ip: '2001:db8:7:7:ffff::9' })).status, 429, 'the same home')
    await mustSend(towns[0]!, LANTERN, { ip: '2001:db8:7:8::1' })
    // Capsules have a count of their own, inside the same hour.
    await times(10, () => mustSend(towns[0]!, CAPSULE, { ip }))
    for (let i = 0; i < 5; i++) {
      const next = await build()
      await times(20, () => mustSend(next, FIREWORK, { ip }))
      await times(14, () => mustSend(next, CAPSULE, { ip }))
    }
    assert.deepEqual(refusal(await send(towns[1]!, FIREWORK, { ip })), [429, 'slow_down'])
    await mustSend(towns[1]!, FIREWORK, { ip, at: CHRISTMAS + HOUR })
    // The owner isn't held back by a busy house.
    await mustSend(towns[0]!, CAPSULE, { ip, key: towns[0]!.key })

    const town = await build()
    await fill(town, 'firework', TOWN_LIMITS.sky - 1)
    const before = await used()
    const racers = newIp()
    const replies = await times(8, () => send(town, FIREWORK, { ip: racers }))
    assert.equal(replies.filter(({ status }) => status === 201).length, 1)
    assert.equal(await used() - before, 2, 'the hour’s count and the town’s, once each')
  })

  test('addresses are never stored', async () => {
    const ip = '203.0.113.78'
    const town = await build({}, { ip })
    await mustSend(town, FIREWORK, { ip })
    for (const table of ['towns', 'gifts', 'town_codes', 'hits', 'salts']) assert.ok(!JSON.stringify(await rows(`SELECT * FROM ${table}`)).includes(ip), table)
  })
})

describe('the owner', () => {
  test('is known by key or by a cookie of the town’s own, out of reach of scripts', async () => {
    const made = await call('POST', '/api/towns', { body: newTown })
    const { id, key } = made.data
    const path = `/api/towns/${id}`
    const [keyCookie, hint, mine] = made.headers.getSetCookie()
    assert.equal(keyCookie, `town_${id}=${key}; Path=${path}; Max-Age=${YEAR_COOKIE}; HttpOnly; Secure; SameSite=Lax`)
    assert.equal(hint, `town_${id}=1; Path=/newyear/t/${id}; Max-Age=${YEAR_COOKIE}; HttpOnly; Secure; SameSite=Lax`)
    assert.deepEqual(readMyTowns(mine!), [{ id, name: 'Maya' }])
    assert.ok(!mine!.includes(key))

    const byKey = (await call('GET', path, { key })).data
    assert.deepEqual([byKey.isOwner, 'key' in byKey], [true, false])
    const byCookie = (await call('GET', path, { cookie: `other=1; town_${id}=${key}` })).data
    assert.deepEqual([byCookie.isOwner, byCookie.key], [true, key])
    // A garden's cookie, a wrong one, and a wrong key that the cookie mustn't rescue.
    for (const who of [{ cookie: `garden_${id}=${key}` }, { cookie: `town_${id}=${'x'.repeat(43)}` }, { key: 'wrong', cookie: `town_${id}=${key}` }]) {
      const seen = (await call('GET', path, who)).data
      assert.deepEqual([seen.isOwner, 'key' in seen], [false, false])
    }
  })

  test('has their cookies renewed on each visit, for as long as the town can last', async () => {
    const { id, key, path } = await build()
    for (const who of [{ key }, { cookie: `town_${id}=${key}` }]) {
      for (const [at, seconds] of [[opensAt, YEAR_COOKIE], [capsuleAt, 60 * 86400], [capsuleAt + 59 * DAY, 86400]] as const) {
        const cookies = (await call('GET', path, { at, ...who })).headers.getSetCookie()
        assert.ok(cookies[0]!.startsWith(`town_${id}=${key}; Path=${path}; Max-Age=${seconds};`), cookies[0])
        assert.ok(cookies[1]!.startsWith(`town_${id}=1; Path=/newyear/t/${id}; Max-Age=${seconds};`), cookies[1])
      }
    }
  })

  test('finds their towns on the front page, beside their gardens', async () => {
    const first = await call('POST', '/api/towns', { body: newTown })
    const second = await call('POST', '/api/towns', { body: { ...newTown, name: 'Zoë, “Z”' }, cookie: `mine=x; ${cookieFrom(first, 'towns=')}` })
    const both = cookieFrom(second, 'towns=')!
    assert.deepEqual(readMyTowns(both), [{ id: second.data.id, name: 'Zoë, “Z”' }, { id: first.data.id, name: 'Maya' }])
    assert.deepEqual(readMine(both), [])
    const gone = await call('DELETE', `/api/towns/${first.data.id}`, { key: first.data.key, cookie: both })
    assert.deepEqual(readMyTowns(cookieFrom(gone, 'towns=')!).map(({ id }) => id), [second.data.id])
    assert.ok(gone.headers.getSetCookie().some((cookie) => cookie.startsWith(`town_${first.data.id}=; `) && cookie.includes('Max-Age=0')))
  })

  test('can close the town to friends, and only friends', async () => {
    const town = await build()
    const { path, key } = town
    for (const who of [{}, { key: 'wrong' }, { key: (await build()).key }]) assert.deepEqual(refusal(await call('PATCH', path, { ...who, body: { closed: true } })), [403, 'not_owner'])
    for (const body of [{ closed: 'yes' }, { locked: 1 }, { look: { ...DEFAULT_TOWN, sky: 'green' } }, {}]) assert.equal((await call('PATCH', path, { key, body })).status, 400)
    assert.equal((await call('PATCH', path, { key, body: { closed: true } })).status, 200)
    for (const gift of [FIREWORK, LANTERN, CAPSULE]) assert.deepEqual(refusal(await send(town, gift)), [409, 'closed'])
    assert.deepEqual(refusal(await send(town, CAPSULE, { at: opensAt })), [409, 'closed'])
    assert.deepEqual([(await view(town)).closed, (await view(town)).left], [true, { sky: 0, capsules: 0 }])
    assert.deepEqual((await view(town, { key })).left, { sky: 0, capsules: 5 })
    await mustSend(town, CAPSULE, { key })
    await call('PATCH', path, { key, body: { closed: false } })
    await mustSend(town, FIREWORK)
  })

  test('can redecorate at any time without touching a gift', async () => {
    const { town } = await busyTown()
    const next = { ...DEFAULT_TOWN, tower: 'lighthouse', extra: 'train', sky: 'aurora' }
    const all = () => rows('SELECT * FROM gifts WHERE town_id = ? ORDER BY id', town.id)
    const before = await all()
    for (const [at, look] of [[CHRISTMAS, next], [opensAt, DEFAULT_TOWN], [capsuleAt, next]] as const) {
      assert.equal((await call('PATCH', town.path, { at, key: town.key, body: { look } })).status, 200)
      assert.deepEqual((await view(town, { at })).look, look)
    }
    assert.deepEqual(await all(), before)
  })

  test('can remove a gift once it has opened, and learns nothing by trying sooner', async () => {
    const { town, ids } = await busyTown()
    const { key } = town
    const remove = (gift: string, options: Options = {}) => call('DELETE', `${town.path}/gifts/${gift}`, { key, ...options })
    const [firework, capsule, unknown] = [ids['Secretive Sam']!, ids['Prophetic Pia']!, 'bbbbbbbbbbbb']
    for (const gift of [firework, capsule, unknown]) assert.deepEqual(refusal(await remove(gift, { at: opensAt, key: 'wrong' })), [403, 'not_owner'])

    // The same answer to the letter for each of them, before midnight, and for what's still closed after it.
    const early = await Promise.all([firework, capsule, unknown].map((gift) => remove(gift, { at: opensAt - 1 })))
    const after = await Promise.all([capsule, unknown].map((gift) => remove(gift, { at: capsuleAt - 1 })))
    for (const reply of [...early, ...after]) assert.deepEqual([reply.status, reply.data.code, reply.raw], [403, 'not_open', early[0]!.raw])

    const other = await build()
    assert.equal((await call('DELETE', `${other.path}/gifts/${firework}`, { at: capsuleAt, key: other.key })).status, 404)
    assert.equal((await remove(firework, { at: opensAt })).status, 200)
    const seen = await view(town, { at: opensAt, key })
    assert.deepEqual([seen.gifts.map(({ from }: { from: string }) => from), seen.counts], [['Lurking Lena'], { firework: 0, lantern: 1, capsule: 2 }])
    assert.equal((await remove(capsule, { at: capsuleAt, key: undefined, cookie: `town_${town.id}=${key}` })).status, 200)
    assert.deepEqual(refusal(await remove(capsule, { at: capsuleAt })), [404, 'not_found'])
    assert.equal((await view(town, { at: capsuleAt, key })).capsules.length, 1)
  })

  test('can delete the town and everything in it', async () => {
    const { town } = await busyTown()
    await call('GET', `${town.path}/codes`, { key: town.key })
    assert.equal((await call('DELETE', town.path)).status, 403)
    assert.equal((await call('DELETE', town.path, { key: town.key })).status, 200)
    assert.equal((await call('GET', town.path, { key: town.key })).status, 404)
    for (const [table, column] of [['towns', 'id'], ['gifts', 'town_id'], ['town_codes', 'town_id']]) {
      assert.deepEqual(await rows(`SELECT * FROM ${table} WHERE ${column} = ?`, town.id), [], table)
    }
  })
})

describe('codes', () => {
  const codesOf = async ({ path, key }: Town) => (await call('GET', `${path}/codes`, { key })).data as { tree: string; access: string }
  const visit = (body: object, options: Options = {}) => call('POST', '/api/visit-town', { body, ...options })

  test('are for the owner, stay the same, and only a hash of the access code is stored', async () => {
    const town = await build()
    const codes = await codesOf(town)
    for (const code of [codes.tree, codes.access]) assert.match(code, /^[bcdfghjkmnpqrstvwxyz2-9]{8}$/)
    assert.deepEqual(await codesOf(town), codes)
    for (const key of [undefined, (await build()).key]) assert.deepEqual(refusal(await call('GET', `${town.path}/codes`, { key })), [403, 'not_owner'])
    assert.equal((await call('POST', `${town.path}/codes`, { body: {} })).status, 403)
    assert.ok(!JSON.stringify(await rows('SELECT * FROM town_codes WHERE town_id = ?', town.id)).includes(codes.access))
    const seen = (await call('GET', town.path)).raw + (await call('GET', `/newyear/t/${town.id}`)).raw
    assert.ok(!seen.includes(codes.tree) && !seen.includes(codes.access))
  })

  test('let a visitor into a locked town, and new ones shut out the old', async () => {
    const town = await build({ name: 'Quiet Quinn' }, { headers: { 'Accept-Language': 'es' } })
    const { path, key, id } = town
    const { cookie: earlier } = await mustSend(town, FIREWORK)
    assert.equal((await call('PATCH', path, { key, body: { locked: true } })).status, 200)
    for (const at of [CHRISTMAS, opensAt, capsuleAt]) {
      for (const cookie of ['', earlier, `town_${id}=1`, `town-visit_${id}=guess`, `visit_${id}=guess`]) {
        const [shut, html] = [await call('GET', path, { at, cookie }), await call('GET', `/newyear/t/${id}`, { at, cookie })]
        assert.deepEqual(refusal(shut), [403, 'locked'])
        mustNotSay([shut, html], ['Quinn', 'willow', 'town-data', '<html lang="es"', `/newyear/t/${id}`])
        assert.equal(html.status, 200)
      }
      assert.deepEqual(refusal(await send(town, CAPSULE, { at })), [403, 'locked'])
    }
    assert.equal((await view(town, { key })).locked, true)

    const old = await codesOf(town)
    const opened = await visit({ tree: ` ${old.tree.slice(0, 4).toUpperCase()}-${old.tree.slice(4)}`, access: old.access.toUpperCase() })
    assert.deepEqual([opened.status, opened.data], [200, { id }])
    const cookie = cookieFrom(opened, 'town-visit_')!
    for (const set of opened.headers.getSetCookie()) assert.match(set, new RegExp(`Path=(/api/towns|/newyear/t)/${id}; Max-Age=${YEAR_COOKIE}; HttpOnly; Secure; SameSite=Lax$`))
    const seen = await view(town, { cookie })
    assert.deepEqual([seen.name, seen.isOwner, 'key' in seen, seen.locked], ['Quiet Quinn', false, false, true])
    assert.ok((await call('GET', `/newyear/t/${id}`, { cookie })).text.includes('Quinn'))
    await mustSend(town, LANTERN, { cookie })
    for (const method of ['GET', 'POST']) assert.equal((await call(method, `${path}/codes`, { cookie, ...(method === 'POST' ? { body: {} } : {}) })).status, 403)
    assert.deepEqual(refusal(await call('PATCH', path, { cookie, body: { locked: false } })), [403, 'not_owner'])

    const fresh = (await call('POST', `${path}/codes`, { key, body: {} })).data
    assert.ok(fresh.tree !== old.tree && fresh.access !== old.access)
    assert.deepEqual(refusal(await visit(old)), [404, 'bad_codes'])
    assert.equal((await call('GET', path, { cookie })).status, 403)
    assert.equal((await visit(fresh)).status, 200)
    assert.equal((await call('GET', path)).status, 403, 'still locked')
    await call('PATCH', path, { key, body: { locked: false } })
    assert.equal((await call('GET', path)).status, 200)
  })

  test('give one answer for any wrong pair, and limit guesses', async () => {
    const { tree, access } = await codesOf(await build())
    const other = await codesOf(await build())
    const answers = await Promise.all([{ tree, access: other.access }, { tree: 'bcdfghjk', access }, { tree: 5 }, {}].map((body) => visit(body)))
    for (const answer of answers) assert.deepEqual([answer.status, answer.text], [404, answers[0]!.text])
    const ip = newIp()
    await times(20, () => visit({ tree, access: 'wrong' }, { ip }))
    assert.deepEqual(refusal(await visit({ tree, access }, { ip })), [429, 'slow_down'])
    assert.equal((await visit({ tree, access })).status, 200)
  })
})

test('the daily job clears a town 60 days after its last opening, and nothing sooner', async () => {
  const [empty, busy, buried] = [await build(), await build(), await build()]
  await mustSend(busy, FIREWORK)
  await mustSend(buried, FIREWORK)
  await mustSend(buried, CAPSULE)
  for (const { path, key } of [empty, busy, buried]) await call('GET', `${path}/codes`, { key })
  const sweep = async (at: number) => {
    assert.equal((await (await worker.mf.getWorker()).scheduled({ cron: '17 3 * * *', scheduledTime: new Date(at) })).outcome, 'ok')
    const left = []
    for (const { id } of [empty, busy, buried]) {
      const [gifts, codes, towns] = [await rows('SELECT id FROM gifts WHERE town_id = ?', id), await rows('SELECT * FROM town_codes WHERE town_id = ?', id), await rows('SELECT id FROM towns WHERE id = ?', id)]
      left.push([gifts.length, codes.length, towns.length])
    }
    return left
  }
  const all = [[0, 1, 1], [1, 1, 1], [2, 1, 1]]
  assert.deepEqual(await sweep(opensAt + 1), all)
  assert.deepEqual(await sweep(clearedAt({ opensAt, capsuleAt }, 0)), all)
  assert.deepEqual(await sweep(clearedAt({ opensAt, capsuleAt }, 0) + 1), [[0, 0, 0], [0, 0, 0], [2, 1, 1]])
  assert.deepEqual(await sweep(clearedAt({ opensAt, capsuleAt }, 1)), [[0, 0, 0], [0, 0, 0], [2, 1, 1]])
  assert.deepEqual(await sweep(clearedAt({ opensAt, capsuleAt }, 1) + 1), [[0, 0, 0], [0, 0, 0], [0, 0, 0]])
})

describe('the pages', () => {
  const html = (path: string, options: Options = {}) => call('GET', path, options)
  const TOWN_PAGE = 'data-edition="newyear"'

  test('every address under /newyear is the New Year page', async () => {
    for (const path of ['/newyear', '/newyear/', '/newyear/new', '/newyear/try', '/newyear/visit', '/newyear/es', '/newyear/pt', '/newyear/t/zzzzzzzz', '/newyear/t/', '/newyear/t/a/b', '/newyear/what/ever']) {
      const { status, headers, text } = await html(path)
      assert.equal(status, 200, path)
      assert.match(headers.get('Content-Type')!, /text\/html/)
      assert.equal(headers.get('Content-Security-Policy'), "frame-ancestors 'none'")
      assert.equal(headers.get('X-Robots-Tag'), /^\/newyear(?:\/(?:new|try|es|pt))?\/?$/.test(path) ? null : 'noindex', path)
      assert.ok(text.includes(TOWN_PAGE) && !text.includes('town-data'), path)
      for (const tag of ['og:title', 'og:description', 'og:site_name', 'og:type', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'description']) assert.match(text, new RegExp(`="${tag}" content="[^"]+"`), tag)
      for (const tag of ['og:image', 'twitter:image']) assert.ok(text.includes(`="${tag}" content="${ORIGIN}/newyear-og.jpg"`), tag)
    }
    const head = await worker.mf.dispatchFetch(`${ORIGIN}/newyear`, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.ok(!(await html('/newyears')).text.includes(TOWN_PAGE))
  })

  test('the front page speaks three languages', async () => {
    for (const [path, lang, title] of [
      ['/newyear', 'en', 'Florovo – A Little World Made for Your Friends'], ['/newyear/es', 'es', 'Florovo: fuegos artificiales de tus amigos a medianoche'],
      ['/newyear/pt', 'pt', 'Florovo: fogos dos seus amigos à meia-noite'],
    ] as const) {
      const { text } = await html(path)
      assert.ok(text.includes(`<html lang="${lang}"`) && text.includes(`<title>${title}</title>`), path)
      for (const tag of ['og:title', 'twitter:title']) assert.ok(text.includes(`="${tag}" content="${title}"`), tag)
      assert.ok(text.includes(`property="og:url" content="${ORIGIN}${path}"`))
    }
  })

  test('a link names its town in the language it was made in, whatever the reader’s, before and after midnight', async () => {
    const name = '"&quot;<b>'
    const [inTitle, inTag] = ['"&amp;quot;&lt;b&gt;', '&quot;&amp;quot;&lt;b&gt;']
    for (const [lang, send, closed, after] of [
      ['en', 'Send @ a firework for midnight', '@’s New Year town', '@’s midnight fireworks'],
      ['es', 'Mándale a @ fuegos artificiales para la medianoche', 'El pueblito de Año Nuevo de @', 'Los fuegos artificiales de @'],
      ['pt', 'Mande fogos para a virada de @', 'A cidadezinha de Ano-Novo de @', 'Os fogos da virada de @'],
    ] as const) {
      const town = await build({ name }, { headers: { 'Accept-Language': `${lang}-XX,en;q=0.5` } })
      const check = async (title: string, at = CHRISTMAS) => {
        const { text, headers } = await html(`/newyear/t/${town.id}`, { at, headers: { 'Accept-Language': 'pt' } })
        assert.ok(text.includes(`<html lang="${lang}"`), text)
        assert.ok(text.includes(`<title>${title.replace('@', inTitle)}</title>`), text)
        for (const tag of ['og:title', 'twitter:title']) assert.ok(text.includes(`="${tag}" content="${title.replace('@', inTag)}"`), text)
        assert.ok(text.includes(`property="og:url" content="${ORIGIN}/newyear/t/${town.id}"`))
        assert.ok(!text.includes('<b>') && !/content="[^"]*(?:undefined|null)/.test(text))
        assert.deepEqual([headers.get('X-Robots-Tag'), headers.get('Cache-Control')], ['noindex', 'no-store'])
        const data = JSON.parse(/<script type="application\/json" id="town-data">(.*?)<\/script>/.exec(text)![1]!)
        assert.deepEqual(data, await view(town, { at }))
      }
      await check(send)
      await call('PATCH', town.path, { key: town.key, body: { closed: true } })
      await check(closed)
      await check(after, opensAt)
      await call('PATCH', town.path, { key: town.key, body: { closed: false } })
      await fill(town, 'firework', TOWN_LIMITS.sky)
      await check(closed)
    }
  })

  test('the town in the page is this visitor’s, and never the owner’s', async () => {
    const { town, sam } = await busyTown({ name: 'A</script><b>' })
    const inside = (text: string) => JSON.parse(/id="town-data">(.*?)<\/script>/.exec(text)![1]!)
    const seen = inside((await html(`/newyear/t/${town.id}`, { cookie: sam.cookie })).text)
    assert.deepEqual([seen.name, seen.counts, seen.left], ['A</script><b>', COUNTS, { sky: 4, capsules: 1 }])
    assert.deepEqual(inside((await html(`/newyear/t/${town.id}`, { cookie: sam.cookie, at: opensAt })).text).sky[0].mine, true)
    assert.ok(!(await html(`/newyear/t/${town.id}`, { cookie: `town_${town.id}=1` })).text.includes('town-data'))
  })

  test('the homepage is readable without JS and private routes remain crawlable for noindex', async () => {
    const robots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8')
    assert.doesNotMatch(robots, /Disallow: \/(?:g|newyear|t)\//)
    assert.match(robots, /Sitemap: https:\/\/florovo.app\/sitemap.xml/)
    const { text } = await html('/newyear')
    assert.match(text, /<h1[^>]*>Fireworks at midnight<\/h1>/)
    assert.match(text, /href="\/about\/"/)
    const schema = JSON.parse(text.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)![1]!)
    assert.deepEqual(schema, { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Florovo', url: 'https://florovo.app/' })
    for (const route of ['/newyear/visit', '/newyear/t/example', '/newyear/login']) {
      const reply = await html(route)
      assert.equal(reply.headers.get('X-Robots-Tag'), 'noindex')
      assert.doesNotMatch(reply.text, /application\/ld\+json/)
    }
  })
})

test('problems come in the language asked for, with the same code', async () => {
  const town = await build()
  await call('PATCH', town.path, { key: town.key, body: { closed: true } })
  for (const [language, missing, closed] of [
    ['es-MX,es;q=0.9', /^No encontramos ese pueblito/, /pueblito ya no recibe/], ['pt-BR', /^Não encontramos essa cidadezinha/, /cidadezinha não está mais recebendo/],
    ['fr, *', /^We can’t find that town/, /isn’t taking anything new/],
  ] as const) {
    const headers = { 'Accept-Language': language }
    const [lost, shut] = [await call('GET', '/api/towns/zzzzzzzz', { headers }), await send(town, FIREWORK, { headers })]
    assert.deepEqual([lost.data.code, shut.data.code], ['not_found', 'closed'])
    assert.match(lost.data.error, missing)
    assert.match(shut.data.error, closed)
  }
})

describe('the gardens next door', () => {
  test('work as before, and nothing opens both', async () => {
    const planted = await call('POST', '/api/gardens', { body: { name: 'Maya', look: DEFAULT_LOOK, tz: TZ, holiday: 'easter' } })
    const { id, key } = planted.data
    assert.deepEqual(planted.headers.getSetCookie().map((cookie) => cookie.split('=')[0]), [`garden_${id}`, `garden_${id}`, 'mine'])
    const garden = `/api/gardens/${id}`
    const hidden = await call('POST', `${garden}/eggs`, { body: { from: 'Sam', message: 'Hi', style: { pattern: 'dots', base: 'yolk', mark: 'cream' }, spot: { x: 0, y: 0, z: 0 } } })
    assert.deepEqual([hidden.status, hidden.data], [201, { ok: true, count: 1 }])
    assert.match(hidden.headers.getSetCookie()[0]!, new RegExp(`^friend_${id}=[\\w-]{43}; Path=/api/gardens/${id}; `))
    assert.equal((await call('GET', garden)).data.count, 1)
    assert.ok((await call('GET', `/g/${id}`)).text.includes('garden-data'))

    const town = await build()
    assert.equal((await call('GET', `/api/towns/${id}`, { key })).status, 404)
    assert.equal((await call('GET', `/api/gardens/${town.id}`, { key: town.key })).status, 404)
    assert.equal((await call('GET', garden, { key: town.key })).data.isOwner, false)
    const [codes, townCodes] = [(await call('GET', `${garden}/codes`, { key })).data, (await call('GET', `${town.path}/codes`, { key: town.key })).data]
    assert.equal((await call('POST', '/api/visit', { body: townCodes })).status, 404)
    assert.equal((await call('POST', '/api/visit-town', { body: codes })).status, 404)
    assert.deepEqual((await call('POST', '/api/visit', { body: codes })).data, { id })
    // A garden goes on its own day, with a town's last one long past or still to come.
    const easter = (await call('GET', garden)).data.opensAt
    await (await worker.mf.getWorker()).scheduled({ cron: '17 3 * * *', scheduledTime: new Date(easter + LIMITS.keepDays * DAY) })
    assert.equal((await call('GET', garden)).status, 200)
  })
})

describe('the early midnight for this computer', () => {
  const traces = ['__midnight', 'midnight-button', 'true_moments', 'child_process', '--persist-to', 'Test-Clock']
  test('is not in the Worker', async () => {
    const shipped = await shippedWorker()
    assert.ok(shipped.includes('INSERT INTO gifts'))
    for (const trace of traces) assert.ok(!shipped.includes(trace), trace)
  })
  test('is not in the built site', async (t) => {
    const dist = new URL('../dist/', import.meta.url)
    const files = (await readdir(dist, { recursive: true }).catch(() => [])).filter((file) => /\.(js|html|css)$/.test(file))
    if (!files.length) return t.skip('nothing is built')
    for (const file of files) {
      const text = await readFile(new URL(file, dist), 'utf8')
      for (const trace of traces) assert.ok(!text.includes(trace), `${trace} in ${file}`)
    }
  })
  test('can only ever reach the local database', async () => {
    const script = await readFile(new URL('../scripts/midnight.mjs', import.meta.url), 'utf8')
    assert.ok(script.includes(`'--local'`) && !/remote/i.test(script))
  })
})

test('private login restores only the matching town and throttles guesses', async () => {
  const { id, path, key } = await build()
  const login = (key: string, ip = newIp()) => call('POST', '/api/towns/owner/login', { body: { key }, ip })
  const codes = (await call('GET', path + '/codes', { key })).data
  assert.equal((await login(codes.access)).status, 403)
  assert.equal((await login(id)).status, 403)
  assert.ok(!(await call('GET', path)).raw.includes(key))
  assert.equal((await call('PATCH', path, { body: { closed: true } })).status, 403)
  const result = await login(key)
  assert.deepEqual(result.data, { id, name: 'Maya' })
  const cookie = cookieFrom(result, 'town_' + id)
  assert.ok(cookie)
  assert.equal((await call('PATCH', path, { cookie, body: { closed: true } })).status, 200)
  const ip = newIp()
  for (let i = 0; i < 12; i++) assert.equal((await login('x'.repeat(43), ip)).status, 403)
  assert.equal((await login(key, ip)).status, 429)
})

test('sender notice permits owner attribution only, without opening wishes or legacy gifts', async () => {
  const town = await build()
  const key = town.key
  await mustSend(town, FIREWORK)
  for (const gift of [LANTERN, CAPSULE]) await mustSend(town, { ...gift, showSender: true })
  const owner = await call('GET', town.path, { key })
  assert.deepEqual(owner.data.senders.map((g: any) => g.from).sort(), [LANTERN.from, CAPSULE.from].sort())
  assert.ok(!owner.raw.includes(FIREWORK.from))
  assert.deepEqual(owner.data.counts, { firework: 1, lantern: 1, capsule: 1 })
  for (const gift of [FIREWORK, LANTERN, CAPSULE]) {
    assert.ok(!owner.raw.includes(gift.message))
    for (const at of [CHRISTMAS, opensAt, capsuleAt]) {
      const visitor = await call('GET', town.path, { at })
      assert.ok(!visitor.raw.includes(gift.from) && !visitor.raw.includes(gift.message) && !visitor.data.senders)
    }
  }
  assert.equal((await call('GET', town.path, { key, at: opensAt })).data.senders.length, 3)
})
