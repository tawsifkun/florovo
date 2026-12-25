import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { DEFAULT_LOOK, readMine, writeMine } from '../shared/garden.ts'
import { DEFAULT_TOWN, TOWN_LIMITS } from '../shared/newyear.ts'
import { buryUntil, clearedAt, momentsIn, parseGift, parseTownLook, readMyTowns, roomFor, writeMyTowns } from '../shared/newyear-rules.ts'
import { cleanText, textProblem } from '../shared/rules.ts'
import { TOWN_PREVIEWS, TOWN_PROBLEMS } from '../worker/newyear/words.ts'

const DAY = 86_400_000
const LANGS = ['en', 'es', 'pt'] as const

describe('the two moments', () => {
  test('are midnight where the owner lives, on both sides of UTC', () => {
    for (const [zone, offset] of [
      ['UTC', 'Z'], ['Pacific/Kiritimati', '+14:00'], ['Pacific/Pago_Pago', '-11:00'], ['Asia/Dhaka', '+06:00'], ['Asia/Kathmandu', '+05:45'],
      ['America/Sao_Paulo', '-03:00'], ['America/St_Johns', '-03:30'], ['America/New_York', '-05:00'], ['Australia/Sydney', '+11:00'], ['Pacific/Chatham', '+13:45'],
    ]) {
      assert.deepEqual(momentsIn(zone!), {
        opensAt: Date.parse(`2027-01-01T00:00:00${offset}`), capsuleAt: Date.parse(`2027-12-31T00:00:00${offset}`),
      }, zone)
    }
  })
  test('need a real zone', () => {
    for (const zone of ['Mars/Olympus', '', '+06:00', 'x'.repeat(500), undefined, null, 5, {}, ['UTC']]) assert.throws(() => momentsIn(zone as string), RangeError)
  })
  test('decide how long capsules are taken and when a town goes', () => {
    const town = momentsIn('UTC')
    assert.equal(buryUntil(town.opensAt), Date.parse('2027-01-15T00:00:00Z'))
    assert.equal(clearedAt(town, 0), town.opensAt + 60 * DAY)
    assert.equal(clearedAt(town, 1), town.capsuleAt + 60 * DAY)
  })
})

test('parseTownLook takes complete looks only and drops extras', () => {
  assert.deepEqual(parseTownLook({ ...DEFAULT_TOWN, surprise: 1 }), DEFAULT_TOWN)
  for (const bad of [{ ...DEFAULT_TOWN, sky: 'green' }, { ...DEFAULT_TOWN, tower: 'toString' }, { houses: 'cabin' }, DEFAULT_LOOK, null, 'cabin', [], undefined]) {
    assert.equal(parseTownLook(bad), null, JSON.stringify(bad))
  }
})

test('parseGift takes known kinds and styles only, and drops extras', () => {
  const firework = { shape: 'egg', main: 'gold', second: 'rose' }
  const lantern = { form: 'house', pattern: 'hearts', paper: 'jade' }
  assert.deepEqual(parseGift('firework', { ...firework, from: 'x' }), { kind: 'firework', style: firework })
  assert.deepEqual(parseGift('lantern', { ...lantern, opensAt: 0 }), { kind: 'lantern', style: lantern })
  assert.deepEqual(parseGift('capsule', { case: 'tin', message: 'x' }), { kind: 'capsule', style: { case: 'tin' } })
  for (const [kind, style] of [
    ['firework', { ...firework, shape: 'cube' }], ['firework', { ...firework, main: '#fff' }], ['firework', { ...firework, second: 'constructor' }], ['firework', lantern],
    ['lantern', { ...lantern, paper: 'toString' }], ['lantern', { ...lantern, form: undefined }], ['capsule', { case: 'box' }], ['capsule', firework],
    ['rocket', firework], ['__proto__', firework], [undefined, firework], ['firework', null], ['firework', [firework]],
  ] as const) assert.equal(parseGift(kind, style), null, `${kind} ${JSON.stringify(style)}`)
})

test('a prediction has more room than a wish, and both keep their lines', () => {
  assert.deepEqual([roomFor('firework'), roomFor('lantern'), roomFor('capsule')], [140, 140, 280])
  assert.equal(cleanText('Feliz año\n\n  te   quiero \n', roomFor('firework'), true), 'Feliz año\nte quiero')
})

test('ordinary New Year wishes get through', () => {
  for (const wish of [
    'Happy New Year!! 🎆', '2027 is yours. Call me at 12.01', 'New year, new me… same us', 'I’ll kill it at work in 2027', 'You’ll shoot for the stars this year', 'শুভ নববর্ষ!',
    '¡Feliz año! Que este año te mate de risa', 'Que se te cumpla todo. Te quiero muchísimo', 'Feliz Ano-Novo! Tomara que a gente se veja mais', 'Vou te matar de saudade não, volta logo',
  ]) assert.equal(textProblem(wish), null, wish)
})

test('a browser’s towns are kept apart from its gardens', () => {
  const cookie = (set: string) => set.split(';')[0]!
  const both = `x=1; ${cookie(writeMine([{ id: 'maya-aaaaa', name: 'Maya' }]))}; ${cookie(writeMyTowns([{ id: 'zoe-bbbbb', name: 'Zoë; “Z”' }]))}`
  assert.deepEqual(readMyTowns(both), [{ id: 'zoe-bbbbb', name: 'Zoë; “Z”' }])
  assert.deepEqual(readMine(both), [{ id: 'maya-aaaaa', name: 'Maya' }])
  assert.match(writeMyTowns([]), /^towns=.*Max-Age=0;/)
  for (const bad of ['', 'towns=%', 'towns=[[1,2],["../x","y"]]', 'mytowns=[["a","b"]]', cookie(writeMine([{ id: 'a', name: 'b' }]))]) assert.deepEqual(readMyTowns(bad), [], bad)
})

describe('what the server says about towns', () => {
  test('never mentions gardens or eggs, and is translated', () => {
    for (const lang of LANGS) {
      const { home, send, waiting, after, image } = TOWN_PREVIEWS[lang]
      const previews = [home, send('Ana'), waiting('Ana'), after('Ana')].flatMap(({ title, description }) => [title, description])
      for (const text of [...Object.values(TOWN_PROBLEMS[lang]), ...previews, image]) {
        assert.ok(text.trim() && !/undefined|NaN|\[object/.test(text), text)
        assert.doesNotMatch(text, /garden|\begg|jard[ií]n|jardim|huev|\bovos?\b/i)
      }
      for (const text of Object.values(TOWN_PROBLEMS[lang])) assert.match(text, /\.$/)
    }
    for (const lang of ['es', 'pt'] as const) {
      for (const [name, text] of Object.entries(TOWN_PROBLEMS[lang])) assert.notEqual(text, TOWN_PROBLEMS.en[name as 'look'], name)
    }
  })
  test('gives the real limits', () => {
    for (const lang of LANGS) {
      const say = TOWN_PROBLEMS[lang]
      for (const [name, limit] of [['enough', 'eachSky'], ['capsulesEnough', 'eachCapsules'], ['ownEnough', 'ownCapsules'], ['tooLate', 'buryDays']] as const) {
        assert.ok(say[name].includes(String(TOWN_LIMITS[limit])), `${lang} ${name}`)
      }
    }
  })
})
