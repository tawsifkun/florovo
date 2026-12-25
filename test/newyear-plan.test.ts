import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FIREWORK_SHAPES, LANTERN_FORMS, SPARKS, TOWN_LIMITS, type Spark } from '../shared/newyear.ts'
import { arrange, LEAST_GAP, OPENING, planShow, type ShowItem } from '../src/newyear/plan.ts'

const colours = Object.keys(SPARKS) as Spark[]
const FULL = 'w'.repeat(TOWN_LIMITS.message)
/** Wishes as people write them: mostly a line or two, now and then all there is room for. */
const words = (i: number) => ['Happy new year!', 'May this one be kinder to you than the last. See you in spring, bring the good coat.', 'x', FULL, 'To more long walks and fewer alarms.', 'So glad you moved next door. Here is to twelve more months of borrowed sugar.'][i % 6]!
const firework = (i: number): ShowItem => ({ kind: 'firework', style: { shape: FIREWORK_SHAPES[i % FIREWORK_SHAPES.length]!, main: colours[i % colours.length]!, second: colours[(i * 5 + 3) % colours.length]! } })
const lantern = (i: number): ShowItem => ({ kind: 'lantern', style: { form: LANTERN_FORMS[i % LANTERN_FORMS.length]!, pattern: 'plain', paper: 'cream' } })
const mixed = (i: number) => (i % 3 === 1 ? lantern(i) : firework(i))

const towns: [string, ShowItem[]][] = []
for (const n of [0, 1, 5, 14, 60]) {
  for (const [what, make] of [['mixed', mixed], ['all fireworks', firework], ['all lanterns', lantern]] as const) {
    const plain = Array.from({ length: n }, (_, i) => make(i))
    towns.push([`${n} ${what}, without words`, plain])
    towns.push([`${n} ${what}, with words`, plain.map((item, i) => ({ ...item, from: 'Ana', message: words(i) }))])
    if (n < 60) towns.push([`${n} ${what}, every wish as long as can be`, plain.map((item) => ({ ...item, from: 'Ana', message: FULL }))])
  }
}
towns.push(['one firework among many lanterns', [lantern(0), lantern(1), lantern(2), firework(3), lantern(4), lantern(5), lantern(6), lantern(7)]])
towns.push(['one lantern among many fireworks', [firework(0), firework(1), lantern(2), firework(3), firework(4), firework(5)]])

for (const [name, items] of towns) {
  describe(name, () => {
    const plan = planShow(items)
    const { bursts, lifts, cues } = plan

    test('every gift goes up, and has the screen to itself once', () => {
      assert.deepEqual(cues.map((c) => c.item).sort((a, b) => a - b), items.map((_, i) => i))
      assert.deepEqual(bursts.filter((b) => b.part === 'gift').map((b) => b.item).sort((a, b) => a - b), items.flatMap((item, i) => (item.kind === 'firework' ? [i] : [])))
      assert.deepEqual(lifts.map((l) => l.item).sort((a, b) => a - b), items.flatMap((item, i) => (item.kind === 'lantern' ? [i] : [])))
      for (let i = 1; i < cues.length; i++) assert.ok(cues[i]!.at >= cues[i - 1]!.until, `cue ${i} starts before the one before it is over`)
      for (const c of cues) assert.ok(c.until > c.at)
    })

    test('a gift is on screen as its firework opens, or once its lantern is up', () => {
      for (const b of bursts) if (b.part === 'gift') assert.equal(cues.find((c) => c.item === b.item)!.at, b.at)
      for (const l of lifts) assert.ok(cues.find((c) => c.item === l.item)!.at - l.at >= 1500)
    })

    test('the year has the sky to itself', () => {
      for (const b of bursts) if (b.part !== 'year') assert.ok(b.at >= OPENING.gifts)
      for (const l of lifts) assert.ok(l.at >= OPENING.year.until)
      for (const c of cues) assert.ok(c.at >= OPENING.gifts)
    })

    test('never more than three flashes in any second', () => {
      const at = bursts.map((b) => b.at).sort((a, b) => a - b)
      for (let i = 1; i < at.length; i++) assert.ok(at[i]! - at[i - 1]! >= LEAST_GAP)
      for (const from of at) assert.ok(at.filter((t) => t >= from && t < from + 1000).length <= 3)
    })

    test('under five minutes, with the finale after the last gift', () => {
      assert.ok(plan.end < 300_000, `${plan.end} ms`)
      assert.ok(plan.finaleAt >= (cues.at(-1)?.until ?? OPENING.gifts))
      const finale = bursts.filter((b) => b.part === 'finale')
      assert.ok(finale.length >= 12)
      for (const b of finale) assert.ok(b.at >= plan.finaleAt)
      for (const b of bursts) if (b.part !== 'finale') assert.ok(b.at < plan.finaleAt)
      assert.ok(plan.end > Math.max(...bursts.map((b) => b.at)) + 3000)
    })

    test('everything stays inside the sky, in the order it is played', () => {
      for (const b of [...bursts, ...lifts]) assert.ok(Math.abs(b.x) <= 1 && b.y >= 0 && b.y <= 1)
      for (const b of bursts) assert.ok(b.size >= 0.4 && b.size <= 2 && b.rise >= 700 && b.rise <= 2000)
      for (let i = 1; i < bursts.length; i++) assert.ok(bursts[i]!.at > bursts[i - 1]!.at)
    })

    test('no more than two lanterns in a row while there are fireworks left', () => {
      const kinds = arrange(items).map((i) => items[i]!.kind)
      const lastFire = kinds.lastIndexOf('firework')
      for (let i = 0; i + 2 < lastFire; i++) assert.ok(kinds.slice(i, i + 3).includes('firework'))
    })

    test('the same every time', () => assert.deepEqual(planShow(structuredClone(items)), plan))
  })
}

test('a wish of full length can be read, however full the town is', () => {
  for (const make of [mixed, firework, lantern]) for (const n of [1, 14, 60]) {
    const plan = planShow(Array.from({ length: n }, (_, i) => ({ ...make(i), from: 'Ana', message: FULL })))
    for (const c of plan.cues) assert.ok(c.until - c.at >= 5000, `${n} gifts: ${c.until - c.at} ms`)
    // Sixty of these take longer than the five minutes any other show stays under. Being read comes first.
    assert.ok(plan.end < 345_000, `${plan.end} ms`)
  }
})
