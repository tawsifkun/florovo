import { buildSign } from '../../../scene/world/sign'
import { ball, type Kit, merge, noise, place, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { w } from '../../lang'
import { blanket, snowPaint, stuff } from './ground'
import { icicles } from './houses'
import { shine } from './lamps'
import { SIGN, snowAt } from './layout'

/** A twig of fir with two red berries on either side of the small word. */
function twigs(x: CanvasRenderingContext2D, half: number, at: number) {
  x.lineCap = 'round'
  for (const s of [-1, 1]) {
    const px = (k: number) => s * (half + 24 + k * 74), py = (k: number) => at - 6 - 16 * k * k
    x.strokeStyle = '#4d7568'
    x.lineWidth = 4
    x.beginPath()
    x.moveTo(px(0), py(0))
    x.quadraticCurveTo(px(0.5), py(0) - 1, px(1), py(1))
    x.stroke()
    x.lineWidth = 3.6
    for (let k = 1; k < 9; k++) for (const up of [-1, 1]) {
      const v = k / 9, l = 17 * (1 - v * 0.5)
      x.beginPath()
      x.moveTo(px(v), py(v))
      x.lineTo(px(v) + s * l * 0.75, py(v) + up * l * 0.72)
      x.stroke()
    }
    x.fillStyle = '#c23f3a'
    for (const [dx, dy] of [[2, -8], [-6, 3]] as const) {
      x.beginPath()
      x.arc(px(0) + s * dx, py(0) + dy, 6.5, 0, 7)
      x.fill()
    }
  }
}

/** The garden's wooden sign, a little smaller, with snow along the top. Returns a function that writes another name on it. */
export function buildTownSign(kit: Kit) {
  const y = snowAt(SIGN.x, SIGN.z) - 0.05, h = 0.43, wide = SIGN.w - 0.045
  const write = buildSign(kit, { ...SIGN, y, h, say: (name) => w.sign(name), trim: twigs })
  const at: Vec = [SIGN.x, y + 0.1, SIGN.z], turn: Vec = [-0.17, SIGN.yaw, 0]
  const top = blanket(kit.high ? 30 : 20, 7, (s, t) => [s * wide, h - 0.004 - 0.03 * Math.max(0, Math.abs(s) - 0.9) * 10, t * 0.02], (s) => 0.022 + 0.045 * noise(s * 3.1 + 4, 2) + 0.01 * noise(s * 11, 7))
  const foot = blanket(12, 8, (s, t) => [s * wide * 0.96, -0.05 - 0.02 * t * t + 0.03 * noise(s * 2 + 6, 1), 0.015 + t * 0.1], (s) => 0.03 + 0.045 * noise(s * 2.7 + 9, 5) * (1 - s * s))
  const ice = icicles([[-0.36, h + 0.004, 0.036], [-0.31, h, 0.036], [0.27, h + 0.004, 0.036]], [0.05, 0.03, 0.045])
  // A little hat on each post.
  const hats = merge([-1, 1].map((s) => paint(ball(2, 1, [s * (SIGN.w - 0.21), h + 0.078, -0.045], [0.042, 0.026, 0.042]), snowPaint)))
  kit.mesh(merge([shine(place(top, at, turn), 1), shine(place(hats, at, turn), 1), shine(place(foot, at, turn), 1), shine(place(ice, at, turn), 0)]), stuff(kit))
  return write
}
