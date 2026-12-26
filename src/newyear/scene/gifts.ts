import * as THREE from 'three'
import { CAPSULE_CASES, type CapsuleStyle, type LanternStyle, PAPERS } from '../../../shared/newyear'
import { rng, wind } from '../../scene/util'
import { ball, clamp, dist, type Geo, hex, merge, mix, noise, type Paint, place, sheet, smooth, trim, tube, type Vec } from '../../scene/world/kit'
import { paint } from './quick'
import type { Slowly } from './slowly'
import type { CapsuleModel, LanternModel, MakeCapsule, MakeLantern } from './types'

const TAU = Math.PI * 2

// ---------------------------------------------------------------- waiting in the snow, many at a time

/** Papers for the rockets: a little faded, so the snow stays the brightest thing. */
export const ROCKET_TINTS = ['#e6b04c', '#4c9296', '#ece0c6', '#d9868c', '#6d8acb', '#86ab78', '#a07fba', '#e28d55']

const SNOW = hex('#f1f5ff'), SNOW_LOW = hex('#a9bcea')
const snowy: Paint = (_x, _y, _z, n, c) => { c.copy(SNOW_LOW).lerp(SNOW, clamp(0.5 + 0.62 * n.y)) }

/** `t` is how much of the instance's own colour a part takes. */
const takes = (g: Geo, t: number): Geo => g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count).fill(t), 1))

/** Draws the three below. An instance's colour only reaches the paper: sticks, fuses, hats and snow keep their own. */
export function giftMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.9 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT;')
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.0);
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aT);
      #endif`)
  }
  m.customProgramCacheKey = () => 'gift'
  return m
}

type Ring = [r: number, y: number]
/** Turned on a wheel: one smooth band through `rings`, from the bottom up. Bands that touch keep a sharp line of colour between them. `off` pushes a corner off the round. */
function turned(sides: number, rings: Ring[], p: string | THREE.Color | Paint, t = 0, off?: (a: number, y: number) => Vec): Geo {
  const pos: number[] = [], idx: number[] = []
  rings.forEach(([r, y], i) => {
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU, o = off?.(a, y) ?? [0, 0, 0]
      pos.push(Math.sin(a) * r + o[0], y + o[1], Math.cos(a) * r + o[2])
      if (i === rings.length - 1) continue
      const q = i * sides + j, k = i * sides + ((j + 1) % sides)
      if (r > 1e-6) idx.push(q, k, q + sides)
      if (rings[i + 1]![0] > 1e-6) idx.push(k, k + sides, q + sides)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  g.computeVertexNormals()
  // Rings that shrink to a point have no area of their own to take a normal from.
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) if (n.getX(i) === 0 && n.getY(i) === 0 && n.getZ(i) === 0) n.setY(i, i < sides ? -1 : 1)
  return takes(paint(g, p), t)
}

/** A fat paper rocket on its stick, its hat full of snow. */
export function rocketGeometry(high: boolean): Geo {
  const n = high ? 12 : 8, white = '#ffffff', cream = '#fdf3dd', r = 0.054
  // Rolled by hand: not quite round, not quite straight.
  const off = (a: number, y: number): Vec => [0.0035 * Math.sin(a * 2 + 1) + 0.05 * Math.max(0, y - 0.13) ** 1.5, 0, 0.003 * Math.cos(a * 3)]
  const wall = (from: number, to: number, bulge: number, p: string | Paint, t: number) => turned(n, [[r * bulge, from], [r * bulge, to]], p, t, off)
  const hat: Paint = (_x, y, _z, m, c) => { c.set('#c4463f').multiplyScalar(mix(0.78, 1.08, clamp((y - 0.29) / 0.09)) * (m.y < -0.4 ? 0.6 : 1)) }
  const lean = (a: number, y: number): Vec => { const o = off(a, Math.max(0.13, y)); return [o[0] + 0.9 * Math.max(0, y - 0.31) ** 1.5, 0.004 * Math.sin(a + 1) * (y < 0.32 ? 1 : 0), o[2]] }
  return merge([
    turned(n, [[0, 0.136], [r * 0.95, 0.128]], (_x, _y, _z, _n, c) => { c.set('#6d5546') }, 0, off),
    wall(0.128, 0.152, 1, (_x, y, _z, _n, c) => { c.setScalar(mix(0.72, 0.94, (y - 0.128) / 0.024)) }, 1),
    wall(0.152, 0.176, 1.035, cream, 0),
    wall(0.176, 0.25, 1, white, 1),
    wall(0.25, 0.274, 1.035, cream, 0),
    wall(0.274, 0.304, 1, (_x, y, _z, _n, c) => { c.setScalar(mix(0.96, 0.7, (y - 0.274) / 0.03)) }, 1),
    turned(n, [[r * 0.8, 0.3], [0.074, 0.295], [0.038, 0.354], [0, 0.404]], hat, 0, lean),
    // Snow has slid a little to one side of it.
    turned(high ? 8 : 6, [[0.036, 0.342], [0.052, 0.346], [0.045, 0.374], [0.026, 0.41], [0, 0.424]], snowy, 0, (a, y) => { const o = lean(a, y); return [o[0], -0.013 * Math.max(0, Math.sin(a * 2 + 0.5)) * (y < 0.36 ? 1 : 0), o[2] + 0.004] }),
    takes(paint(tube([[0.004, 0.142, 0.022], [0.0, 0.112, 0.03], [0.016, 0.09, 0.044], [0.034, 0.1, 0.052]], (t) => mix(0.0075, 0.0055, t), high ? 6 : 4, 3), (x, _y, _z, _n, c) => { c.set(x > 0.026 ? '#ff9a55' : '#594a4c') }), 0),
    takes(paint(tube([[-0.01, -0.03, -0.052], [0.002, 0.12, -0.057], [0.004, 0.285, -0.056]], () => 0.0095, 2, 4), (_x, y, _z, _n, c) => { c.set('#b98d62').multiplyScalar(mix(0.72, 1, clamp(y / 0.12))) }), 0),
    turned(high ? 8 : 6, [[0.052, -0.012], [0.032, 0.014], [0, 0.02]], snowy, 0, (a) => [-0.008 + 0.006 * Math.sin(a * 2), 0, -0.052 + 0.005 * Math.cos(a * 3)]),
  ])
}

/** An unlit paper lantern, folded nearly flat and left standing in the snow with its wire up. */
export function foldedLanternGeometry(high: boolean): Geo {
  const n = high ? 12 : 8, pleats = high ? 5 : 4, low = 0.016, top = 0.172
  const tilt = (y: number): Vec => [0.09 * y, 0, 0.05 * y]
  const pleat = (i: number) => {
    const y0 = mix(low, top, i / pleats), y1 = mix(low, top, (i + 1) / pleats), wide = (y: number) => 0.056 + 0.05 * Math.sin(Math.PI * clamp((y - low) / (top - low))) ** 0.7
    const mid = (y0 + y1) / 2, out = wide(mid) + 0.008, sag = (a: number, y: number): Vec => { const t = tilt(y); return [t[0], 0.004 * Math.sin(a * 2 + 1), t[2]] }
    // Light on the fold, shade in the crease.
    const tone: Paint = (x, y, z, _n, c) => { const t = tilt(y); c.setScalar(mix(0.62, 1, smooth(out - 0.014, out - 0.001, dist(x - t[0], z - t[2]))) * mix(0.84, 1, y / top)) }
    return turned(n, [[wide(y0) - 0.002, y0], [out, mid], [wide(y1) - 0.002, y1]], tone, 1, sag)
  }
  const lid = (_a: number, y: number): Vec => tilt(y), wood = '#6f4b3a'
  const a: Vec = [-0.045, top + 0.012, 0], hoop: Vec[] = [a, [-0.05, top + 0.05, 0.004], [0.008, top + 0.088, 0.01], [0.064, top + 0.05, 0.006], [0.058, top + 0.012, 0]]
  return merge([
    ...Array.from({ length: pleats }, (_, i) => pleat(i)),
    turned(high ? 10 : 8, [[0.05, top - 0.008], [0.063, top - 0.006], [0.063, top + 0.012], [0.03, top + 0.012], [0.02, top - 0.004]], wood, 0, lid),
    turned(high ? 10 : 8, [[0.066, 0.002], [0.066, 0.02], [0.05, 0.024]], wood, 0, lid),
    takes(paint(tube(hoop.map(([x, y, z]): Vec => [x + 0.008, y, z + 0.008]), () => 0.0045, high ? 8 : 6, 3), '#4b3a38'), 0),
    // Snow on one shoulder, and pushed up round the foot.
    takes(paint(ball(2, (x, _y, z) => 1 + 0.18 * Math.sin(x * 4 + z * 3), [-0.05, top - 0.012, 0.05], [0.04, 0.02, 0.034]), snowy), 0),
    turned(high ? 10 : 7, [[0.115, -0.016], [0.092, 0.01], [0.06, 0.016]], snowy, 0, (b) => [0.012 * Math.sin(b * 2 + 1), 0.006 * Math.sin(b * 3), 0.01 * Math.cos(b * 2)]),
  ])
}

/** Something lies buried here: a small mound, with a twig and a scrap of red cloth so that it is found again. */
export function moundGeometry(high: boolean): Geo {
  const heap = trim(ball(high ? 5 : 4, (x, y, z) => 1 + 0.2 * (noise(x * 2.2 + 3, z * 2.2 + y * 1.4 + 6) - 0.5), [0, -0.012, 0], [0.142, 0.092, 0.128]), (_x, y) => y > -0.02)
  const flag = (side: number) => sheet(high ? 6 : 4, 1, (u, v) => {
    const k = side > 0 ? u : 1 - u, h = mix(0.098, 0.016, k)
    return [0.022 + k * 0.125, 0.236 - 0.022 * k + (v - 0.5) * h, 0.004 + 0.034 * Math.sin(k * 4.6) + side * 0.001]
  })
  const cloth: Paint = (x, _y, _z, n, c) => { c.set('#cf4c43').multiplyScalar(0.86 + 0.2 * Math.sin((x - 0.022) * 50) * Math.sign(n.z)) }
  const bark: Paint = (x, y, z, _n, c) => { c.set('#8b6248').multiplyScalar(0.8 + 0.4 * noise(x * 150, y * 70 + z * 90)) }
  return merge([
    takes(paint(heap, (x, y, z, n, c) => { c.copy(SNOW_LOW).lerp(SNOW, clamp(0.36 + 0.7 * n.y)).multiplyScalar(0.94 + 0.09 * noise(x * 60, z * 60 + y * 30)) }), 0),
    ...[1, -1].map((s) => takes(paint(flag(s), cloth), 0)),
    takes(paint(tube([[-0.012, 0.03, 0], [0.004, 0.13, 0.004], [0.02, 0.21, 0], [0.03, 0.285, -0.006]], (t) => mix(0.0095, 0.006, t), high ? 5 : 3, 5, 0.12), bark), 0),
    takes(paint(tube([[0.006, 0.142, 0.003], [-0.018, 0.17, 0.008], [-0.032, 0.192, 0.006]], (t) => mix(0.0055, 0.003, t), 2, 4), bark), 0),
  ])
}

// ---------------------------------------------------------------- shared by the big models

/** Shapes and drawings that every model of a kind uses. The last one to go frees them. */
const shelf = new Map<string, { thing: { dispose(): void }; users: number }>()
class Hands {
  private held: string[] = []
  private own: { dispose(): void }[] = []
  borrow<T extends { dispose(): void }>(key: string, make: () => T): T {
    let s = shelf.get(key)
    if (!s) shelf.set(key, (s = { thing: make(), users: 0 }))
    s.users++
    this.held.push(key)
    return s.thing as T
  }
  keep<T extends { dispose(): void }>(thing: T): T {
    this.own.push(thing)
    return thing
  }
  empty() {
    for (const o of this.own) o.dispose()
    for (const k of this.held) {
      const s = shelf.get(k)!
      if (--s.users) continue
      s.thing.dispose()
      shelf.delete(k)
    }
    this.own.length = this.held.length = 0
  }
}

/** Soft round light on black, for adding. */
export function softLight() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let i = 0; i <= 12; i++) f.addColorStop(i / 12, `rgba(255,255,255,${((1 - i / 12) ** 2.4).toFixed(3)})`)
  g.fillStyle = f
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
/** `behind` keeps it clear of the thing it hangs round, so that it never cuts through its far side. */
function halo(hands: Hands, colour: THREE.ColorRepresentation, size: number, behind = 0) {
  const m = hands.keep(new THREE.SpriteMaterial({ map: hands.borrow('light', softLight), color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('mvPosition.xy += rotatedPosition;', `mvPosition.xy += rotatedPosition;\nmvPosition.z -= ${behind.toFixed(2)};`) }
  m.customProgramCacheKey = () => `halo-${behind}`
  const s = new THREE.Sprite(m)
  s.scale.setScalar(size)
  s.visible = false
  return s
}

// ---------------------------------------------------------------- lanterns

type Form = LanternStyle['form']
/** Red is ink, green the thickness of the paper (128 is plain), blue is cut right through. */
type Pen = CanvasRenderingContext2D
const INK = 'rgb(255,0,0)', CUT = 'rgb(0,0,255)'

/** Washi: long fibres and cloudy patches. Wraps from side to side. */
function fibres(g: Pen, w: number, h: number, rand: () => number) {
  const both = (draw: () => void, x: number, reach: number) => {
    for (const dx of x < reach ? [0, w] : x > w - reach ? [0, -w] : [0]) { g.save(); g.translate(dx, 0); draw(); g.restore() }
  }
  for (let i = 0; i < 46; i++) {
    const x = rand() * w, y = rand() * h, r = 30 + rand() * 70, up = rand() < 0.5
    g.globalCompositeOperation = up ? 'lighter' : 'multiply'
    both(() => {
      const f = g.createRadialGradient(x, y, 0, x, y, r)
      f.addColorStop(0, up ? 'rgba(0,26,0,1)' : 'rgb(255,214,255)')
      f.addColorStop(1, up ? 'rgba(0,0,0,1)' : 'rgb(255,255,255)')
      g.fillStyle = f
      g.beginPath()
      g.arc(x, y, r, 0, 7)
      g.fill()
    }, x, r)
  }
  g.lineCap = 'round'
  for (let i = 0; i < 260; i++) {
    const x = rand() * w, y = rand() * h, a = rand() * 7, l = 8 + rand() * 30, up = rand() < 0.45
    g.globalCompositeOperation = up ? 'lighter' : 'multiply'
    g.strokeStyle = up ? 'rgba(0,30,0,1)' : 'rgb(255,216,255)'
    g.lineWidth = 0.6 + rand() * 1.1
    both(() => {
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rand() * 6, y + Math.sin(a) * l * 0.5 + rand() * 6, x + Math.cos(a) * l, y + Math.sin(a) * l)
      g.stroke()
    }, x, 40)
  }
  g.globalCompositeOperation = 'source-over'
}
/** A crease: twice the paper on one side of it, stretched thin on the other. */
function crease(g: Pen, ax: number, ay: number, bx: number, by: number, wide: number) {
  const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l
  g.lineCap = 'round'
  for (const [mode, off, w, tone] of [['multiply', 0.5, 1.6, 'rgb(255,206,255)'], ['multiply', 0.2, 0.7, 'rgb(255,176,255)'], ['multiply', 0, 0.22, 'rgb(255,120,255)'], ['lighter', -0.5, 0.7, 'rgba(0,20,0,1)']] as const) {
    g.globalCompositeOperation = mode
    g.strokeStyle = tone
    g.lineWidth = wide * w
    g.beginPath()
    g.moveTo(ax + nx * off * wide, ay + ny * off * wide)
    g.lineTo(bx + nx * off * wide, by + ny * off * wide)
    g.stroke()
  }
  g.globalCompositeOperation = 'source-over'
}

const MOTIF: Record<Exclude<LanternStyle['pattern'], 'plain' | 'waves'>, (g: Pen, r: number, kind: number) => void> = {
  flakes(g, r, kind) {
    g.lineCap = 'round'
    for (let k = 0; k < 6; k++) {
      g.save()
      g.rotate((k * Math.PI) / 3)
      g.lineWidth = r * 0.17
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(0, -r)
      for (const at of kind ? [0.52] : [0.42, 0.72]) for (const s of [-1, 1]) { g.moveTo(0, -r * at); g.lineTo(s * r * 0.3, -r * (at + 0.26)) }
      g.stroke()
      g.restore()
    }
  },
  petals(g, r, kind) {
    const one = (x: number, y: number, a: number, s: number) => {
      g.save()
      g.translate(x, y)
      g.rotate(a)
      g.beginPath()
      g.moveTo(0, 0)
      g.bezierCurveTo(-s * 0.62, -s * 0.3, -s * 0.5, -s * 1.05, -s * 0.1, -s)
      g.lineTo(0, -s * 0.86)
      g.lineTo(s * 0.1, -s)
      g.bezierCurveTo(s * 0.5, -s * 1.05, s * 0.62, -s * 0.3, 0, 0)
      g.fill()
      g.restore()
    }
    if (kind) { one(0, r * 0.3, 0.6, r * 0.8); one(r * 0.9, -r * 0.5, -0.9, r * 0.62) } else for (let k = 0; k < 5; k++) one(Math.sin((k * TAU) / 5) * r * 0.13, -Math.cos((k * TAU) / 5) * r * 0.13, (k * TAU) / 5, r * 0.92)
  },
  hearts(g, r) {
    g.beginPath()
    g.moveTo(0, r * 0.86)
    g.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.8, -r * 1.12, 0, -r * 0.42)
    g.bezierCurveTo(r * 0.8, -r * 1.12, r * 1.4, -r * 0.1, 0, r * 0.86)
    g.fill()
  },
}
/** Paints a pattern over an area. `across` motifs fit side by side and wrap round. `tall` undoes the paper's own stretch. */
function pattern(g: Pen, what: LanternStyle['pattern'], x0: number, y0: number, w: number, h: number, across: number, rows: number, wrap: boolean, tall = 1) {
  if (what === 'plain') return
  g.save()
  g.beginPath()
  g.rect(x0, y0, w, h)
  g.clip()
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = g.strokeStyle = INK
  const step = w / across
  if (what === 'waves') {
    // Rows of round waves, each in front of the one behind it.
    const r = step * 0.56, lift = r * 0.54 * tall, n = Math.ceil(h / lift) + 1, sea = Math.ceil(n * 0.62)
    g.globalCompositeOperation = 'source-over'
    for (let j = sea; j >= 0; j--) for (let i = -1; i <= across; i++) {
      const x = x0 + (i + (j % 2 ? 0.5 : 0)) * step + step * 0.25, y = y0 + h - j * lift
      if (!wrap && (x < x0 - r || x > x0 + w + r)) continue
      // Paper first, to hide the wave behind; its red only, so the fibres stay.
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = 'rgb(0,255,255)'
      g.beginPath()
      g.ellipse(x, y, r, r * tall, 0, 0, 7)
      g.fill()
      g.globalCompositeOperation = 'lighter'
      for (const [k, lw] of [[0.92, 0.13], [0.62, 0.11], [0.32, 0.12]] as const) {
        g.lineWidth = r * lw
        g.beginPath()
        g.ellipse(x, y, r * k, r * k * tall, 0, Math.PI, TAU)
        g.stroke()
      }
    }
    const rand = rng(5)
    g.fillStyle = INK
    for (let i = 0; i < across * 2; i++) {
      g.beginPath()
      g.arc(x0 + ((i + 0.5 * rand()) / (across * 2)) * w, y0 + h - sea * lift - r * (1.25 + rand() * 1.1), r * (0.07 + 0.07 * rand()), 0, 7)
      g.fill()
    }
  } else {
    const rand = rng(what.length * 7), r = Math.min(step, (h / rows / tall) * 0.94) * 0.4
    for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
      const small = (i + j) % 2, x = x0 + (i + 0.5) * step + (rand() - 0.5) * step * 0.12, y = y0 + (j + 0.5) * (h / rows) + (rand() - 0.5) * r * 0.5
      const draw = (px: number) => {
        g.save()
        g.translate(px, y)
        g.scale(1, tall)
        g.rotate((rand() - 0.5) * (what === 'hearts' ? 0.4 : 1))
        MOTIF[what](g, r * (small ? 0.62 : 1), small)
        g.restore()
      }
      draw(x)
    }
  }
  g.restore()
}

type Sheet = { w: number; h: number; draw(g: Pen, what: LanternStyle['pattern'], rand: () => number): void }
const GORES = 8, HOOPS = 11
/** Star points in the drawing, and the same in the model: x, y from -1 to 1. */
const corner = (i: number): [number, number] => { const a = (i / 10) * TAU, r = i % 2 ? 0.46 : 1; return [Math.sin(a) * r, Math.cos(a) * r] }
/** The house's papers in its drawing: front and back, side, and roof, in tenths. */
const LEAF = { front: [0, 0.4, 0.5, 0.6], side: [0.5, 0.65, 0.5, 0.35], roof: [0, 0, 1, 0.4] } as const
const SHEETS: Record<Form, Sheet> = {
  sky: {
    w: 768, h: 384, draw(g, what, rand) {
      fibres(g, 768, 384, rand)
      for (let i = 0; i < GORES; i++) crease(g, ((i + 0.5) / GORES) * 768, 0, ((i + 0.5) / GORES) * 768, 384, 9)
      pattern(g, what, 0, 104, 768, 270, what === 'waves' ? 12 : 10, 3, true)
    },
  },
  globe: {
    w: 768, h: 384, draw(g, what, rand) {
      fibres(g, 768, 384, rand)
      for (let i = 1; i < HOOPS; i++) crease(g, -20, (i / HOOPS) * 384, 788, (i / HOOPS) * 384, 8)
      pattern(g, what, 0, what === 'waves' ? 60 : 82, 768, what === 'waves' ? 300 : 224, what === 'waves' ? 11 : 10, 2, true, 1.75)
    },
  },
  star: {
    w: 512, h: 512, draw(g, what, rand) {
      const at = (x: number, y: number) => [256 + x * 250, 256 - y * 250] as const
      fibres(g, 512, 512, rand)
      for (let i = 0; i < 10; i++) { const [x, y] = at(...corner(i)); crease(g, 256, 256, x, y, i % 2 ? 7 : 10) }
      // Each arm carries one motif; holes are pierced round it and out to the tip.
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU
        g.save()
        g.translate(...at(Math.sin(a) * 0.47, Math.cos(a) * 0.47))
        g.rotate(a)
        g.globalCompositeOperation = 'lighter'
        g.fillStyle = g.strokeStyle = INK
        if (what === 'waves') for (const [dy, r] of [[34, 40], [6, 30], [-20, 21]] as const) for (const q of [1, 0.6]) { g.lineWidth = 5.5; g.beginPath(); g.arc(0, dy, r * q, Math.PI, TAU); g.stroke() }
        else if (what !== 'plain') { g.translate(0, 16); MOTIF[what](g, 34, 0); g.translate(0, -70); MOTIF[what](g, 16, 1) }
        g.restore()
      }
      g.globalCompositeOperation = 'lighter'
      g.fillStyle = CUT
      const hole = (x: number, y: number, r: number) => { g.beginPath(); g.arc(...at(x, y), r, 0, 7); g.fill() }
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
        const [tx, ty] = corner(k * 2), [ix, iy] = corner((k * 2 + s + 10) % 10)
        for (let i = 0; i < 7; i++) { const t = (i + 0.6) / 7.2, q = 0.87; hole(mix(ix, tx, t) * q, mix(iy, ty, t) * q, 5.6 - 0.35 * i) }
      }
      for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU; hole(Math.sin(a) * 0.17, Math.cos(a) * 0.17, 6.5) }
      if (what === 'plain') for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; for (const [r, z] of [[0.3, 8], [0.45, 6.5], [0.58, 5]] as const) hole(Math.sin(a) * r, Math.cos(a) * r, z) }
    },
  },
  house: {
    w: 512, h: 512, draw(g, what, rand) {
      fibres(g, 512, 512, rand)
      const leaf = (name: keyof typeof LEAF) => LEAF[name].map((v) => v * 512) as [number, number, number, number]
      const [fx, fy, fw, fh] = leaf('front'), [sx, sy, sw, sh] = leaf('side'), [rx, ry, rw, rh] = leaf('roof')
      const pane = (x: number, y: number, w: number, h: number, arch = 0) => {
        g.globalCompositeOperation = 'lighter'
        g.fillStyle = CUT
        g.beginPath()
        g.roundRect(x - w / 2, y - h, w, h, arch ? [w / 2, w / 2, 3, 3] : 4)
        g.fill()
        // Its bars are what is left of the paper.
        g.globalCompositeOperation = 'multiply'
        g.fillStyle = 'rgb(255,120,0)'
        g.fillRect(x - 3, y - h - 2, 6, h + 4)
        g.fillRect(x - w / 2 - 2, y - h * 0.52, w + 4, 6)
        // Folded edge all round it.
        g.strokeStyle = 'rgb(255,84,255)'
        g.lineWidth = 6
        g.beginPath()
        g.roundRect(x - w / 2 - 4, y - h - 4, w + 8, h + 8, arch ? [w / 2 + 4, w / 2 + 4, 4, 4] : 6)
        g.stroke()
      }
      const mid = fx + fw / 2, foot = fy + fh
      crease(g, fx + 2, foot, fx + 2, fy, 9)
      crease(g, fx + fw - 2, foot, fx + fw - 2, fy, 9)
      crease(g, fx, foot - 5, fx + fw, foot - 5, 7)
      crease(g, sx, sy + sh - 5, sx + sw, sy + sh - 5, 7)
      for (const x of [-1, 1]) pane(mid + x * 66, foot - 46, 46, 58)
      pane(mid, foot - 12, 50, 92, 1)
      pane(mid, foot - 172, 42, 42, 1)
      for (const x of [0.2, 0.5, 0.8]) pane(sx + sw * x, sy + sh - 46, 44, 62)
      for (const x of [rx, rx + rw]) crease(g, x, ry, x, ry + rh, 8)
      crease(g, rx, ry + 4, rx + rw, ry + 4, 9)
      pattern(g, what, rx, ry + 8, rw, rh - 12, what === 'waves' ? 4 : 3, 2, false, 0.5)
      // And a frieze along the walls, over the windows.
      if (what === 'waves') { pattern(g, what, fx + 8, foot - 158, fw - 16, 44, 7, 1, false); pattern(g, what, sx + 4, sy + 6, sw - 8, 44, 7, 1, false) }
      else { pattern(g, what, fx + 8, foot - 166, fw - 16, 52, 5, 1, false); pattern(g, what, sx + 4, sy + 6, sw - 8, 52, 5, 1, false) }
      if (what === 'plain') for (let i = 1; i < 7; i++) crease(g, rx, ry + (i / 7) * rh, rx + rw, ry + (i / 7) * rh, 5)
    },
  },
}
function drawn(form: Form, what: LanternStyle['pattern']) {
  const s = SHEETS[form], c = document.createElement('canvas')
  c.width = s.w
  c.height = s.h
  const g = c.getContext('2d')!
  g.fillStyle = 'rgb(0,128,0)'
  g.fillRect(0, 0, s.w, s.h)
  s.draw(g, what, rng(form.length * 13 + 4))
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

const uvGrid = (g: Geo, nu: number, nv: number, fn = (u: number, v: number): [number, number] => [u, v]) => {
  const uv: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) uv.push(...fn(i / nu, j / nv))
  return g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
}
/** A sheet that goes once round: the two edges that meet share their normals. */
function round(nu: number, nv: number, fn: (a: number, v: number) => Vec): Geo {
  const g = uvGrid(sheet(nu, nv, (u, v) => fn(u * TAU + Math.PI, v)), nu, nv), n = g.attributes.normal as THREE.BufferAttribute, w = new THREE.Vector3()
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1), b = a + nu
    w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, w.x, w.y, w.z)
    n.setXYZ(b, w.x, w.y, w.z)
  }
  return g
}
/** Flat pieces of card, each a fan of corners with its place in the drawing. */
function card(faces: { at: Vec[]; uv: [number, number][] }[]): Geo {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (const f of faces) {
    const o = pos.length / 3
    f.at.forEach((p, i) => { pos.push(...p); uv.push(...f.uv[i]!) })
    for (let i = 1; i < f.at.length - 1; i++) idx.push(o, o + i, o + i + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** `aT` 1 is the flame itself, 0 wood and thread. */
const flame = (y: number, size: number) => takes(paint(ball(4, (_x, py) => 1 + 0.9 * Math.max(0, py) ** 3, [0, y + size * 0.6, 0], [size * 0.46, size * 0.72, size * 0.46]), (_x, py, _z, _n, c) => { c.set('#fff2b8').lerp(hex('#ff9a3a'), smooth(y + size * 0.7, y + size * 1.8, py)) }), 1)
const dull = (g: Geo, p: string | Paint) => takes(paint(g, p), 0)
const tassel = (y: number, long: number) => merge([
  dull(tube([[0, y, 0], [0, y - long * 0.12, 0], [0, y - long * 0.3, 0]], () => 0.005, 2, 5), '#c4463f'),
  dull(ball(3, 0.014, [0, y - long * 0.3, 0]), '#f0c46a'),
  turned(9, [[0, y - long * 0.34], [0.013, y - long * 0.4], [0.017, y - long * 0.96], [0, y - long]].reverse() as Ring[], '#c4463f'),
])
const loop = (y: number, r: number) => dull(tube(Array.from({ length: 7 }, (_, i): Vec => { const a = (i / 6) * Math.PI; return [-Math.cos(a) * r, y + Math.sin(a) * r * 1.3, 0] }), () => 0.0045, 8, 4), '#5b4038')

type Shape = { paper: () => Geo; trim: () => Geo; /** Where the flame burns, and how fast its light fades. */ light: Vec; fade: number; halo: number }
const SHAPES: Record<Form, Shape> = {
  sky: {
    light: [0, -0.235, 0], fade: 5.8, halo: 1.75,
    paper: () => round(48, 20, (a, v) => {
      // Up the sides, over a full shoulder, in to the middle.
      const k = v < 0.72 ? v / 0.72 : 1, up = v > 0.72 ? ((v - 0.72) / 0.28) * Math.PI * 0.5 : 0
      const y = up ? 0.185 + Math.sin(up) * 0.125 : mix(-0.29, 0.185, k), wide = up ? 0.236 * Math.cos(up) ** 0.8 : 0.142 + 0.094 * Math.sin(k * Math.PI * 0.5) ** 0.9
      // Air pushes the paper out between the seams.
      const gore = Math.abs(Math.cos(a * (GORES / 2) + Math.PI * (GORES / 2))), r = wide * (0.955 + 0.06 * gore ** 0.7) * (1 + 0.035 * (noise(Math.sin(a) * 2 + 4, y * 5 + Math.cos(a) * 2) - 0.5))
      return [Math.sin(a) * r, y - 0.02 * (1 - gore) * smooth(0.72, 1, v), Math.cos(a) * r]
    }),
    trim: () => merge([
      dull(tube(Array.from({ length: 25 }, (_, i): Vec => { const a = (i / 24) * TAU; return [Math.sin(a) * 0.141, -0.291, Math.cos(a) * 0.141] }), () => 0.0062, 32, 5), '#c99a5e'),
      ...[0.3, 0.3 + Math.PI / 2].map((a) => dull(tube([[Math.sin(a) * -0.14, -0.291, Math.cos(a) * -0.14], [0, -0.296, 0], [Math.sin(a) * 0.14, -0.291, Math.cos(a) * 0.14]], () => 0.003, 4, 4), '#8c6a4c')),
      turned(8, [[0, -0.302], [0.022, -0.3], [0.02, -0.286], [0, -0.284]], '#f2d6a0'),
      flame(-0.288, 0.082),
    ]),
  },
  globe: {
    light: [0, -0.13, 0], fade: 11.5, halo: 1.7,
    paper: () => round(44, HOOPS * 3, (a, v) => {
      const t = v * 2 - 1, r = mix(0.1, 0.252, Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.3)))
      // Tight over each hoop, slack in between.
      const hoop = Math.abs(Math.sin(v * HOOPS * Math.PI))
      return [Math.sin(a) * r * (1 - 0.034 * hoop + 0.012 * noise(Math.sin(a) * 2 + 3, v * 6)), 0.035 + t * 0.215, Math.cos(a) * r * (1 - 0.034 * hoop)]
    }),
    trim: () => merge([
      ...[1, -1].map((s) => { const y = 0.035 + s * 0.215; return turned(20, (s > 0 ? [[0.092, y - 0.008], [0.11, y - 0.004], [0.112, y + 0.016], [0.1, y + 0.024], [0.07, y + 0.024], [0.066, y]] : [[0.066, y], [0.07, y - 0.024], [0.1, y - 0.024], [0.112, y - 0.016], [0.11, y + 0.004], [0.092, y + 0.008]]) as Ring[], (_x, _y, _z, n, c) => { c.set('#6b3d33').multiplyScalar(0.85 + 0.3 * clamp(n.y)) }) }),
      loop(0.27, 0.03), tassel(-0.2, 0.115), flame(-0.15, 0.075),
    ]),
  },
  star: {
    light: [0, -0.07, 0], fade: 11, halo: 1.6,
    paper: () => card([1, -1].flatMap((s) => Array.from({ length: 10 }, (_, i) => {
      const [a, b] = [corner(i), corner((i + 1) % 10)], put = ([x, y]: readonly [number, number], z: number): Vec => [x * 0.325, y * 0.325 - 0.03, z], spot = ([x, y]: readonly [number, number]): [number, number] => [0.5 + x * 0.488 * s, 0.5 + y * 0.488]
      const [p, q] = s > 0 ? [b, a] : [a, b]
      return { at: [put([0, 0], s * 0.125), put(p, 0), put(q, 0)], uv: [spot([0, 0]), spot(p), spot(q)] }
    }))),
    trim: () => merge([loop(0.292, 0.02), dull(ball(3, 0.012, [0, 0.294, 0]), '#f0c46a')]),
  },
  house: {
    light: [0, -0.24, 0], fade: 8, halo: 1.6,
    paper: () => {
      const W = 0.19, D = 0.15, y0 = -0.3, y1 = -0.035, y2 = 0.175, [fx, fy, fw, fh] = LEAF.front, [sx, sy, sw, sh] = LEAF.side, [rx, ry, rw, rh] = LEAF.roof
      /** Metres to the drawing, which counts from the top. */
      const front = (x: number, y: number): [number, number] => [fx + fw * (x / (2 * W) + 0.5), 1 - (fy + fh * (1 - (y - y0) / (y2 - y0)))]
      const side = (z: number, y: number): [number, number] => [sx + sw * (z / (2 * D) + 0.5), 1 - (sy + sh * (1 - (y - y0) / (y1 - y0)))]
      const faces: Parameters<typeof card>[0] = []
      for (const s of [1, -1]) {
        const g: [number, number][] = [[-W, y0], [W, y0], [W, y1], [0, y2], [-W, y1]]
        faces.push({ at: g.map(([x, y]): Vec => [x * s, y, D * s]), uv: g.map(([x, y]) => front(x, y)) })
        const w: [number, number][] = [[-D, y0], [D, y0], [D, y1], [-D, y1]]
        faces.push({ at: w.map(([z, y]): Vec => [W * s, y, -z * s]), uv: w.map(([z, y]) => side(z, y)) })
        // The roof hangs over all round and curls up a little at its foot.
        const slope = (y2 - y1) / W, edge = 0.052, rows: [number, number, number][] = [[0, y2 + 0.014, 0], [W * 0.62, y2 + 0.014 - slope * W * 0.62, 0.66], [W + edge, y1 - edge * slope + 0.026, 1]]
        for (let i = 0; i < 2; i++) {
          const [xa, ya, va] = rows[i]!, [xb, yb, vb] = rows[i + 1]!, E = D + 0.035
          faces.push({ at: [[xb * s, yb, E * s], [xb * s, yb, -E * s], [xa * s, ya, -E * s], [xa * s, ya, E * s]], uv: ([[0, vb], [1, vb], [1, va], [0, va]] as const).map(([u, v]) => [rx + rw * u, 1 - (ry + rh * v)]) })
        }
      }
      // A chimney, open at the top.
      const c = 0.026, cx = 0.095, cz = -0.05, foot = 0.045, head = 0.2, blank: [number, number][] = [[0.52, 0.55], [0.6, 0.55], [0.6, 0.59], [0.52, 0.59]]
      for (const [ax, az, bx, bz] of [[-c, c, c, c], [c, c, c, -c], [c, -c, -c, -c], [-c, -c, -c, c]] as const) faces.push({ at: [[cx + ax, foot, cz + az], [cx + bx, foot, cz + bz], [cx + bx, head, cz + bz], [cx + ax, head, cz + az]], uv: blank })
      return card(faces)
    },
    trim: () => merge([
      ...[1, -1].flatMap((s) => [dull(tube([[-0.2, -0.302, s * 0.158], [0, -0.302, s * 0.16], [0.2, -0.302, s * 0.158]], () => 0.009, 3, 5), '#a87a52'), dull(tube([[s * 0.198, -0.302, -0.158], [s * 0.2, -0.302, 0], [s * 0.198, -0.302, 0.158]], () => 0.009, 3, 5), '#a87a52')]),
      loop(0.186, 0.028), flame(-0.29, 0.075),
    ]),
  },
}

/** Paper round a flame: hottest close to it, deeper in colour the less light comes through, ink and folds dark against it. */
function lit(m: THREE.MeshStandardMaterial, own: Record<string, THREE.IUniform>, paper: boolean) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, { uTime: wind.uTime, uWind: wind.uWind })
    const flicker = 'float flick = 1.0 + 0.09 * uWind * sin(uTime * 7.3 + uSeed) * sin(uTime * 3.1 + uSeed * 2.0);'
    if (paper) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec2 vSheet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;\nvSheet = uv;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uSheet;\nuniform vec3 uPaper, uInk, uLight;\nuniform float uGlow, uFade, uTime, uWind, uSeed;\nvarying vec3 vAt;\nvarying vec2 vSheet;')
        .replace('#include <color_fragment>', `vec3 drawn = texture2D(uSheet, vSheet).rgb;
        float thin = 0.35 + drawn.g * 1.3, ink = drawn.r * (0.72 + drawn.g * 0.5), cut = drawn.b;
        diffuseColor.rgb = mix(uPaper * mix(vec3(1.0), uInk, ink * 0.8) * mix(1.0, thin, 0.6), vec3(0.05, 0.045, 0.07), cut) * (1.0 - 0.84 * uGlow);`)
        .replace('#include <emissivemap_fragment>', `${flicker}
        vec3 away = vAt - uLight * vec3(1.0, 1.0 + 0.03 * (flick - 1.0), 1.0);
        float near = flick / (1.0 + dot(away, away) * uFade);
        // Seen edge on there is more paper to get through.
        float through = mix(0.62, 1.06, sqrt(abs(dot(normalize(vNormal), normalize(vViewPosition)))));
        vec3 deep = pow(uPaper, vec3(mix(2.15, 0.8, near)));
        vec3 shine = mix(deep, vec3(1.0, 0.9, 0.62), 0.62 * smoothstep(0.62, 1.0, near)) * (0.07 + 1.42 * near);
        shine *= mix(1.0, thin, gl_FrontFacing ? 1.0 : 0.4) * (gl_FrontFacing ? through : 1.12);
        shine *= mix(vec3(1.0), uInk, ink * 0.92);
        shine = mix(shine, vec3(1.35, 1.0, 0.5) * (0.35 + 0.85 * near), cut);
        totalEmissiveRadiance += shine * uGlow;`)
    } else {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT;\nuniform float uGlow, uTime, uWind, uSeed;\nuniform vec3 uLight;\nvarying float vHot;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHot = aT;
        // The flame grows out of its wick, and leans about.
        transformed = mix(transformed, mix(uLight, transformed, smoothstep(0.0, 0.4, uGlow)), aT);
        transformed.x += aT * uWind * 0.012 * sin(uTime * 6.1 + uSeed + position.y * 30.0) * smoothstep(uLight.y - 0.04, uLight.y + 0.06, position.y);`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;\nvarying float vHot;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * mix(vec3(0.42, 0.24, 0.1), vec3(1.5), vHot) * uGlow;')
    }
  }
  m.customProgramCacheKey = () => (paper ? 'gift-paper' : 'gift-trim')
  return m
}

let made = 0
export const makeLantern: MakeLantern = (style: LanternStyle): LanternModel => {
  const hands = new Hands(), group = new THREE.Group(), shape = SHAPES[style.form], paper = hex(PAPERS[style.paper])
  const own = {
    uGlow: { value: 0 }, uPaper: { value: paper }, uLight: { value: new THREE.Vector3(...shape.light) }, uFade: { value: shape.fade }, uSeed: { value: (made++ * 2.4) % 6.28 },
    /** Ink is the paper's own colour, much deeper. */
    uInk: { value: new THREE.Color(paper.r ** 1.5 * 0.62, paper.g ** 1.9 * 0.42, paper.b ** 1.7 * 0.42) },
    uSheet: { value: hands.borrow(`sheet ${style.form} ${style.pattern}`, () => drawn(style.form, style.pattern)) },
  }
  const skin = new THREE.Mesh(hands.borrow(`paper ${style.form}`, shape.paper), hands.keep(lit(new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.7, side: THREE.DoubleSide }), own, true)))
  const rest = new THREE.Mesh(hands.borrow(`trim ${style.form}`, shape.trim), hands.keep(lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.8 }), own, false)))
  const air = halo(hands, paper.clone().lerp(hex('#ff9d42'), 0.55), shape.halo, 0.36)
  air.position.set(0, shape.light[1] * 0.45, 0)
  group.add(skin, rest, air)
  const setGlow = (v: number) => {
    const g = clamp(v), full = smooth(0, 0.7, g)
    own.uGlow.value = g
    air.material.opacity = 0.5 * g
    air.visible = g > 0.01
    // Slack until there is warm air inside.
    if (style.form === 'sky') skin.scale.set(mix(0.9, 1, full), mix(0.8, 1, full), mix(0.9, 1, full))
    if (style.form === 'sky') skin.position.y = -0.29 * (1 - skin.scale.y)
  }
  setGlow(0)
  return { group, setGlow, dispose() { group.removeFromParent(); hands.empty() } }
}

// ---------------------------------------------------------------- capsules

/** A block with soft edges, for planks and brass. */
function brick(w: number, h: number, d: number, r: number, at: Vec = [0, 0, 0], rot: Vec = [0, 0, 0]): Geo {
  const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [], q: Vec = [0, 0, 0]
  for (let axis = 0; axis < 3; axis++) for (const s of [1, -1]) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3, o = pos.length / 3
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      q[axis] = s * half[axis]!
      q[a] = [-half[a]!, r - half[a]!, half[a]! - r, half[a]!][i]!
      q[b] = [-half[b]!, r - half[b]!, half[b]! - r, half[b]!][j]!
      // Push each corner out from the block inside by the radius.
      const inner = q.map((v, k) => clamp(v, r - half[k]!, half[k]! - r)), n = q.map((v, k) => v - inner[k]!), l = dist(n[0]!, n[1]!, n[2]!) || 1
      for (let k = 0; k < 3; k++) { pos.push(inner[k]! + (n[k]! / l) * r); nor.push(n[k]! / l) }
      if (i < 3 && j < 3) { const c = o + j * 4 + i; idx.push(...(s > 0 ? [c, c + 1, c + 4, c + 1, c + 5, c + 4] : [c, c + 4, c + 1, c + 1, c + 4, c + 5])) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  return place(g, at, rot)
}
const join = (list: Geo[]) => merge(list.map((g) => (g.attributes.aT ? g : takes(g, 0))))
const RED = '#c4463f', BRASS = '#eab35c'
const twoSided = (g: Geo): Geo => { const b = g.clone(), i = b.index!.array, n = b.attributes.normal!.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]!; i[k] = i[k + 1]!; i[k + 1] = t } for (let k = 0; k < n.length; k++) n[k] = -n[k]!; return merge([g, b]) }

/** A note, rolled up and tied with red wool. Stands on y = 0, or lies wherever it is put. */
function scroll(long: number, r: number): Geo {
  const turns = 2.6, roll = sheet(44, 4, (u, v) => {
    const a = u * turns * TAU, w = mix(r * 0.36, r, u) + (u > 0.94 ? (u - 0.94) * r * 2.4 : 0), ends = 1 + 0.03 * Math.sin(a * 0.7)
    return [Math.sin(a) * w, (v - 0.5) * long * ends + long / 2, Math.cos(a) * w]
  })
  const paper: Paint = (x, y, z, n, c) => {
    const deep = dist(x, z) / r
    c.set('#fbf0d8').multiplyScalar(mix(0.55, 1, smooth(0.35, 0.95, deep)) * (0.95 + 0.07 * noise(x * 120 + y * 40, z * 120)) * mix(0.9, 1, clamp(n.y + 1)))
  }
  const band = (dy: number) => tube(Array.from({ length: 13 }, (_, i): Vec => { const a = (i / 12) * TAU; return [Math.sin(a) * r * 1.07, long * 0.5 + dy, Math.cos(a) * r * 1.07] }), () => r * 0.13, 16, 5)
  const bow = [-1, 1].flatMap((s) => [
    tube([[0, 0, 0], [s * r * 0.7, r * 0.55, r * 0.15], [s * r * 1.05, r * 0.1, r * 0.2], [s * r * 0.55, -r * 0.18, r * 0.12], [0, 0, 0]], () => r * 0.1, 12, 5),
    tube([[0, 0, 0], [s * r * 0.35, -r * 0.6, r * 0.18], [s * r * 0.6, -r * 1.25, r * 0.05]], (t) => r * mix(0.1, 0.08, t), 5, 5),
  ]).map((g) => paint(place(g, [0, long * 0.5, r * 1.12]), RED))
  return merge([twoSided(paint(roll, paper)), paint(band(r * 0.1), RED), paint(band(-r * 0.12), '#a83a38'), paint(ball(2, r * 0.17, [0, long * 0.5, r * 1.14]), RED), ...bow])
}

/** Paint on tin: a winter's evening going all the way round. */
function tinPicture() {
  const w = 1024, h = 320, c = document.createElement('canvas'), rand = rng(2026)
  c.width = w
  c.height = h
  const g = c.getContext('2d')!, sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#23407c')
  sky.addColorStop(1, '#4f7cb4')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#f8edd6'
  for (let i = 0; i < 90; i++) { g.globalAlpha = 0.5 + rand() * 0.5; g.beginPath(); g.arc(rand() * w, 34 + rand() * 170, 1.4 + rand() * 2.6, 0, 7); g.fill() }
  g.globalAlpha = 1
  for (let i = 0; i < 4; i++) { g.save(); g.strokeStyle = '#f8edd6'; g.translate(((i + 0.5) / 4) * w, 78 + (i % 2) * 22); g.rotate(i); MOTIF.flakes(g, 26, i % 2); g.restore() }
  const hill = (y: number, amp: number, k: number, tint: string) => { g.fillStyle = tint; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * TAU * k + k) * amp + Math.sin((x / w) * TAU * (k + 3)) * amp * 0.4); g.lineTo(w, h); g.fill() }
  hill(196, 16, 3, '#9db9dd')
  const fir = (x: number, y: number, s: number) => { for (let k = 0; k < 3; k++) { g.fillStyle = '#2f6b62'; g.beginPath(); g.moveTo(x, y - s * (1.5 - k * 0.38)); g.lineTo(x + s * (0.28 + k * 0.13), y - s * (0.9 - k * 0.4)); g.lineTo(x - s * (0.28 + k * 0.13), y - s * (0.9 - k * 0.4)); g.fill() } g.fillStyle = '#6b4a3a'; g.fillRect(x - s * 0.06, y - s * 0.12, s * 0.12, s * 0.2) }
  const house = (x: number, y: number, s: number, wall: string) => {
    g.fillStyle = wall
    g.fillRect(x - s * 0.5, y - s * 0.62, s, s * 0.66)
    g.fillStyle = '#fbf4e4'
    g.beginPath()
    g.moveTo(x - s * 0.66, y - s * 0.56)
    g.lineTo(x, y - s * 1.16)
    g.lineTo(x + s * 0.66, y - s * 0.56)
    g.fill()
    g.fillStyle = '#ffc95e'
    for (const d of [-0.24, 0.24]) g.fillRect(x + s * (d - 0.11), y - s * 0.42, s * 0.22, s * 0.24)
  }
  for (let i = 0; i < 6; i++) { const x = ((i + 0.5) / 6) * w; house(x - 26, 246 + (i % 2) * 8, 64 + (i % 3) * 8, ['#c4504a', '#e0a24c', '#5f9a92'][i % 3]!); fir(x + 38, 252, 62 + (i % 2) * 16); fir(x + 72, 258, 46) }
  hill(256, 8, 4, '#f4efe4')
  // Gold lines where the colours end.
  g.fillStyle = '#dcab55'
  g.fillRect(0, h - 26, w, 9)
  g.fillRect(0, 12, w, 7)
  g.fillStyle = '#b8453f'
  g.fillRect(0, h - 17, w, 17)
  return worn(c, g, w, h, rand)
}
function lidPicture() {
  const w = 512, c = document.createElement('canvas'), rand = rng(77)
  c.width = c.height = w
  const g = c.getContext('2d')!
  const disc = (r: number, tint: string) => { g.fillStyle = tint; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill() }
  g.fillStyle = '#b8453f'
  g.fillRect(0, 0, w, w)
  disc(214, '#dcab55')
  disc(206, '#b8453f')
  g.fillStyle = '#f8edd6'
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.beginPath(); g.arc(256 + Math.cos(a) * 184, 256 + Math.sin(a) * 184, 9, 0, 7); g.fill() }
  disc(160, '#dcab55')
  disc(152, '#2c4c8a')
  g.save()
  g.translate(256, 256)
  g.strokeStyle = '#f8edd6'
  MOTIF.flakes(g, 124, 0)
  g.restore()
  return worn(c, g, w, w, rand)
}
/** Rubbed and scratched by years in a cupboard. */
function worn(c: HTMLCanvasElement, g: Pen, w: number, h: number, rand: () => number) {
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = rand() < 0.5 ? 'rgba(255,240,214,0.28)' : 'rgba(30,24,40,0.22)'
    g.lineWidth = 0.6 + rand() * 1.4
    const x = rand() * w, y = rand() * h, a = rand() * 7, l = 5 + rand() * 26
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** What each case is made of. `lid` moves. */
type Case = { rest: THREE.Group; lid: THREE.Group; pose: (v: number) => void; /** Where light comes out. */ mouth: number }
const solid = (hands: Hands, geo: string, make: () => Geo, mat: THREE.Material) => {
  const m = new THREE.Mesh(hands.borrow(geo, make), mat)
  m.castShadow = m.receiveShadow = true
  return m
}
const matt = (hands: Hands) => hands.borrow('matt', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.9 }))
const metal = (hands: Hands) => hands.borrow('metal', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.4, envMapIntensity: 2.4 }))

const CASES: Record<CapsuleStyle['case'], (hands: Hands) => Case> = {
  tin(hands) {
    const rest = new THREE.Group(), lid = new THREE.Group(), R = 0.235, H = 0.335
    /** Dropped at least three times. */
    const dents = [[0.5, 0.11, 0.024, 0.09], [-0.9, 0.24, 0.018, 0.07], [2.5, 0.16, 0.028, 0.1]] as const
    const dent = (a: number, y: number) => { let d = 0; for (const [da, dy, deep, wide] of dents) { const t = Math.atan2(Math.sin(a - da), Math.cos(a - da)) * R; d += deep * Math.exp(-(t * t + (y - dy) ** 2) / (wide * wide * 0.5)) } return d }
    const enamel = (key: string, map: () => THREE.Texture) => hands.borrow(`enamel ${key}`, () => new THREE.MeshStandardMaterial({ map: map(), roughness: 0.32, envMapIntensity: 1.6 }))
    const side = hands.borrow('picture tin', tinPicture), top = hands.borrow('picture lid', lidPicture)
    rest.add(
      solid(hands, 'tin side', () => round(64, 14, (a, v) => { const y = v * H, r = R - dent(a, y); return [Math.sin(a) * r, y, Math.cos(a) * r] }), enamel('side', () => side)),
      solid(hands, 'tin rims', () => join([
        turned(40, [[R - 0.004, 0.012], [R + 0.008, 0.004], [R + 0.008, -0.004], [R - 0.01, -0.006], [0, -0.006]].reverse() as Ring[], BRASS),
        turned(40, [[R + 0.002, H - 0.01], [R + 0.006, H], [R - 0.004, H + 0.006], [R - 0.014, H], [R - 0.016, H - 0.1], [R - 0.03, 0.02], [0, 0.015]], (_x, y, _z, _n, c) => { c.set('#e5c07c').multiplyScalar(mix(0.28, 1, smooth(0.05, H, y))) }),
      ]), metal(hands)),
    )
    lid.add(
      solid(hands, 'tin lid', () => {
        const g = turned(48, [[R + 0.012, -0.062], [R + 0.016, -0.05], [R + 0.016, 0.0], [R + 0.004, 0.016], [R * 0.86, 0.022], [R * 0.82, 0.032], [R * 0.4, 0.042], [0, 0.044]], '#ffffff', 0, (a, y) => [0, y > 0.01 ? -0.012 * Math.exp(-((Math.sin(a - 0.8) - 1) ** 2) * 9) * (y < 0.04 ? 1 : 0.3) : 0, 0])
        const p = g.attributes.position!, uv = new Float32Array(p.count * 2)
        for (let i = 0; i < p.count; i++) { const k = 0.5 / (R + 0.018); uv[i * 2] = 0.5 + p.getX(i) * k; uv[i * 2 + 1] = 0.5 - p.getZ(i) * k }
        return g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      }, enamel('lid', () => top)),
      solid(hands, 'tin lid rim', () => join([
        turned(40, [[R + 0.008, -0.07], [R + 0.021, -0.066], [R + 0.022, -0.057], [R + 0.014, -0.052]], BRASS),
        turned(40, [[0, 0.03], [R * 0.8, 0.02], [R + 0.004, 0.0], [R + 0.006, -0.066]] as Ring[], (_x, y, _z, _n, c) => { c.set('#e5c07c').multiplyScalar(mix(0.7, 0.45, smooth(-0.06, 0.03, y))) }),
        turned(14, [[0.02, 0.04], [0.016, 0.052], [0.03, 0.066], [0.03, 0.078], [0.016, 0.088], [0, 0.09]], BRASS),
      ]), metal(hands)),
    )
    return {
      rest, lid, mouth: H,
      pose(v) {
        lid.position.set(0.2 * v, H + 0.045 + 0.2 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5) - 0.03 * v, -0.1 * v)
        lid.rotation.set(-0.35 * v, 0, -0.85 * v)
      },
    }
  },
  jar(hands) {
    const rest = new THREE.Group(), lid = new THREE.Group()
    const outside: Ring[] = [[0, 0.0], [0.15, 0.0], [0.184, 0.02], [0.19, 0.06], [0.19, 0.25], [0.172, 0.3], [0.128, 0.335], [0.12, 0.35], [0.121, 0.372], [0.136, 0.378], [0.138, 0.394], [0.124, 0.402]]
    const glass = hands.borrow('glass', () => {
      const m = new THREE.MeshStandardMaterial({ color: '#dff2f4', roughness: 0.06, envMapIntensity: 4.2, transparent: true, depthWrite: false, side: THREE.DoubleSide })
      m.onBeforeCompile = (s) => {
        // Clear in the middle, thick and pale at the edges.
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        diffuseColor.a = clamp(0.07 + 0.62 * pow(rim, 2.4) + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.5)), 0.0, 0.95) * (gl_FrontFacing ? 1.0 : 0.6);
        #include <opaque_fragment>`)
      }
      m.customProgramCacheKey = () => 'jar'
      return m
    })
    const jar = solid(hands, 'jar', () => turned(40, outside, '#ffffff'), glass)
    jar.castShadow = false
    jar.renderOrder = 2
    rest.add(
      jar,
      solid(hands, 'jar rest', () => join([
        // Snow kept from the day it was buried.
        turned(28, [[0, 0.012], [0.15, 0.012], [0.172, 0.03], [0.17, 0.062], [0.1, 0.082], [0, 0.076]], (x, y, z, n, c) => { snowy(x, y, z, n, c); c.multiplyScalar(0.94 + 0.1 * noise(x * 50, z * 50)) }, 0, (a, y) => [0, y > 0.05 ? 0.014 * Math.sin(a * 2 + 1) : 0, 0]),
        takes(paint(tube(Array.from({ length: 21 }, (_, i): Vec => { const a = (i / 20) * TAU; return [Math.sin(a) * 0.127, 0.349 + 0.003 * Math.sin(a * 2), Math.cos(a) * 0.127] }), () => 0.0072, 30, 5), RED), 0),
        takes(paint(tube([[0.02, 0.348, 0.128], [0.036, 0.31, 0.158], [0.04, 0.275, 0.186]], () => 0.0045, 6, 4), RED), 0),
        takes(paint(brick(0.072, 0.1, 0.006, 0.0028, [0.044, 0.222, 0.198], [-0.03, 0.2, -0.14]), '#f7ead0'), 0),
        takes(paint(place(ball(3, 0.0155, [0, 0, 0], [1, 1, 0.3]), [0.0445, 0.218, 0.2025], [0, 0.2, 0]), RED), 0),
      ]), matt(hands)),
    )
    // A few sparks that never went out. `aT` is when each one blinks.
    const sparks = hands.keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
    sparks.onBeforeCompile = (s) => {
      s.uniforms.uTime = wind.uTime
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSpark;\nuniform float uTime;')
        .replace('#include <begin_vertex>', 'vec3 transformed = aSpark.xyz + vec3(0.0, 0.008 * sin(uTime * 0.7 + aSpark.w), 0.0) + (position - aSpark.xyz) * (0.55 + 0.6 * pow(0.5 + 0.5 * sin(uTime * 1.6 + aSpark.w * 3.0), 2.0));')
    }
    sparks.customProgramCacheKey = () => 'jar-sparks'
    const stars = new THREE.Mesh(hands.borrow('jar sparks', () => {
      const rand = rng(12)
      return join(Array.from({ length: 15 }, (_, i) => {
        const a = i * 2.4, r = 0.075 + 0.075 * rand(), at: Vec = [Math.sin(a) * r, 0.11 + 0.17 * rand(), Math.cos(a) * r], s = 0.0075 + 0.006 * rand()
        // Four long points and a small heart.
        const g = paint(ball(1, s, at), i % 3 ? '#ffd56b' : '#fff3cf')
        const long = place(paint(ball(1, s, [0, 0, 0], [0.34, 2, 0.34]), '#ffe7a4'), at), wide = place(paint(ball(1, s, [0, 0, 0], [2, 0.34, 0.34]), '#ffe7a4'), at, [0, i, 0])
        const one = join([g, long, wide]), n = one.attributes.position!.count, own = new Float32Array(n * 4)
        for (let k = 0; k < n; k++) own.set([...at, i * 1.7], k * 4)
        return one.setAttribute('aSpark', new THREE.BufferAttribute(own, 4))
      }))
    }), sparks)
    const shine = halo(hands, '#ffb54a', 0.62)
    shine.position.y = 0.19
    shine.material.opacity = 0.34
    shine.visible = true
    rest.add(stars, shine)
    lid.add(solid(hands, 'cork', () => turned(24, [[0, -0.045], [0.096, -0.045], [0.106, -0.036], [0.118, 0.036], [0.113, 0.046], [0.085, 0.05], [0.045, 0.05], [0, 0.05]], (x, y, z, n, c) => {
      c.set('#d2a470').multiplyScalar((noise(x * 70 + 5, z * 70 + y * 60) > 0.68 ? 0.7 : 1) * (0.92 + 0.14 * noise(x * 30, y * 40 + z * 30)) * mix(0.86, 1.06, clamp(n.y + 0.4)))
    }), matt(hands)))
    return {
      rest, lid, mouth: 0.38,
      pose(v) {
        lid.position.set(0.17 * v, 0.415 + 0.2 * Math.sin(Math.min(1, v * 1.2) * Math.PI * 0.5) - 0.05 * v * v, -0.03 * v)
        lid.rotation.set(-0.25 * v, 0.4 * v, -0.75 * v)
      },
    }
  },
  chest(hands) {
    const rest = new THREE.Group(), lid = new THREE.Group(), W = 0.5, D = 0.32, H = 0.225
    const board = (tint: string, seed: number): Paint => (x, y, z, n, c) => {
      const grain = noise(x * 9 + seed * 7, (y + z) * 120 + seed * 3)
      c.set(tint).multiplyScalar(0.74 + 0.36 * grain + 0.1 * clamp(n.y))
    }
    const planks = (z: number, n: number, y0: number, h: number, side: boolean) => Array.from({ length: n }, (_, i) => {
      const y = y0 + (h / n) * (i + 0.5), wide = side ? D - 0.03 : W, tone = ['#a86f45', '#9a6340', '#b57b4e'][(i + (z > 0 ? 0 : 1)) % 3]!
      const g = paint(brick(wide, h / n - 0.003, 0.028, 0.006, [0, 0, 0]), board(tone, i * 3 + z * 9))
      return place(g, side ? [z, y, 0] : [0, y, z], side ? [0, Math.PI / 2, 0] : [0, 0, 0])
    })
    rest.add(
      solid(hands, 'chest box', () => join([
        ...planks(D / 2, 3, 0.01, H, false), ...planks(-D / 2, 3, 0.01, H, false), ...planks(W / 2 - 0.014, 3, 0.01, H, true), ...planks(0.014 - W / 2, 3, 0.01, H, true),
        paint(brick(W - 0.03, 0.02, D - 0.02, 0.005, [0, 0.015, 0]), '#6b4430'),
        // Red cloth inside, plumped up for the note to lie on.
        paint(sheet(14, 10, (u, v) => [(u - 0.5) * (W - 0.05), 0.12 + 0.05 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.022 * noise(u * 5, v * 5) + 0.075 * (Math.abs(u - 0.5) * 2) ** 6 + 0.07 * (Math.abs(v - 0.5) * 2) ** 6, (0.5 - v) * (D - 0.03)]), (x, y, z, n, c) => { c.set('#a83a45').multiplyScalar(mix(0.6, 1.1, clamp(n.y * 0.7 + (y - 0.1) * 5)) * (0.92 + 0.14 * noise(x * 24, z * 24))) }),
      ]), matt(hands)),
      solid(hands, 'chest brass', () => join([
        ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [
          paint(brick(0.052, H + 0.012, 0.012, 0.005, [sx * (W / 2 - 0.02), H / 2 + 0.008, sz * (D / 2 + 0.015)]), BRASS),
          paint(brick(0.012, H + 0.012, 0.05, 0.005, [sx * (W / 2 + 0.006), H / 2 + 0.008, sz * (D / 2 - 0.006)]), BRASS),
          paint(ball(3, 0.021, [sx * (W / 2 - 0.02), 0.002, sz * (D / 2 - 0.006)], [1, 0.8, 1]), '#b98a3e'),
          ...[0.045, H - 0.03].map((y) => paint(ball(2, 0.0085, [sx * (W / 2 - 0.02), y, sz * (D / 2 + 0.021)], [1, 1, 0.5]), '#f3cd7c')),
        ])),
        paint(brick(0.09, 0.085, 0.012, 0.005, [0, H - 0.045, D / 2 + 0.017]), BRASS),
        paint(ball(3, 0.0105, [0, H - 0.04, D / 2 + 0.0235], [1, 1, 0.25]), '#2b1d1c'), paint(brick(0.0095, 0.026, 0.003, 0.0012, [0, H - 0.058, D / 2 + 0.0236]), '#2b1d1c'),
      ]), metal(hands)),
    )
    // The lid's own origin is its hinge, at the back.
    const arch = (a: number, r: number): [number, number] => [Math.sin(a) * r, D / 2 - Math.cos(a) * r * (D / 2 + 0.014) / 0.17], top = 6
    lid.add(
      solid(hands, 'chest lid', () => join([
        ...Array.from({ length: top }, (_, i) => {
          const a = ((i + 0.5) / top) * Math.PI, [y, z] = arch(a, 0.16), long = (Math.PI * 0.165) / top
          return place(paint(brick(W, long, 0.026, 0.007), board(['#b57b4e', '#a86f45', '#9a6340'][i % 3]!, i * 5 + 2)), [0, y * 0.86, z], [Math.PI + a, 0, 0])
        }),
        ...[-1, 1].map((s) => {
          const end = turned(20, [[0, 0], [0.158, 0]], (x, y, z, n, c) => board('#9a6340', 4)(z, x, y, n, c))
          return place(trim(end, (x) => x > -0.01), [s * (W / 2 - 0.012), 0, D / 2], [0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2], s > 0 ? [-0.9, 1, 1.02] : [0.9, 1, 1.02])
        }),
        // The same red cloth lines it.
        twoSided(paint(sheet(6, 10, (u, v) => { const [y, z] = arch(v * Math.PI, 0.143); return [(u - 0.5) * (W - 0.03), y * 0.86, z] }), '#8f303b')),
      ]), matt(hands)),
      solid(hands, 'chest straps', () => join([
        ...[-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i) => { const a = ((i + 0.5) / 9) * Math.PI, [y, z] = arch(a, 0.178); return place(paint(brick(0.05, 0.064, 0.011, 0.004), BRASS), [s * (W / 2 - 0.02), y * 0.87, z], [Math.PI + a, 0, 0]) })),
        paint(brick(0.052, 0.062, 0.014, 0.005, [0, 0.0, D + 0.021]), '#e6b761'), paint(ball(3, 0.014, [0, -0.012, D + 0.03], [1, 1, 0.7]), '#f3cd7c'),
      ]), metal(hands)),
    )
    return { rest, lid, mouth: 0.2, pose(v) { lid.position.set(0, H + 0.014, -D / 2); lid.rotation.x = -1.95 * v } }
  },
  egg(hands) {
    const rest = new THREE.Group(), lid = new THREE.Group(), HALF = 0.25, WIDE = 0.192, foot = 0.018
    const crack = (u: number) => 0.55 + 0.045 * (Math.abs(((u * 11) % 1) * 2 - 1) * 2 - 1) * (0.65 + 0.35 * Math.sin(u * Math.PI * 6))
    const shell = (from: (u: number) => number, to: (u: number) => number, thin = 1) => {
      const n = 66, m = 18, pt = (u: number, v: number) => mix(from(u), to(u), v)
      const g = round(n, m, (a, v) => {
        const p = pt((a - Math.PI) / TAU, v) * Math.PI, r = WIDE * Math.sin(p) * (1 + 0.17 * Math.cos(p)) * thin
        return [Math.sin(a) * r, foot + HALF - Math.cos(p) * HALF * thin, Math.cos(a) * r]
      })
      return uvGrid(g, n, m, (u, v) => [u, pt(u, v)])
    }
    /** The broken edge has the thickness of a cup. */
    const edge = () => {
      const g = round(66, 1, (a, v) => {
        const p = crack((a - Math.PI) / TAU) * Math.PI, thin = mix(1, 0.93, v), r = WIDE * Math.sin(p) * (1 + 0.17 * Math.cos(p)) * thin
        return [Math.sin(a) * r, foot + HALF - Math.cos(p) * HALF, Math.cos(a) * r]
      })
      return twoSided(g)
    }
    const glaze = hands.borrow('egg glaze', () => new THREE.MeshStandardMaterial({ map: hands.borrow('picture egg', eggPicture), roughness: 0.3, envMapIntensity: 1.5 }))
    const clayey = hands.borrow('egg inside', () => new THREE.MeshStandardMaterial({ color: '#fff1d2', roughness: 0.75, side: THREE.DoubleSide }))
    const zero = () => 0, one = () => 1
    rest.add(
      solid(hands, 'egg low', () => shell(zero, crack), glaze), solid(hands, 'egg low in', () => shell(zero, crack, 0.93), clayey), solid(hands, 'egg edge', edge, clayey),
      solid(hands, 'egg foot', () => turned(32, [[0, 0], [0.088, 0], [0.098, 0.006], [0.094, 0.018], [0.082, 0.032], [0.076, 0.04]], '#e9dcc2'), matt(hands)),
    )
    const cap = new THREE.Group()
    cap.add(solid(hands, 'egg top', () => shell(crack, one), glaze), solid(hands, 'egg top in', () => shell(crack, one, 0.93), clayey), solid(hands, 'egg edge', edge, clayey))
    // Turns round its own broken edge.
    const hinge = foot + HALF * 1.16
    cap.position.y = -hinge
    lid.add(cap)
    return { rest, lid, mouth: 0.29, pose(v) { lid.position.set(0.17 * v, hinge + 0.21 * Math.sin(v * Math.PI * 0.5), -0.04 * v); lid.rotation.set(-0.2 * v, 0, -0.78 * v) } }
  },
}
/** Cream glaze with a yolk-coloured belt, painted like the garden's eggs. */
function eggPicture() {
  const w = 1024, h = 512, c = document.createElement('canvas'), rand = rng(28)
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#f8f0de'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 160; i++) { const y = 20 + rand() * (h - 40), k = 1 / Math.max(0.35, Math.sin((y / h) * Math.PI)); g.globalAlpha = 0.25 + rand() * 0.45; g.fillStyle = '#b98f63'; g.beginPath(); g.ellipse(rand() * w, y, (1 + rand() * 2.4) * k, 1 + rand() * 2.4, 0, 0, 7); g.fill() }
  g.globalAlpha = 1
  // Canvas y runs from the tip down.
  const belt = (y: number, t: number, tint: string, k: number) => { g.fillStyle = tint; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * TAU * 3 + k) * 2); for (let x = w; x >= 0; x -= 8) g.lineTo(x, y + t + Math.sin((x / w) * TAU * 2 + k) * 2); g.fill() }
  belt(166, 130, '#f3b63a', 0)
  belt(148, 9, '#31456f', 1)
  belt(305, 9, '#31456f', 2)
  for (let i = 0; i < 9; i++) { g.save(); g.translate(((i + 0.5) / 9) * w, 231); g.rotate(i % 2 ? 0.3 : -0.2); g.strokeStyle = '#fdf6e6'; MOTIF.flakes(g, 42, i % 2); g.restore() }
  for (let i = 0; i < 18; i++) { g.fillStyle = '#31456f'; for (const [y, r] of [[126, 6], [336, 7]] as const) { g.beginPath(); g.ellipse(((i + 0.5) / 18) * w, y, r * 1.12, r, 0, 0, 7); g.fill() } }
  for (let i = 0; i < 7; i++) { g.save(); g.translate(((i + 0.5) / 7) * w, 392); g.scale(1.3, 1); g.fillStyle = '#c4463f'; MOTIF.hearts(g, 17, 0); g.restore() }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

export const makeCapsule: MakeCapsule = (style: CapsuleStyle): CapsuleModel => {
  const hands = new Hands(), group = new THREE.Group(), made = CASES[style.case](hands), kind = style.case
  // How the note lies when shut, and how far it comes up.
  const [long, r, at, rot, rise] = ({
    tin: [0.25, 0.052, [0.02, 0.03, 0.02], [0.1, 0.35, -0.2], 0.2], jar: [0.23, 0.044, [0.03, 0.085, 0.0], [0.05, 0.3, 0.2], 0.2],
    chest: [0.3, 0.05, [0.15, 0.225, 0.02], [0, 0.12, Math.PI / 2], 0.05], egg: [0.24, 0.048, [0.01, 0.05, 0.01], [0.08, 0.25, -0.1], 0.17],
  } as const satisfies Record<CapsuleStyle['case'], readonly [number, number, Vec, Vec, number]>)[kind]
  const note = solid(hands, `note ${kind}`, () => scroll(long, r), matt(hands))
  note.rotation.set(rot[0], rot[1], rot[2], 'YXZ')
  const light = halo(hands, '#ffb95c', 0.95)
  light.position.set(0, made.mouth + 0.03, 0)
  group.add(made.rest, made.lid, note, light)
  const setOpen = (v: number) => {
    const k = clamp(v)
    made.pose(k)
    note.position.set(at[0], at[1] + rise * smooth(0.25, 1, k), at[2])
    // Shut in a tin it can't be seen, and must not poke through the lid.
    note.visible = kind === 'jar' || k > 0.02
    light.material.opacity = 0.42 * smooth(0.1, 0.8, k)
    light.visible = k > 0.1
  }
  setOpen(0)
  return { group, setOpen, dispose() { group.removeFromParent(); hands.empty() } }
}

/**
 * A lantern and a capsule of every case, made while nothing else is going on and never shown. As long as they are kept, their
 * shaders and shapes are ready, so the first gift that is chosen, lit or opened doesn't hold up the picture.
 */
export function* spareGifts(keep: (one: LanternModel | CapsuleModel) => void): Slowly {
  keep(makeLantern({ form: 'sky', pattern: 'plain', paper: 'cream' }))
  // It doesn't count, or the flames of all the others would flicker in another time.
  made--
  for (const kind of CAPSULE_CASES) {
    yield
    keep(makeCapsule({ case: kind }))
  }
}
