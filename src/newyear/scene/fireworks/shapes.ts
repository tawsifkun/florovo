import * as THREE from 'three'
import type { FireworkStyle } from '../../../../shared/newyear'
import type { Spark } from './sparks'

/** How far the sparks of a burst of size 1 fly, in world units. */
export const REACH = 1.6

/** Shapes drawn as an outline. Two of them on top of each other can't be read, so the older one makes way. */
export const OUTLINES: ReadonlySet<FireworkStyle['shape']> = new Set(['ring', 'heart', 'star', 'bloom', 'egg'])

type Line = [number, number][]
const TAU = Math.PI * 2

/** `n` points at even steps along a closed line, so a picture made of sparks has no gaps and no clumps. */
function along(line: Line, n: number): Line {
  const steps = line.map((p, i) => { const q = line[(i + 1) % line.length]!; return Math.hypot(q[0] - p[0], q[1] - p[1]) })
  const all = steps.reduce((a, b) => a + b, 0)
  const out: Line = []
  let i = 0, walked = 0
  for (let k = 0; k < n; k++) {
    const goal = (k * all) / n
    while (walked + steps[i]! < goal - 1e-9) walked += steps[i++]!
    const p = line[i]!, q = line[(i + 1) % line.length]!, t = (goal - walked) / steps[i]!
    out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
  }
  return out
}
const curve = (at: (a: number) => [number, number]): Line => Array.from({ length: 240 }, (_, i) => at((i / 240) * TAU))

const HEART = curve((a) => [Math.sin(a) ** 3 * 0.98, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.4) / 16.4])
const STAR: Line = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? 0.44 : 1.08; return [Math.sin(a) * r, Math.cos(a) * r] })
/** Five petals like a plum blossom's: round, pinched where they meet. */
const petal = (a: number) => 0.4 + 0.62 * Math.abs(Math.cos(a * 2.5)) ** 0.62
const BLOOM = curve((a) => [Math.sin(a) * petal(a), Math.cos(a) * petal(a)])
const eggWide = (y: number) => 0.76 * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.17 * y)
const EGG = curve((a) => [eggWide(Math.cos(a)) * Math.sign(Math.sin(a)), Math.cos(a)])

/** What a shape needs from fireworks.ts: a spark to fill in, and a way to send it off. */
export type Maker = {
  at: THREE.Vector3; size: number; born: number; style: FireworkStyle
  /** The camera's right, up and towards it, with a slight tilt: flat shapes are drawn on these. */
  right: THREE.Vector3; up: THREE.Vector3; back: THREE.Vector3
  main: THREE.Vector3; second: THREE.Vector3
  rand: () => number
  /** Share of the full number of sparks, how thick they are and how much longer they live: all grow with the burst. */
  share: number; thick: number; slow: number
  spark: Spark
  /** Sends off `spark` as it is now. Its values stay for the next one. */
  put(): void
}

const v = new THREE.Vector3()
const w = new THREE.Vector3()

/** Even directions over a whole ball, a little shaken so they never look like a grid. */
function ball(m: Maker, n: number, i: number, shake: number) {
  const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996
  return v.set(Math.cos(a) * r + (m.rand() - 0.5) * shake, y + (m.rand() - 0.5) * shake, Math.sin(a) * r + (m.rand() - 0.5) * shake).normalize()
}
/** Sends `spark` towards v so that the air stops it `reach` away. */
function send(m: Maker, reach: number) {
  m.spark.out.copy(v).multiplyScalar(reach * m.spark.drag)
  m.put()
}
const flat = (m: Maker, x: number, y: number) => v.copy(m.right).multiplyScalar(x).addScaledVector(m.up, y)
/** Most go out together, a few linger. */
const lives = (m: Maker, about: number) => about * (0.86 + m.rand() * 0.28 + (m.rand() < 0.16 ? 0.4 * m.rand() : 0))
/** How many: fewer on weak chips and in small bursts, which need fewer to look full. */
const many = (m: Maker, n: number) => Math.max(5, Math.round(n * m.share))

/** A small ball in the middle of a burst. */
function core(m: Maker, n: number, reach: number, colour: THREE.Vector3, life: number) {
  const s = m.spark
  s.main.copy(colour)
  s.second.copy(colour)
  s.change = 2
  const count = many(m, n)
  for (let i = 0; i < count; i++) {
    ball(m, count, i, 0.3)
    s.life = lives(m, life)
    send(m, reach * (0.88 + m.rand() * 0.2))
  }
}

function picture(m: Maker, line: Line, n: number, reach: number, x = 0, y = 0) {
  const s = m.spark
  const { life, wide } = s
  for (const [px, py] of along(line, n)) {
    flat(m, px + x, py + y)
    s.life = lives(m, life)
    // Not one of them exactly as bright or as fast as the next, or it would look like a lamp-lit sign.
    s.wide = wide * (0.72 + m.rand() * 0.5)
    send(m, reach * (0.985 + m.rand() * 0.03))
  }
  Object.assign(s, { life, wide })
}

/**
 * A shape drawn with light: a dense line of bright sparks, fine dust that closes the gaps between them,
 * and a loose sparkle inside that comes up as the line begins to fade.
 */
function drawn(m: Maker, line: Line, n: number, reach: number) {
  const s = m.spark
  picture(m, line, n, reach)
  const { trail, wide, life, glitter, grain } = s
  Object.assign(s, { trail: trail * 1.15, wide: 0.0125, glitter: 0.9, grain: 0.75 })
  picture(m, line, Math.round(n * 0.8), reach * 0.985)
  Object.assign(s, { trail: 0.3, wide: 0.0115, glitter: 1, grain: 0 })
  const inside = many(m, 42)
  for (let i = 0; i < inside; i++) {
    const [x, y] = line[Math.floor(m.rand() * line.length)]!, deep = 0.2 + 0.68 * Math.sqrt(m.rand())
    flat(m, x * deep, y * deep)
    s.life = life * (0.75 + m.rand() * 0.5)
    send(m, reach)
  }
  Object.assign(s, { trail, wide, life, glitter, grain })
}

/** Each makes its sparks and says how long the last of them lives, in seconds. */
export const SHAPES: Record<FireworkStyle['shape'], (m: Maker) => void> = {
  /** A full ball with a heart of the second colour. */
  peony(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.3, fall: 0.46, trail: 0.85, grain: 0.35, glitter: 0.65 })
    const n = many(m, 112)
    for (let i = 0; i < n; i++) {
      ball(m, n, i, 0.16)
      s.life = lives(m, 2.3)
      s.wide = 0.015 + m.rand() * 0.009
      send(m, R * (0.95 + m.rand() * 0.1))
    }
    Object.assign(s, { trail: 0.45, wide: 0.02 })
    core(m, 34, R * 0.44, m.second, 2.2)
  },

  /** Long trails that hang and sink nearly to the roofs, with tips of the second colour. */
  willow(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 1.5, trail: 2.9, wide: 0.017, grain: 0.85, glitter: 0.8, change: 0.82 })
    const n = many(m, 84)
    for (let i = 0; i < n; i++) {
      ball(m, n, i, 0.24)
      v.y = v.y * 0.72 + 0.3
      s.fall = 0.72 + m.rand() * 0.22
      s.life = 3.1 + m.rand() * 1.1
      send(m, R * (0.86 + m.rand() * 0.3))
    }
  },

  /** A few thick arms that arch over, each shedding leaves of sparks all the way like a palm frond. */
  palm(m) {
    const s = m.spark, R = REACH * m.size
    const arms = m.share > 0.7 ? 13 : 9, thick = m.share > 0.6 ? 6 : 3, leaves = Math.round(m.share * (m.share > 0.7 ? 19 : 14)), turn = m.rand() * TAU
    const drag = 1.45, fall = 0.92
    for (let i = 0; i < arms; i++) {
      const last = i === arms - 1
      const a = turn + (i / (arms - 1)) * TAU + (m.rand() - 0.5) * 0.2, lift = last ? 1.42 : 0.4 + (i % 2) * 0.46 + m.rand() * 0.1
      w.set(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift) * 0.7)
      const reach = R * (last ? 1.3 : 1.5 + m.rand() * 0.16)
      Object.assign(s, { drag, fall, change: 0.7, glitter: 0.5, delay: 0 })
      s.main.copy(m.main)
      s.second.copy(m.second)
      s.from.copy(m.at)
      for (let k = 0; k < thick; k++) {
        v.copy(w).addScaledVector(m.right, (m.rand() - 0.5) * 0.05).addScaledVector(m.up, (m.rand() - 0.5) * 0.05)
        Object.assign(s, { wide: k ? 0.026 : 0.078, trail: k ? 1.5 : 2.1, grain: k ? 0.6 : 0.25, life: k ? 1.7 + m.rand() * 0.8 : 2.6 })
        send(m, reach * (k ? 1 - m.rand() * 0.14 : 1.01))
      }
      Object.assign(s, { drag: 2.6, trail: 0.42, wide: 0.015, grain: 0.5, glitter: 0.9, change: 0.45 })
      for (let k = 0; k < leaves; k++) {
        const t = 0.1 + (1.35 * (k + m.rand())) / leaves, e = 1 - Math.exp(-drag * t)
        s.from.copy(m.at).addScaledVector(w, reach * e)
        s.from.y -= fall * (t - e / drag)
        s.delay = t
        s.fall = 0.75 + m.rand() * 0.4
        s.life = 0.9 + m.rand() * 0.8
        v.copy(w).multiplyScalar(0.55).addScaledVector(m.right, (m.rand() - 0.5) * 1.5).addScaledVector(m.up, (m.rand() - 0.6) * 1.1)
        send(m, R * 0.2)
      }
    }
  },

  /** One wide ring that leans a little, round a small bright ball. Open enough to read as a circle and not as a plate. */
  ring(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.2, fall: 0.32, grain: 0.35 })
    const roll = (m.rand() < 0.5 ? -1 : 1) * (0.12 + m.rand() * 0.1), open = 0.64 + m.rand() * 0.12
    const n = many(m, 88)
    for (let i = 0; i < n * 1.7; i++) {
      // The last ones are fine dust between the others.
      const dust = i >= n, a = (i / (dust ? n * 0.7 : n)) * TAU, x = Math.cos(a), y = Math.sin(a) * open
      flat(m, x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)).addScaledVector(m.back, Math.sin(a) * Math.sqrt(1 - open * open))
      s.life = lives(m, 2.35)
      s.wide = dust ? 0.0125 : 0.021 + m.rand() * 0.012
      s.trail = dust ? 0.35 : 0.3
      s.glitter = dust ? 0.9 : 0.6
      send(m, R * (1.11 + m.rand() * 0.04))
    }
    Object.assign(s, { trail: 0.45, wide: 0.022, glitter: 0.6 })
    core(m, 44, R * 0.36, m.second, 2.2)
  },

  heart(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.2, fall: 0.34, trail: 1.1, wide: 0.029, grain: 0.35, glitter: 0.6, life: 2.4 })
    drawn(m, HEART, many(m, 92), R)
    s.main.copy(m.second)
    Object.assign(s, { wide: 0.02, trail: 0.4 })
    picture(m, HEART, many(m, 40), R * 0.54, 0, 0.06)
  },

  star(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.2, fall: 0.34, trail: 1.1, wide: 0.029, grain: 0.35, glitter: 0.6, life: 2.4 })
    drawn(m, STAR, Math.max(40, Math.round(9.6 * m.share) * 10), R)
    s.main.copy(m.second)
    Object.assign(s, { wide: 0.022, trail: 0.4 })
    picture(m, STAR, 20, R * 0.42)
  },

  /** The flower in Florovo: five petals, and a golden middle of the second colour. */
  bloom(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.2, fall: 0.32, trail: 0.95, wide: 0.029, grain: 0.35, glitter: 0.6, life: 2.4 })
    drawn(m, BLOOM, many(m, 112), R * 1.04)
    // A vein down each petal.
    Object.assign(s, { wide: 0.018, trail: 1, life: 1.9 })
    for (let i = 0; i < 15; i++) {
      const a = (Math.floor(i / 3) / 5) * TAU + ((i % 3) - 1) * 0.17
      flat(m, Math.sin(a), Math.cos(a))
      send(m, R * (i % 3 === 1 ? 0.74 : 0.6))
    }
    s.main.copy(m.second)
    Object.assign(s, { wide: 0.027, trail: 0.2, life: 2.6 })
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU
      flat(m, Math.sin(a), Math.cos(a))
      send(m, R * 0.24)
    }
  },

  /** A pinwheel: arms that curl round as they fly, with shorter ones of the second colour between them. */
  spiral(m) {
    const s = m.spark, R = REACH * m.size, turn = m.rand() * TAU, way = m.rand() < 0.5 ? -1 : 1
    const arms = 7, each = m.share > 0.75 ? 5 : 3
    for (let i = 0; i < arms * 2; i++) {
      const long = i % 2 === 0
      s.main.copy(long ? m.main : m.second)
      for (let k = 0; k < each; k++) {
        const a = turn + (i / (arms * 2)) * TAU + (k ? (m.rand() - 0.5) * 0.17 : 0)
        flat(m, Math.sin(a), Math.cos(a))
        const reach = R * (long ? 1.14 : 0.66) * (k ? 0.8 + m.rand() * 0.24 : 1)
        Object.assign(s, { drag: 1.9, fall: 0.22, trail: long ? 1.25 : 0.9, wide: k ? 0.02 : 0.04, grain: k ? 0.8 : 0.3, glitter: 0.6, life: 2 + m.rand() * 0.45, spin: 2.5 * way })
        s.side.copy(m.right).multiplyScalar(Math.cos(a)).addScaledVector(m.up, -Math.sin(a)).multiplyScalar(reach * s.drag)
        send(m, reach)
      }
    }
  },

  /** A loose ball whose sparks each break into a handful of tiny ones. */
  crackle(m) {
    const s = m.spark, R = REACH * m.size, n = many(m, 56), kids = m.share > 0.75 ? 6 : 4
    const drag = 2.3, fall = 0.4
    for (let i = 0; i < n; i++) {
      ball(m, n, i, 0.3)
      const life = 0.72 + m.rand() ** 1.4 * 1.15
      Object.assign(s, { drag, fall, trail: 0.6, wide: 0.018, grain: 0.5, glitter: 0, life: life * 1.3, change: 2, delay: 0 })
      s.main.copy(m.main)
      s.from.copy(m.at)
      const reach = R * (0.72 + m.rand() * 0.34)
      w.copy(v)
      send(m, reach)
      // Where the parent will be by then, worked out the same way the graphics chip does it.
      const e = 1 - Math.exp(-drag * life)
      s.from.addScaledVector(w, reach * e)
      s.from.y -= fall * (life - e / drag)
      s.delay = life
      s.main.copy(m.second)
      Object.assign(s, { drag: 6, fall: 0.35, trail: 0.1, wide: 0.016, grain: 0, glitter: 1 })
      for (let k = 0; k < kids; k++) {
        v.set(m.rand() - 0.5, m.rand() - 0.5, m.rand() - 0.5).normalize()
        s.life = 0.3 + m.rand() * 0.45
        send(m, R * (0.17 + m.rand() * 0.14))
      }
    }
  },

  /** A wink at Easter: an egg with a painted band. */
  egg(m) {
    const s = m.spark, R = REACH * m.size
    Object.assign(s, { drag: 2.2, fall: 0.32, trail: 0.95, wide: 0.029, grain: 0.35, glitter: 0.6, life: 2.4 })
    drawn(m, EGG, many(m, 86), R * 1.02)
    s.main.copy(m.second)
    Object.assign(s, { wide: 0.024, trail: 0.16 })
    // Two rows with a zigzag between them.
    const rows = m.share > 0.6 ? 11 : 8
    for (const y of [-0.3, 0.3]) for (let i = 0; i < rows; i++) {
      flat(m, eggWide(y) * 0.88 * ((i / (rows - 1)) * 2 - 1), y)
      send(m, R * 1.02)
    }
    const zig = m.share > 0.6 ? 17 : 13
    for (let i = 0; i < zig; i++) {
      const y = [0, 0.14, 0, -0.14][i % 4]!
      flat(m, eggWide(y) * 0.86 * ((i / (zig - 1)) * 2 - 1), y)
      send(m, R * 1.02)
    }
  },
}
