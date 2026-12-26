import * as THREE from 'three'
import { ball, clamp, dist, type Geo, hex, type Kit, merge, mix, noise, type Paint, sheet, smooth, tube, type Vec } from '../../../../scene/world/kit'
import { paint } from '../../quick'
import { snowPaint, stuff } from '../ground'
import { ALWAYS, shine } from '../lamps'
import { snowAt } from '../layout'

export { snowPaint }

export type Mood = 'calm' | 'show'
export type Alive = { tick(t: number): void; setMood(m: Mood): void }

/** Read by every warm surface and halo. `uGlow` is what shines by itself, `uCast` the warm light it throws on things nearby. */
export const light = { uTime: { value: 0 }, uGlow: { value: 1 }, uCast: { value: 1 } }

/** Eases between calm (0) and show (1), and keeps count of the time spent moving, so things stop and set off again where they were. */
export function moods() {
  let to = 0, from = 0, since: number | null = null, last: number | null = null, lost = 0
  const m = {
    /** 0 calm, 1 show. */
    k: 0,
    /** Seconds of calm so far: what anything that stands still in a show moves by. */
    going: 0,
    set(mood: Mood) {
      to = mood === 'show' ? 1 : 0
      from = m.k
      since = null
    },
    step(t: number) {
      if (since === null || t < since) since = t
      m.k = from + (to - from) * smooth(0, 1.15, t - since)
      lost += (t - (last ?? t)) * m.k
      last = t
      m.going = t - lost
    },
  }
  return m
}

// ---------------------------------------------------------------- surfaces

/**
 * The town's matt clay, with two more numbers on every vertex: how much it shines by itself, and how much warm light falls on it.
 * That is how a stall can be lit by its lamp without a real light. Very dark colours (eyes, iron) come out glossy.
 */
export const clayOf = (kit: Kit, rig = false) => kit.paints.get(rig ? 'town-clay-rig' : 'town-clay', () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.8 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = light.uGlow
    s.uniforms.uCast = light.uCast
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aL;\nvarying vec2 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform float uCast;\nvarying vec2 vL;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.22, roughness, smoothstep(0.02, 0.05, max(vColor.r, max(vColor.g, vColor.b))));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (vL.x * uGlow + vec3(1.0, 0.52, 0.2) * vL.y * uCast);')
  }
  m.customProgramCacheKey = () => 'town-clay'
  return m
})

const lit = (g: Geo) => {
  if (!g.attributes.aL) g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2))
  return g.attributes.aL as THREE.BufferAttribute
}
/** Shines by itself. Above 1 it burns out towards white, like a bulb. */
export function glows(g: Geo, power: number | ((x: number, y: number, z: number) => number)): Geo {
  const a = lit(g), p = g.attributes.position!
  for (let i = 0; i < a.count; i++) a.setX(i, typeof power === 'number' ? power : power(p.getX(i), p.getY(i), p.getZ(i)))
  return g
}
export type Lamp = { at: Vec; power: number; reach: number }
/** Paints the light of nearby lamps onto a finished part. `soft` lets it creep round corners. */
export function warmed(g: Geo, lamps: readonly Lamp[], soft = 0.3): Geo {
  const a = lit(g), p = g.attributes.position!, n = g.attributes.normal!
  for (let i = 0; i < a.count; i++) {
    let sum = a.getY(i)
    for (const { at, power, reach } of lamps) {
      const x = at[0] - p.getX(i), y = at[1] - p.getY(i), z = at[2] - p.getZ(i), l = dist(x, y, z) || 1e-4
      if (l < reach) sum += power * clamp(((x * n.getX(i) + y * n.getY(i) + z * n.getZ(i)) / l + soft) / (1 + soft)) * (1 - l / reach) ** 2
    }
    a.setY(i, sum)
  }
  return g
}
/** Like merge, for parts that may or may not glow. */
export function join(list: Geo[]): Geo {
  for (const g of list) lit(g)
  return merge(list)
}

/** Closes a sheet that runs all the way round: both sides of the seam get the same normal. */
export function seamless(g: Geo, nu: number, nv: number): Geo {
  const n = g.attributes.normal!
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1), b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = dist(x, y, z) || 1
    n.setXYZ(a, x / l, y / l, z / l)
    n.setXYZ(b, x / l, y / l, z / l)
  }
  return g
}
/** Turned on a wheel. The profile of radii and heights runs up the outside and in over the top; `wonk` presses it out of round. */
export function turned(segs: number, profile: readonly (readonly [number, number])[], wonk: (a: number, y: number) => number = () => 1): Geo {
  const rows = profile.length - 1
  return seamless(sheet(segs, rows, (u, v) => {
    const a = u * Math.PI * 2, [r, y] = profile[Math.round(v * rows)]!, k = r * wonk(a, y)
    return [Math.sin(a) * k, y, Math.cos(a) * k]
  }), segs, rows)
}
/** A ring lying flat round `at`. */
export function hoop(r: number, thick: number, at: Vec, segs: number, sides: number, lump: (a: number) => number = () => 1): Geo {
  return seamless(sheet(segs, sides, (u, v) => {
    const a = u * Math.PI * 2, b = v * Math.PI * 2, t = thick * lump(a), k = r - Math.cos(b) * t
    return [at[0] + Math.sin(a) * k, at[1] - Math.sin(b) * t, at[2] + Math.cos(a) * k]
  }), segs, sides)
}

/** Planed wood, darker underneath, with a little grain. */
export const wood = (lo: string, hi: string): Paint => {
  const a = hex(lo), b = hex(hi)
  return (x, y, z, n, c) => { c.copy(a).lerp(b, clamp(0.45 + 0.35 * n.y + 0.2 * n.z + 0.5 * (noise(x * 34 + z * 34, y * 6) - 0.5))) }
}
/** One colour, a little darker underneath and never quite even. */
export const dab = (tone: string, low = 0.74): Paint => {
  const a = hex(tone)
  return (x, y, z, n, c) => { c.copy(a).multiplyScalar(mix(low, 1.04, clamp(0.55 + n.y * 0.5)) * (0.95 + 0.1 * noise(x * 60 + z * 40, y * 60))) }
}

/** The sawn end of a log, rings and all, facing +z. */
export function sawn(kit: Kit, r: number, seed: number): Geo {
  const pale = hex('#e3bd8e'), ring = hex('#b98a5c'), rind = hex('#6d4a36'), segs = kit.high ? 12 : 8
  return sheet(segs, 5, (u, v) => {
    const a = u * Math.PI * 2, d = r * (1 - v) * (1 + 0.04 * Math.sin(a * 3 + seed))
    return [Math.sin(a) * d, -Math.cos(a) * d, 0.0015]
  }, (_u, v, c) => { c.copy(v < 0.1 ? rind : Math.round(v * 5) % 2 ? pale : ring) })
}

// ---------------------------------------------------------------- snow

/** Snow in the town's own material, so it can't be told from the ground it lies on. */
export const drifts = (kit: Kit, list: Geo[], lamps: readonly Lamp[]) =>
  kit.mesh(merge(list.map((g) => shine(g, 1, lamps.map(({ at, power }) => ({ at, power, order: ALWAYS }))))), stuff(kit))
/** Snow blown up against something: a low lumpy heap whose edge runs out into the snow round it. */
export function heap(x: number, z: number, r: number, h: number, seed: number, segs = 14, rows = 5): Geo {
  const g = seamless(sheet(segs, rows, (u, v) => {
    const a = u * Math.PI * 2, d = 1 - v, k = r * (1 + 0.16 * Math.sin(a * 2 + seed) + 0.1 * Math.sin(a * 3 + seed * 2.3))
    const px = x + Math.sin(a) * k * d, pz = z + Math.cos(a) * k * d, up = smooth(1, 0.1, d)
    return [px, snowAt(px, pz) - 0.014 * smooth(0.7, 1, d) + h * up * (1 + 0.25 * Math.sin(px * 19 + seed) * Math.sin(pz * 17)), pz]
  }), segs, rows)
  return paint(g, snowPaint)
}

// ---------------------------------------------------------------- strings of lights

/** A sagging wire with bulbs on it. Adds both to `parts` and gives back where the bulbs hang. */
export function garland(kit: Kit, parts: Geo[], a: Vec, b: Vec, sag: number, n: number, size = 0.017): Vec[] {
  const at = (t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]
  parts.push(paint(tube([0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map(at), () => 0.0042, kit.high ? 12 : 7, 3), '#2c2a35'))
  return Array.from({ length: n }, (_, i) => {
    const p = at((i + 0.5) / n)
    p[1] -= size * 1.1
    parts.push(bulb(kit, p, size, i))
    return p
  })
}
const HONEY = ['#ffc67c', '#ffb85e', '#ffd296'].map(hex)
export function bulb(kit: Kit, p: Vec, size: number, i: number) {
  return glows(paint(ball(kit.high ? 2 : 1, size, p, [0.9, 1.12, 0.9]), HONEY[i % 3]!), 1.35)
}

// ---------------------------------------------------------------- halos and pools

export type Halo = { at: Vec; r: number; power?: number; tint?: string }
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
/** One quad per light: where, how big, what colour and how strong, when it breathes, and which corner. */
function quads(list: readonly Halo[]) {
  const raw: number[] = [], idx: number[] = [], c = new THREE.Color()
  list.forEach(({ at, r, power = 0.5, tint = '#ffb45e' }, i) => {
    c.set(tint).convertLinearToSRGB()
    for (const [x, y] of CORNERS) raw.push(...at, r, c.r, c.g, c.b, power, i * 2.4, x, y)
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const buffer = new THREE.InterleavedBuffer(Float32Array.from(raw), 11), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
  g.setAttribute('size', new THREE.InterleavedBufferAttribute(buffer, 1, 3))
  g.setAttribute('tint', new THREE.InterleavedBufferAttribute(buffer, 4, 4))
  g.setAttribute('phase', new THREE.InterleavedBufferAttribute(buffer, 1, 8))
  g.setAttribute('corner', new THREE.InterleavedBufferAttribute(buffer, 2, 9))
  g.setIndex(idx)
  return g
}
/** Laid over what is behind, not added to it: added to white snow, warm light would only be whiter. */
const SOFT = { transparent: true, depthWrite: false } as const

/** Soft light in the air round every bulb and window, always facing the viewer. All of it is one draw. */
export function halos(kit: Kit, list: readonly Halo[], parent?: THREE.Object3D) {
  const mat = kit.paints.get('town-halo', () => new THREE.ShaderMaterial({
    ...SOFT, uniforms: light,
    vertexShader: `attribute vec2 corner; attribute float size; attribute vec4 tint; attribute float phase; uniform float uTime; uniform float uGlow; varying vec2 vC; varying vec4 vTint;
      void main() {
        vC = corner; vTint = vec4(tint.rgb, tint.a * uGlow * (1.0 + 0.1 * sin(uTime * 0.9 + phase)));
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        p.xy += corner * size; p.z += min(size, 0.12) * 0.6;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: 'varying vec2 vC; varying vec4 vTint; void main() { float a = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0, 0.9, 0.68), a * a), min(1.0, vTint.a * a * a * (0.6 + 0.8 * a))); }',
  }))
  const m = kit.mesh(quads(list), mat, { cast: false, receive: false, parent })
  m.frustumCulled = false
  m.renderOrder = 4
  return m
}

/**
 * Lights mirrored in level ice, as long soft streaks. Each point under the ice is slid along the line of sight up to the ice itself,
 * so it is hidden by whatever stands in front of it. `inside` is GLSL giving 1 on the ice and 0 beyond its edge for a point `p` in x/z.
 */
export function streaks(kit: Kit, list: readonly Halo[], level: number, inside: string) {
  const mat = kit.keep(new THREE.ShaderMaterial({
    ...SOFT, uniforms: { ...light, uLevel: { value: level } },
    vertexShader: `attribute vec2 corner; attribute float size; attribute vec4 tint; attribute float phase; uniform float uTime; uniform float uGlow; uniform float uLevel; varying vec2 vC; varying vec4 vTint; varying vec2 vP;
      ${ON_ICE}
      void main() {
        vC = corner; vTint = vec4(tint.rgb, tint.a * uGlow * (1.0 + 0.1 * sin(uTime * 0.9 + phase)));
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        w.y = 2.0 * uLevel - w.y;
        w += vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x) * corner.x * size;
        w.y += corner.y * size * 3.6;
        vec3 p = onIce(w); vP = p.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_Position.z -= 0.0004 * gl_Position.w;
      }`,
    fragmentShader: `varying vec2 vC; varying vec4 vTint; varying vec2 vP;
      float inside(vec2 p) { ${inside} }
      void main() { float a = max(0.0, 1.0 - abs(vC.x)); a *= a * (1.0 - vC.y * vC.y); gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0, 0.93, 0.74), a * 0.7), vTint.a * a * inside(vP)); }`,
  }))
  const m = kit.mesh(quads(list), mat, { cast: false, receive: false })
  m.frustumCulled = false
  m.renderOrder = 2
  return m
}
/** Where the line of sight to a point under the ice passes through the ice. */
export const ON_ICE = 'vec3 onIce(vec3 w) { return mix(cameraPosition, w, (cameraPosition.y - uLevel) / max(0.01, cameraPosition.y - w.y)); }'

/** A patch of ground round a point, for light or shade to lie on. */
export const patch = (x: number, z: number, r: number, segs = 28, rows = 7, stretch: readonly [number, number, number] = [1, 1, 0]) => sheet(segs, rows, (u, v) => {
  const a = u * Math.PI * 2, d = r * (1 - v), px = Math.sin(a) * d * stretch[0], pz = Math.cos(a) * d * stretch[1], c = Math.cos(stretch[2]), s = Math.sin(stretch[2])
  const wx = x + px * c + pz * s, wz = z - px * s + pz * c
  return [wx, snowAt(wx, wz) + 0.004, wz]
})
/** Lays a colour over a patch, or over a heap that lies in the light. `much` gives its strength at a point of the ground, 0 to 1. */
export function wash(g: Geo, tint: string, much: (x: number, z: number) => number): Geo {
  const p = g.attributes.position!, c = hex(tint).convertLinearToSRGB(), out = new Float32Array(p.count * 4), lift = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    out.set([c.r, c.g, c.b, clamp(much(p.getX(i), p.getZ(i)))], i * 4)
    // A heap's edge runs in under the snow, where the ground has its light already: below 0 nothing is laid on.
    lift[i] = p.getY(i) - snowAt(p.getX(i), p.getZ(i)) - 0.0039
  }
  return new THREE.BufferGeometry().setAttribute('position', p.clone()).setAttribute('tint', new THREE.BufferAttribute(out, 4)).setAttribute('lift', new THREE.BufferAttribute(lift, 1)).setIndex(g.index!.clone())
}
/** The soft dark place under something that stands in the light. */
export const footing = (x: number, z: number, wide: number, long = wide, yaw = 0, tint = '#7d4a4a', much = 0.6) =>
  wash(patch(x, z, 1, 14, 3, [wide, long, yaw]), tint, (px, pz) => {
    const dx = px - x, dz = pz - z, c = Math.cos(yaw), s = Math.sin(yaw)
    return much * smooth(1, 0.35, dist((dx * c - dz * s) / wide, (dx * s + dz * c) / long))
  })
/** Everything washed over the snow, in this order: warm light first, shade on top. */
export function washes(kit: Kit, list: Geo[]) {
  const m = kit.mesh(merge(list), kit.paints.get('town-wash', () => new THREE.ShaderMaterial({
    ...SOFT, uniforms: light, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10,
    vertexShader: 'attribute vec4 tint; attribute float lift; varying vec4 vTint; varying float vLift; void main() { vTint = tint; vLift = lift; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uCast; varying vec4 vTint; varying float vLift; void main() { if (vLift < 0.0) discard; gl_FragColor = vec4(vTint.rgb, min(0.94, vTint.a * uCast)); }',
  })), { cast: false, receive: false })
  m.renderOrder = 1
  return m
}

// ---------------------------------------------------------------- smoke

/** Soft round puffs that thin out towards their edges. Whoever makes them moves them with `set`, every frame. */
export function puffs(kit: Kit, n: number, under = '#8fa0cf', top = '#e6ecfb') {
  const g = ball(kit.high ? 3 : 2, (x, y, z) => 1 + 0.16 * Math.sin(x * 4 + 1) * Math.cos(z * 3.7) + 0.08 * Math.sin(y * 7 + x * 3)), fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
  g.setAttribute('fade', fade)
  const mat = kit.keep(new THREE.ShaderMaterial({
    ...SOFT, uniforms: { uUnder: { value: hex(under).convertLinearToSRGB() }, uTop: { value: hex(top).convertLinearToSRGB() } },
    vertexShader: `attribute float fade; varying float vFade; varying vec3 vN; varying vec3 vV; varying float vUp;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0), p = viewMatrix * w;
        vec3 n = normalize(mat3(instanceMatrix) * normal);
        vFade = fade; vUp = n.y; vN = mat3(viewMatrix) * n; vV = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform vec3 uUnder; uniform vec3 uTop; varying float vFade; varying vec3 vN; varying vec3 vV; varying float vUp;
      void main() {
        float f = max(0.0, dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(mix(uUnder, uTop, 0.5 + 0.5 * vUp), vFade * f * f * (1.6 - 0.6 * f));
      }`,
  }))
  const m = new THREE.InstancedMesh(kit.keep(g), mat, n)
  m.frustumCulled = false
  m.renderOrder = 5
  kit.keep(m)
  kit.group.add(m)
  const at = m.instanceMatrix.array
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return (i: number, x: number, y: number, z: number, size: number, alpha: number) => {
    const o = i * 16, turn = i * 2.4, c = Math.cos(turn) * size, s = Math.sin(turn) * size
    at[o] = c; at[o + 2] = -s; at[o + 5] = size * 0.92; at[o + 8] = s; at[o + 10] = c
    at[o + 12] = x; at[o + 13] = y; at[o + 14] = z; at[o + 15] = 1
    fade.array[i] = alpha
    m.instanceMatrix.needsUpdate = fade.needsUpdate = true
  }
}

// ---------------------------------------------------------------- moving parts

/** Moving parts drawn together. Every vertex hangs on a bone, so a whole crowd, or a train, is one draw. */
export class Rig {
  private bones: THREE.Bone[] = []
  private rest: THREE.Matrix4[] = []
  private parts: Geo[] = []
  private kit: Kit
  constructor(kit: Kit) {
    this.kit = kit
  }
  bone(at: Vec = [0, 0, 0], parent: THREE.Object3D = this.kit.group) {
    const b = new THREE.Bone()
    b.position.set(...at)
    b.rotation.order = 'YXZ'
    parent.add(b)
    this.bones.push(b)
    this.rest.push(new THREE.Matrix4())
    return b
  }
  /** `geo` is given in the bone's own space. It may bend towards a child of that bone: `share` says how much of each vertex follows the child. */
  hang(geo: Geo, bone: THREE.Bone, child?: THREE.Bone, share?: (x: number, y: number, z: number) => number) {
    const p = geo.attributes.position!, a = this.bones.indexOf(bone), b = child ? this.bones.indexOf(child) : 0
    const index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4)
    if (child) this.rest[b]!.makeTranslation(child.position).invert()
    for (let i = 0; i < p.count; i++) {
      const w = share ? share(p.getX(i), p.getY(i), p.getZ(i)) : 0
      index[i * 4] = a
      index[i * 4 + 1] = b
      weight[i * 4] = 1 - w
      weight[i * 4 + 1] = w
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
    this.parts.push(geo)
  }
  /** The sun's shadows may stand still, so only what stays in its place should cast one. */
  build(mat: THREE.Material, cast = false) {
    const m = new THREE.SkinnedMesh(this.kit.keep(join(this.parts)), mat)
    m.bind(this.kit.keep(new THREE.Skeleton(this.bones, this.rest)), new THREE.Matrix4())
    m.frustumCulled = false
    m.castShadow = cast
    m.receiveShadow = true
    this.kit.group.add(m)
    return m
  }
}
