import * as THREE from 'three'
import type { Look } from '../../../shared/garden'
import { rng } from '../util'
import { ball, breeze, clamp, clay, dist, egg, type Geo, hex, type Kit, melt, merge, mix, noise, paint, place, sheet, slab, smooth, spike, trim, tube, type Vec } from './kit'
import { BIRDHOUSE, type Extra, ground, LANTERNS, PICNIC, POND } from './layout'

type Tick = (t: number) => void
const still: Tick = () => {}

export function buildExtra(kit: Kit, extra: Extra): Tick {
  if (extra === 'none') return still
  return { pond, lanterns, birdhouse, picnic }[extra](kit)
}

const wood = (lo: string, hi: string) => {
  const a = hex(lo), b = hex(hi)
  return (x: number, y: number, z: number, n: THREE.Vector3, c: THREE.Color) => { c.copy(a).lerp(b, clamp(0.45 + 0.35 * n.y + 0.2 * n.z + 0.5 * (noise(x * 30 + z * 30, y * 5) - 0.5))) }
}

// ---------------------------------------------------------------- pond

function pond(kit: Kit): Tick {
  const rand = rng(301), y = POND.y
  /** Edge of the water in direction `a`: the same outline as edgeOfExtra in layout.ts. */
  const rim = (a: number) => (1 + 0.05 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 2)) / dist(Math.cos(a) / POND.rx, Math.sin(a) / POND.rz)
  const disc = (scale: number, h: number, rings: number, segs: number) => sheet(segs, rings, (u, v) => {
    const a = -u * Math.PI * 2, r = rim(a) * v * scale
    return [POND.x + Math.cos(a) * r, h, POND.z + Math.sin(a) * r]
  })
  const shallow = hex('#a9d2c4'), deep = hex('#4a8c93'), water = disc(1, y, 5, 32)
  // The disc is wound for angles running the other way round.
  if (water.attributes.normal!.getY(80) < 0) turnOver(water)
  paint(water, (x, _y, z, _n, c) => {
    const a = Math.atan2(z - POND.z, x - POND.x)
    c.copy(deep).lerp(shallow, smooth(0.5, 1.02, dist(x - POND.x, z - POND.z) / rim(a)))
  })
  const mat = kit.paints.get('water', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.1, envMapIntensity: 2.4 }))
  kit.mesh(water, mat, { cast: false })

  const parts: Geo[] = []
  // Pebbles shoulder to shoulder round the edge, a few strays outside.
  const tones = ['#d8cfc0', '#b9b2a9', '#c9bba8', '#a9a8a6', '#dcc6b4'].map(hex)
  const n = 34
  for (let i = 0; i < n + 7; i++) {
    const stray = i >= n, a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.06 + (stray ? rand() * 6 : 0), s = (stray ? 0.035 : 0.068) + rand() * 0.034
    const r = rim(a) + (stray ? 0.13 + rand() * 0.06 : 0.026 + (rand() - 0.5) * 0.025), x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r
    const h = stray ? ground(x, z) + 0.01 : Math.max(y + 0.004, ground(x, z) - 0.02), k = rand() * 9, tone = tones[Math.floor(rand() * 5)]!
    parts.push(place(paint(trim(ball(kit.high ? 3 : 2, (u, v, w) => s * (1 + 0.12 * Math.sin(u * 3 + k) * Math.cos(w * 2.4 + k) - 0.05 * v)), (_x, v) => v > -s * 0.55),
      (_x, v, _z, nn, c) => { c.copy(tone).multiplyScalar(mix(0.72, 1.04, clamp(0.55 + nn.y * 0.5 + v * 2))) }), [x, h, z], [0, -a + Math.PI / 2 + (rand() - 0.5) * 0.4, 0], [1.22, 0.72, 0.92]))
  }
  // Lily pads with their notch, and two open water lilies.
  const pad1 = hex('#5c9159'), pad2 = hex('#93bb6c')
  const pads = [[0.3, 0.12, 0.135], [0.12, 0.22, 0.1], [0.42, -0.08, 0.09], [-0.34, -0.14, 0.13], [-0.18, -0.24, 0.085], [-0.42, 0.06, 0.08]] as const
  pads.forEach(([dx, dz, r], i) => {
    const pad = sheet(16, 2, (u, v) => {
      const a = 0.22 + u * (Math.PI * 2 - 0.44), q = r * v * (1 + 0.03 * Math.sin(a * 5))
      return [Math.sin(a) * q, 0.006 + (v === 1 ? 0.007 : 0) + 0.003 * Math.sin(a * 3), Math.cos(a) * q]
    }, (u, v, c) => c.copy(pad1).lerp(pad2, 0.75 * v * v + 0.2 * Math.cos(u * 60)))
    if (pad.attributes.normal!.getY(20) < 0) turnOver(pad)
    parts.push(place(pad, [POND.x + dx, y, POND.z + dz], [0, i * 2.1, 0]))
  })
  for (const [dx, dz, s] of [[0.29, 0.1, 1], [-0.33, -0.13, 0.86]] as const) {
    const white = hex('#fff6f4'), pink = hex('#eb9db4')
    const bloom: Geo[] = []
    for (let k = 0; k < 15; k++) {
      const inner = k >= 8, a = k * (inner ? 0.898 : 0.785) + (inner ? 0.3 : 0), up = inner ? 1.05 : 0.5, len = inner ? 0.07 : 0.088, ss = Math.sin(a), cc = Math.cos(a)
      bloom.push(solid(spike(3, (u, v) => {
        const w = (u - 0.5) * 0.046 * Math.sin(Math.PI * (0.22 + 0.6 * v)), f = 0.012 + v * len * Math.cos(up) + 0, h = 0.018 + Math.sin(up) * len * v ** 1.3
        return [w * cc + f * ss, h, -w * ss + f * cc]
      }, (_u, v, c) => c.copy(pink).lerp(white, inner ? 0.35 + v * 0.65 : v))))
    }
    bloom.push(paint(ball(2, 0.02, [0, 0.03, 0], [1, 0.9, 1]), '#f4c04a'))
    parts.push(place(merge(bloom), [POND.x + dx, y + 0.008, POND.z + dz], [0, dx * 9, 0], s * 1.15))
  }
  // A few reeds and two bulrushes on the far bank.
  const r1 = hex('#567f4b'), r2 = hex('#a3bd74')
  for (let i = 0; i < 9; i++) {
    const a = -2.35 + (i / 9) * 0.75 + rand() * 0.05, r = rim(a) * 0.97, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r, tall = 0.34 + rand() * 0.26, lean = (rand() - 0.5) * 0.3
    if (i % 4 === 2) {
      parts.push(paint(tube([[x, y, z], [x + lean * 0.2, y + 0.3, z], [x + lean * 0.4, y + 0.62, z]], () => 0.008, 4, 4), '#7f9c58'))
      parts.push(paint(ball(3, 1, [x + lean * 0.37, y + 0.56, z], [0.024, 0.075, 0.024]), '#7a5139'))
    } else {
      const yaw = rand() * 1.2 - 0.6, s = Math.sin(yaw), c = Math.cos(yaw)
      parts.push(solid(spike(3, (u, v) => {
        const w = (u - 0.5) * 0.034 * (1 - v * 0.6), f = lean * v * v
        return [x + (w + f) * c, y - 0.02 + tall * v, z - (w + f) * s]
      }, (_u, v, col) => col.copy(r1).lerp(r2, v))))
    }
  }
  kit.mesh(merge(parts), kit.matt)
  const lid = disc(1.12, y + 0.045, 1, 24)
  if (lid.attributes.normal!.getY(30) < 0) turnOver(lid)
  kit.ghost(lid, kit.blockers)
  return still
}

/** Reverses a surface so it faces the other way. */
function turnOver(g: Geo) {
  const i = g.index!.array
  for (let k = 0; k < i.length; k += 3) { const a = i[k]!; i[k] = i[k + 1]!; i[k + 1] = a }
  g.computeVertexNormals()
  return g
}
/** Gives a thin petal or leaf a back, for materials that only draw fronts. */
const solid = (g: Geo) => merge([turnOver(g.clone()), g])

// ---------------------------------------------------------------- lanterns

/** How strongly paper glows, and how much halo hangs around it, under each sky. */
const GLOW: Record<Look['sky'], [paper: number, halo: number]> = {
  morning: [0.22, 0], noon: [0.18, 0], rain: [0.6, 0.35], lavender: [0.5, 0.3], dusk: [0.7, 0.45], moonlit: [1.15, 1],
}
const glow = { uGlow: { value: 0.2 }, uHalo: { value: 0 } }
export function lightLanterns(sky: Look['sky']) {
  ;[glow.uGlow.value, glow.uHalo.value] = GLOW[sky] ?? GLOW.morning
}

function lanterns(kit: Kit): Tick {
  const tops: Vec[] = [], parts: Geo[] = []
  LANTERNS.forEach((p, i) => {
    const g = ground(p.x, p.z), out = i ? 0.05 : -0.05, h = i ? 1.72 : 1.86
    tops.push([p.x + out, g + h, p.z])
    parts.push(paint(tube([[p.x, g - 0.08, p.z], [p.x + out * 0.3, g + h * 0.5, p.z], [p.x + out, g + h + 0.05, p.z]], (t) => mix(0.045, 0.032, t), 6, kit.high ? 9 : 7, 0.03), wood('#8a6a50', '#c9a480')))
    parts.push(paint(ball(4, 0.055, [p.x + out, g + h + 0.08, p.z], [1, 0.85, 1]), '#d9b48c'))
  })
  const [a, b] = tops as [Vec, Vec]
  const sag = (t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.3 * 4 * t * (1 - t), mix(a[2], b[2], t)]
  parts.push(paint(tube(Array.from({ length: 9 }, (_, i) => sag(i / 8)), () => 0.009, 20, 4), '#5d483c'))
  const frame = merge(parts)
  kit.ghost(frame.clone(), kit.blockers)
  kit.mesh(frame, kit.matt)

  // One paper lantern, hanging from y = 0. Hoops show as soft ridges.
  const mask = (g: Geo, t: number) => g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count).fill(t), 1))
  const F = kit.high ? 6 : 4
  const paper = paint(ball(F, 0.125, [0, -0.185, 0], [1, 0.92, 1]), (_x, y, _z, _n, c) => {
    c.setScalar(0.92 + 0.09 * Math.cos(((y + 0.185) / 0.115) * 13)).multiplyScalar(mix(0.86, 1.06, clamp((y + 0.3) * 4)))
  })
  const trimmings = merge([
    paint(tube([[0, 0.005, 0], [0, -0.04, 0], [0, -0.08, 0]], () => 0.007, 2, 4), '#5d483c'),
    paint(tube([[0, -0.065, 0], [0, -0.075, 0], [0, -0.085, 0]], () => 0.046, 2, 9), '#7a5440'),
    paint(tube([[0, -0.283, 0], [0, -0.293, 0], [0, -0.303, 0]], () => 0.042, 2, 9), '#7a5440'),
    paint(tube([[0, -0.3, 0], [0, -0.33, 0], [0, -0.375, 0]], (t) => mix(0.008, 0.017, t), 3, 5), '#d98a6c'),
  ])
  const mat = kit.paints.get('lantern', () => {
    const m = breeze(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.6 }), 0.3)
    const sway = m.onBeforeCompile
    m.onBeforeCompile = (s, r) => {
      sway.call(m, s, r)
      s.uniforms.uGlow = glow.uGlow
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aT;')
      // Paper is brightest where you look straight through to the candle.
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;\nvarying float vLit;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vec3(1.0, 0.82, 0.58) * vLit * uGlow * (0.45 + 0.75 * pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.5));')
    }
    m.customProgramCacheKey = () => 'lantern'
    return m
  })
  const tints = ['#f8cf8c', '#f1a08c', '#fae3ae', '#efb0b8', '#f6bd78', '#dfe0a8'], N = 6, spots: Vec[] = []
  kit.instances(merge([mask(paper, 1), mask(trimmings, 0)]), mat, N, false, (i, m, c) => {
    const p = sag((i + 0.62) / (N + 0.24)), size = 1 + 0.12 * Math.sin(i * 2.7)
    spots.push([p[0], p[1] - 0.185 * size, p[2]])
    m.makeRotationY(i * 1.3).scale(new THREE.Vector3(size, size, size)).setPosition(p[0], p[1], p[2])
    c.set(tints[i]!)
  }).castShadow = true

  // Soft halos that always face the viewer, only lit after dark.
  const corner: number[] = [], idx: number[] = []
  spots.forEach((p, i) => {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) corner.push(p[0], p[1], p[2], x, y)
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const raw = new THREE.InterleavedBuffer(Float32Array.from(corner), 5), halo = new THREE.BufferGeometry()
  halo.setAttribute('position', new THREE.InterleavedBufferAttribute(raw, 3, 0))
  halo.setAttribute('corner', new THREE.InterleavedBufferAttribute(raw, 2, 3))
  halo.setIndex(idx)
  const haze = kit.paints.get('halo', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uHalo: glow.uHalo },
    vertexShader: 'attribute vec2 corner; varying vec2 vC; void main() { vC = corner; vec4 p = modelViewMatrix * vec4(position, 1.0); p.xy += corner * 0.52; p.z += 0.14; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uHalo; varying vec2 vC; void main() { float a = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(1.0, 0.76, 0.42, a * a * a * 0.5 * uHalo); }',
  }))
  const air = kit.mesh(halo, haze, { cast: false, receive: false })
  air.frustumCulled = false
  air.renderOrder = 2
  // Nothing to blend by day, so skip the draw.
  return () => { air.visible = glow.uHalo.value > 0 }
}

// ---------------------------------------------------------------- birdhouse

function birdhouse(kit: Kit): Tick {
  const { x, z } = BIRDHOUSE, g = ground(x, z), yaw = 0.3, up = g + 0.98
  const cream = hex('#f6ead2'), creamLow = hex('#e2cda8'), roof1 = hex('#c96f5c'), roof2 = hex('#e39a80')
  const parts: Geo[] = []
  parts.push(paint(tube([[0, -1.06, 0], [0.012, -0.5, 0], [0, 0.02, 0]], (t) => mix(0.05, 0.04, t), 6, 8, 0.04), wood('#8a6a50', '#c4a07c')))
  parts.push(paint(place(slab([[-0.2, 0], [0.2, 0], [0.2, 0.036], [-0.2, 0.036]], 0.42, 0.012), [0, 0, 0.02]), wood('#a98360', '#d9b48c')))
  // Walls with the gable, planks scored across.
  parts.push(paint(slab([[-0.155, 0.03], [0.155, 0.03], [0.17, 0.27], [0, 0.44], [-0.17, 0.27]], 0.3, 0.02), (px, py, _z, n, c) => {
    c.copy(creamLow).lerp(cream, clamp(0.55 + n.z * 0.45 - n.x * 0.1)).multiplyScalar(0.96 + 0.04 * Math.sin(px * 40 + py * 3))
  }))
  // Roof: three overlapping courses of rounded shingles on each side.
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) {
    const t = (row + 0.42) / 3, cx = s * mix(0.268, 0, t), cy = mix(0.212, 0.478, t)
    parts.push(paint(place(slab([[-0.2, -0.06], [0.2, -0.06], [0.2, 0.075], [-0.2, 0.075]], 0.03, 0.02), [cx, cy, 0.01], [-0.72, s * Math.PI / 2, 0]), (_x, py, pz, n, c) => {
      c.copy(roof1).lerp(roof2, clamp(0.35 + n.y * 0.5 + 0.25 * Math.sin(pz * 48 + row * 2) + (py - 0.3)))
    }))
  }
  parts.push(paint(tube([[0, 0.482, -0.2], [0, 0.485, 0], [0, 0.482, 0.22]], () => 0.022, 3, 7), roof1))
  parts.push(paint(ball(4, 1, [0, 0.235, 0.15], [0.066, 0.066, 0.012]), '#c79c74'))
  parts.push(paint(ball(4, 1, [0, 0.235, 0.156], [0.05, 0.05, 0.01]), '#33231c'))
  parts.push(paint(tube([[0, 0.13, 0.14], [0, 0.13, 0.19], [0, 0.13, 0.235]], () => 0.011, 2, 6), '#a97f5a'))
  const house = place(merge(parts), [x, up, z], [0, yaw, 0], 1.18)
  kit.ghost(house.clone(), kit.blockers)
  kit.mesh(house, kit.matt)

  // A small blue bird who lives here.
  const blue = hex('#7ba7d3'), dusk = hex('#4f7bab'), belly = hex('#fbe6cc'), peach = hex('#f0a987')
  const f = melt(0.05, egg([0, 0.06, 0], [0.052, 0.054, 0.075]), egg([0, 0.115, 0.035], [0.045, 0.043, 0.045]))
  const bird = kit.mesh(merge([
    paint(clay(kit.high ? 7 : 5, [0, 0.08, 0.01], f), (px, py, pz, n, c) => {
      c.copy(blue).lerp(dusk, 0.6 * smooth(0.02, -0.06, pz) * clamp(n.y + 0.4)).lerp(peach, smooth(0.1, 0.07, py) * smooth(0.02, 0.05, pz)).lerp(belly, smooth(0.05, 0.02, py))
      if (Math.abs(px) > 0.036 && py < 0.09) c.lerp(dusk, 0.5)
    }),
    paint(place(ball(3, 1, [0, 0, 0], [0.024, 0.009, 0.07]), [0, 0.07, -0.1], [0.35, 0, 0]), dusk),
    paint(tube([[0, 0.112, 0.075], [0, 0.11, 0.09], [0, 0.107, 0.108]], (t) => mix(0.012, 0.001, t), 2, 5), '#e9a34a'),
    ...[-1, 1].map((s) => paint(ball(2, 0.0085, [s * 0.034, 0.124, 0.064]), '#2a1a14')),
  ]), kit.coat)
  bird.position.set(x - Math.sin(yaw) * 0.06, up + 0.5 * 1.18, z - Math.cos(yaw) * 0.06)
  bird.scale.setScalar(1.25)
  const home = bird.position.y
  return (t) => {
    // Looks one way, then the other, with a hop in between.
    const p = (t % 9) / 9, side = smooth(0.1, 0.14, p) - smooth(0.6, 0.64, p), hop = Math.max(0, Math.sin(clamp((p - 0.1) / 0.04) * Math.PI)) + Math.max(0, Math.sin(clamp((p - 0.6) / 0.04) * Math.PI))
    bird.rotation.set(0.1 * Math.sin(t * 1.3) ** 8, yaw - 0.5 + side * 1.5, 0)
    bird.position.y = home + 0.035 * hop
  }
}

// ---------------------------------------------------------------- picnic

function picnic(kit: Kit): Tick {
  const s = Math.sin(PICNIC.yaw), c = Math.cos(PICNIC.yaw)
  /** From blanket coordinates to the garden, `h` above the cloth. */
  const on = (a: number, b: number, h = 0): Vec => {
    const x = PICNIC.x + a * c + b * s, z = PICNIC.z - a * s + b * c
    return [x, ground(x, z) + 0.05 + h, z]
  }
  const nu = 12, nv = 9
  const cloth = sheet(nu, nv, (u, v) => {
    const a = (u - 0.5) * 2 * (PICNIC.w + 0.012 * Math.sin(v * 9)), b = (v - 0.5) * 2 * (PICNIC.d + 0.012 * Math.sin(u * 11)), rim = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) > 0.49
    return on(a, b, rim ? -0.022 : 0.006 * Math.sin(a * 13 + b * 4) + 0.005 * Math.sin(b * 17))
  })
  if (cloth.attributes.normal!.getY(20) < 0) turnOver(cloth)
  const uv: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) uv.push((i / nu) * 7, (j / nv) * 5.31)
  cloth.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
  const mat = kit.paints.get('gingham', () => {
    const k = document.createElement('canvas')
    k.width = k.height = 64
    const g = k.getContext('2d')!
    g.fillStyle = '#fbf3e4'
    g.fillRect(0, 0, 64, 64)
    g.fillStyle = 'rgba(214,92,84,0.52)'
    g.fillRect(0, 0, 32, 64)
    g.fillRect(0, 0, 64, 32)
    const map = kit.paints.get('gingham-map', () => new THREE.CanvasTexture(k))
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 8
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95, envMapIntensity: 0.7 })
  })
  kit.ghost(cloth.clone().deleteAttribute('uv'), kit.blockers)
  kit.mesh(cloth, mat, { cast: false })

  const parts: Geo[] = [], tan = hex('#d2a56e'), brown = hex('#a87646')
  // Basket: woven by pushing every other stake in and out.
  const segs = kit.high ? 30 : 22, rows = kit.high ? 7 : 5, tall = 0.19
  const wall = (v: number) => mix(0.155, 0.192, v)
  const basket: Geo[] = [
    sheet(segs, rows, (u, v) => {
      const a = u * Math.PI * 2, i = Math.round(u * segs) % segs, j = Math.round(v * rows), r = wall(v) + ((i + j) % 2 ? 0.008 : -0.004)
      return [Math.sin(a) * r * 1.25, v * tall, Math.cos(a) * r]
    }, (u, v, k) => k.copy(brown).lerp(tan, (Math.round(u * segs) % segs + Math.round(v * rows)) % 2 ? 1 : 0.25).multiplyScalar(mix(0.8, 1.05, v))),
    paint(tube(Array.from({ length: 13 }, (_, i): Vec => [Math.sin(i * 0.5236) * 0.197 * 1.25, tall + 0.004, Math.cos(i * 0.5236) * 0.197]), () => 0.017, 24, 5), '#c4935c'),
    paint(tube([[0, tall - 0.02, 0.19], [0, tall + 0.17, 0.15], [0, tall + 0.24, 0], [0, tall + 0.17, -0.15], [0, tall - 0.02, -0.19]], () => 0.015, 14, 6), '#b98650'),
    // A napkin, a loaf and two apples under it.
    paint(ball(5, (x, _y, z) => 0.17 * (1 + 0.07 * Math.sin(Math.atan2(x, z) * 5)), [0, tall - 0.02, 0], [1.2, 0.34, 0.98]), '#fdf6ea'),
    paint(place(ball(5, (x, y) => 0.06 * (1 + 0.05 * Math.sin(x * 14) * (y > 0 ? 1 : 0))), [0.07, tall + 0.045, 0.05], [0, 0.5, 0.22], [2.1, 0.9, 1]), (x, y, _z, n, k) => { k.set('#c98a4c').lerp(hex('#f0c88c'), clamp(n.y * 0.5 + 0.3 * Math.sin(x * 70) + y)) }),
    paint(ball(4, 0.052, [-0.12, tall + 0.05, 0.06], [1, 0.92, 1]), '#d9584f'),
    paint(ball(4, 0.048, [-0.11, tall + 0.045, -0.06], [1, 0.92, 1]), '#e8a94c'),
  ]
  parts.push(place(merge(basket), on(-0.27, -0.13), [0, PICNIC.yaw + 0.25, 0]))
  // Two tiny cups of tea on saucers.
  const cup = (a: number, b: number, glaze: string, turn: number) => {
    const n = kit.high ? 14 : 10
    const shape: [number, number][] = [[0.001, 0.012], [0.03, 0.012], [0.047, 0.03], [0.056, 0.058], [0.06, 0.082], [0.055, 0.082], [0.05, 0.062]]
    const lathe = (pts: [number, number][], tint: string) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n).deleteAttribute('uv'), tint)
    parts.push(place(merge([
      lathe([[0.001, 0.002], [0.05, 0.004], [0.088, 0.016], [0.084, 0.02], [0.001, 0.012]], '#fbf5ea'), lathe(shape, glaze), lathe([[0.053, 0.066], [0.001, 0.0661]], '#a8683a'),
      paint(tube([[0.055, 0.068, 0], [0.088, 0.066, 0], [0.086, 0.036, 0], [0.05, 0.034, 0]], () => 0.0075, 7, 5), glaze),
    ]), on(a, b), [0, turn, 0], 1.2))
  }
  cup(0.12, 0.2, '#a9cbbd', 0.4)
  cup(0.36, 0.02, '#f0b9b4', 2.6)
  // A plate of strawberries.
  const plate = new THREE.LatheGeometry([[0.001, 0.004], [0.08, 0.006], [0.12, 0.024], [0.116, 0.028], [0.078, 0.014], [0.001, 0.012]].map(([r, y]) => new THREE.Vector2(r!, y!)), kit.high ? 20 : 14).deleteAttribute('uv')
  const plated: Geo[] = [paint(plate, '#f7f2ea')]
  for (const [bx, bz, h] of [[-0.04, 0.02, 0], [0.035, 0.035, 0], [0.01, -0.04, 0], [0, 0.008, 0.045]] as const) {
    plated.push(paint(ball(3, (_x, y) => 0.036 * (1 - 0.22 * Math.max(0, -y)), [bx, 0.045 + h, bz], [0.92, 1.1, 0.92]), (_x, y, _z, _n, k) => { k.set('#d8433f').lerp(hex('#7fa650'), smooth(0.068 + h, 0.078 + h, y)) }))
  }
  parts.push(place(merge(plated), on(0.33, -0.24), [0, 0, 0], 1.1))
  const things = merge(parts)
  kit.ghost(things.clone(), kit.blockers)
  kit.mesh(things, kit.matt)
  return still
}
