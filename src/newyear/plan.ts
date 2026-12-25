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

/** One firework. `rise` is how long the rocket takes, so it leaves the snow at `at - rise`. `echo` bursts are smaller ones that answer the main one, now and then in the colours of the friend before. */
export type Burst = { at: number; rise: number; style: FireworkStyle; x: number; y: number; size: number; item: number; part: 'gift' | 'echo' | 'year' | 'finale' }
/** One lantern. It leaves the ground at `at`, and stays in the sky until the end of the show. */
export type Lift = { at: number; item: number; x: number; y: number }
/** The time one gift is the one on screen. `at` is the moment its firework opens or its lantern is clear of the roofs. */
export type Cue = { item: number; at: number; until: number }
export type ShowPlan = { bursts: Burst[]; lifts: Lift[]; cues: Cue[]; finaleAt: number; /** Everything has fallen. */ end: number }

/** The opening is the same in every town and needs no gifts, so it can start on the stroke while they are still arriving. */
export const OPENING = {
  /** Strokes of the clock tower's bell. */
  bells: [0, 1400, 2800, 4200],
  /** One golden rocket leaves in the last second of the old year and opens on the stroke. Its sparks spell out the new one until they let go. */
  year: { at: 0, until: 4900 },
  /** The first gift can open from here. Its rocket climbs through the last of the glitter. */
  gifts: 6400,
} as const
/** Seconds counted down before the stroke. */
export const COUNT = 10

/** No two fireworks open closer together than this, so there are never more than three flashes in any second (WCAG 2.3.1). */
export const LEAST_GAP = 400
/** How long a lantern climbs before it is clear of the roofs. */
export const LIFT_OFF = 2400
/** All the gifts together should take no longer than this, or the show outstays its welcome. */
const LONGEST = 258_000

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Long enough to read a wish aloud. Without words, long enough to watch the sparks fall. */
const readingTime = (message?: string) => (message === undefined ? 2100 : clamp(2400 + Array.from(message).length * 42, 3400, 7600))
/** What a wish gets in a full town: still enough to read it. */
const shortest = (message?: string) => (message === undefined ? 2000 : clamp(1900 + Array.from(message).length * 22.5, 2600, 5000))

/** A friend's firework has the sky to itself: near the middle, and as big as it can be. */
const MAIN: [number, number][] = [[-0.06, 0.72], [0.2, 0.78], [-0.24, 0.66], [0.08, 0.82], [0.26, 0.68], [-0.18, 0.8], [0.14, 0.64]]

/**
 * How smaller ones answer as it fades: how long after, how big, and where. `x` counts from the main one, towards the emptier side.
 * `last` borrows the firework of the friend before, so two friends share the sky for a moment.
 */
type Answer = { after: number; size: number; x: number; y: number; last?: true }
const ANSWERS: Record<'pair' | 'twins' | 'chase' | 'duet' | 'beside' | 'alone', Answer[]> = {
  pair: [{ after: 1650, size: 0.84, x: 0.72, y: -0.2 }, { after: 2350, size: 0.64, x: -0.6, y: -0.34 }],
  twins: [{ after: 1700, size: 0.72, x: 0.66, y: -0.12 }, { after: 2100, size: 0.72, x: -0.66, y: -0.12 }],
  /** Three in a row, each a little higher. */
  chase: [{ after: 1500, size: 0.52, x: -0.7, y: -0.4 }, { after: 1920, size: 0.62, x: 0, y: -0.24 }, { after: 2340, size: 0.78, x: 0.72, y: -0.02 }],
  duet: [{ after: 1500, size: 1.05, x: 0.62, y: -0.16, last: true }],
  /** While a willow hangs, the friend before answers small, high and well to the side. */
  beside: [{ after: 2600, size: 0.6, x: 0.85, y: 0.1, last: true }],
  /** A palm fills its sky by itself. */
  alone: [],
}
const PHRASES = ['pair', 'twins', 'duet', 'chase', 'pair', 'duet', 'twins'] as const
/** A long wish outlasts its sparks, so its firework comes back while it is being read. */
const AGAIN = [3500, 4900, 6200]

/** The finale's places: a great one in the middle, and four small ones further off. */
const CHORUS: [number, number, number][] = [[-0.14, 0.72, 1.45], [0.9, 0.3, 0.66], [-0.92, 0.42, 0.72], [0.8, 0.98, 0.62], [-0.78, 0.96, 0.7]]

/** Quiet between two gifts. Not always the same, so it breathes. */
const PAUSE = [420, 620, 380, 760, 460]

/** Fireworks in the order they arrived, with the lanterns spread between them as quiet moments, never more than two at a time while there are fireworks left. */
export function arrange(items: readonly ShowItem[]): number[] {
  const fire: number[] = []
  const paper: number[] = []
  items.forEach((item, i) => {
    if (item.kind === 'firework') fire.push(i)
    else if (item.kind === 'lantern') paper.push(i)
  })
  if (!fire.length || !paper.length) return [...fire, ...paper]
  const groups = Math.min(Math.ceil(paper.length / 2), fire.length)
  const spread = Math.min(paper.length, groups * 2)
  const order: number[] = []
  let f = 0
  let p = 0
  for (let g = 1; g <= groups; g++) {
    // The last group comes just before the end, so the show closes on lanterns drifting up and then the finale.
    const untilFire = Math.round((fire.length * g) / groups)
    while (f < untilFire) order.push(fire[f++]!)
    const untilPaper = Math.round((spread * g) / groups)
    while (p < untilPaper) order.push(paper[p++]!)
  }
  return [...order, ...paper.slice(p)]
}

/** Used when nobody sent a firework: midnight still gets its sky. */
export const HOUSE: FireworkStyle[] = [
  { shape: 'willow', main: 'gold', second: 'honey' },
  { shape: 'peony', main: 'ice', second: 'snow' },
  { shape: 'palm', main: 'ember', second: 'gold' },
  { shape: 'heart', main: 'rose', second: 'snow' },
  { shape: 'bloom', main: 'orchid', second: 'gold' },
  { shape: 'peony', main: 'scarlet', second: 'honey' },
  { shape: 'egg', main: 'sea', second: 'honey' },
]
const GREAT: FireworkStyle = { shape: 'willow', main: 'gold', second: 'honey' }

export function planShow(items: readonly ShowItem[]): ShowPlan {
  const order = arrange(items)
  const sum = (of: (message?: string) => number) => order.reduce((all, i) => all + of(items[i]!.message), 0)
  const least = sum(shortest), full = sum(readingTime), quiet = order.length * 530
  // A full town is hurried a little, never so much that a wish can't be read.
  const ease = full > least ? clamp((LONGEST - quiet - least) / (full - least), 0, 1) : 1
  const breath = clamp((LONGEST - least) / Math.max(1, quiet), 0.6, 1)

  const bursts: Burst[] = []
  const lifts: Lift[] = []
  const cues: Cue[] = []
  let clock: number = OPENING.gifts
  let lastBurst = 0
  const burst = (at: number, rest: Omit<Burst, 'at'>) => {
    lastBurst = Math.round(Math.max(at, lastBurst + LEAST_GAP))
    bursts.push({ ...rest, at: lastBurst })
  }

  let main = 0
  let lift = 0
  let before: { style: FireworkStyle; item: number } | undefined
  order.forEach((i, n) => {
    const item = items[i]!
    const stay = Math.round(shortest(item.message) + (readingTime(item.message) - shortest(item.message)) * ease)
    const pause = PAUSE[n % PAUSE.length]! * breath
    if (item.kind === 'firework') {
      const { style } = item
      const [x, y] = MAIN[main % MAIN.length]!
      const hangs = style.shape === 'willow' || style.shape === 'palm'
      // They grow a little towards the end. A willow hangs down from high up, a palm reaches up from lower.
      const size = (style.shape === 'palm' ? 1.5 : 1.8) + 0.12 * (n / Math.max(1, order.length - 1))
      burst(clock, { rise: [1250, 1050, 1400, 1150, 980][main % 5]! + (hangs ? 150 : 0), style, x: hangs ? x * 0.7 : x, y: style.shape === 'palm' ? y - 0.16 : hangs ? Math.max(y, 0.76) : y, size, item: i, part: 'gift' })
      const shown = lastBurst
      const side = x > 0 ? -1 : 1
      const answers = ANSWERS[hangs ? (style.shape === 'willow' && before && stay > 3600 ? 'beside' : 'alone') : PHRASES[main % PHRASES.length]!]
      const answer = (a: Answer, own: boolean) => {
        // The next friend's firework never waits for an answer to this one.
        if (a.after > stay + pause - LEAST_GAP) return
        const { style: worn, item: whose } = own || !a.last || !before ? { style, item: i } : before
        burst(shown + a.after, { rise: 820 + ((main * 3 + bursts.length) % 4) * 90, style: worn, x: clamp(x + side * a.x, -0.92, 0.92), y: clamp(y + a.y, 0.34, 0.98), size: a.size, item: whose, part: 'echo' })
      }
      for (const a of answers) answer(a, false)
      AGAIN.forEach((after, k) => { if (after < stay - 900) answer({ after, size: [1.3, 0.96, 1.12][k]!, x: [0.34, -0.4, 0.5][k]!, y: [0.02, -0.18, 0.04][k]! }, true) })
      cues.push({ item: i, at: shown, until: shown + stay })
      clock = shown + stay + pause
      before = { style, item: i }
      main++
    } else if (item.kind === 'lantern') {
      const x = [-0.5, 0.42, -0.16, 0.7, -0.8, 0.14, 0.88, -0.36][lift % 8]!
      const y = clamp([0.5, 0.66, 0.8, 0.44, 0.7, 0.56, 0.74, 0.92][lift % 8]! + ((lift >> 3) % 3) * 0.05, 0, 1)
      lift++
      // It sets off while the words before it are still up, and never while the year is being read.
      const leaves = Math.round(Math.max(OPENING.year.until, clock - LIFT_OFF))
      lifts.push({ at: leaves, item: i, x, y })
      const shown = leaves + LIFT_OFF
      cues.push({ item: i, at: shown, until: shown + stay })
      clock = shown + stay + pause
    }
  })

  // The finale: everyone's fireworks once more. It starts like a heartbeat and runs faster and higher until the sky is full,
  // holds its breath, and ends with three great golden willows.
  const styles = order.flatMap((i) => { const item = items[i]!; return item.kind === 'firework' ? [{ style: item.style, item: i }] : [] })
  const cast = styles.length ? styles : HOUSE.map((style) => ({ style, item: -1 }))
  const finaleAt = Math.round(clock + 900)
  const many = clamp(cast.length, 15, 22)
  let at = finaleAt
  for (let n = 0; n < many; n++) {
    // With more friends than room, they are picked evenly from first to last.
    const { style, item } = cast.length > many ? cast[Math.floor((n * cast.length) / many)]! : cast[n % cast.length]!
    const far = n / (many - 1)
    // Every fifth is a great one in the middle. The small ones round it keep to their own corners, each time the other way about.
    const [x, y, size] = CHORUS[n % CHORUS.length]!, great = n % CHORUS.length === 0, turned = Math.floor(n / CHORUS.length) % 2 ? -1 : 1
    burst(at, { rise: 1000 - 140 * far, style, x: x * turned, y, size: size + (great ? 0.3 : 0.12) * far, item, part: 'finale' })
    at = lastBurst + Math.max(LEAST_GAP, 780 - 75 * n)
  }
  const last = lastBurst + 1250
  ;([[-0.62, 0.72, 1.5], [0.62, 0.72, 1.5], [0, 0.94, 2]] as const).forEach(([x, y, size], n) =>
    burst(last + n * 560, { rise: n === 2 ? 1700 : 1400, style: GREAT, x, y, size, item: -1, part: 'finale' }),
  )
  return { bursts, lifts, cues, finaleAt, end: lastBurst + 6400 }
}
