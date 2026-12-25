import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { monthDay, pickLang } from '../shared/lang.ts'
import en from '../src/words/en.ts'
import es from '../src/words/es.ts'
import pt from '../src/words/pt.ts'
import { PROBLEMS } from '../worker/words.ts'

/** Every sentence by its place. Functions are called with a few likely values. */
function sentences(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string' || typeof value === 'number') return [[at, String(value)]]
  if (typeof value === 'function') {
    const say = value as (...given: unknown[]) => unknown
    return [[0, 'Ana'], [1, 'Ana'], [7, 'Ana']].flatMap((given, i) => sentences(say(...given), `${at}(${i})`))
  }
  if (typeof value === 'object' && value) return Object.entries(value).flatMap(([key, part]) => sentences(part, `${at}.${key}`))
  return []
}

describe('the words', () => {
  test('nothing is empty, broken or left in English', () => {
    // Names, and words that really are the same.
    const same = /\.(looks|patterns|colours|parts)\.|^\.(gardenOf|sign)/
    const english = new Map(sentences(en))
    for (const [name, words] of Object.entries({ es, pt })) {
      const all = sentences(words)
      assert.equal(all.length, english.size, name)
      for (const [at, text] of all) {
        assert.ok(text.trim() && !/undefined|NaN|\[object/.test(text), `${name}${at}: ${text}`)
        if (/[a-z]{3}/i.test(text) && !same.test(at)) assert.notEqual(text, english.get(at), `${name}${at}`)
      }
    }
    for (const lang of ['es', 'pt'] as const) for (const [key, text] of Object.entries(PROBLEMS[lang])) assert.notEqual(text, PROBLEMS.en[key as 'look'], key)
  })

  test('English is as it was', () => {
    assert.equal(en.gardenOf('James'), 'James’ garden')
    assert.equal(en.goTo(), 'Go to my garden')
    assert.equal(en.deleteAsk(1), 'Delete this garden and the egg in it? You can’t get them back.')
    assert.equal(en.countdown(3, 'March 28'), '3 days to go. The hunt opens on March 28.')
  })
})

describe('languages', () => {
  test('the first one the site speaks wins', () => {
    assert.equal(pickLang(['es-419', 'en']), 'es')
    assert.equal(pickLang(['fr-CA', 'pt-PT;q=0.8', 'en']), 'pt')
    assert.equal(pickLang(['bn-BD']), 'en')
    assert.equal(pickLang(['constructor', '']), 'en')
  })
  test('dates read naturally', () => {
    const day = Date.parse('2027-03-28T00:00:00Z')
    assert.deepEqual((['en', 'es', 'pt'] as const).map((lang) => monthDay(lang, day, 'UTC')), ['March 28', '28 de marzo', '28 de março'])
  })
})
