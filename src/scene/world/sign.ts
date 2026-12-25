import * as THREE from 'three'
import { t } from '../../lang'
import { rng } from '../util'
import { clamp, hex, type Kit, merge, noise, paint, place, slab, tube } from './kit'
import { ground, SIGN } from './layout'

const W = 512, H = 224, FONT = '"Young Serif", "Noto Serif", Georgia, serif'

type Words = ReturnType<typeof t.sign>
/** `y` is the ground it stands on, `w` half its width. `trim` paints what sits beside the small word, whose half width and baseline it is given. */
export type SignPlan = { x: number; y: number; z: number; yaw: number; w: number; h: number; say: (name: string) => Words; trim: (x: CanvasRenderingContext2D, half: number, at: number) => void }

/** The little wooden sign, the garden's own unless told otherwise. Returns a function that writes another name on it. */
export function buildSign(kit: Kit, plan: SignPlan = { ...SIGN, y: ground(SIGN.x, SIGN.z), h: 0.5, say: (name) => t.sign(name), trim: sprigs }) {
  const { w, h } = plan
  const root = new THREE.Group()
  root.position.set(plan.x, plan.y + 0.1, plan.z)
  root.rotation.set(-0.17, plan.yaw, 0, 'YXZ')
  kit.group.add(root)

  const lo = hex('#8f6a4c'), hi = hex('#cfa67c')
  const outline: [number, number][] = []
  for (const [cx, cy, a0] of [[w - 0.06, 0.06, -90], [w - 0.06, h - 0.06, 0], [-w + 0.06, h - 0.06, 90], [-w + 0.06, 0.06, 180]] as const) {
    for (let k = 0; k <= 3; k++) {
      const a = ((a0 + k * 30) * Math.PI) / 180
      outline.push([cx + Math.cos(a) * 0.06, cy + Math.sin(a) * 0.06])
    }
  }
  const stake = (x: number) => tube([[x, -0.16, -0.045], [x, 0.2, -0.045], [x, h + 0.07, -0.045]], (t) => 0.034 - t * 0.004, 4, 7, 0.04)
  const board = paint(merge([place(slab(outline, 0.055, 0.02), [0, 0, 0]), stake(0.21 - w), stake(w - 0.21)]), (x, y, z, n, c) => {
    c.copy(lo).lerp(hi, clamp(0.4 + 0.35 * n.y + 0.2 * n.z + 0.7 * (noise(x * 4 + z * 20, y * 46) - 0.5)))
  })
  kit.ghost(board.clone(), kit.blockers, root)
  kit.mesh(board, kit.matt, { parent: root })

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const pen = canvas.getContext('2d')!
  const map = kit.keep(new THREE.CanvasTexture(canvas))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const face = new THREE.PlaneGeometry(w * 2 - 0.09, h - 0.075)
  const paper = kit.mesh(face, kit.keep(new THREE.MeshStandardMaterial({ map, roughness: 0.85, envMapIntensity: 0.6 })), { cast: false, parent: root })
  paper.position.set(0, h / 2, 0.0295)

  let shown = '', gone = false
  kit.keep({ dispose: () => { gone = true } })
  return (name: string) => {
    const sign = plan.say(name), text = `${sign.line} ${sign.word}`
    if (text === shown) return
    shown = text
    const draw = () => {
      write(pen, sign, plan.trim)
      map.needsUpdate = true
    }
    draw()
    // Draw again once the real letters have arrived.
    document.fonts?.load(`400 64px "Young Serif"`, text).then((f) => { if (f.length && !gone && shown === text) draw() }, () => {})
  }
}

function write(x: CanvasRenderingContext2D, { line, word, wordFirst }: Words, trim: SignPlan['trim']) {
  const rand = rng(17)
  x.fillStyle = '#f8edd6'
  x.fillRect(0, 0, W, H)
  // Paint over planks: faint grain.
  for (let i = 0; i < 46; i++) {
    x.fillStyle = i % 2 ? 'rgba(160,120,80,0.07)' : 'rgba(255,255,255,0.18)'
    x.fillRect(0, rand() * H, W, 1 + rand() * 3)
  }
  x.fillStyle = '#4a2f22'
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  const max = W - 44
  const size = (t: string, most: number) => {
    x.font = `400 100px ${FONT}`
    return Math.min(most, (max / Math.max(1, x.measureText(t).width)) * 100)
  }
  // The name on one line if it stays big enough, otherwise split where both halves come out largest.
  let rows = [line], px = size(line, 108)
  if (px < 74) {
    const words = line.split(/\s+/)
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], s = Math.min(size(two[0]!, 70), size(two[1]!, 70))
      if (s > px) { rows = two; px = s }
    }
  }
  // A longer word gets smaller, to leave the sprigs their room.
  x.font = `400 100px ${FONT}`
  const small = Math.min(rows.length > 1 ? 52 : 68, ((W - 248) / x.measureText(word).width) * 100), gap = rows.length > 1 ? 4 : 8
  // Measured, not assumed: scripts differ a lot in how far they reach above and below the line.
  x.font = `400 ${px}px ${FONT}`
  const box = rows.map((r) => { const m = x.measureText(r); return { up: Math.min(px, m.actualBoundingBoxAscent || px * 0.75), down: Math.min(px * 0.4, m.actualBoundingBoxDescent || 0) } })
  const all = box.reduce((s, b) => s + b.up + b.down + gap, 0) + small * 0.72
  const fit = Math.min(1, (H - 34) / all)
  x.save()
  x.translate(W / 2, (H - all * fit) / 2)
  x.scale(fit, fit)
  let y = 0
  const writeWord = () => {
    x.font = `400 ${small}px ${FONT}`
    y += small * 0.72
    x.fillText(word, 0, y)
    return { half: x.measureText(word).width / 2, at: y }
  }
  let label = wordFirst ? writeWord() : null
  if (label) y += gap * 2
  x.font = `400 ${px}px ${FONT}`
  rows.forEach((r, i) => {
    y += box[i]!.up
    x.fillText(r, 0, y)
    y += box[i]!.down + gap
  })
  label ??= writeWord()
  trim(x, label.half, label.at)
  x.restore()
}

/** A leafy sprig on either side. */
function sprigs(x: CanvasRenderingContext2D, half: number, at: number) {
  x.fillStyle = x.strokeStyle = '#7f9f63'
  x.lineWidth = 4
  x.lineCap = 'round'
  for (const s of [-1, 1]) {
    x.beginPath()
    x.moveTo(s * (half + 20), at - 10)
    x.quadraticCurveTo(s * (half + 56), at - 4, s * (half + 96), at - 20)
    x.stroke()
    for (let k = 0; k < 5; k++) {
      x.beginPath()
      x.ellipse(s * (half + 34 + k * 17), at - 9 - k * 1.5 + (k % 2 ? 9 : -9), 11, 5.5, s * (k % 2 ? 0.6 : -0.7), 0, 7)
      x.fill()
    }
  }
}
