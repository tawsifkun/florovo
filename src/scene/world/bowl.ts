import * as THREE from 'three'
import type { Look } from '../../../shared/garden'
import { rng } from '../util'
import { hex, mix, type Kit } from './kit'

type Glaze = { glaze: string; pool: string; lip: string; clay: string; fleck: string; flecks: number }
const GLAZES: Record<Look['bowl'], Glaze> = {
  celadon: { glaze: '#aac5b2', pool: '#7ba391', lip: '#dfe8d8', clay: '#ddb896', fleck: '#6b7f62', flecks: 0.5 },
  cobalt: { glaze: '#4468a6', pool: '#27437d', lip: '#8fb0d8', clay: '#e2c2a2', fleck: '#16295a', flecks: 0.7 },
  oat: { glaze: '#eee3cc', pool: '#d9c6a2', lip: '#c79c6c', clay: '#c99873', fleck: '#8a5f3e', flecks: 1 },
  rose: { glaze: '#e6b8b0', pool: '#cd918c', lip: '#f8dfd4', clay: '#e6c8a8', fleck: '#a85f5c', flecks: 0.6 },
  ink: { glaze: '#38414f', pool: '#1c222d', lip: '#8b8f8e', clay: '#cfa27e', fleck: '#8c98a8', flecks: 0.8 },
  butter: { glaze: '#f1d998', pool: '#dcb866', lip: '#fbf1d3', clay: '#d9ab80', fleck: '#a87f3e', flecks: 0.5 },
  lilac: { glaze: '#c4b4da', pool: '#9d8abf', lip: '#ece3f3', clay: '#e0c0a2', fleck: '#6d5a92', flecks: 0.5 },
  snow: { glaze: '#f3f1ea', pool: '#d3dcdd', lip: '#d8c3a6', clay: '#d8b08c', fleck: '#8b8f92', flecks: 0.45 },
}

/** Oxide brushes that sit well on each glaze: [main, second]. */
const BRUSH: Record<Look['bowl'], [string, string]> = {
  celadon: ['#3f7468', '#f8f4e4'], cobalt: ['#f3f0e4', '#a9c6ea'], oat: ['#53759c', '#cf7f5c'], rose: ['#a34f58', '#fff3ea'],
  ink: ['#ecdcb8', '#d99a6a'], butter: ['#567fa6', '#fffaf0'], lilac: ['#5f4a92', '#fdf8fd'], snow: ['#3c62ac', '#9dbbe2'],
}

/** Radius and height, from under the foot, out and up round the rim, and down to the soil. */
const PROFILE: [number, number][] = [
  [0, -1.08], [1.5, -1.08], [1.72, -1.1], [1.77, -1.19], [1.85, -1.2], [1.94, -1.18], [1.955, -1.08], [2.02, -1.0],
  [2.3, -0.9], [2.62, -0.72], [2.9, -0.48], [3.09, -0.22], [3.19, -0.02], [3.23, 0.07], [3.215, 0.135], [3.16, 0.16],
  [3.1, 0.145], [3.06, 0.08], [3.045, 0.0], [3.03, -0.2],
]

/** `paint` is one of the garden's decorations, or a brush of the caller's own. */
export function buildBowl(kit: Kit, look: Look['bowl'], paint: Look['paint'] | Brushwork) {
  const g = GLAZES[look]
  const curve = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal')
  const rows = 72, cols = kit.high ? 96 : 64
  const all = curve.getSpacedPoints(rows)
  // Nobody sees inside the foot, so the wall starts at its outer edge. Rows crowd where the lip turns.
  const start = all.findIndex((p) => p.x > 1.88)
  const pts = all.slice(start), last = pts.length - 1
  const turn = pts.findIndex((p) => p.y > -0.12)
  const picked = pts.map((_, i) => i).filter((i) => i === 0 || i === last || (i < 6 || i > turn ? kit.high || i % 2 === 0 : i % 4 === 0))
  const geo = new THREE.LatheGeometry(picked.map((i) => new THREE.Vector2(pts[i]!.x, pts[i]!.y)), cols)
  const uv = geo.attributes.uv!
  for (let i = 0; i < uv.count; i++) uv.setY(i, picked[i % picked.length]! / last)
  // Thrown by hand: the wall is never a perfect circle.
  const pos = geo.attributes.position!
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(x, z)
    const k = 1 + 0.0035 * Math.sin(a * 2 + 0.7) + 0.002 * Math.sin(a * 5 + 2)
    pos.setX(i, x * k)
    pos.setZ(i, z * k)
    if (pos.getY(i) > -0.4) pos.setY(i, pos.getY(i) + 0.008 * Math.sin(a * 3 + 1))
  }
  // v runs by arc length, so rows of the canvas map to known heights on the outside wall.
  const vAt = (y: number) => {
    for (let i = 1; i < last; i++) if (pts[i + 1]!.y >= y) return (i + (y - pts[i]!.y) / (pts[i + 1]!.y - pts[i]!.y || 1)) / last
    return 1
  }
  const { map, relief } = drawGlaze(kit, g, vAt, paint, BRUSH[look])
  const glazed = kit.paints.get('glaze', () => new THREE.MeshStandardMaterial({ bumpScale: 1.6, roughness: 1, metalness: 0, envMapIntensity: 1.25 }))
  glazed.map = map
  glazed.roughnessMap = glazed.bumpMap = relief
  const rough = new THREE.LatheGeometry(PROFILE.slice(9).map(([r, y]) => new THREE.Vector2(r, y)), 48)
  kit.mesh(geo, glazed, { coarse: rough.clone() })
  kit.ghost(rough, kit.blockers)
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, x: c.getContext('2d')! }
}

function drawGlaze(kit: Kit, g: Glaze, vAt: (y: number) => number, paint: Look['paint'] | Brushwork, brush: [string, string]) {
  const W = kit.high ? 2048 : 1536, H = W / 8
  const rand = rng(77)
  const a = canvas(W, H), b = canvas(W / 2, H / 2)
  const Y = (y: number) => (1 - vAt(y)) * H
  const css = (h1: string, h2: string, t: number) => `#${hex(h1).lerp(hex(h2), t).getHexString()}`

  // Bare clay, with fine throwing lines.
  a.x.fillStyle = g.clay
  a.x.fillRect(0, 0, W, H)
  for (let i = 0; i < 90; i++) {
    a.x.fillStyle = i % 2 ? 'rgba(255,240,220,0.07)' : 'rgba(80,40,20,0.06)'
    a.x.fillRect(0, mix(Y(-0.6), H, rand()), W, 1 + rand() * 2)
  }
  // Relief: red is height, green is roughness.
  b.x.fillStyle = 'rgb(70,225,0)'
  b.x.fillRect(0, 0, W / 2, H / 2)

  // The glaze edge: a slow wave with runs that hang lower and end in a bead.
  const px = H / (vSpan(vAt) || 1)
  const runs = Array.from({ length: 21 }, (_, i) => ({ u: (i + 0.15 + rand() * 0.7) / 21, d: 0.05 + rand() ** 2 * 0.42, w: 0.0085 + rand() * 0.007 }))
  const edge = (u: number) => {
    let d = 0.03 * Math.sin(u * Math.PI * 2 * 3 + 1) + 0.022 * Math.sin(u * Math.PI * 2 * 8 + 2)
    for (const r of runs) {
      let du = Math.abs(u - r.u)
      du = Math.min(du, 1 - du) / r.w
      d += r.d * Math.exp(-(du ** 2.6)) + r.d * 0.3 * Math.exp(-du * du * 0.14)
    }
    return d
  }
  const base = Y(-0.5)
  const trace = (x: CanvasRenderingContext2D, k: number, lift: number) => {
    x.beginPath()
    x.moveTo(0, -2)
    for (let i = 0; i <= W / 2; i++) x.lineTo((i * 2) / k, (base + edge((i * 2) / W) * px * 0.72 - lift) / k)
    x.lineTo(W / k, -2)
    x.closePath()
  }
  // Damp shadow where glaze soaked into clay.
  trace(a.x, 1, -5 * (H / 340))
  a.x.fillStyle = css(g.clay, '#7a4a2c', 0.45)
  a.x.globalAlpha = 0.5
  a.x.fill()
  a.x.globalAlpha = 1
  const grad = a.x.createLinearGradient(0, Y(0.16), 0, base + 0.16 * px)
  grad.addColorStop(0, css(g.lip, g.glaze, 0.15))
  grad.addColorStop(0.1, css(g.lip, g.glaze, 0.7))
  grad.addColorStop(0.3, g.glaze)
  grad.addColorStop(0.7, css(g.glaze, g.pool, 0.4))
  grad.addColorStop(1, g.pool)
  trace(a.x, 1, 0)
  a.x.fillStyle = grad
  a.x.fill()
  a.x.save()
  a.x.clip()
  if (paint !== 'plain') {
    // From here on one unit is one unit on the bowl's wall, with y running down from just under the lip.
    a.x.save()
    a.x.transform(W / AROUND, 0, 0, px, 0, Y(0.03))
    ;(typeof paint === 'function' ? paint : PAINT[paint])(a.x, brush[0], brush[1], hex(g.glaze).getStyle())
    a.x.restore()
  }
  // Clouding inside the glaze, over the brushwork too.
  for (let i = 0; i < 70; i++) {
    const cx = rand() * W, cy = rand() * base, r = (30 + rand() * 90) * (W / 2048)
    for (const ox of [-W, 0, W]) {
      if (cx + ox + r * 2 < 0 || cx + ox - r * 2 > W) continue
      const rg = a.x.createRadialGradient(0, 0, 0, 0, 0, r)
      const tone = i % 2 ? '255,255,255' : '20,30,40'
      rg.addColorStop(0, `rgba(${tone},0.07)`)
      rg.addColorStop(1, `rgba(${tone},0)`)
      a.x.setTransform(2.2, 0, 0, 1, cx + ox, cy)
      a.x.fillStyle = rg
      a.x.fillRect(-r, -r, r * 2, r * 2)
    }
  }
  a.x.setTransform(1, 0, 0, 1, 0, 0)
  // Iron flecks.
  a.x.fillStyle = g.fleck
  for (let i = 0; i < 900 * g.flecks; i++) {
    a.x.globalAlpha = 0.2 + rand() * 0.45
    const r = (0.6 + rand() ** 4 * 3) * (W / 2048)
    a.x.beginPath()
    a.x.ellipse(rand() * W, rand() * (base + 0.1 * px), r * 0.8, r, 0, 0, 7)
    a.x.fill()
  }
  a.x.globalAlpha = 1
  a.x.restore()
  // Glaze breaks thin over the lip and lets the clay through.
  const lip = Y(0.155)
  const lg = a.x.createLinearGradient(0, lip - 0.03 * px, 0, lip + 0.035 * px)
  const warm = hex(g.clay).lerp(hex(g.lip), 0.25)
  const rgba = (o: number) => `rgba(${warm.getStyle().slice(4, -1)},${o})`
  lg.addColorStop(0, rgba(0))
  lg.addColorStop(0.5, rgba(0.75))
  lg.addColorStop(1, rgba(0))
  a.x.fillStyle = lg
  a.x.fillRect(0, lip - 0.03 * px, W, 0.065 * px)

  // Glazed area is raised and smooth, and thickest at the beaded edge.
  trace(b.x, 2, 0)
  b.x.fillStyle = 'rgb(150,64,0)'
  b.x.fill()
  b.x.save()
  b.x.clip()
  for (const [w, r] of [[14, 165], [9, 185], [5, 172]] as const) {
    trace(b.x, 2, 0)
    b.x.strokeStyle = `rgb(${r},56,0)`
    b.x.lineWidth = w * (W / 2048)
    b.x.stroke()
  }
  b.x.restore()

  const map = kit.keep(new THREE.CanvasTexture(a.c)), relief = kit.keep(new THREE.CanvasTexture(b.c))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = relief.wrapS = THREE.RepeatWrapping
  return { map, relief }
}

/** v per world unit on the wall, so drips are measured in world units. */
const vSpan = (vAt: (y: number) => number) => 1 / ((vAt(-0.22) - vAt(-0.72)) / Math.hypot(0.47, 0.5))

/** Length of the wall all the way round, just under the lip. Every pattern repeats a whole number of times in it. */
export const AROUND = 19.6

export type Brushwork = (x: CanvasRenderingContext2D, main: string, second: string, glaze: string) => void
const PAINT: Record<Exclude<Look['paint'], 'plain'>, Brushwork> = {
  bands(x, main, second) {
    band(x, main, 0.1, 0.03, 1)
    band(x, main, 0.215, 0.095, 2)
    band(x, second, 0.215, 0.022, 5)
    band(x, main, 0.33, 0.03, 3)
  },
  checks(x, main, second) {
    const n = 140, s = AROUND / n, top = 0.095, wob = rng(5)
    x.globalAlpha = 0.92
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
      x.fillStyle = (i + row) % 2 ? second : main
      const j = () => (wob() - 0.5) * 0.014
      x.beginPath()
      x.roundRect(i * s + 0.004 + j(), top + row * s + 0.004 + j(), s - 0.006, s - 0.006, 0.02)
      x.fill()
    }
    x.globalAlpha = 1
    band(x, main, top - 0.032, 0.018, 1)
    band(x, main, top + 2 * s + 0.034, 0.018, 4)
  },
  blossom(x, main, second) {
    const n = 12, w = AROUND / n
    for (let i = -1; i <= n; i++) {
      x.save()
      x.translate(i * w, 0)
      // A trailing branch with leaves, two open flowers and buds.
      x.strokeStyle = main
      x.lineCap = 'round'
      x.lineWidth = 0.022
      x.beginPath()
      x.moveTo(0, 0.27)
      x.bezierCurveTo(w * 0.25, 0.4, w * 0.4, 0.08, w * 0.62, 0.17)
      x.bezierCurveTo(w * 0.78, 0.24, w * 0.86, 0.32, w, 0.27)
      x.stroke()
      x.fillStyle = main
      for (const [lx, ly, a, l] of [[0.1, 0.33, 0.9, 0.12], [0.17, 0.27, -0.9, 0.11], [0.44, 0.15, -2.4, 0.11], [0.53, 0.17, 0.8, 0.12], [0.76, 0.26, -0.8, 0.12], [0.84, 0.31, 1, 0.11], [0.93, 0.27, -0.7, 0.09]] as const) leaf(x, lx * w, ly, a, l)
      petals(x, w * 0.31, 0.22, 0.135, second, main, i)
      petals(x, w * 0.66, 0.165, 0.1, second, main, i + 0.5)
      for (const [bx, by] of [[0.05, 0.2], [0.49, 0.29], [0.88, 0.17]] as const) {
        x.fillStyle = second
        x.beginPath()
        x.arc(bx * w, by, 0.032, 0, 7)
        x.fill()
      }
      x.restore()
    }
  },
  scallops(x, main, second, glaze) {
    const n = 56, w = AROUND / n, r = w / 2
    // Lower row first, so the upper one overlaps it like roof tiles.
    for (const [row, top] of [[1, 0.07 + r * 0.95], [0, 0.07]] as const) for (let i = -1; i <= n; i++) {
      const cx = (i + (row ? 0.5 : 0) + 0.5) * w
      for (const [k, fill] of [[0.99, main], [0.8, glaze], [0.62, second], [0.34, main]] as const) {
        x.fillStyle = fill
        x.beginPath()
        x.arc(cx, top, r * k, 0, Math.PI)
        x.fill()
      }
    }
    band(x, main, 0.07, 0.026, 1)
  },
}

/** One turn of the wheel with a loaded brush: a line that swells and wavers. */
export function band(x: CanvasRenderingContext2D, colour: string, y: number, w: number, seed: number) {
  const n = 196, edge = (i: number, side: number) => {
    const a = (i / n) * Math.PI * 2
    return y + side * w * (0.5 + 0.09 * Math.sin(a * 9 + seed + side)) + 0.005 * Math.sin(a * 5 + seed * 2) + 0.004 * Math.sin(a * 23 + seed)
  }
  x.fillStyle = colour
  x.beginPath()
  for (let i = 0; i <= n; i++) x.lineTo((i / n) * AROUND, edge(i, -1))
  for (let i = n; i >= 0; i--) x.lineTo((i / n) * AROUND, edge(i, 1))
  x.closePath()
  x.fill()
}
function leaf(x: CanvasRenderingContext2D, px: number, py: number, angle: number, l: number) {
  x.save()
  x.translate(px, py)
  x.rotate(angle)
  x.beginPath()
  x.moveTo(0, 0)
  x.quadraticCurveTo(l * 0.45, -l * 0.42, l, 0)
  x.quadraticCurveTo(l * 0.45, l * 0.42, 0, 0)
  x.fill()
  x.restore()
}
function petals(x: CanvasRenderingContext2D, px: number, py: number, r: number, fill: string, line: string, turn: number) {
  x.save()
  x.translate(px, py)
  x.rotate(turn)
  x.lineWidth = 0.012
  x.strokeStyle = line
  for (let k = 0; k < 5; k++) {
    x.rotate((Math.PI * 2) / 5)
    x.fillStyle = fill
    x.beginPath()
    x.ellipse(0, -r * 0.56, r * 0.4, r * 0.47, 0, 0, 7)
    x.fill()
    x.stroke()
  }
  x.fillStyle = line
  x.beginPath()
  x.arc(0, 0, r * 0.24, 0, 7)
  x.fill()
  x.restore()
}
