import * as THREE from 'three'
import { EGG_COLOURS, type EggStyle } from '../../shared/garden'
import { rng } from './util'

export const EGG_H = 0.38
const HALF = EGG_H / 2
const WIDE = 0.145
const AROUND = 40
const UP = 28

/** Egg surface between two heights (0 = fat end, 1 = tip). Heights may vary around the egg, which draws the crack. */
function shell(from: (u: number) => number, to: (u: number) => number) {
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= AROUND; i++) {
    const u = i / AROUND
    const a = u * Math.PI * 2
    const t0 = from(u), t1 = to(u)
    for (let j = 0; j <= UP; j++) {
      const t = t0 + ((t1 - t0) * j) / UP
      const p = t * Math.PI
      const r = WIDE * Math.sin(p) * (1 + 0.17 * Math.cos(p))
      pos.push(Math.sin(a) * r, -Math.cos(p) * HALF, Math.cos(a) * r)
      uv.push(u, t)
      if (i < AROUND && j < UP) {
        const k = i * (UP + 1) + j
        index.push(k, k + UP + 1, k + 1, k + 1, k + UP + 1, k + UP + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // Close the seam: first and last columns share the same normal.
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let j = 0; j <= UP; j++) {
    const a = j, b = AROUND * (UP + 1) + j
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}

const crack = (u: number) => {
  const teeth = 11
  const f = (u * teeth) % 1
  return 0.53 + 0.055 * (Math.abs(f * 2 - 1) * 2 - 1) * (0.65 + 0.35 * Math.sin(u * Math.PI * 6))
}
let geos: { whole: THREE.BufferGeometry; bottom: THREE.BufferGeometry; top: THREE.BufferGeometry } | undefined
const geometry = () =>
  (geos ??= { whole: shell(() => 0, () => 1), bottom: shell(() => 0, crack), top: shell(crack, () => 1) })

const W = 512, H = 256

function paint(style: EggStyle) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const mark = EGG_COLOURS[style.mark]
  g.fillStyle = EGG_COLOURS[style.base]
  g.fillRect(0, 0, W, H)
  g.fillStyle = g.strokeStyle = mark
  g.lineJoin = g.lineCap = 'round'
  // Rows nearer the ends are narrower on the egg, so marks are stretched to stay round.
  const stretch = (y: number) => 1 / Math.max(0.35, Math.sin((y / H) * Math.PI))
  const blob = (x: number, y: number, rx: number, ry: number, turn = 0) => {
    for (const dx of [-W, 0, W]) {
      g.beginPath()
      g.ellipse(x + dx, y, rx, ry, turn, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (style.pattern === 'speckle') {
    const r = rng(7)
    for (let i = 0; i < 150; i++) {
      const y = 14 + r() * (H - 28), s = 1.2 + r() * r() * 5.5
      g.globalAlpha = 0.6 + r() * 0.4
      blob(r() * W, y, s * stretch(y), s * (0.8 + r() * 0.5))
    }
    g.globalAlpha = 1
  } else if (style.pattern === 'bands') {
    for (const [y, h] of [[52, 10], [84, 24], [128, 8], [152, 24], [194, 10]] as const) {
      g.beginPath()
      for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin((x / W) * Math.PI * 6) * 1.5)
      for (let x = W; x >= 0; x -= 8) g.lineTo(x, y + h + Math.sin((x / W) * Math.PI * 4 + 1) * 1.5)
      g.fill()
    }
  } else if (style.pattern === 'dots') {
    ;[46, 88, 130, 172, 212].forEach((y, row) => {
      const n = row === 0 || row === 4 ? 6 : 8
      for (let i = 0; i < n; i++) blob(((i + (row % 2) / 2) / n) * W, y, 12 * stretch(y), 12)
    })
  } else if (style.pattern === 'zigzag') {
    for (const [y, amp, lw] of [[70, 11, 9], [128, 17, 12], [186, 11, 9]] as const) {
      g.lineWidth = lw
      g.beginPath()
      for (let i = -1; i <= 25; i++) g.lineTo((i / 24) * W, y + (i % 2 ? amp : -amp))
      g.stroke()
    }
  } else if (style.pattern === 'checks') {
    const rows = 8, across = 14
    for (let j = 1; j < rows - 1; j++)
      for (let i = j % 2; i < across; i += 2) g.fillRect((i / across) * W, (j / rows) * H, W / across, H / rows)
  } else if (style.pattern === 'stars' || style.pattern === 'hearts') {
    ;[60, 104, 150, 198].forEach((y, row) => {
      for (let i = 0; i < 6; i++) {
        const x = ((i + (row % 2) / 2) / 6) * W
        for (const dx of [-W, 0, W]) {
          g.save()
          g.translate(x + dx, y)
          g.scale(stretch(y), 1)
          g.beginPath()
          if (style.pattern === 'stars') {
            for (let p = 0; p < 10; p++) {
              const a = (p / 10) * Math.PI * 2 - Math.PI / 2, r = p % 2 ? 7 : 15
              g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
            }
          } else {
            g.moveTo(0, 13)
            g.bezierCurveTo(-20, -1, -12, -15, 0, -6)
            g.bezierCurveTo(12, -15, 20, -1, 0, 13)
          }
          g.closePath()
          g.fill()
          g.restore()
        }
      }
    })
  } else if (style.pattern === 'dipped') {
    // Canvas y runs from the tip down to the fat end.
    g.beginPath()
    g.moveTo(0, H)
    for (let x = 0; x <= W; x += 4) {
      const u = (x / W) * Math.PI * 2
      g.lineTo(x, H * 0.53 + Math.sin(u * 5) * 7 + Math.sin(u * 3 + 1) * 5)
    }
    g.lineTo(W, H)
    g.fill()
  } else {
    ;[82, 138, 192].forEach((y, row) => {
      for (let i = 0; i < 6; i++) {
        const x = ((i + (row % 2) / 2) / 6) * W
        g.fillStyle = mark
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 - Math.PI / 2
          blob(x + Math.cos(a) * 11 * stretch(y), y + Math.sin(a) * 11, 8 * stretch(y), 8)
        }
        g.fillStyle = EGG_COLOURS[style.base]
        blob(x, y, 5 * stretch(y), 5)
      }
    })
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

const materials = new Map<string, THREE.MeshStandardMaterial>()
function material(style: EggStyle) {
  const key = `${style.pattern}/${style.base}/${style.mark}`
  let m = materials.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: paint(style), roughness: 0.42, envMapIntensity: 0.8 })
    materials.set(key, m)
  }
  return m
}
const inside = new THREE.MeshStandardMaterial({ color: '#fff6e2', roughness: 0.8, side: THREE.BackSide })

export function makeEgg(style: EggStyle) {
  const egg = new THREE.Mesh(geometry().whole, material(style))
  egg.castShadow = egg.receiveShadow = true
  return egg
}

/** Two halves that fit together exactly where the whole egg was. */
export function makeHalves(style: EggStyle) {
  const half = (g: THREE.BufferGeometry) => {
    const group = new THREE.Group()
    group.add(new THREE.Mesh(g, material(style)), new THREE.Mesh(g, inside))
    return group
  }
  return { bottom: half(geometry().bottom), top: half(geometry().top) }
}

export function disposeEggs() {
  for (const m of materials.values()) {
    m.map?.dispose()
    m.dispose()
  }
  materials.clear()
}
