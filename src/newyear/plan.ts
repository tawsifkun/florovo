/**
 * The midnight show as a list of moments: what goes up when, where in the sky, and whose wish is on screen meanwhile.
 * Pure and predictable, so the tests can check its pace and that it never flashes too fast. scene/show.ts plays it.
 *
 * All times are milliseconds from the stroke of midnight. The sky is a box: x from -1 (left) to 1 (right), y from
 * 0 (just above the roofs) to 1 (the top). The scene fits that box to the screen, so one plan works on every shape.
 */
import type { FireworkStyle, GiftStyle } from '../../shared/newyear.ts'

/** What the show needs to know about a gift. The words are missing when someone other than the owner is watching. */
export type ShowItem = GiftStyle & { from?: string; message?: string; mine?: true }

/** One firework. `rise` is how long the rocket takes, so it leaves the snow at `at - rise`. `echo` bursts are smaller ones that answer the main one. */
export type Burst = { at: number; rise: number; style: FireworkStyle; x: number; y: number; size: number; item: number; part: 'gift' | 'echo' | 'year' | 'finale' }
/** One lantern. It leaves the ground at `at`, and stays in the sky until the end of the show. */
export type Lift = { at: number; item: number; x: number; y: number }
/** The time one gift is the one on screen. `at` is the moment its firework opens or its lantern is clear of the roofs. */
export type Cue = { item: number; at: number; until: number }
export type ShowPlan = { bursts: Burst[]; lifts: Lift[]; cues: Cue[]; finaleAt: number; /** Everything has fallen. */ end: number }

/** The opening is the same in every town and needs no gifts, so it can start on the stroke while they are still arriving. */
export const OPENING = {
  /** Strokes of the clock tower's bell. */
  bells: [0, 1300, 2600, 3900],
  /** The sparks that spell out the year. */
  year: { at: 1500, until: 5200 },
  /** The first gift can go up from here. */
  gifts: 6400,
} as const
/** Seconds counted down before the stroke. */
export const COUNT = 10

/** No two fireworks open closer together than this, so there are never more than three flashes in any second (WCAG 2.3.1). */
export const LEAST_GAP = 400
const LONGEST = 230_000

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Long enough to read a wish aloud. Without words, long enough to watch the sparks fall. */
const readingTime = (message?: string) => (message === undefined ? 2100 : clamp(2300 + Array.from(message).length * 44, 3300, 7600))

/** Places the eye enjoys: never the same side twice running, and the main ones near the middle. */
const MAIN: [number, number][] = [[-0.28, 0.66], [0.34, 0.74], [0.02, 0.84], [-0.46, 0.78], [0.5, 0.6], [-0.1, 0.6], [0.22, 0.88], [-0.36, 0.9]]
const SIDE: [number, number][] = [[0.66, 0.5], [-0.74, 0.62], [0.82, 0.8], [-0.62, 0.42], [0.4, 0.42], [-0.86, 0.86], [0.12, 0.46], [-0.24, 0.96]]

/** Fireworks in the order they arrived, with the lanterns spread between them as quiet moments, two at a time. */
export function arrange(items: readonly ShowItem[]): number[] {
  const fire: number[] = []
  const paper: number[] = []
  items.forEach((item, i) => {
    if (item.kind === 'firework') fire.push(i)
    else if (item.kind === 'lantern') paper.push(i)
  })
  if (!fire.length || !paper.length) return [...fire, ...paper]
  const groups = Math.min(Math.ceil(paper.length / 2), fire.length)
  const order: number[] = []
  let f = 0
  let p = 0
  for (let g = 1; g <= groups; g++) {
    // The last group comes just before the end, so the show closes on lanterns drifting up and then the finale.
    const untilFire = Math.round((fire.length * g) / groups)
    while (f < untilFire) order.push(fire[f++]!)
    const untilPaper = Math.round((paper.length * g) / groups)
    while (p < untilPaper) order.push(paper[p++]!)
  }
  return order
}

/** Used when nobody sent a firework: midnight still gets its sky. */
export const HOUSE: FireworkStyle[] = [
  { shape: 'willow', main: 'gold', second: 'honey' },
  { shape: 'peony', main: 'ice', second: 'snow' },
  { shape: 'palm', main: 'ember', second: 'gold' },
  { shape: 'heart', main: 'rose', second: 'snow' },
  { shape: 'egg', main: 'sea', second: 'honey' },
]

export function planShow(items: readonly ShowItem[]): ShowPlan {
  const order = arrange(items)
  const wanted = order.reduce((sum, i) => sum + readingTime(items[i]!.message) + 450, 0)
  // A full town is hurried a little, never so much that a wish can't be read.
  const pace = clamp(LONGEST / Math.max(wanted, 1), 0.72, 1)

  const bursts: Burst[] = []
  const lifts: Lift[] = []
  const cues: Cue[] = []
  let clock: number = OPENING.gifts
  let main = 0
  let side = 0
  let lift = 0
  let lastBurst = 0
  const burst = (at: number, rest: Omit<Burst, 'at'>) => {
    lastBurst = Math.max(at, lastBurst + LEAST_GAP)
    bursts.push({ ...rest, at: lastBurst })
  }

  for (const i of order) {
    const item = items[i]!
    const stay = Math.round(readingTime(item.message) * pace)
    if (item.kind === 'firework') {
      const [x, y] = MAIN[main++ % MAIN.length]!
      burst(clock, { rise: 1150 + (main % 3) * 120, style: item.style, x, y, size: 1, item: i, part: 'gift' })
      const shown = lastBurst
      // Two smaller ones answer it, while the words are being read.
      for (const [after, size] of [[760, 0.6], [1480, 0.46]] as const) {
        const [ex, ey] = SIDE[side++ % SIDE.length]!
        if (after < stay - LEAST_GAP) burst(shown + after, { rise: 900, style: item.style, x: ex, y: ey, size, item: i, part: 'echo' })
      }
      cues.push({ item: i, at: shown, until: shown + stay })
      clock = shown + stay + 450
    } else if (item.kind === 'lantern') {
      const x = [-0.5, 0.42, -0.16, 0.7, -0.8, 0.14][lift % 6]!
      const y = [0.5, 0.66, 0.8, 0.44, 0.7, 0.56][lift % 6]!
      lift++
      const leaves = Math.max(OPENING.gifts - 700, clock - 1100)
      lifts.push({ at: leaves, item: i, x, y })
      const shown = leaves + 1500
      cues.push({ item: i, at: shown, until: shown + stay })
      clock = shown + stay + 450
    }
  }

  // The finale: everyone's fireworks once more, close together, then three great golden willows.
  const styles = order.flatMap((i) => { const item = items[i]!; return item.kind === 'firework' ? [{ style: item.style, item: i }] : [] })
  const cast = styles.length ? styles : HOUSE.map((style) => ({ style, item: -1 }))
  const finaleAt = clock + 500
  const many = clamp(cast.length, 9, 18)
  for (let n = 0; n < many; n++) {
    const { style, item } = cast[n % cast.length]!
    const [x, y] = (n % 2 ? SIDE : MAIN)[(n * 3 + (n >> 3)) % 8]!
    burst(finaleAt + n * LEAST_GAP, { rise: 950, style, x, y, size: 0.72 + (n % 3) * 0.12, item, part: 'finale' })
  }
  const last = lastBurst + 900
  ;([[-0.56, 0.72], [0.56, 0.72], [0, 0.9]] as const).forEach(([x, y], n) =>
    burst(last + n * 520, { rise: 1300, style: { shape: 'willow', main: 'gold', second: 'honey' }, x, y, size: n === 2 ? 1.5 : 1.2, item: -1, part: 'finale' }),
  )
  return { bursts, lifts, cues, finaleAt, end: lastBurst + 5200 }
}
