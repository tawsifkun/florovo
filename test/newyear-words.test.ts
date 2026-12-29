import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { type Counts, TOWN_LIMITS } from '../shared/newyear.ts'
import { textProblem } from '../shared/rules.ts'
import en, { type TownWords } from '../src/newyear/words/en.ts'
import es from '../src/newyear/words/es.ts'
import pt from '../src/newyear/words/pt.ts'
import sharedEn from '../src/words/en.ts'
import sharedEs from '../src/words/es.ts'
import sharedPt from '../src/words/pt.ts'
import { TOWN_PROBLEMS } from '../worker/newyear/words.ts'

const others = { es, pt }
const count = (firework: number, lantern: number, capsule = 0): Counts => ({ firework, lantern, capsule })
const COUNTS = [count(0, 0), count(1, 0), count(0, 1), count(14, 3), count(0, 7, 2)]
const numbers = (...given: number[]) => given.map((n) => [n])

/** What each function is really called with. Those not listed take somebody's name. */
const GIVEN: { [K in keyof TownWords]?: unknown[][] } = {
  days: numbers(0, 1, 7), hours: numbers(0, 1, 7), minutes: numbers(0, 1, 7), seconds: numbers(0, 1, 7),
  leftSpoken: [[6, 1, 0], [1, 5, 9], [0, 1, 1], [0, 3, 20], [0, 0, 1], [0, 0, 9], [0, 0, 0]],
  untilMidnight: [[0, '09:41:22'], [1, '09:41:22'], [6, '09:41:22']],
  welcome: numbers(1, 3), goTo: [[], ['Ana']], startsAt: [[''], ['Lima'], ['Mexico City'], ['Sao Paulo']],
  waiting: COUNTS.map((counts) => [counts]), deleteAsk: COUNTS.map((counts) => [counts]), soFar: COUNTS.map((counts) => [counts]),
  wentUp: COUNTS.map((counts) => ['Ana', counts]),
  wishesWaiting: numbers(0, 1, 7), lasts: numbers(1, 4), showAll: numbers(7), sealed: numbers(1, 4), digBody: numbers(1, 4), digNext: numbers(1, 3),
  afterWishes: [[1, '2/3'], [7, '2/3']], afterNone: [['2/3']], allDugBody: [['2/3']],
  sentBy: [[['Ana'], 0], [['Ana', 'Leo'], 0], [['Ana', 'Leo'], 1], [['Ana', 'Leo'], 5]],
  yourTime: [['1:00 a.m.', 'jueves, 31 de diciembre'], ['19:00', 'jueves, 31 de diciembre']],
  ownSentBody: numbers(0, 2), sendAnother: numbers(1, 4), buryAnother: numbers(1, 4), saveCodesBody: [['florovo.example/newyear/visit']],
}

/** Every sentence by its place. */
function sentences(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string' || typeof value === 'number') return [[at, String(value)]]
  if (typeof value === 'function') {
    const say = value as (...given: unknown[]) => unknown
    return (GIVEN[at.slice(1) as keyof TownWords] ?? [['Ana']]).flatMap((given, i) => sentences(say(...given), `${at}(${i})`))
  }
  if (typeof value === 'object' && value) return Object.entries(value).flatMap(([key, part]) => sentences(part, `${at}.${key}`))
  return []
}

describe('the New Year words', () => {
  test('nothing is empty, broken or left in English', () => {
    // Names, and words that really are the same.
    const same = /^\.(looks|shapes|sparks|forms|patterns|papers|cases|parts|sign|exampleName)\b|^\.sentBy\(\d\)\.names|^\.samples\.\d\.from/
    const english = new Map(sentences({ ...en, instead: undefined }))
    for (const [name, words] of Object.entries(others)) {
      const all = sentences({ ...words, instead: undefined })
      assert.equal(all.length, english.size, name)
      for (const [at, text] of all) {
        assert.ok(text.trim() && !/undefined|NaN|\[object/.test(text), `${name}${at}: ${text}`)
        assert.ok(english.has(at), `${name}${at}`)
        if (/[a-z]{3}/i.test(text) && !same.test(at)) assert.notEqual(text, english.get(at), `${name}${at}`)
      }
    }
    for (const lang of ['es', 'pt'] as const) for (const [key, text] of Object.entries(TOWN_PROBLEMS[lang])) assert.notEqual(text, TOWN_PROBLEMS.en[key as 'look'], key)
  })

  test('the sentences laid over the garden’s are all there', () => {
    const english = new Map(sentences(en.instead))
    // A translation may lay over more, where only its own shared sentence speaks of a garden.
    assert.deepEqual(Object.keys(es.instead).sort(), Object.keys(pt.instead).sort())
    for (const [name, words] of Object.entries(others)) {
      const all = new Map(sentences(words.instead))
      for (const [at, text] of english) assert.ok(all.get(at)?.trim() && all.get(at) !== text, `${name}${at}`)
      for (const [at, text] of all) {
        assert.ok(english.has(at) || !(at.split('.')[1]! in en.instead), `${name}${at}`)
        assert.doesNotMatch(text, /jard[ií]|huevito|\bovos?\b|undefined/i, `${name}${at}`)
      }
    }
  })

  test('buttons that the help speaks of are called that', () => {
    for (const [words, shared] of [[en, sharedEn], [es, sharedEs], [pt, sharedPt]] as const) {
      const buttons = new Set([words.startShow, words.editTown, words.removeWish, words.shareTown, shared.codes])
      const named = [...JSON.stringify([words.instead.help, words.privateRefused]).matchAll(/“(.+?)”/g)].map((match) => match[1]!)
      assert.equal(new Set(named).size, buttons.size)
      for (const name of named) assert.ok(buttons.has(name), name)
    }
  })

  test('our own examples could be sent', () => {
    for (const [name, words] of Object.entries({ en, ...others })) {
      assert.equal(words.samples.length, en.samples.length, name)
      for (const { from, message } of words.samples) {
        assert.ok([...message].length <= TOWN_LIMITS.message, `${name}, ${[...message].length}: ${message}`)
        assert.ok([...from].length <= TOWN_LIMITS.from, from)
        assert.equal(textProblem(message) ?? textProblem(from), null, message)
      }
      for (const key of ['wishIdeas', 'predictionIdeas', 'ownIdeas'] as const) {
        assert.equal(words[key].length, en[key].length, `${name}.${key}`)
        for (const idea of words[key]) {
          assert.match(idea, /\S $/, `${name}: ${idea}`)
          assert.equal(textProblem(idea), null, idea)
        }
      }
    }
  })

  test('quotes, dashes and Spanish question marks are the right ones', () => {
    for (const [name, words] of Object.entries(others)) {
      for (const [at, text] of sentences(words)) {
        assert.doesNotMatch(text, /["'—–]|\.\.\./, `${name}${at}: ${text}`)
        if (name !== 'es') continue
        for (const [open, close] of ['¿?', '¡!'] as const) assert.equal(text.split(open).length, text.split(close).length, `${at}: ${text}`)
      }
    }
  })

  test('numbers and genders agree', () => {
    assert.equal(es.waiting(count(1, 0)), '1 fuego artificial espera en la nieve.')
    assert.equal(es.waiting(count(14, 3)), '14 fuegos artificiales y 3 faroles esperan en la nieve.')
    assert.equal(es.wentUp('Ana', count(0, 1)), 'A medianoche subió 1 farol sobre el pueblito de Ana.')
    assert.equal(es.sentBy(['Ana'], 0).line, 'Este cielo lo hizo')
    assert.equal(es.yourTime('1:00 a.m.', 'viernes, 1 de enero'), 'Cuando allá sea medianoche, en tu zona será la 1:00 a.m. del viernes 1 de enero.')
    assert.equal(pt.wentUp('Ana', count(1, 1)), 'À meia-noite, 1 fogo de artifício e 1 lanterna subiram sobre a cidadezinha de Ana.')
    assert.equal(pt.sealed(1), '1 previsão lacrada até 31 de dezembro de 2027.')
    assert.equal(pt.yourTime('19:00', 'quinta-feira, 31 de dezembro'), 'A meia-noite de lá cai às 19:00 de quinta-feira, 31 de dezembro, no seu horário.')
  })
})
