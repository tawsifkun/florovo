import * as THREE from 'three'
import { rng, SOIL_R } from '../../../../scene/util'
import { ball, clamp, dist, type Geo, hex, type Kit, mix, noise, place, sheet, slab, smooth, trim, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { TRACK, snowAt } from '../layout'
import { type Alive, clayOf, dab, drifts, glows, type Halo, halos, hoop, join, type Lamp, light, moods, puffs, Rig, snowPaint, turned, warmed, wood } from './parts'

const R = TRACK.r, TURN = Math.PI * 2, GAUGE = 0.052
/** The tunnel's middle and half its length, in radians round the bowl. Zero is the front, right is positive. */
const TUNNEL = { a: 2.12, half: 0.135 }

/** Height of the bed the sleepers lie on, all the way round: as level as the hill allows, and never under the snow. */
const N = 256
const BED = (() => {
  const raw = Array.from({ length: N }, (_, i) => {
    const s = Math.sin((i / N) * TURN), c = Math.cos((i / N) * TURN)
    return Math.max(...[-0.08, 0, 0.08].map((d) => snowAt(s * (R + d), c * (R + d))))
  })
  return raw.map((_, i) => {
    let sum = 0, all = 0
    for (let k = -14; k <= 14; k++) { const w = Math.exp(-((k / 7) ** 2)); sum += w * raw[(i + k + N) % N]!; all += w }
    return Math.max(sum / all, raw[i]! - 0.012) + 0.006
  })
})()
function bed(a: number) {
  const f = (((a / TURN) % 1) + 1) % 1 * N, i = Math.floor(f)
  return mix(BED[i % N]!, BED[(i + 1) % N]!, f - i)
}
/** Rails stand this far above the bed, and wheels run on them. */
const RAIL = 0.016
const at = (a: number, out: number, y: number): Vec => [Math.sin(a) * (R + out), y, Math.cos(a) * (R + out)]

export function train(kit: Kit): Alive {
  const parts: Geo[] = [], snow: Geo[] = []
  buildTrack(kit, parts, snow)
  buildTunnel(kit, parts, snow)
  drifts(kit, snow, [])
  kit.mesh(join(parts), clayOf(kit))

  const rig = new Rig(kit), cars: Car[] = [], shine: { bone: THREE.Bone; at: Vec }[] = []
  // From the front of the engine backwards, in world units along the track.
  cars.push(engine(kit, rig, shine), tender(kit, rig), ...[0, 1, 2].map((i) => carriage(kit, rig, i, shine)))
  let back = 0
  cars.forEach((c, i) => { back += i ? (cars[i - 1]!.long + c.long) / 2 + 0.03 : 0; c.back = back })
  rig.build(clayOf(kit, true))
  for (const c of cars) kit.ghost(new THREE.BoxGeometry(0.17, 0.26, c.long).translate(0, 0.13, 0).deleteAttribute('uv'), kit.blockers, c.root)

  // Halos follow their lamps: the corners share one centre, so only that is moved.
  const glow = halos(kit, shine.map((_, i): Halo => (i ? { at: [0, 0, 0], r: 0.13, power: 0.34 } : { at: [0, 0, 0], r: 0.3, power: 0.8, tint: '#ffc877' })))
  const where = glow.geometry.attributes.position as THREE.InterleavedBufferAttribute
  where.data.setUsage(THREE.DynamicDrawUsage)
  const cast = onTheSnow(kit, cars[2]!.back - cars[2]!.long / 2, cars[4]!.back + cars[4]!.long / 2, cars[0]!.long / 2)
  const smoke = puffs(kit, PUFFS, '#7f8cc0', '#ccd6f3')

  const mood = moods(), p = new THREE.Vector3()
  return {
    setMood: mood.set,
    tick(t) {
      mood.step(t)
      light.uTime.value = t
      light.uGlow.value = 1 + 0.03 * Math.sin(t * 1.1)
      light.uCast.value = 1
      // It takes the show slowly, so as not to miss any.
      const way = mood.going * SPEED + (t - mood.going) * SPEED * 0.45, a0 = START + way / R
      for (const { root, long, back, axles, rods } of cars) {
        const a = a0 - back / R, half = (long * 0.34) / R, y1 = bed(a + half), y0 = bed(a - half)
        root.position.set(Math.sin(a) * R, (y0 + y1) / 2 + RAIL + 0.004 + 0.0012 * Math.sin(way * 21 - back * 5), Math.cos(a) * R)
        root.rotation.set(-Math.atan2(y1 - y0, long * 0.68), a + Math.PI / 2, 0.006 * Math.sin(way * 9 - back * 4))
        for (const x of axles) x.rotation.x = way / (x.userData.r as number)
        rods?.forEach((rod, i) => {
          const q = way / WHEEL + (i ? Math.PI / 2 : 0)
          rod.position.y = WHEEL + 0.6 * WHEEL * Math.cos(q)
          rod.position.z = rod.userData.z + 0.6 * WHEEL * Math.sin(q)
        })
      }
      cast.value = a0
      const pos = where.data.array
      shine.forEach(({ bone, at }, i) => {
        // The bones hang straight on the town, so their own turn is all there is to add.
        p.set(...at).applyEuler(bone.rotation).add(bone.position)
        for (let k = 0; k < 4; k++) p.toArray(pos, (i * 4 + k) * where.data.stride)
      })
      where.data.needsUpdate = true
      for (let i = 0; i < PUFFS; i++) {
        // Each puff stays about where it left the funnel, so its place comes from where the engine was then.
        const cycle = t / LIFE + i / PUFFS, life = ((cycle % 1) + 1) % 1, a = a0 - (life * LIFE * SPEED * (1 - 0.55 * mood.k) - 0.13) / R
        const inside = Math.abs(Math.atan2(Math.sin(a - TUNNEL.a), Math.cos(a - TUNNEL.a))) < TUNNEL.half + 0.03
        const up = 0.3 + 0.85 * life ** 0.72, wob = Math.sin(i * 2.7 + Math.floor(cycle) * 1.3)
        smoke(i, Math.sin(a) * R + (0.1 * wob + 0.16) * life * life, bed(a) + up, Math.cos(a) * R + 0.07 * wob * life, 0.03 + 0.13 * life ** 0.8, inside ? 0 : 0.62 * smooth(0, 0.06, life) * smooth(1, 0.4, life))
      }
    },
  }
}

const SPEED = 0.42, START = 0.62, PUFFS = 14, LIFE = 5, WHEEL = 0.041
type Car = { root: THREE.Bone; long: number; back: number; axles: THREE.Bone[]; rods?: THREE.Bone[] }

// ---------------------------------------------------------------- the line

/** Height of the ground across the line, `out` from its middle: the bed, a ploughed ridge on either side, and the snow beyond. */
function across(a: number, out: number) {
  const x = Math.sin(a) * (R + out), z = Math.cos(a) * (R + out), d = Math.abs(out), far = snowAt(x, z) - 0.012
  const ridge = 0.03 * Math.exp(-(((d - 0.142) / 0.026) ** 2)) * (0.7 + 0.9 * noise(x * 9 + 4, z * 9))
  return mix(bed(a) + ridge + 0.006 * noise(x * 24, z * 24), far, smooth(0.15, out > 0 ? 0.3 : 0.24, d))
}

function buildTrack(kit: Kit, parts: Geo[], snow: Geo[]) {
  const segs = kit.high ? 200 : 110, rand = rng(1900)
  const cut = kit.high ? [-0.24, -0.185, -0.155, -0.135, -0.112, -0.05, 0.05, 0.112, 0.135, 0.155, 0.2, 0.25, 0.3] : [-0.24, -0.17, -0.138, -0.098, 0.098, 0.138, 0.19, 0.3]
  snow.push(paint(sheet(segs, cut.length - 1, (u, v) => {
    const out = cut[cut.length - 1 - Math.round(v * (cut.length - 1))]!, a = u * TURN
    return at(a, Math.min(out, SOIL_R + 0.03 - R), across(a, out))
  }), (x, y, z, n, c) => {
    snowPaint(x, y, z, n, c)
    // Trodden and a little sooty between the rails.
    c.lerp(hex('#8f9fd0'), 0.55 * smooth(0.1, 0.06, Math.abs(dist(x, z) - R)))
  }))
  for (const k of [-1, 1]) parts.push(paint(sheet(segs, 3, (u, v) => {
    const a = u * TURN, [dx, dy] = [[0.0042, 0], [0.0036, 1], [-0.0036, 1], [-0.0042, 0]][Math.round(v * 3)]!
    return at(a, k * GAUGE + dx!, bed(a) + dy! * RAIL)
  }), (_x, _y, _z, n, c) => { c.set('#59627e').lerp(hex('#cfdaf2'), smooth(0.3, 0.9, n.y)) }))
  // Sleepers, some of them all but gone under the snow.
  const n = kit.high ? 132 : 84, tie = wood('#57402f', '#9a765a')
  for (let i = 0; i < n; i++) {
    const a = ((i + (rand() - 0.5) * 0.2) / n) * TURN, sunk = rand() ** 2 * 0.014
    parts.push(place(paint(slab([[-0.094, 0], [0.094, 0], [0.09, 0.016], [-0.09, 0.016]], 0.036, 0.03), tie), at(a, 0, bed(a) - 0.004 - sunk), [0, a + Math.PI / 2, (rand() - 0.5) * 0.05]))
  }
  // Small heaps the wind has left across it.
  for (let i = 0; i < (kit.high ? 46 : 26); i++) {
    const a = rand() * TURN, out = (rand() - 0.5) * 0.17, s = 0.02 + rand() * 0.03
    snow.push(place(paint(trim(ball(2, 1), (_x, y) => y > -0.4), snowPaint), at(a, out, bed(a) + 0.003), [0, a + rand(), 0], [s * 1.5, 0.008 + rand() * 0.008, s]))
  }
}

/** Two stone mouths with a snowdrift for a roof. */
function buildTunnel(kit: Kit, parts: Geo[], snow: Geo[]) {
  const { a: mid, half } = TUNNEL, inner = 0.118, tall = 0.21, rand = rng(64)
  /** A point of an arch: straight sides, then half a circle. `t` runs from the bowl's side over the top to the town's. */
  const arch = (t: number, grow: number): [number, number] => {
    const w = inner + grow, straight = tall / (tall + w * 1.35)
    if (t < straight * 0.5) return [w, (t / (straight * 0.5)) * tall]
    if (t > 1 - straight * 0.5) return [-w, ((1 - t) / (straight * 0.5)) * tall]
    const q = ((t - straight * 0.5) / (1 - straight)) * Math.PI
    return [Math.cos(q) * w, tall + Math.sin(q) * w * 0.92]
  }
  const nu = kit.high ? 14 : 9, nv = kit.high ? 16 : 11
  const vault = (grow: (t: number, s: number) => number, sign: number) => sheet(nu, nv, (u, v) => {
    const s = u * 2 - 1, a = mid + sign * s * half, t = v, [out, y] = arch(t, grow(t, s))
    return at(a, out, bed(a) - 0.02 + y)
  })
  // Inside it is dark; outside the snow lies thick on top and slides down the sides.
  parts.push(paint(vault(() => 0, -1), (_x, y, _z, _n, c) => { c.set('#141a35').lerp(hex('#2c3560'), smooth(0.4, 0.15, y)) }))
  const hill = vault((t, s) => {
    const top = Math.sin(t * Math.PI), lumps = 0.05 * (noise(s * 3.1 + 7, t * 6) - 0.4)
    return 0.05 + (0.075 * (1 - 0.35 * s ** 4)) * top ** 0.7 + lumps * (1 - s ** 6) + 0.13 * (1 - top) ** 2 * (1 - 0.6 * s ** 4)
  }, 1)
  snow.push(paint(hill, snowPaint))
  const grey = hex('#8c93ad'), pale = hex('#c3c8d8')
  for (const end of [-1, 1]) {
    const a = mid + end * (half + 0.006), n = 13
    for (let i = 0; i < n; i++) {
      const [out, y] = arch((i + 0.5) / n, 0.031), [o2, y2] = arch((i + 0.62) / n, 0.031), lean = Math.atan2(y2 - y, o2 - out), size = 0.031 + rand() * 0.004, tone = rand(), key = i === 6
      parts.push(place(paint(slab([[-0.029, -size], [0.029, -size], [0.031, size + (key ? 0.012 : 0)], [-0.031, size + (key ? 0.012 : 0)]], 0.05 + rand() * 0.012 + (key ? 0.012 : 0), 0.07), (x, sy, z, m, c) => {
        c.copy(grey).lerp(pale, clamp(tone * 0.6 + m.y * 0.3 + noise(x * 60 + tone * 9, sy * 60 + z * 40) * 0.4))
      }), at(a, out, bed(a) - 0.02 + y), [0, a + Math.PI, 0]))
      place(parts.at(-1)!, [0, 0, 0])
      turnStone(parts.at(-1)!, at(a, out, bed(a) - 0.02 + y), a, -lean + Math.PI)
    }
    // Snow along the top of the arch.
    snow.push(paint(tube([0.27, 0.36, 0.45, 0.55, 0.64, 0.73].map((t) => { const [out, y] = arch(t, 0.069); return at(a, out, bed(a) - 0.02 + y) }), (t) => 0.004 + 0.03 * Math.sin(t * Math.PI) ** 0.6 * (0.8 + 0.5 * noise(t * 7 + end * 3, 2)), kit.high ? 12 : 8, kit.high ? 7 : 5), snowPaint))
  }
}
/** Turns a stone of the arch about the line it stands across. */
function turnStone(g: Geo, about: Vec, a: number, by: number) {
  g.applyMatrix4(new THREE.Matrix4().makeTranslation(...about).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), by)).multiply(new THREE.Matrix4().makeTranslation(-about[0], -about[1], -about[2])))
}

/** Light from the windows on either side of the line, and from the lantern out in front. It slides over the snow with the train. */
function onTheSnow(kit: Kit, from: number, to: number, nose: number) {
  const segs = kit.high ? 180 : 110, wide = [-0.52, -0.38, -0.24, -0.15, -0.11, 0.11, 0.15, 0.21, 0.27, 0.34], uAt = { value: 0 }
  const g = sheet(segs, wide.length - 1, (u, v) => {
    const out = wide[wide.length - 1 - Math.round(v * (wide.length - 1))]!, a = u * TURN
    return at(a, out, Math.max(across(a, out), snowAt(Math.sin(a) * (R + out), Math.cos(a) * (R + out))) + 0.005)
  })
  const own = new Float32Array(g.attributes.position!.count * 2)
  for (let i = 0; i < own.length / 2; i++) own.set([((i % (segs + 1)) / segs) * TURN, wide[wide.length - 1 - Math.floor(i / (segs + 1))]!], i * 2)
  g.setAttribute('own', new THREE.BufferAttribute(own, 2))
  g.deleteAttribute('normal')
  const m = kit.mesh(g, kit.keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10, uniforms: { uAt, uGlow: light.uGlow },
    vertexShader: 'attribute vec2 own; varying vec2 vOwn; void main() { vOwn = own; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uAt; uniform float uGlow; varying vec2 vOwn;
      void main() {
        // How far behind the middle of the engine, along the line. Negative is in front.
        float d = mod(uAt - vOwn.x + 3.14159, 6.28319) - 3.14159; d *= ${R.toFixed(3)};
        float side = abs(vOwn.y), panes = 0.88 + 0.12 * cos((d - ${from.toFixed(3)}) * 6.2832 / 0.098 );
        float windows = smoothstep(${(from - 0.14).toFixed(3)}, ${(from + 0.05).toFixed(3)}, d) * smoothstep(${(to + 0.14).toFixed(3)}, ${(to - 0.05).toFixed(3)}, d) * smoothstep(0.09, 0.14, side) * pow(max(0.0, 1.0 - (side - 0.1) / 0.4), 2.0) * mix(panes, 1.0, smoothstep(0.12, 0.32, side));
        float ahead = -d - ${nose.toFixed(3)}, cone = 0.055 + 0.2 * max(0.0, ahead);
        float beam = smoothstep(0.0, 0.1, ahead) * pow(max(0.0, 1.0 - ahead / 1.15), 1.4) * exp(-pow(vOwn.y / cone, 2.0));
        gl_FragColor = vec4(mix(vec3(1.0, 0.7, 0.4), vec3(1.0, 0.84, 0.56), beam), min(0.9, (windows * 0.78 + beam * 0.85) * uGlow));
      }`,
  })), { cast: false, receive: false })
  m.renderOrder = 1
  m.frustumCulled = false
  return uAt
}

// ---------------------------------------------------------------- the train

const GREEN = '#2f6d5c', RED = '#b93a37', IRON = '#2a2b3c', BRASS = '#e8b04b', CREAM = '#f3e4c4'
/** Along +z instead of up. */
const lying = (g: Geo, at: Vec) => place(g, at, [Math.PI / 2, 0, 0])
const brass = (kit: Kit, z: number, y: number, r: number, thick = 0.0055) => lying(paint(hoop(r, thick, [0, 0, 0], kit.high ? 18 : 11, kit.high ? 5 : 3), dab(BRASS, 0.6)), [0, y, z])

/** A pair of wheels on their axle, turning together. */
function wheels(kit: Kit, rig: Rig, root: THREE.Bone, z: number, r: number, tone: string, spokes = 6) {
  if (!kit.high) spokes = 4
  const bone = rig.bone([0, r, z], root), list: Geo[] = []
  bone.userData.r = r
  for (const k of [-1, 1]) {
    const x = k * (GAUGE + 0.004), side = (g: Geo) => place(g, [x, 0, 0], [0, 0, Math.PI / 2])
    list.push(side(paint(hoop(r * 0.86, r * 0.17, [0, 0, 0], kit.high ? 16 : 9, kit.high ? 4 : 3), dab(tone, 0.7))), side(paint(ball(kit.high ? 2 : 1, 1, [0, 0, 0], [r * 0.26, 0.011, r * 0.26]), BRASS)))
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TURN
      list.push(paint(tube([[x, 0, 0], [x, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45], [x, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86]], () => r * 0.085, 1, 4), tone))
    }
  }
  rig.hang(join(list), bone)
  return bone
}

function engine(kit: Kit, rig: Rig, shine: { bone: THREE.Bone; at: Vec }[]): Car {
  const root = rig.bone(), W = kit.high ? 18 : 11, y = 0.122, r = 0.058, parts: Geo[] = [], green = dab(GREEN, 0.62), iron = dab(IRON, 0.7)
  const lamp: Vec = [0, 0.196, 0.226], lamps: Lamp[] = [{ at: [0, 0.196, 0.262], power: 1.5, reach: 0.14 }, { at: [0, 0.17, -0.11], power: 0.9, reach: 0.13 }]
  // Frame, boiler with its bands, and the round door in front.
  parts.push(place(paint(slab([[-0.052, 0], [0.052, 0], [0.052, 0.026], [-0.052, 0.026]], 0.43, 0.02), iron), [0, 0.047, 0]))
  parts.push(place(paint(slab([[-0.072, 0], [0.072, 0], [0.072, 0.012], [-0.072, 0.012]], 0.44, 0.03), dab(RED, 0.7)), [0, 0.07, 0]))
  parts.push(lying(paint(turned(W, [[r, -0.1], [r * 1.01, 0], [r, 0.13]]), green), [0, y, 0.03]))
  parts.push(lying(paint(turned(W, [[r * 1.0, 0.13], [r * 1.07, 0.134], [r * 1.07, 0.176], [r * 0.98, 0.186], [r * 0.6, 0.194], [0, 0.198]]), iron), [0, y, 0.03]))
  for (const z of [-0.03, 0.05, 0.125]) parts.push(brass(kit, z + 0.03, y, r))
  parts.push(brass(kit, 0.212, y, r * 0.74, 0.0045), paint(ball(2, 0.0075, [0, y, 0.236]), BRASS))
  // Funnel, dome and whistle.
  parts.push(place(paint(turned(kit.high ? 14 : 9, [[0.027, 0], [0.021, 0.014], [0.019, 0.04], [0.024, 0.066], [0.034, 0.088], [0.0345, 0.096], [0.027, 0.099], [0.017, 0.09], [0, 0.086]]), iron), [0, y + r - 0.008, 0.156]))
  parts.push(paint(hoop(0.034, 0.0048, [0, y + r + 0.083, 0.156], kit.high ? 16 : 10, 4), dab(BRASS, 0.6)))
  parts.push(place(paint(turned(kit.high ? 14 : 9, [[0.031, 0], [0.026, 0.01], [0.0255, 0.026], [0.019, 0.04], [0.008, 0.046], [0, 0.047]]), dab(BRASS, 0.55)), [0, y + r - 0.008, 0.055]))
  parts.push(paint(tube([[0.014, y + r - 0.01, -0.012], [0.014, y + r + 0.016, -0.012], [0.014, y + r + 0.03, -0.012]], (t) => (t > 0.6 ? 0.0062 : 0.0036), 4, 6), dab(BRASS, 0.6)))
  // The cab: a front with two round windows, open sides lit from the firebox, and a roof with its own snow.
  const wall = green
  for (const z of [-0.075, -0.19]) parts.push(place(paint(slab([[-0.073, 0], [0.073, 0], [0.073, 0.135], [0.04, 0.152], [-0.04, 0.152], [-0.073, 0.135]], 0.012, 0.02), wall), [0, 0.08, z]))
  for (const k of [-1, 1]) {
    parts.push(place(paint(slab([[-0.062, 0], [0.062, 0], [0.062, 0.062], [-0.062, 0.062]], 0.012, 0.03), wall), [k * 0.071, 0.08, -0.133], [0, Math.PI / 2, 0]))
    parts.push(place(glows(paint(slab([[-0.048, 0], [0.048, 0], [0.048, 0.07], [-0.048, 0.07]], 0.006, 0.02), '#ffae4f'), 1.0), [k * 0.066, 0.14, -0.133], [0, Math.PI / 2, 0]))
    parts.push(place(paint(tube([[0, 0, 0], [0, 0.035, 0], [0, 0.07, 0]], () => 0.005, 1, 5), wall), [k * 0.071, 0.14, -0.133]))
    parts.push(place(glows(paint(ball(2, 1), '#ffc068'), 1.2), [k * 0.047, 0.196, -0.068], [0, 0, 0], [0.0165, 0.0165, 0.004]), lying(paint(hoop(0.0175, 0.0035, [0, 0, 0], 10, 3), BRASS), [k * 0.047, 0.196, -0.068]))
  }
  parts.push(...roof(kit, 0.166, 0.15, 0.24, -0.133, '#3b3f58', 5))
  // A plough in front, and the buffer beam.
  parts.push(place(paint(slab([[-0.078, 0], [0.078, 0], [0.078, 0.026], [-0.078, 0.026]], 0.018, 0.04), dab(RED, 0.7)), [0, 0.054, 0.222]))
  const plough = sheet(6, 3, (u, v) => { const s = u * 2 - 1; return [s * mix(0.074, 0.06, v), mix(0.008, 0.056, v), 0.228 + (1 - s * s) * mix(0.052, 0.02, v)] })
  parts.push(paint(plough, dab(RED, 0.6)))
  // Cylinders low at the front.
  for (const k of [-1, 1]) parts.push(lying(paint(turned(8, [[0, -0.034], [0.018, -0.034], [0.019, -0.03], [0.019, 0.03], [0.018, 0.034], [0, 0.034]]), dab(RED, 0.7)), [k * 0.077, 0.055, 0.158]))
  // The lantern.
  parts.push(place(paint(slab([[-0.018, 0], [0.018, 0], [0.018, 0.036], [0, 0.046], [-0.018, 0.036]], 0.026, 0.05), dab(BRASS, 0.55)), [0, 0.177, 0.21]))
  parts.push(place(glows(paint(ball(3, 1), '#ffe3ad'), 2.2), [lamp[0], lamp[1], lamp[2] - 0.001], [0, 0, 0], [0.0145, 0.0145, 0.006]))
  parts.push(place(paint(trim(ball(3, 1), (_x, sy) => sy > -0.2), snowPaint), [0, 0.182, -0.022], [0, 0, 0], [0.03, 0.013, 0.04]))
  rig.hang(warmed(join(parts), lamps, 0.4), root)

  const axles = [wheels(kit, rig, root, 0.085, WHEEL, RED), wheels(kit, rig, root, -0.02, WHEEL, RED), wheels(kit, rig, root, -0.135, WHEEL, RED), wheels(kit, rig, root, 0.175, 0.024, RED, 5)]
  const rods = [-1, 1].map((k) => {
    const rod = rig.bone([k * (GAUGE + 0.017), WHEEL, 0], root)
    rod.userData.z = 0
    rig.hang(paint(tube([[0, 0, -0.145], [0, 0, -0.02], [0, 0, 0.095]], () => 0.0055, 2, 5), '#c9d2e4'), rod)
    return rod
  })
  shine.push({ bone: root, at: [0, 0.196, 0.245] }, { bone: root, at: [0, 0.18, -0.13] })
  return { root, long: 0.47, back: 0, axles, rods }
}

function tender(kit: Kit, rig: Rig): Car {
  const root = rig.bone(), parts: Geo[] = [], rand = rng(9), green = dab(GREEN, 0.62)
  parts.push(place(paint(slab([[-0.052, 0], [0.052, 0], [0.052, 0.024], [-0.052, 0.024]], 0.23, 0.02), dab(IRON, 0.7)), [0, 0.04, 0]))
  parts.push(place(paint(slab([[-0.07, 0], [0.07, 0], [0.076, 0.082], [-0.076, 0.082]], 0.215, 0.03), green), [0, 0.063, 0]))
  parts.push(place(paint(slab([[-0.0725, 0], [0.0725, 0], [0.0735, 0.008], [-0.0735, 0.008]], 0.222, 0.01), dab(BRASS, 0.7)), [0, 0.082, 0]))
  for (let i = 0; i < 16; i++) {
    const s = 0.017 + rand() * 0.012, x = (rand() - 0.5) * 0.105, z = (rand() - 0.5) * 0.165
    parts.push(place(paint(ball(1, s), i % 5 ? '#1c1a24' : '#343244'), [x, 0.142 + 0.018 * (1 - Math.abs(z) * 9) + rand() * 0.008, z], [rand() * 3, rand() * 3, 0]))
  }
  parts.push(place(paint(trim(ball(3, 1), (_x, y) => y > -0.3), snowPaint), [0.02, 0.158, -0.04], [0, 0.4, 0], [0.042, 0.016, 0.05]))
  parts.push(coupling(0.12))
  rig.hang(join(parts), root)
  return { root, long: 0.23, back: 0, axles: [wheels(kit, rig, root, 0.062, 0.028, RED, 5), wheels(kit, rig, root, -0.062, 0.028, RED, 5)] }
}

const coupling = (z: number) => paint(tube([[0, 0.05, z - 0.02], [0, 0.047, z + 0.015], [0, 0.05, z + 0.05]], () => 0.007, 2, 5), IRON)

function carriage(kit: Kit, rig: Rig, i: number, shine: { bone: THREE.Bone; at: Vec }[]): Car {
  const root = rig.bone(), long = 0.41, parts: Geo[] = [], red = dab(RED, 0.62), cream = dab(CREAM, 0.86), rand = rng(40 + i)
  parts.push(place(paint(slab([[-0.052, 0], [0.052, 0], [0.052, 0.022], [-0.052, 0.022]], long - 0.03, 0.02), dab(IRON, 0.7)), [0, 0.038, 0]))
  // Red below, a cream band for the windows, a thin gold line between.
  parts.push(place(paint(slab([[-0.066, 0], [0.066, 0], [0.076, 0.014], [0.077, 0.066], [-0.077, 0.066], [-0.076, 0.014]], long, 0.024), red), [0, 0.056, 0]))
  parts.push(place(paint(slab([[-0.0785, 0], [0.0785, 0], [0.0785, 0.007], [-0.0785, 0.007]], long + 0.004, 0.01), dab(BRASS, 0.7)), [0, 0.117, 0]))
  parts.push(place(paint(slab([[-0.075, 0], [0.075, 0], [0.074, 0.08], [-0.074, 0.08]], long - 0.004, 0.02), cream), [0, 0.123, 0]))
  // Four windows a side, and somebody in most of them.
  const n = 4, step = 0.098, f = kit.high ? 2 : 1
  for (const k of [-1, 1]) for (let w = 0; w < n; w++) {
    const z = (w - (n - 1) / 2) * step, turn = k * Math.PI / 2
    const corner: [number, number][] = [[-0.031, 0.004], [-0.027, 0], [0.027, 0], [0.031, 0.004], [0.031, 0.044], [0.021, 0.056], [-0.021, 0.056], [-0.031, 0.044]]
    parts.push(place(glows(paint(slab(corner, 0.006, 0.02), (_x, y, _z, _n, c) => { c.set('#ffb650').lerp(hex('#ff8f35'), smooth(0.03, 0.06, y)) }), (_x, y) => mix(1.35, 0.95, smooth(0.0, 0.056, y))), [k * 0.0745, 0.134, z], [0, turn, 0]))
    if (rand() > 0.3) {
      const s = 0.8 + rand() * 0.3, off = (rand() - 0.5) * 0.016
      parts.push(...[ball(f, 1, [off, 0.004 * s, 0.0035], [0.0155 * s, 0.0145 * s, 0.0012]), ball(f, 1, [off, 0.0245 * s, 0.0035], [0.0095 * s, 0.0105 * s, 0.0012])].map((g) => place(glows(paint(g, '#8a3f22'), 0.3), [k * 0.0745, 0.134, z], [0, turn, 0])))
    }
  }
  // A lit door at the end, seen as it passes.
  for (const k of [-1, 1]) parts.push(place(glows(paint(slab([[-0.018, 0], [0.018, 0], [0.018, 0.05], [-0.018, 0.05]], 0.005, 0.02), '#ffb65a'), 0.95), [0, 0.136, k * (long / 2 + 0.0005)]))
  parts.push(...roof(kit, 0.17, long + 0.024, 0.202, 0, '#4a4f6b', i), coupling(long / 2 + 0.01))
  rig.hang(join(parts), root)
  for (const z of [-0.105, 0.105]) for (const k of [-1, 1]) shine.push({ bone: root, at: [k * 0.085, 0.155, z] })
  return { root, long, back: 0, axles: [wheels(kit, rig, root, 0.13, 0.026, IRON, 5), wheels(kit, rig, root, -0.13, 0.026, IRON, 5)] }
}

/** A curved roof with a pillow of snow on it. */
function roof(kit: Kit, wide: number, long: number, y: number, z: number, tone: string, seed: number): Geo[] {
  const bow = (s: number) => 0.024 * (1 - s * s), n = kit.high ? 8 : 6, m = kit.high ? 12 : 7, outline: [number, number][] = [[-wide / 2, -0.004], [wide / 2, -0.004]]
  for (let i = 0; i <= n; i++) { const s = 1 - (i / n) * 2; outline.push([(s * wide) / 2, 0.006 + bow(s)]) }
  const cap = sheet(n + 2, m + 2, (u, v) => {
    const s = clamp((u * (n + 2) - 1) / n) * 2 - 1, t = clamp((v * (m + 2) - 1) / m) * 2 - 1, rim = u === 0 || u === 1 || v === 0 || v === 1
    const wander = 0.9 + 0.09 * Math.sin(t * 5 + seed * 2) + 0.05 * Math.sin(t * 11 + seed), px = (s * wide * 0.5) * wander
    const thick = 0.004 + 0.024 * (1 - s ** 4) * (1 - t ** 8) * (0.75 + 0.6 * noise(t * 2.4 + seed * 3, s * 1.2 + 4))
    return [px, bow(px / (wide / 2)) + (rim ? 0.002 : 0.005 + thick), z + (1 - v * 2) * long * 0.495]
  })
  return [place(paint(slab(outline, long, 0.012), dab(tone, 0.6)), [0, y, z]), place(paint(cap, snowPaint), [0, y, 0])]
}
