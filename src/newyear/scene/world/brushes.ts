import type { TownLook } from '../../../../shared/newyear'
import { rng } from '../../../scene/util'
import { AROUND, band, type Brushwork } from '../../../scene/world/bowl'

type Pen = CanvasRenderingContext2D

/** One stroke of a loaded brush: fat where it lands, thin where it leaves. */
function stroke(x: Pen, ax: number, ay: number, bx: number, by: number, w: number) {
  const l = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / l) * w * 0.5, ny = ((bx - ax) / l) * w * 0.5
  x.beginPath()
  x.moveTo(ax + nx, ay + ny)
  x.quadraticCurveTo((ax + bx) / 2 + nx * 1.1, (ay + by) / 2 + ny * 1.1, bx + nx * 0.45, by + ny * 0.45)
  x.lineTo(bx - nx * 0.45, by - ny * 0.45)
  x.quadraticCurveTo((ax + bx) / 2 - nx * 1.1, (ay + by) / 2 - ny * 1.1, ax - nx, ay - ny)
  x.closePath()
  x.fill()
}
function dot(x: Pen, px: number, py: number, r: number) {
  x.beginPath()
  x.arc(px, py, r, 0, 7)
  x.fill()
}

/** Six arms, never quite alike: the hand shakes, and there are four ways to finish an arm. */
function flake(x: Pen, px: number, py: number, r: number, kind: number, rand: () => number) {
  x.save()
  x.translate(px, py)
  x.rotate(rand() * 1.05)
  for (let k = 0; k < 6; k++) {
    x.save()
    x.rotate((k * Math.PI) / 3 + (rand() - 0.5) * 0.09)
    const l = r * (0.94 + rand() * 0.12), w = r * 0.17
    stroke(x, 0, 0, 0, -l, w)
    const twig = (at: number, len: number) => { for (const s of [-1, 1]) stroke(x, 0, -l * at, s * len * r * 0.8, -l * at - len * r * 0.62, w * 0.82) }
    if (kind === 0) { twig(0.36, 0.3); twig(0.66, 0.26) }
    if (kind === 1) { twig(0.55, 0.42); dot(x, 0, -l * 1.1, r * 0.1) }
    if (kind === 2) { twig(0.3, 0.42); dot(x, 0, -l, r * 0.13) }
    if (kind === 3) { twig(0.46, 0.24); twig(0.68, 0.36) }
    x.restore()
  }
  dot(x, 0, 0, r * 0.17)
  x.restore()
}

const flakes: Brushwork = (x, main, second) => {
  const n = 24, w = AROUND / n, rand = rng(612)
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * w, big = i % 2 === 0
    x.fillStyle = main
    flake(x, cx + (rand() - 0.5) * 0.08, big ? 0.235 : 0.17, big ? 0.17 : 0.105, (i * 3 + (i >> 2)) % 4, rand)
    // Snow falling in between, in the second colour.
    x.fillStyle = second
    dot(x, cx + w * 0.5, 0.08 + rand() * 0.05, 0.02)
    dot(x, cx + w * (big ? 0.42 : 0.6), 0.27 + rand() * 0.05, 0.026)
    dot(x, cx + (big ? 0.03 : -0.05), big ? 0.44 : 0.37, 0.02 + rand() * 0.008)
  }
}

function star(x: Pen, px: number, py: number, r: number, points: number, turn: number, rand: () => number) {
  x.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points, q = (i % 2 ? r * (points > 4 ? 0.46 : 0.3) : r) * (0.93 + rand() * 0.14)
    x.lineTo(px + Math.sin(a) * q, py - Math.cos(a) * q)
  }
  x.closePath()
  x.lineJoin = 'round'
  x.lineWidth = r * 0.16
  x.strokeStyle = x.fillStyle
  x.stroke()
  x.fill()
}
const stars: Brushwork = (x, main, second) => {
  const n = 14, w = AROUND / n, rand = rng(94)
  for (let i = 0; i < n; i++) {
    const cx = i * w + w * 0.5
    x.fillStyle = main
    star(x, cx - w * 0.2, 0.2 + rand() * 0.04, 0.125, 5, (rand() - 0.5) * 0.7, rand)
    star(x, cx + w * 0.3, 0.12 + rand() * 0.04, 0.066, 4, (rand() - 0.5) * 0.4, rand)
    x.fillStyle = second
    star(x, cx + w * 0.17, 0.315 + rand() * 0.03, 0.082, 5, rand() * 1.2, rand)
    for (const [dx, y, r] of [[-0.42, 0.1, 0.018], [-0.36, 0.36, 0.024], [0.02, 0.09, 0.02], [0.05, 0.21, 0.014], [0.42, 0.25, 0.022], [-0.05, 0.4, 0.015]] as const) dot(x, cx + dx * w, y + (rand() - 0.5) * 0.03, r)
    // One in three has a tail.
    if (i % 3 === 1) {
      x.fillStyle = main
      for (let k = 1; k < 6; k++) dot(x, cx - w * 0.2 - 0.07 - k * 0.05, 0.19 - k * 0.022 + k * k * 0.0015, 0.019 - k * 0.0026)
    }
  }
  band(x, main, 0.475, 0.02, 2)
}

/** What buildBowl paints with. The other decorations are the garden's own. */
export const decoration = (paint: TownLook['paint']) => (paint === 'flakes' ? flakes : paint === 'stars' ? stars : paint)
