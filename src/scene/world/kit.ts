import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { wind, windy } from '../util'

/** Geometry with position, normal, colour and index: everything here merges with everything else. */
export type Geo = THREE.BufferGeometry
export type Vec = [number, number, number]
/** Paints a vertex from its position and normal by writing into `out`. */
export type Paint = (x: number, y: number, z: number, n: THREE.Vector3, out: THREE.Color) => void

/** Materials and shared textures outlive the parts that use them, so changing a look never recompiles a shader it already has. */
export class Paints {
  private made = new Map<string, { dispose(): void }>()
  get<T extends { dispose(): void }>(key: string, make: () => T): T {
    let m = this.made.get(key)
    if (!m) this.made.set(key, (m = make()))
    return m as T
  }
  dispose() {
    for (const m of this.made.values()) m.dispose()
    this.made.clear()
  }
}

/** One part of the world (the tree, the bowl...). Collects what it allocates so it can be swapped out alone. */
export class Kit {
  readonly group = new THREE.Group()
  readonly hideable: THREE.Object3D[] = []
  readonly blockers: THREE.Object3D[] = []
  readonly high: boolean
  readonly paints: Paints
  private bin: { dispose(): void }[] = []

  constructor(high: boolean, paints: Paints) {
    this.high = high
    this.paints = paints
  }

  keep<T extends { dispose(): void }>(thing: T): T {
    this.bin.push(thing)
    return thing
  }

  /** Matt, painted surfaces: wood, stone, clay, cloth. */
  get matt() {
    return this.paints.get('matt', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.75 }))
  }
  /** The animals' coats. Very dark colours (eyes, noses) come out wet and glossy. */
  get coat() {
    return this.paints.get('coat', () => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.85 })
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>',
          'float roughnessFactor = mix(0.16, roughness, smoothstep(0.02, 0.045, max(vColor.r, max(vColor.g, vColor.b))));')
      }
      m.customProgramCacheKey = () => 'coat'
      return m
    })
  }
  /** Leaf and petal cards that stir as a whole. */
  get leaf() {
    return this.paints.get('leaf', () => windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.012, true))
  }
  /** Strands and clusters that hang from y = 0. */
  get strand() {
    return this.paints.get('strand', () => windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.045))
  }

  /** `coarse` is a lighter twin that stands in for the mesh when shadows are drawn. */
  mesh(geo: Geo, mat: THREE.Material, { cast = true, receive = true, parent = this.group as THREE.Object3D, coarse = undefined as Geo | undefined } = {}) {
    if (coarse) {
      // Both live in one buffer; each pass draws its own stretch of the index.
      const seen = geo.index!.count
      const whole = mergeGeometries([geo, coarse])
      const all = whole.index!.count
      whole.setDrawRange(0, seen)
      geo.dispose()
      geo = whole
      const m = new THREE.Mesh(this.keep(geo), mat)
      m.onBeforeShadow = () => whole.setDrawRange(seen, all - seen)
      m.onAfterShadow = () => whole.setDrawRange(0, seen)
      m.castShadow = true
      m.receiveShadow = receive
      parent.add(m)
      return m
    }
    const m = new THREE.Mesh(this.keep(geo), mat)
    m.castShadow = cast
    m.receiveShadow = receive
    parent.add(m)
    return m
  }

  /** Never drawn, only hit by rays: a light stand-in that keeps tapping quick on phones. */
  ghost(geo: Geo, list: THREE.Object3D[], parent: THREE.Object3D = this.group) {
    list.push(this.mesh(geo, this.paints.get('ghost', () => new THREE.MeshBasicMaterial({ visible: false })), { cast: false, receive: false, parent }))
  }

  /** An InstancedMesh filled by `fill`, which returns false to skip an instance. `aN` goes on when `normals` is set. */
  instances(
    geo: Geo, mat: THREE.Material, max: number, normals: boolean,
    fill: (i: number, m: THREE.Matrix4, colour: THREE.Color, n: THREE.Vector3) => boolean | void,
  ) {
    const mats = new Float32Array(max * 16), cols = new Float32Array(max * 3)
    const ns = normals ? new Float32Array(max * 3) : null
    const m = new THREE.Matrix4(), c = new THREE.Color(), n = new THREE.Vector3(0, 1, 0)
    let k = 0
    for (let i = 0; i < max; i++) {
      if (fill(i, m, c, n) === false) continue
      m.toArray(mats, k * 16)
      c.toArray(cols, k * 3)
      if (ns) n.toArray(ns, k * 3)
      k++
    }
    const mesh = new THREE.InstancedMesh(this.keep(geo), mat, 0)
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(mats.slice(0, k * 16), 16)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(cols.slice(0, k * 3), 3)
    mesh.count = k
    if (ns) geo.setAttribute('aN', new THREE.InstancedBufferAttribute(ns.slice(0, k * 3), 3))
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    this.keep(mesh)
    this.group.add(mesh)
    return mesh
  }

  dispose() {
    this.group.removeFromParent()
    for (const b of this.bin) b.dispose()
    this.bin.length = 0
    this.group.clear()
  }
}

export const hex = (h: string) => new THREE.Color(h)
/** Math.hypot is an order of magnitude slower, and these loops are hot. */
export const dist = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Smooth value noise, 0..1. */
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const fx = x - xi, fz = z - zi
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz)
  const h = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  return mix(mix(h(xi, zi), h(xi + 1, zi), u), mix(h(xi, zi + 1), h(xi + 1, zi + 1), u), v)
}

/**
 * Sways with the same gusts as windy() in util.ts but keeps the geometry's own normals.
 * The instance colour only reaches vertices whose `aT` is 1, so stems stay green under tinted petals.
 */
export function breeze<T extends THREE.Material>(mat: T, amount: number): T {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind.uTime
    s.uniforms.uWind = wind.uWind
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT;\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <color_vertex>', 'vColor = vec4(color * mix(vec3(1.0), instanceColor.rgb, aT), 1.0);')
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        vec3 root = instanceMatrix[3].xyz;
        float gust = sin(uTime * 1.1 + root.x * 1.3 + root.z * 0.9) + 0.5 * sin(uTime * 2.3 + root.z * 2.1 + root.y * 1.7);
        float bend = transformed.y * transformed.y * ${amount.toFixed(4)} * uWind;
        mvPosition.x += gust * bend;
        mvPosition.z += gust * bend * 0.6;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  mat.customProgramCacheKey = () => `breeze-${amount}`
  return mat
}

function geometry(pos: ArrayLike<number>, idx: ArrayLike<number>): Geo {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1))
  g.computeVertexNormals()
  return g
}

export function paint(g: Geo, p: string | THREE.Color | Paint): Geo {
  const pos = g.attributes.position!, nor = g.attributes.normal!
  const out = new Float32Array(pos.count * 3)
  const c = new THREE.Color(), n = new THREE.Vector3()
  if (typeof p !== 'function') c.set(p)
  for (let i = 0; i < pos.count; i++) {
    if (typeof p === 'function') p(pos.getX(i), pos.getY(i), pos.getZ(i), n.fromBufferAttribute(nor as THREE.BufferAttribute, i), c)
    c.toArray(out, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return g
}

export function merge(list: Geo[]): Geo {
  if (list.length === 1) return list[0]!
  const g = mergeGeometries(list)
  for (const l of list) l.dispose()
  return g
}

export function place(g: Geo, at: Vec, rot: Vec = [0, 0, 0], scale: number | Vec = 1): Geo {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
  return g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), s,
  ))
}

// Unit icospheres are plain arrays, shared by every world and never uploaded themselves.
const icos: { pos: Float32Array; idx: number[] }[] = []
const phi = (1 + Math.sqrt(5)) / 2
const CORNERS = [-1, phi, 0, 1, phi, 0, -1, -phi, 0, 1, -phi, 0, 0, -1, phi, 0, 1, phi, 0, -1, -phi, 0, 1, -phi, phi, 0, -1, phi, 0, 1, -phi, 0, -1, -phi, 0, 1]
const FACES = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
/** Every edge of an icosahedron cut into `f`: 20 f² triangles. */
function ico(f: number) {
  if (icos[f]) return icos[f]!
  const pos: number[] = [], idx: number[] = [], seen = new Map<string, number>()
  for (let t = 0; t < 60; t += 3) {
    const [a, b, c] = [FACES[t]! * 3, FACES[t + 1]! * 3, FACES[t + 2]! * 3]
    const at = (i: number, j: number) => {
      const p = [0, 1, 2].map((k) => (CORNERS[a + k]! * (f - i - j) + CORNERS[b + k]! * i + CORNERS[c + k]! * j) / f)
      const l = dist(p[0]!, p[1]!, p[2]!), key = p.map((v) => Math.round((v / l) * 1e4)).join()
      let n = seen.get(key)
      if (n === undefined) {
        seen.set(key, (n = pos.length / 3))
        pos.push(p[0]! / l, p[1]! / l, p[2]! / l)
      }
      return n
    }
    for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) {
      idx.push(at(i, j), at(i + 1, j), at(i, j + 1))
      if (i + j < f - 1) idx.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
    }
  }
  return (icos[f] = { pos: Float32Array.from(pos), idx })
}

/** Sphere of 20 f² triangles whose surface distance along each direction comes from `radius`. */
export function ball(f: number, radius: number | ((x: number, y: number, z: number) => number), at: Vec = [0, 0, 0], squash: Vec = [1, 1, 1]): Geo {
  const { pos, idx } = ico(f)
  const out = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!
    const r = typeof radius === 'number' ? radius : radius(x, y, z)
    out[i] = at[0] + x * r * squash[0]
    out[i + 1] = at[1] + y * r * squash[1]
    out[i + 2] = at[2] + z * r * squash[2]
  }
  const g = geometry(out, idx)
  if (typeof radius === 'number') {
    // An ellipsoid's true normals, so few triangles still shade round.
    const n = new Float32Array(pos.length)
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i]! / squash[0], y = pos[i + 1]! / squash[1], z = pos[i + 2]! / squash[2], l = dist(x, y, z)
      n[i] = x / l
      n[i + 1] = y / l
      n[i + 2] = z / l
    }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3))
  }
  return g
}

/** Drops triangles with no corner worth keeping, and the corners nobody uses any more. */
export function trim(g: Geo, keep: (x: number, y: number, z: number) => boolean): Geo {
  const p = g.attributes.position!.array, src = g.index!.array, ok = new Uint8Array(p.length / 3)
  for (let i = 0; i < ok.length; i++) ok[i] = keep(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!) ? 1 : 0
  const map = new Int32Array(ok.length).fill(-1), idx: number[] = []
  let n = 0
  for (let i = 0; i < src.length; i += 3) {
    if (!ok[src[i]!] && !ok[src[i + 1]!] && !ok[src[i + 2]!]) continue
    for (let k = 0; k < 3; k++) {
      const v = src[i + k]!
      if (map[v]! < 0) map[v] = n++
      idx.push(map[v]!)
    }
  }
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    const size = a.itemSize, arr = new Float32Array(n * size)
    for (let i = 0; i < map.length; i++) if (map[i]! >= 0) for (let k = 0; k < size; k++) arr[map[i]! * size + k] = a.array[i * size + k]!
    out.setAttribute(name, new THREE.BufferAttribute(arr, size))
  }
  out.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1))
  g.dispose()
  return out
}

export type Field = (x: number, y: number, z: number) => number
/** Signed distance to an ellipsoid (approximate, good near the surface). */
export const egg = (c: Vec, r: Vec): Field => (x, y, z) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2]
  const qx = px / r[0], qy = py / r[1], qz = pz / r[2]
  const k0 = Math.sqrt(px * px + py * py + pz * pz), k1 = Math.sqrt(qx * qx + qy * qy + qz * qz)
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
/** Smoothly melts several forms into one, like clay pressed together. */
export const melt = (k: number, ...f: Field[]): Field => (x, y, z) => {
  let d = f[0]!(x, y, z)
  for (let i = 1; i < f.length; i++) {
    const e = f[i]!(x, y, z)
    const h = Math.max(k - Math.abs(d - e), 0) / k
    d = Math.min(d, e) - h * h * k * 0.25
  }
  return d
}
/** Skins a field with a sphere's topology, seen from `centre`. The form must be star-shaped from there. */
export function clay(freq: number, centre: Vec, f: Field): Geo {
  const g = ball(freq, (x, y, z) => {
    let t = 0.01
    for (let i = 0; i < 26; i++) {
      const d = f(centre[0] + x * t, centre[1] + y * t, centre[2] + z * t)
      if (d > -0.001) break
      t -= d
    }
    return t
  }, centre)
  // Normals straight from the field: smooth shading from few triangles.
  const p = g.attributes.position!.array, n = g.attributes.normal!.array, e = 0.004
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!, d = f(x, y, z)
    const nx = f(x + e, y, z) - d, ny = f(x, y + e, z) - d, nz = f(x, y, z + e) - d, l = dist(nx, ny, nz) || 1
    n[i] = nx / l
    n[i + 1] = ny / l
    n[i + 2] = nz / l
  }
  return g
}

/** A grid surface: fn maps (u, v) in 0..1 to a point. */
export function sheet(nu: number, nv: number, fn: (u: number, v: number) => Vec, colour?: (u: number, v: number, out: THREE.Color) => void): Geo {
  const pos: number[] = [], idx: number[] = [], col: number[] = []
  const c = new THREE.Color()
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...fn(i / nu, j / nv))
    if (colour) { colour(i / nu, j / nv, c); col.push(c.r, c.g, c.b) }
    if (i < nu && j < nv) {
      const a = j * (nu + 1) + i, b = a + nu + 1
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const g = geometry(pos, idx)
  if (colour) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  return g
}

/** Like a two-column sheet, but the last row closes to a single point: blades, straps, long petals. */
export function spike(rows: number, fn: (u: number, v: number) => Vec, colour: (u: number, v: number, out: THREE.Color) => void): Geo {
  const pos: number[] = [], idx: number[] = [], col: number[] = [], c = new THREE.Color()
  for (let j = 0; j <= rows; j++) for (const u of j < rows ? [0, 1] : [0.5]) {
    pos.push(...fn(u, j / rows))
    colour(u, j / rows, c)
    col.push(c.r, c.g, c.b)
    if (u) {
      const a = j * 2
      idx.push(a, a + 1, a + 2)
      if (j < rows - 1) idx.push(a + 1, a + 3, a + 2)
    }
  }
  const g = geometry(pos, idx.filter((_, i) => i < (rows * 2 - 1) * 3))
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3))
  return g
}

/** Tapered tube along a smooth curve through `pts`; closed at both ends. */
export function tube(pts: Vec[], radius: (t: number) => number, segs: number, sides: number, wobble = 0): Geo {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const f = curve.computeFrenetFrames(segs)
  const pos: number[] = [], idx: number[] = []
  const p = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, p)
    const N = f.normals[i]!, B = f.binormals[i]!
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const r = radius(t) * (1 + wobble * Math.sin(a * 3 + t * 5) + wobble * 0.6 * Math.sin(a * 2 - t * 9))
      const cs = Math.cos(a) * r, sn = Math.sin(a) * r
      pos.push(p.x + N.x * cs + B.x * sn, p.y + N.y * cs + B.y * sn, p.z + N.z * cs + B.z * sn)
      if (i < segs) {
        const q = i * sides + j, k = i * sides + ((j + 1) % sides)
        idx.push(q, k, q + sides, k, k + sides, q + sides)
      }
    }
  }
  for (const end of [0, 1]) {
    curve.getPointAt(end, p)
    const c = pos.length / 3, base = end * segs * sides
    pos.push(p.x, p.y, p.z)
    for (let j = 0; j < sides; j++) {
      const a = base + j, b = base + ((j + 1) % sides)
      if (end) idx.push(a, b, c)
      else idx.push(b, a, c)
    }
  }
  return geometry(pos, idx)
}

/** A softly bevelled slab standing on y = 0, cut to `outline` in x/y. */
export function slab(outline: [number, number][], depth: number, bevel: number): Geo {
  const n = outline.length, pos: number[] = [], idx: number[] = []
  let cx = 0, cy = 0
  for (const [x, y] of outline) { cx += x / n; cy += y / n }
  const rings: [number, number][] = [[1 - bevel * 2.6, -depth / 2], [1, -depth / 2 + bevel * 0.06], [1, depth / 2 - bevel * 0.06], [1 - bevel * 2.6, depth / 2]]
  for (const [s, z] of rings) for (const [x, y] of outline) pos.push(cx + (x - cx) * s, cy + (y - cy) * (1 - (1 - s) * 0.35), z)
  for (let r = 0; r < 3; r++) for (let j = 0; j < n; j++) {
    const a = r * n + j, b = r * n + ((j + 1) % n)
    idx.push(a, b, a + n, b, b + n, a + n)
  }
  const back = pos.length / 3
  pos.push(cx, cy, -depth / 2, cx, cy, depth / 2)
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n
    idx.push(k, j, back, 3 * n + j, 3 * n + k, back + 1)
  }
  return geometry(pos, idx)
}
