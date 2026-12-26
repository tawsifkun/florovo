import * as THREE from 'three'
import { rng } from '../../../../scene/util'
import { ball, clamp, dist, type Geo, hex, type Kit, mix, noise, place, sheet, slab, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { EXTRA, snowAt } from '../layout'
import { addPeg, FOLK, marvel, type Peg } from './people'
import { type Alive, clayOf, dab, drifts, garland, type Halo, halos, heap, join, light, moods, ON_ICE, patch, Rig, seamless, snowPaint, streaks, warmed, wash, washes, wood } from './parts'

const { x: X, z: Z } = EXTRA
/** Edge of the ice in the direction of x = sin a, z = cos a. The same again in GLSL, for what is mirrored in it. */
const R = 0.655
const rim = (a: number) => R * (1 + 0.035 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 2 + 0.4))
const INSIDE = `p -= vec2(${X.toFixed(3)}, ${Z.toFixed(3)}); float a = atan(p.x, p.y), r = ${R.toFixed(3)} * (1.0 + 0.035 * sin(a * 3.0 + 1.0) + 0.03 * sin(a * 2.0 + 0.4)); return smoothstep(0.0, 0.035, r - length(p));`

/** Where a skater is after `s` seconds, measured from the middle, written into `out`. */
type Route = (s: number, out: THREE.Vector2) => void
const lap: Route = (s, o) => {
  const a = s * 0.62, r = 0.45 + 0.035 * Math.sin(a * 2 + 1)
  o.set(Math.sin(a) * r, Math.cos(a) * r * 0.93)
}
const eight: Route = (s, o) => {
  const a = s * 0.74
  o.set(0.215 * Math.sin(a), 0.13 * Math.sin(a * 2))
}

const bankAt = (a: number): [number, number] => [X + Math.sin(a) * (rim(a) + 0.12), Z + Math.cos(a) * (rim(a) + 0.12)]

export function rink(kit: Kit): Alive {
  // Level with the highest snow inside the edge, so none of it comes through.
  let level = 0
  for (let i = 0; i < 160; i++) {
    const a = i * 2.39996, r = rim(a) * Math.sqrt((i + 1) / 160)
    level = Math.max(level, snowAt(X + Math.sin(a) * r, Z + Math.cos(a) * r))
  }
  level += 0.014

  buildIce(kit, level)
  const parts: Geo[] = [], solid: Geo[] = [], shine: Halo[] = []

  // The snow that was shovelled off it, lower towards the viewer and open on the side of the path.
  const gate = 0.95
  const segs = kit.high ? 60 : 40, rows = kit.high ? 8 : 6
  const crest = (a: number) => {
    const open = smooth(0.17, 0.32, Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))))
    return mix(0.02, 0.062 + 0.026 * noise(Math.sin(a) * 5 + 8, Math.cos(a) * 5 + 8) - 0.012 * Math.cos(a), open)
  }
  const bank = seamless(sheet(segs, rows, (u, v) => {
    const a = u * Math.PI * 2, t = 1 - v, r = rim(a) - 0.02 + t * 0.205, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r
    const shape = Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.72) ** 0.8, lump = 1 + 0.22 * Math.sin(a * 13 + 2) * Math.sin(a * 7) + 0.2 * (noise(x * 17, z * 17) - 0.5)
    return [x, Math.max(mix(level - 0.012, snowAt(x, z) - 0.012, smooth(0.1, 1, t)), snowAt(x, z) - 0.012) + crest(a) * shape * lump, z]
  }), segs, rows)
  paint(bank, snowPaint)

  // A string of lights on short crooked poles, with a way in.
  const N = 7, tops: Vec[] = [], rand = rng(88)
  for (let i = 0; i < N; i++) {
    const a = gate + 0.3 + (i / (N - 1)) * (Math.PI * 2 - 0.6), r = rim(a) + 0.082, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r, y = Math.max(level, snowAt(x, z))
    const tall = 0.35 + rand() * 0.04, lx = (rand() - 0.5) * 0.05, lz = (rand() - 0.5) * 0.05
    parts.push(paint(tube([[x, y - 0.02, z], [x + lx * 0.4, y + tall * 0.5, z + lz * 0.4], [x + lx, y + tall, z + lz]], (t) => mix(0.0155, 0.0115, t), kit.high ? 5 : 3, kit.high ? 7 : 5, 0.05), wood('#5e4334', '#a57e5e')))
    solid.push(parts.at(-1)!.clone())
    parts.push(paint(ball(kit.high ? 3 : 2, 1, [x + lx, y + tall + 0.006, z + lz], [0.022, 0.015, 0.022]), snowPaint))
    tops.push([x + lx, y + tall - 0.012, z + lz])
  }
  for (let i = 1; i < N; i++) for (const at of garland(kit, parts, tops[i - 1]!, tops[i]!, 0.07 + rand() * 0.02, kit.high ? 5 : 4, 0.0165)) shine.push({ at, r: 0.105, power: 0.5 })

  // Somebody left their boots and a sledge on the bank.
  const lamps = shine.filter((_, i) => i % 2 === 0).map(({ at }) => ({ at, power: 0.62, reach: 0.42 }))
  parts.push(...sledge(kit, 5.28, level), ...boots(gate - 0.42))
  drifts(kit, [bank, heap(...bankAt(5.28), 0.13, 0.05, 3)], lamps)
  // The wires throw no shadows: they would only look like dirt on the snow.
  kit.mesh(join(parts.map((g) => warmed(g, lamps, 0.2))), clayOf(kit), { coarse: join(solid) })
  halos(kit, shine)
  streaks(kit, shine.map((h) => ({ ...h, r: 0.032, power: 0.62 })), level, INSIDE)
  // What the bulbs throw on the snow outside.
  washes(kit, [wash(patch(X, Z, 1.16, 36, 8), '#ffb876', (x, z) => {
    const d = dist(x - X, z - Z)
    return 0.34 * smooth(1.14, 0.8, d) * smooth(0.6, 0.74, d) * (0.8 + 0.4 * noise(x * 3, z * 3))
  })])

  const lid = new THREE.CylinderGeometry(R + 0.1, R + 0.16, 0.1, 20).deleteAttribute('uv')
  kit.ghost(lid.translate(X, level, Z), kit.blockers)

  // ---- skaters
  const rig = new Rig(kit)
  type Skater = { peg: Peg; route: Route; late: number; stride: number; seed: number }
  const skaters: Skater[] = [
    { peg: addPeg(rig, kit, FOLK[0]!, { skates: true }), route: lap, late: 0, stride: 2.3, seed: 0 },
    { peg: addPeg(rig, kit, FOLK[1]!, { skates: true }), route: lap, late: 4.9, stride: 2.05, seed: 4 },
    // The little one holds on to the coat in front.
    { peg: addPeg(rig, kit, FOLK[2]!, { skates: true }), route: lap, late: 5.33, stride: 0, seed: 3 },
    { peg: addPeg(rig, kit, FOLK[3]!, { skates: true }), route: eight, late: 1.2, stride: 1.8, seed: 2 },
  ]
  const crowd = rig.build(clayOf(kit, true))
  mirrored(kit, crowd, level)

  const mood = moods(), p = new THREE.Vector2(), q = new THREE.Vector2(), o = new THREE.Vector2()
  return {
    setMood: mood.set,
    tick(t) {
      mood.step(t)
      light.uTime.value = t
      light.uGlow.value = 1
      light.uCast.value = 1 + 0.05 * Math.sin(t * 0.8)
      const k = mood.k, slow = 1 - k
      for (const { peg, route, late, stride, seed } of skaters) {
        const s = mood.going - late, e = 0.12
        route(s - e, o)
        route(s, p)
        route(s + e, q)
        const vx = (q.x - o.x) / (2 * e), vz = (q.y - o.y) / (2 * e), ax = (q.x + o.x - 2 * p.x) / (e * e), az = (q.y + o.y - 2 * p.y) / (e * e), v = dist(vx, vz)
        // How hard it turns: positive to its left.
        const turn = (ax * vz - az * vx) / Math.max(0.02, v), push = stride ? Math.sin(s * stride) : 0
        // The one in the middle ends each round with a slow pirouette.
        const round = route === eight ? (((s * 0.74) / (Math.PI * 2)) % 1 + 1) % 1 : 0, spin = smooth(0.42, 0.7, round), whirl = smooth(0.4, 0.46, round) * smooth(0.74, 0.66, round)
        peg.root.position.set(X + p.x, level + 0.004, Z + p.y)
        peg.root.rotation.set(0, Math.atan2(vx, vz) + push * 0.16 * slow + spin * Math.PI * 4, 0)
        peg.body.rotation.set(0.13 * slow * (1 - whirl), 0, (clamp(-turn * 0.85, -0.3, 0.3) * (1 - whirl) + push * 0.07) * slow)
        peg.head.rotation.set(-0.08, clamp(turn * 0.8, -0.4, 0.4) * slow, clamp(turn * 0.3, -0.12, 0.12) * slow)
        if (stride) {
          peg.left.rotation.set(0.5 * push * (1 - whirl), 0, -0.62 - 0.5 * whirl + 0.1 * push)
          peg.right.rotation.set(-0.5 * push * (1 - whirl), 0, 0.62 + 0.5 * whirl + 0.1 * push)
        } else {
          peg.left.rotation.set(-1.5, 0, 0.1)
          peg.right.rotation.set(-1.5, 0, -0.1)
        }
        const fly = slow * smooth(0.02, 0.3, v)
        peg.scarf.rotation.set(0.3 + 0.85 * fly + 0.1 * Math.sin(t * 3.1 + seed) * fly, 0.35 * whirl + 0.14 * Math.sin(t * 2.3 + seed), 0)
        peg.tip.rotation.set(0.25 * fly + 0.24 * Math.sin(t * 3.1 + seed - 1.1) * fly, 0, 0.12 * Math.sin(t * 2.6 + seed))
        marvel(peg, t, k, seed)
      }
    },
  }
}

// ---------------------------------------------------------------- the ice

function buildIce(kit: Kit, level: number) {
  const segs = kit.high ? 48 : 32, rings = 5, span = 0.76
  const ice = sheet(segs, rings, (u, v) => {
    const a = u * Math.PI * 2, r = rim(a) * (1 - v)
    return [X + Math.sin(a) * r, level, Z + Math.cos(a) * r]
  })
  const p = ice.attributes.position!, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) uv.set([0.5 + (p.getX(i) - X) / span / 2, 0.5 - (p.getZ(i) - Z) / span / 2], i * 2)
  ice.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const { map, rough } = drawIce(kit, span)
  const mat = kit.keep(new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0.05, envMapIntensity: 1.7 }))
  kit.mesh(ice, mat, { cast: false })
}

/** Blue-green and deep in the middle, milky at the edge, scratched all over by the people who skate here. */
function drawIce(kit: Kit, span: number) {
  const S = kit.high ? 1024 : 512, rand = rng(415)
  const surface = () => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    const x = c.getContext('2d')!
    // From here on one unit is one unit of the garden, with the middle of the pond at 0, 0.
    x.scale(S / span / 2, S / span / 2)
    x.translate(span, span)
    x.lineCap = 'round'
    return { c, x }
  }
  const a = surface(), b = surface()
  a.x.fillStyle = '#6fb3bd'
  a.x.fillRect(-1, -1, 2, 2)
  const deep = a.x.createRadialGradient(-0.06, -0.08, 0.02, 0, 0, 0.66)
  deep.addColorStop(0, '#1f5f79')
  deep.addColorStop(0.45, '#2f7d90')
  deep.addColorStop(0.78, '#63aebb')
  deep.addColorStop(0.93, '#b5dde0')
  deep.addColorStop(1, '#eef7f8')
  a.x.fillStyle = deep
  a.x.fillRect(-1, -1, 2, 2)
  b.x.fillStyle = 'rgb(0,34,0)'
  b.x.fillRect(-1, -1, 2, 2)
  // Cloudy places under the surface.
  for (let i = 0; i < 46; i++) {
    const cx = (rand() - 0.5) * 1.3, cy = (rand() - 0.5) * 1.3, r = 0.05 + rand() * 0.16, g = a.x.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, i % 3 ? 'rgba(190,232,232,0.16)' : 'rgba(12,54,80,0.22)')
    g.addColorStop(1, 'rgba(120,190,200,0)')
    a.x.fillStyle = g
    a.x.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  // Long cracks with little branches.
  const crack = (x0: number, y0: number, dir: number, len: number, w: number) => {
    a.x.lineWidth = w
    a.x.strokeStyle = 'rgba(232,248,250,0.5)'
    a.x.beginPath()
    a.x.moveTo(x0, y0)
    for (let s = 0, x = x0, y = y0, d = dir; s < len; s += 0.035) {
      d += (rand() - 0.5) * 0.7
      x += Math.cos(d) * 0.035
      y += Math.sin(d) * 0.035
      a.x.lineTo(x, y)
      if (w > 0.003 && rand() > 0.72) { a.x.stroke(); crack(x, y, d + (rand() > 0.5 ? 0.9 : -0.9), 0.09 + rand() * 0.1, w * 0.55); a.x.lineWidth = w; a.x.beginPath(); a.x.moveTo(x, y) }
    }
    a.x.stroke()
  }
  crack(-0.6, -0.2, 0.25, 0.7, 0.0045)
  crack(0.52, -0.42, 2.1, 0.55, 0.004)
  crack(0.1, 0.62, -1.2, 0.4, 0.004)
  // Skate marks: the rounds and eights they really skate, over and over, and a few arcs of their own.
  const o = new THREE.Vector2()
  const mark = (alpha: number, w: number, draw: (x: CanvasRenderingContext2D) => void) => {
    for (const [x, tone] of [[a.x, `rgba(240,252,253,${alpha})`], [b.x, `rgba(0,150,0,${Math.min(1, alpha * 1.7)})`]] as const) {
      x.strokeStyle = tone
      x.lineWidth = w
      x.beginPath()
      draw(x)
      x.stroke()
    }
  }
  for (let i = 0; i < 26; i++) {
    const route = i % 3 ? lap : eight, from = rand() * 10, len = 2 + rand() * 5, k = 0.9 + rand() * 0.22, dx = (rand() - 0.5) * 0.06, dy = (rand() - 0.5) * 0.06
    mark(0.16 + rand() * 0.24, 0.0018 + rand() * 0.0022, (x) => {
      for (let s = 0; s <= len; s += 0.12) { route(from + s, o); x.lineTo(o.x * k + dx, o.y * k + dy) }
    })
  }
  for (let i = 0; i < 40; i++) {
    const cx = (rand() - 0.5) * 1.1, cy = (rand() - 0.5) * 1.1, r = 0.05 + rand() * 0.3, from = rand() * 7, len = 0.4 + rand() * 1.5
    mark(0.1 + rand() * 0.22, 0.0014 + rand() * 0.002, (x) => x.arc(cx, cy, r, from, from + len))
  }
  // Snow blown in at the edge, thinning out towards the middle.
  for (let i = 0; i < 900; i++) {
    const t = rand() * 7, edge = i % 6 > 0, d = edge ? rim(t) * (1.03 - 0.2 * rand() ** 2.2) : 0.62 * Math.sqrt(rand()), r = edge ? 0.008 + rand() ** 2 * 0.034 : 0.0015 + rand() ** 4 * 0.004
    const x = Math.sin(t) * d, y = Math.cos(t) * d
    for (const [k, tone] of [[a.x, '244,248,255'], [b.x, '0,220,0']] as const) {
      const g = k.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(${tone},${edge ? 0.34 : 0.7})`)
      g.addColorStop(1, `rgba(${tone},0)`)
      k.fillStyle = g
      k.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }
  const map = kit.keep(new THREE.CanvasTexture(a.c)), rough = kit.keep(new THREE.CanvasTexture(b.c))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = rough.anisotropy = 8
  return { map, rough }
}

/** The skaters once more, upside down in the ice, fainter the further they are from it. */
function mirrored(kit: Kit, crowd: THREE.SkinnedMesh, level: number) {
  const mat = kit.keep(new THREE.ShaderMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { uLevel: { value: level } },
    vertexShader: `#include <skinning_pars_vertex>
      uniform float uLevel; varying vec4 vTone; varying vec2 vP;
      ${ON_ICE}
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 w = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float up = w.y - uLevel;
        w.y = uLevel - up;
        vec3 p = onIce(w); vP = p.xz;
        vTone = vec4(sqrt(color.rgb) * vec3(0.5, 0.62, 0.78), 0.62 * (1.0 - smoothstep(0.02, 0.21, up)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_Position.z -= 0.0003 * gl_Position.w;
      }`,
    fragmentShader: `varying vec4 vTone; varying vec2 vP;
      float inside(vec2 p) { ${INSIDE} }
      void main() { gl_FragColor = vec4(vTone.rgb, vTone.a * inside(vP)); }`,
  }))
  const m = new THREE.SkinnedMesh(crowd.geometry, mat)
  m.bind(crowd.skeleton, new THREE.Matrix4())
  m.frustumCulled = false
  m.renderOrder = 1
  kit.group.add(m)
}

// ---------------------------------------------------------------- odds and ends

function sledge(kit: Kit, a: number, level: number): Geo[] {
  const [x, z] = bankAt(a), parts: Geo[] = [], red = dab('#b8433c', 0.6)
  for (const k of [-1, 1]) parts.push(paint(tube([[k * 0.043, 0.006, -0.12], [k * 0.043, 0.004, 0.05], [k * 0.043, 0.012, 0.1], [k * 0.043, 0.045, 0.125], [k * 0.043, 0.062, 0.1]], () => 0.0065, kit.high ? 10 : 7, 5), red))
  for (let i = 0; i < 4; i++) parts.push(place(paint(slab([[-0.058, 0], [0.058, 0], [0.058, 0.009], [-0.058, 0.009]], 0.036, 0.03), wood('#8d6242', '#d2a273')), [0, 0.034, -0.1 + i * 0.045]))
  parts.push(place(paint(trim(ball(4, 1), (_x, y) => y > -0.2), snowPaint), [0.004, 0.044, -0.045], [0, 0.2, 0], [0.045, 0.02, 0.065]))
  for (const g of parts) place(g, [x, Math.max(level, snowAt(x, z)) + 0.055, z], [-0.32, a + 2.0, 0.12], 1.12)
  return parts
}

function boots(a: number): Geo[] {
  const r = rim(a) + 0.14
  return [-1, 1].flatMap((k) => {
    const at: Vec = [X + Math.sin(a + k * 0.035) * r, snowAt(X + Math.sin(a) * r, Z + Math.cos(a) * r) + 0.05, Z + Math.cos(a + k * 0.035) * r], turn: Vec = [0, a + 0.4 + k * 0.14, k > 0 ? 0.3 : 0]
    const tan = dab('#9a6440', 0.6)
    return [
      place(paint(ball(3, 1, [0, 0.014, 0.012], [0.017, 0.014, 0.031]), tan), at, turn),
      place(paint(tube([[0, 0.012, -0.004], [0, 0.04, -0.006], [0, 0.056, -0.007]], (t) => 0.015 + 0.003 * smooth(0.8, 1, t), 4, 8), tan), at, turn),
      place(paint(ball(2, 1, [0, 0.057, -0.007], [0.0165, 0.006, 0.0165]), hex('#f3e3c6')), at, turn),
    ]
  })
}
