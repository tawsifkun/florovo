import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { DEFAULT_LOOK } from '../shared/garden.ts'
import { cleanText, isHoliday, opensAt, parseLook, parseSpot, parseStyle, textProblem } from '../shared/rules.ts'

const at = (iso: string) => Date.parse(iso)

describe('opensAt', () => {
  test('is midnight where the owner lives', () => {
    assert.equal(opensAt('easter', 'UTC'), at('2027-03-28T00:00:00Z'))
    assert.equal(opensAt('easter', 'Asia/Dhaka'), at('2027-03-28T00:00:00+06:00'))
    assert.equal(opensAt('easter', 'Asia/Kathmandu'), at('2027-03-28T00:00:00+05:45'))
    assert.equal(opensAt('easter', 'Pacific/Kiritimati'), at('2027-03-28T00:00:00+14:00'))
    assert.equal(opensAt('easter', 'Pacific/Pago_Pago'), at('2027-03-28T00:00:00-11:00'))
  })

  test('uses the offset in force at midnight, not later that day or today', () => {
    // Europe's clocks change at 01:00 UTC on this very morning.
    assert.equal(opensAt('easter', 'Europe/London'), at('2027-03-28T00:00:00Z'))
    assert.equal(opensAt('easter', 'Europe/Athens'), at('2027-03-28T00:00:00+02:00'))
    assert.equal(opensAt('orthodox', 'Europe/Athens'), at('2027-05-02T00:00:00+03:00'))
    assert.equal(opensAt('easter', 'America/New_York'), at('2027-03-28T00:00:00-04:00'))
  })

  test('starts at the first moment of the day where midnight is skipped', () => {
    assert.equal(opensAt('easter', 'Atlantic/Azores'), at('2027-03-28T01:00:00Z'))
  })

  test('throws for anything that is not a zone', () => {
    for (const zone of ['Mars/Olympus', '', '+06:00', 'x'.repeat(500)]) assert.throws(() => opensAt('easter', zone), RangeError)
    assert.throws(() => opensAt('easter', undefined as unknown as string), RangeError)
  })
})

test('isHoliday knows the two holidays and nothing inherited', () => {
  assert.ok(isHoliday('easter') && isHoliday('orthodox'))
  for (const value of ['christmas', 'toString', '__proto__', null, 1]) assert.equal(isHoliday(value), false)
})

test('parseLook takes complete looks only and drops extras', () => {
  assert.deepEqual(parseLook({ ...DEFAULT_LOOK, surprise: 1 }), DEFAULT_LOOK)
  assert.equal(parseLook({ ...DEFAULT_LOOK, sky: 'green' }), null)
  assert.equal(parseLook({ tree: 'cherry' }), null)
  for (const value of [null, 'cherry', [], undefined]) assert.equal(parseLook(value), null)
})

test('parseStyle takes known patterns and colours only', () => {
  const style = { pattern: 'dots', base: 'yolk', mark: 'cream' }
  assert.deepEqual(parseStyle({ ...style, extra: 1 }), style)
  assert.equal(parseStyle({ ...style, base: '#fff' }), null)
  assert.equal(parseStyle({ ...style, mark: 'constructor' }), null)
  assert.equal(parseStyle({ ...style, pattern: 'plaid' }), null)
  assert.equal(parseStyle(null), null)
})

test('parseSpot keeps eggs inside the garden', () => {
  assert.deepEqual(parseSpot({ x: 1.23456, y: 0.5, z: -0.00001 }), { x: 1.235, y: 0.5, z: 0 })
  assert.deepEqual(parseSpot({ x: 3.1, y: 4.5, z: 0 }), { x: 3.1, y: 4.5, z: 0 })
  assert.deepEqual(parseSpot({ x: 0, y: -0.3, z: 0 }), { x: 0, y: -0.3, z: 0 })
  for (const spot of [
    { x: 3.11, y: 0, z: 0 }, { x: 2.5, y: 0, z: 2.5 }, { x: 0, y: 4.51, z: 0 }, { x: 0, y: -0.31, z: 0 },
    { x: NaN, y: 0, z: 0 }, { x: 0, y: Infinity, z: 0 }, { x: '1', y: 0, z: 0 }, { x: 0, z: 0 }, null, [0, 0, 0],
  ]) assert.equal(parseSpot(spot), null, JSON.stringify(spot))
})

describe('cleanText', () => {
  test('tidies spaces and drops what cannot be seen', () => {
    assert.equal(cleanText('  Maya \t\n  Rahman ', 24), 'Maya Rahman')
    assert.equal(cleanText('a\u0000b\u202Ec\u2066d\u200Be', 24), 'abcde')
    assert.equal(cleanText('\u200B\u3164 \u200D', 24), '')
    for (const value of [null, 5, {}, ['a']]) assert.equal(cleanText(value, 24), '')
  })

  test('keeps single line breaks only when asked', () => {
    assert.equal(cleanText('one\r\n\r\n\n two  three \n', 280, true), 'one\ntwo three')
    assert.equal(cleanText('one\n\ntwo', 280), 'one two')
  })

  test('counts characters, not UTF-16 halves, and keeps joined emoji and Bangla', () => {
    assert.equal(cleanText('🥚'.repeat(30), 24), '🥚'.repeat(24))
    assert.equal(cleanText('👩‍🌾 র‍্যাব', 24), '👩‍🌾 র‍্যাব'.normalize('NFC'))
    assert.equal(cleanText('abc def', 4), 'abc')
  })
})

describe('textProblem', () => {
  test('lets ordinary notes through', () => {
    for (const text of [
      'Happy Easter, Maya! 🐣', 'so happy.see you soon', 'Love, Mum & Dad x', 'We went to Niger and Nigeria',
      'Don’t hurt yourself climbing the lemon tree', 'I’ll shoot you a message after lunch', 'Mum is going to kill you when she sees the chocolate',
      'Happy hunting from Scunthorpe', 'The house is spic and span', 'A chink of light', 'Hang yourself a lantern',
      'I’m dyeing eggs', 'Take your life one egg at a time', 'Meet at 10.30, bring 2.5kg of sugar', 'You snigger, I giggle', 'e.g. this one',
      'ঈস্টারের শুভেচ্ছা', 'Καλό Πάσχα', '¡Felices Pascuas, abuela!', 'Te voy a matar de risa', 'Feliz Páscoa! Você se mata de trabalhar', 'Vi um veado no jardim',
    ]) assert.equal(textProblem(text), null, text)
  })

  test('refuses links', () => {
    for (const text of [
      'https://example.com', 'see WWW.example.org', 'cheap-eggs.com/now', 'mail me@example.net', 't.me/eggs', 'bit.ly/abc',
      'javascript:alert(1)', 'example。com',
    ]) assert.equal(textProblem(text), 'link', text)
  })

  test('refuses threats, taunts and slurs', () => {
    for (const text of ['kys', 'Kill yourself', 'KILL   YOURSELF!!', 'kill\nyourself', 'I’ll kill you', "I'm going to stab you", 'go die', 'you retard', 'ｋｙｓ', '¡Mátate!', 'Te voy a matar', 'Ojalá te mueras', 'vai se matar', 'Tomara que você morra'])
      assert.equal(textProblem(text), 'unkind', text)
  })
})
