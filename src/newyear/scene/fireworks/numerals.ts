import { rng } from '../../../scene/util'

/** Where the sparks of a text belong, in widths of the whole text with its middle at 0,0, and a small picture of it for the glow. */
export type Numerals = {
  /** x, y and 1 for a spark on the outline, 0 for one inside. */
  points: Float32Array
  count: number
  /** Height of the ink. */
  tall: number
  picture: { data: Uint8Array<ArrayBuffer>; w: number; h: number; /** Width and height of the picture in the same measure. */ span: [number, number] }
}

const SIZE = 260
const PAD = 70
const FONT = `400 ${SIZE}px "Young Serif", "Noto Serif", Georgia, serif`

/** Follows the edge of the ink and sets sparks along it at even steps, then fills the inside loosely. `outline` and `inside` are how many to aim for. */
export function drawNumerals(text: string, outline: number, inside: number): Numerals {
  const canvas = document.createElement('canvas')
  let g = canvas.getContext('2d', { willReadFrequently: true })!
  g.font = FONT
  const m = g.measureText(text)
  const left = m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent
  const inkW = Math.max(1, left + right), inkH = Math.max(1, up + down)
  const w = (canvas.width = Math.ceil((inkW + PAD * 2) / 4) * 4), h = (canvas.height = Math.ceil((inkH + PAD * 2) / 4) * 4)
  g = canvas.getContext('2d', { willReadFrequently: true })!
  g.font = FONT
  g.fillStyle = '#fff'
  g.fillText(text, w / 2 - inkW / 2 + left, h / 2 + inkH / 2 - down)
  const pixels = g.getImageData(0, 0, w, h).data
  const ink = new Float32Array(w * h)
  for (let i = 0; i < ink.length; i++) ink[i] = pixels[i * 4 + 3]! / 255

  const loops = trace(ink, w, h)
  const long = loops.reduce((sum, l) => sum + l.length, 0)
  const step = long / outline
  const out: number[] = []
  const add = (x: number, y: number, edge: number) => out.push((x - w / 2) / inkW, (h / 2 - y) / inkW, edge)
  for (const loop of loops) {
    // A whole number of steps round each loop, so there is no seam.
    const n = Math.max(6, Math.round(loop.length / step))
    let at = 0, walked = 0
    for (let k = 0; k < n; k++) {
      const goal = (k * loop.length) / n
      let [ax, ay] = loop.at(at), [bx, by] = loop.at(at + 1), piece = Math.hypot(bx - ax, by - ay)
      while (walked + piece < goal && at < loop.count - 1) {
        walked += piece
        at++
        ;[ax, ay] = [bx, by]
        ;[bx, by] = loop.at(at + 1)
        piece = Math.hypot(bx - ax, by - ay)
      }
      const t = piece ? (goal - walked) / piece : 0
      add(ax + (bx - ax) * t, ay + (by - ay) * t, 1)
    }
  }

  // Inside, sparks keep their distance from one another and from the edge.
  const r = rng(27)
  let room = 0
  for (const v of ink) room += v > 0.5 ? 1 : 0
  const apart = Math.sqrt((room / Math.max(1, inside)) * 0.8)
  const cell = Math.max(2, apart), cols = Math.ceil(w / cell)
  const taken = new Map<number, [number, number][]>()
  const far = (x: number, y: number) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const [px, py] of taken.get((cy + j) * cols + cx + i) ?? []) if (Math.hypot(px - x, py - y) < apart) return false
    return true
  }
  const edge = apart * 0.62
  const deep = (x: number, y: number) => [[edge, 0], [-edge, 0], [0, edge], [0, -edge]].every(([dx, dy]) => ink[Math.round(y + dy!) * w + Math.round(x + dx!)]! > 0.6)
  for (let tries = 0, put = 0; tries < inside * 60 && put < inside; tries++) {
    const x = PAD + r() * inkW, y = PAD + r() * inkH
    if (ink[Math.floor(y) * w + Math.floor(x)]! < 0.6 || !deep(x, y) || !far(x, y)) continue
    const key = Math.floor(y / cell) * cols + Math.floor(x / cell)
    taken.set(key, [...(taken.get(key) ?? []), [x, y]])
    add(x, y, 0)
    put++
  }

  return { points: new Float32Array(out), count: out.length / 3, tall: inkH / inkW, picture: picture(ink, w, h, inkW) }
}

type Loop = { length: number; count: number; at(i: number): [number, number] }
/** Marching squares: the closed lines where the ink is half there, exact to a fraction of a pixel. */
function trace(ink: Float32Array, w: number, h: number): Loop[] {
  const next = new Map<number, number>()
  const place = new Map<number, [number, number]>()
  // Every line crosses the edges between neighbouring pixels. An even key is a horizontal edge, an odd one a vertical edge.
  const across = (x: number, y: number) => {
    const k = (y * w + x) * 2, a = ink[y * w + x]!, b = ink[y * w + x + 1]!
    if (!place.has(k)) place.set(k, [x + 0.5 + (0.5 - a) / (b - a), y + 0.5])
    return k
  }
  const downward = (x: number, y: number) => {
    const k = (y * w + x) * 2 + 1, a = ink[y * w + x]!, b = ink[(y + 1) * w + x]!
    if (!place.has(k)) place.set(k, [x + 0.5, y + 0.5 + (0.5 - a) / (b - a)])
    return k
  }
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x
      const kind = (ink[i]! >= 0.5 ? 1 : 0) | (ink[i + 1]! >= 0.5 ? 2 : 0) | (ink[i + w + 1]! >= 0.5 ? 4 : 0) | (ink[i + w]! >= 0.5 ? 8 : 0)
      if (kind === 0 || kind === 15) continue
      const T = () => across(x, y), B = () => across(x, y + 1), L = () => downward(x, y), R = () => downward(x + 1, y)
      // Ink is always on the same hand, so each crossing has one line in and one line out.
      if (kind === 1) next.set(L(), T())
      else if (kind === 2) next.set(T(), R())
      else if (kind === 3) next.set(L(), R())
      else if (kind === 4) next.set(R(), B())
      else if (kind === 5) (next.set(L(), T()), next.set(R(), B()))
      else if (kind === 6) next.set(T(), B())
      else if (kind === 7) next.set(L(), B())
      else if (kind === 8) next.set(B(), L())
      else if (kind === 9) next.set(B(), T())
      else if (kind === 10) (next.set(T(), R()), next.set(B(), L()))
      else if (kind === 11) next.set(B(), R())
      else if (kind === 12) next.set(R(), L())
      else if (kind === 13) next.set(R(), T())
      else next.set(T(), L())
    }
  }
  const loops: Loop[] = []
  while (next.size) {
    const start = next.keys().next().value!
    const line: [number, number][] = []
    for (let k: number | undefined = start; k !== undefined && next.has(k); ) {
      line.push(place.get(k)!)
      const to: number = next.get(k)!
      next.delete(k)
      k = to
    }
    if (line.length < 12) continue
    const at = (i: number) => line[i % line.length]!
    let length = 0
    for (let i = 0; i < line.length; i++) length += Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1])
    loops.push({ length, count: line.length, at })
  }
  return loops
}

/** Red is the ink itself, green a soft copy, blue a wide haze. Blurred by hand, because Safari's canvas can't. */
function picture(ink: Float32Array, w: number, h: number, inkW: number): Numerals['picture'] {
  const W = w / 2, H = h / 2
  const small = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) small[y * W + x] = (ink[y * 2 * w + x * 2]! + ink[y * 2 * w + x * 2 + 1]! + ink[(y * 2 + 1) * w + x * 2]! + ink[(y * 2 + 1) * w + x * 2 + 1]!) / 4
  const soft = blur(small, W, H, 3), wide = blur(soft, W, H, 12)
  const data = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const from = y * W + x, to = ((H - 1 - y) * W + x) * 4
      // The haze must reach nothing before the picture ends.
      const rim = Math.min(1, Math.min(x, y, W - 1 - x, H - 1 - y) / 14)
      data[to] = small[from]! * 255
      data[to + 1] = soft[from]! * 255
      data[to + 2] = wide[from]! * 255 * rim
      data[to + 3] = 255
    }
  }
  return { data, w: W, h: H, span: [w / inkW, h / inkW] }
}

/** Three box blurs, which is as good as a real one. */
function blur(from: Float32Array, w: number, h: number, r: number) {
  let a: Float32Array = from.slice(), b: Float32Array = new Float32Array(from.length)
  const pass = (n: number, lines: number, step: number, jump: number) => {
    for (let l = 0; l < lines; l++) {
      let sum = 0
      const o = l * jump
      for (let i = -r; i < n; i++) {
        if (i + r < n) sum += a[o + (i + r) * step]!
        if (i - r - 1 >= 0) sum -= a[o + (i - r - 1) * step]!
        if (i >= 0) b[o + i * step] = sum / (r * 2 + 1)
      }
    }
    ;[a, b] = [b, a]
  }
  for (let k = 0; k < 3; k++) {
    pass(w, h, 1, w)
    pass(h, w, w, 1)
  }
  return a
}
