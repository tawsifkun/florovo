import * as THREE from 'three'
import { ball, clamp, dist, type Geo, hex, type Kit, merge, mix, place, tube, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import { blanket, stuff } from './ground'
import { LAMPS, snowAt } from './layout'

/** Something that shines on what is near it. A window only shines the way it faces, a lamp all round. */
export type Light = { at: Vec; dir?: Vec; power: number; /** It comes on with this many gifts. Below 0 it always is. */ order: number }
export const ALWAYS = -9
/** The colour of windows and lamps, in the light itself. */
const HONEY = hex('#ffbe5c')

/** What the shaders share: how many gifts' worth of windows are lit, and the time. */
export function lit(kit: Kit) {
  return kit.paints.get('lit', () => ({ uLit: { value: 0 }, uClock: { value: 0 }, dispose() {} }))
}

/**
 * Works out how much lamplight reaches every corner of a geometry and stores it, so night costs nothing to draw. The two
 * nearest windows keep their own order, and light up what is round them when they come on. `snow` marks it as snow.
 */
export function shine(g: Geo, snow: number, lights: readonly Light[] = []): Geo {
  const p = g.attributes.position!.array, n = g.attributes.normal!.array, count = p.length / 3
  const base = new Float32Array(count * 2), two = new Float32Array(count * 4)
  g.computeBoundingSphere()
  const { center, radius } = g.boundingSphere!
  // Laid out flat: this loop runs millions of times while a town is built.
  const near = lights.filter(({ at, dir }) => {
    const x = center.x - at[0], y = center.y - at[1], z = center.z - at[2]
    return dist(x, y, z) < radius + (dir ? 0.9 : 1.15) && (!dir || x * dir[0] + y * dir[1] + z * dir[2] > -radius)
  }), S = 9
  const f = Float64Array.from(near.flatMap((l) => [...l.at, ...(l.dir ?? [0, 0, 0]), l.dir ? 0.81 : 1.32, l.power, l.order])), end = near.length * S
  // Corners that follow one another are close together, so each handful first asks which lights can reach it at all.
  const HANDFUL = 48, close = new Int32Array(near.length)
  let some = 0
  for (let i = 0; i < count; i++) {
    if (i % HANDFUL === 0) {
      let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity
      for (let q = i * 3, last = Math.min(count, i + HANDFUL) * 3; q < last; q += 3) {
        const x = p[q]!, y = p[q + 1]!, z = p[q + 2]!
        if (x < ax) ax = x
        if (x > bx) bx = x
        if (y < ay) ay = y
        if (y > by) by = y
        if (z < az) az = z
        if (z > bz) bz = z
      }
      some = 0
      for (let k = 0; k < end; k += S) {
        const x = f[k]!, y = f[k + 1]!, z = f[k + 2]!, dx = x < ax ? ax - x : x > bx ? x - bx : 0, dy = y < ay ? ay - y : y > by ? y - by : 0, dz = z < az ? az - z : z > bz ? z - bz : 0
        if (dx * dx + dy * dy + dz * dz < f[k + 6]! * 1.001) close[some++] = k
      }
    }
    const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!, nx = n[i * 3]!, ny = n[i * 3 + 1]!, nz = n[i * 3 + 2]!
    let always = 0, a = 0, ao = 0, b = 0, bo = 0
    for (let q = 0; q < some; q++) {
      const k = close[q]!, dx = f[k]! - x, dy = f[k + 1]! - y, dz = f[k + 2]! - z, d2 = dx * dx + dy * dy + dz * dz, far = f[k + 6]!
      if (d2 >= far) continue
      const one = 1 / (Math.sqrt(d2) + 1e-6), lx = f[k + 3]!, lz = f[k + 5]!
      let out = 1
      if (lx || lz) {
        out = -(lx * dx + f[k + 4]! * dy + lz * dz) * one
        if (out <= 0) continue
        out = Math.sqrt(out)
      }
      // Half wrapped round, the way light creeps through snow.
      const face = (nx * dx + ny * dy + nz * dz) * one * 0.7 + 0.3
      if (face <= 0) continue
      const fade = 1 - d2 / far, e = (out * face * f[k + 7]! * fade * fade) / (1 + d2 / 0.09), order = f[k + 8]!
      if (order < 0) always += e
      else if (e > a) { b = a; bo = ao; a = e; ao = order } else if (e > b) { b = e; bo = order }
    }
    base[i * 2] = always
    base[i * 2 + 1] = snow
    two[i * 4] = a
    two[i * 4 + 1] = ao
    two[i * 4 + 2] = b
    two[i * 4 + 3] = bo
  }
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 2))
  g.setAttribute('aLit', new THREE.BufferAttribute(two, 4))
  return g
}

/** Window glass. `aPane` is the place on the pane (-1 to 1 both ways), the order it lights in, and a number of its own. */
export function glass(kit: Kit) {
  return kit.paints.get('glass', () => {
    const m = new THREE.MeshStandardMaterial({ color: '#1c2f5e', roughness: 0.16, envMapIntensity: 1.6 })
    const { uLit, uClock } = lit(kit)
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uLit, uClock })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPane;\nvarying vec4 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLit;\nuniform float uClock;\nvarying vec4 vPane;')
        .replace('#include <emissivemap_fragment>', `
        float on = vPane.z < 0.0 ? 1.0 : smoothstep(vPane.z, vPane.z + 1.0, uLit);
        // A lamp stands low in the room; the corners stay deeper.
        vec2 lamp = vPane.xy - vec2(0.3 * sin(vPane.w * 40.0), -0.3);
        float near = 1.0 - clamp(dot(lamp, lamp) * 0.42, 0.0, 1.0);
        float flame = 1.0 + 0.035 * sin(uClock * (1.1 + vPane.w) + vPane.w * 30.0);
        vec3 room = mix(vec3(0.95, 0.3, 0.045), vec3(1.25, 0.72, 0.24), near) * (0.72 + 0.62 * near) * flame * (0.92 + 0.16 * vPane.w);
        diffuseColor.rgb *= 1.0 - 0.9 * on;
        // Dark panes hold a little of the sky.
        totalEmissiveRadiance += mix(vec3(0.035, 0.07, 0.17) * (0.5 + 0.5 * vPane.y), room, on);`)
    }
    m.customProgramCacheKey = () => 'glass'
    return m
  })
}

/** A pane facing +z with its middle at the origin. `arch` rounds the top. Its order is filled in later. */
export function pane(w: number, h: number, arch = 0, seed = 0.5): Geo {
  const cols = arch ? 8 : 1, pos: number[] = [], own: number[] = [], idx: number[] = []
  for (let i = 0; i <= cols; i++) {
    const u = (i / cols) * 2 - 1, top = h / 2 - arch * (1 - Math.sqrt(Math.max(0, 1 - u * u)))
    pos.push((u * w) / 2, -h / 2, 0, (u * w) / 2, top, 0)
    own.push(u, -1, ALWAYS, seed, u, (top / h) * 2, ALWAYS, seed)
    if (i < cols) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  g.setAttribute('aPane', new THREE.BufferAttribute(Float32Array.from(own), 4))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  return g
}
export function setOrder(g: Geo, order: number) {
  const a = g.attributes.aPane!
  for (let i = 0; i < a.count; i++) a.setZ(i, order)
}

/** The soft air round something bright. `dir` is where it faces; without one it can be seen from anywhere. `beat` above 0 makes it breathe. */
export type Halo = { at: Vec; size: number; power: number; order: number; dir?: Vec; colour?: THREE.Color; beat?: number }
export function buildHalos(kit: Kit, halos: readonly Halo[]) {
  const n = halos.length * 4, at = new Float32Array(n * 3), dir = new Float32Array(n * 3), tint = new Float32Array(n * 3), corner = new Float32Array(n * 2), own = new Float32Array(n * 4), idx: number[] = []
  halos.forEach((h, i) => {
    const c = h.colour ?? HONEY
    ;([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).forEach(([x, y], k) => {
      const v = i * 4 + k
      at.set(h.at, v * 3)
      if (h.dir) dir.set(h.dir, v * 3)
      c.toArray(tint, v * 3)
      corner.set([x, y], v * 2)
      own.set([h.size, h.power, h.order, h.beat ?? 0], v * 4)
    })
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const g = new THREE.BufferGeometry()
  for (const [name, a, size] of [['position', at, 3], ['aDir', dir, 3], ['aTint', tint, 3], ['corner', corner, 2], ['aOwn', own, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, size))
  g.setIndex(idx)
  const { uLit, uClock } = lit(kit)
  const mat = kit.paints.get('haze', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLit, uClock },
    vertexShader: `attribute vec2 corner; attribute vec3 aDir; attribute vec3 aTint; attribute vec4 aOwn; uniform float uLit; uniform float uClock; varying vec2 vC; varying vec3 vTint;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        float on = aOwn.z < 0.0 ? 1.0 : smoothstep(aOwn.z, aOwn.z + 1.0, uLit);
        if (dot(aDir, aDir) > 0.0) on *= smoothstep(0.0, 0.6, dot(normalize(normalMatrix * aDir), normalize(-p.xyz)));
        if (aOwn.w > 0.0) on *= 0.62 + 0.38 * sin(uClock * (0.5 + fract(aOwn.w * 7.3) * 0.6) + aOwn.w * 40.0);
        vC = corner; vTint = aTint * aOwn.y * on;
        p.xy += corner * aOwn.x * step(0.004, on);
        p.xyz -= normalize(p.xyz) * min(0.16, aOwn.x * 0.4);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec2 vC; varying vec3 vTint;
      void main() { float a = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(pow(vTint, vec3(0.6)), a * a * (0.35 + 0.65 * a) * 0.55); }`,
  }))
  const mesh = kit.mesh(g, mat, { cast: false, receive: false })
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

const HEAD = 0.6
/** The lampposts' light, which falls on everything around whatever the town looks like. */
export const LAMPLIGHT: readonly Light[] = LAMPS.map((l) => ({ at: [l.x, snowAt(l.x, l.z) + HEAD, l.z], power: 8, order: ALWAYS }))

const iron = (x: number, y: number, z: number, n: THREE.Vector3, c: THREE.Color) => { c.set('#2c3350').lerp(hex('#5d6a94'), clamp(0.35 + 0.4 * n.y + 0.25 * n.z + 0.06 * Math.sin(x * 90 + y * 40 + z * 70))) }

export function buildLamps(kit: Kit) {
  const solid: Geo[] = [], panes: Geo[] = [], halos: Halo[] = [], sides = kit.high ? 8 : 6
  LAMPS.forEach((l, i) => {
    const g = snowAt(l.x, l.z), lean = (i % 2 ? 1 : -1) * 0.012, yaw = i * 1.1 + 0.3
    const own: Geo[] = [], ring = (y: number, r: number, h: number) => paint(tube([[0, y - h, 0], [0, y, 0], [0, y + h, 0]], (t) => r * (1 - 0.5 * (2 * t - 1) ** 2), 4, sides), iron)
    own.push(paint(tube([[0, -0.1, 0], [lean, 0.2, 0], [0, HEAD - 0.09, 0]], (t) => 0.018 + 0.03 * Math.exp(-t * 9), kit.high ? 9 : 6, sides), iron))
    own.push(ring(0.17, 0.034, 0.018), ring(HEAD - 0.1, 0.042, 0.016), ring(HEAD - 0.075, 0.056, 0.012))
    // Four slim corners, a little hipped roof and its knob.
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + Math.PI / 4, s = Math.sin(a), c = Math.cos(a)
      own.push(paint(tube([[s * 0.05, HEAD - 0.07, c * 0.05], [s * 0.062, HEAD, c * 0.062], [s * 0.076, HEAD + 0.075, c * 0.076]], () => 0.007, 2, 4), iron))
    }
    own.push(paint(place(tube([[0, 0, 0], [0, 0.03, 0], [0, 0.075, 0]], (t) => mix(0.108, 0.018, t), 3, 4), [0, HEAD + 0.07, 0], [0, 0, 0]), iron))
    const cap = blanket(8, 8, (s, t) => {
      const r = Math.max(Math.abs(s), Math.abs(t))
      return [s * 0.072, HEAD + 0.142 - r * 0.052, t * 0.072]
    }, () => 0.026)
    const turn: Vec = [0, yaw, 0], at: Vec = [l.x, g, l.z]
    solid.push(...own.map((o) => shine(place(o, at, turn), 0, LAMPLIGHT)), shine(place(cap, at, turn), 1))
    for (let k = 0; k < 4; k++) panes.push(place(place(pane(0.094, 0.13, 0, 0.35 + i * 0.1), [0, HEAD + 0.003, 0.047], [0.13, 0, 0]), at, [0, yaw + k * (Math.PI / 2), 0]))
    halos.push({ at: [l.x, g + HEAD, l.z], size: 0.42, power: 0.8, order: ALWAYS })
  })
  const geo = merge(solid)
  kit.ghost(geo.clone(), kit.blockers)
  kit.mesh(geo, stuff(kit))
  kit.mesh(merge(panes), glass(kit), { cast: false, receive: false })
  buildHalos(kit, halos)
}

/** Gives a bulb its own slow beat; 0 burns steadily. The same beat as its halo's. */
export function bulbs(g: Geo, beat: number): Geo {
  g.setAttribute('aBeat', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count).fill(beat), 1))
  return g
}
bulbs.material = (kit: Kit) => kit.paints.get('bulbs', () => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true }), { uClock } = lit(kit)
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = uClock
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBeat;\nuniform float uClock;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (aBeat > 0.0) vColor.rgb *= 0.72 + 0.36 * sin(uClock * (0.5 + fract(aBeat * 7.3) * 0.6) + aBeat * 40.0);')
  }
  m.customProgramCacheKey = () => 'bulbs'
  return m
})

const BULBS = ['#ffb84d', '#ffd98a', '#ff9a5c', '#ffe6b8'].map(hex)
/** Bulbs on a wire from the tower to the houses nearest the middle, and across to a lamppost. */
export function buildStrings(kit: Kit, tower: Vec, hooks: readonly Vec[], theme?: 'ice' | 'festive') {
  const lights = theme === 'ice' ? ['#79eaff','#b2bcff','#f0ffff','#69cfff'].map(hex) : theme === 'festive' ? ['#ff4960','#69ffb5','#ffc35a','#cf8bff'].map(hex) : BULBS
  const wires: Geo[] = [], lamps: Geo[] = [], halos: Halo[] = []
  const post = (i: number): Vec => [LAMPS[i]!.x, snowAt(LAMPS[i]!.x, LAMPS[i]!.z) + HEAD + 0.15, LAMPS[i]!.z]
  const runs: [Vec, Vec, number][] = [[tower, hooks[4]!, 0.2], [tower, hooks[5]!, 0.2], [hooks[4]!, post(1), 0.14], [post(1), post(0), 0.13]]
  runs.forEach(([a, b, sag], r) => {
    const on = (t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]
    wires.push(paint(tube(Array.from({ length: 7 }, (_, i) => on(i / 6)), () => 0.0045, 12, 3), '#2b3152'))
    const n = Math.round(dist(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.135)
    for (let i = 0; i < n; i++) {
      const p = on((i + 0.5) / n), c = lights[(i + r) % 4]!
      const beat = 0.1 + ((i * 0.37 + r * 0.21) % 0.9)
      p[1] -= 0.022
      lamps.push(bulbs(paint(ball(1, 0.017, p, [1, 1.25, 1]), c), beat))
      halos.push({ at: p, size: 0.1, power: 0.75, order: ALWAYS, colour: c, beat })
    }
  })
  kit.mesh(shine(merge(wires), 0), stuff(kit), { cast: false })
  kit.mesh(merge(lamps), bulbs.material(kit), { cast: false, receive: false })
  buildHalos(kit, halos)
}
