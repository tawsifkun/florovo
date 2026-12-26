import * as THREE from 'three'
import { rng, SOIL_R } from '../../../scene/util'
import { clamp, dist, type Geo, hex, type Kit, merge, mix, noise, type Paint, sheet, smooth, type Vec } from '../../../scene/world/kit'
import { paint } from '../quick'
import type { Slowly } from '../slowly'
import { type Light, lit, shine } from './lamps'
import { type Extra, EXTRA, fromPath, HOUSES, insideSolid, LAMPS, PATH, SIGN, snowAt, TOWER, TREES, VISITOR } from './layout'

/** Snow in shade, in the open, and where the moon catches it. */
export const SHADE = hex('#83a0cc'), SNOW = hex('#dde8f0'), CREST = hex('#ffffff')

/** Tileable grain, made once: red and green tilt the surface, blue and alpha are the glints. */
function grain() {
  const n = 256, wrap = n - 1, rand = rng(31), at = (x: number, y: number) => ((y & wrap) << 8) | (x & wrap), sum = new Float32Array(n * n)
  let field = Float32Array.from(sum, () => rand() - 0.5)
  // Each round is blurrier than the last and counts for more. A pass blurs along the rows and turns the square on its side.
  for (const [reach, weight] of [[1, 0.35], [2, 1.8], [5, 13]] as const) {
    for (let pass = 0; pass < 2; pass++) {
      const next = new Float32Array(n * n), one = 1 / (reach * 2 + 1)
      for (let j = 0; j < n; j++) {
        const row = j * n
        let total = 0
        for (let k = -reach; k <= reach; k++) total += field[row + (k & wrap)]!
        for (let i = 0; i < n; i++) {
          next[i * n + j] = total * one
          total += field[row + ((i + reach + 1) & wrap)]! - field[row + ((i - reach) & wrap)]!
        }
      }
      field = next
    }
    for (let i = 0; i < sum.length; i++) sum[i]! += field[i]! * weight
  }
  const px = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4
    px[i] = 128 + clamp((sum[at(x - 1, y)]! - sum[at(x + 1, y)]!) * 260, -127, 127)
    px[i + 1] = 128 + clamp((sum[at(x, y - 1)]! - sum[at(x, y + 1)]!) * 260, -127, 127)
    px[i + 2] = rand() * 255
    px[i + 3] = rand() < 0.035 ? 255 : 0
  }
  const t = new THREE.DataTexture(px, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/**
 * Walls, wood, stone and snow in one material, so a whole street is one draw. On top of its painted colours it takes in
 * the lamplight worked out by shine(), and where `aBase.y` is 1 it is snow: grainy, with a glint here and there.
 */
export function stuff(kit: Kit) {
  return kit.paints.get('stuff', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.75 })
    const { uLit, uClock } = lit(kit), uGrain = { value: kit.paints.get('grain', grain) }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uLit, uClock, uGrain })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aBase;\nattribute vec4 aLit;\nuniform float uLit;\nvarying float vWarm;\nvarying float vSnow;\nvarying vec3 vAt;\nvarying vec3 vUp;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWarm = aBase.x + dot(aLit.xz, smoothstep(aLit.yw, aLit.yw + 1.0, vec2(uLit)));
        vSnow = aBase.y;
        vAt = position * 0.46;
        vUp = normal;`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nuniform float uClock;\nvarying float vWarm;\nvarying float vSnow;\nvarying vec3 vAt;\nvarying vec3 vUp;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // The grain is laid on from whichever side the surface faces most, so it never smears.
        vec3 side = abs(vUp);
        bool top = side.y > 0.42, flank = side.x > side.z;
        vec4 grain = texture2D(uGrain, top ? vAt.xz : flank ? vAt.zy : vAt.xy);
        vec2 tilt = (grain.rg - 0.5) * mix(0.3, 0.55, vSnow);
        normal = normalize(normal + (viewMatrix * vec4(top ? vec3(tilt.x, 0.0, tilt.y) : flank ? vec3(0.0, tilt.y, tilt.x) : vec3(tilt, 0.0), 0.0)).xyz);
        // Blue snow under a yellow lamp would come out pink. The eye forgives less blue sooner than pink.
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.88, 0.52), min(1.0, vWarm));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.25, 0.6, 0.13) * vWarm * (1.0 + (tilt.x + tilt.y) * 0.5);
        float glint = smoothstep(0.75, 1.0, sin(grain.b * 90.0 + dot(normalize(vViewPosition), vec3(31.0, 23.0, 17.0)) + uClock * 0.5));
        totalEmissiveRadiance += vSnow * grain.a * glint * mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.72, 0.4), min(1.0, vWarm)) * 1.1;`)
    }
    m.customProgramCacheKey = () => 'stuff'
    return m
  })
}

/** Blue underneath and in the hollows, white on top. */
export const snowPaint: Paint = (x, y, z, n, c) => {
  c.copy(SHADE).lerp(SNOW, clamp(0.42 + 0.62 * n.y + 0.3 * (noise(x * 5, z * 5 + y * 4) - 0.5))).lerp(CREST, smooth(0.6, 1, n.y) * 0.55)
}

/**
 * Snow lying on a surface. `at` maps s and t, from -1 to 1, onto the surface; `thick` says how deep the snow is there.
 * It rounds off at the edges and curls a little underneath, as heavy snow does.
 */
export function blanket(nu: number, nv: number, at: (s: number, t: number) => Vec, thick: (s: number, t: number) => number, curl = 1.95, k = 2): Geo {
  const S = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), e = 0.03
  const tangent = (s: number, t: number, ds: number, dt: number, out: THREE.Vector3) => {
    a.set(...at(Math.min(1, s + ds), Math.min(1, t + dt)))
    b.set(...at(Math.max(-1, s - ds), Math.max(-1, t - dt)))
    return out.subVectors(a, b).normalize()
  }
  const flip = N.crossVectors(tangent(0, 0, e, 0, S), tangent(0, 0, 0, e, T)).y < 0 ? -1 : 1
  /** Grid position to place on the surface, and how far round the lip. */
  const split = (i: number, n: number): [number, number] => {
    if (i < k) return [-1, -curl * (1 - i / k)]
    if (i > n - k) return [1, curl * (1 - (n - i) / k)]
    return [((i - k) / (n - 2 * k)) * 2 - 1, 0]
  }
  return paint(sheet(nu, nv, (u, v) => {
    const [s, alpha] = split(Math.round(u * nu), nu), [t0, beta0] = split(Math.round(v * nv), nv), t = t0 * flip, beta = beta0 * flip
    tangent(s, t, e, 0, S)
    tangent(s, t, 0, e, T)
    N.crossVectors(S, T).multiplyScalar(flip).normalize()
    const p = at(s, t), r = thick(s, t)
    N.multiplyScalar(Math.max(-0.6, Math.cos(alpha) + Math.cos(beta) - 1)).addScaledVector(S, Math.sin(alpha)).addScaledVector(T, Math.sin(beta)).normalize()
    return [p[0] + N.x * r, p[1] + N.y * r, p[2] + N.z * r]
  }), snowPaint)
}

/** The square's grid laid over a disc without crowding in the middle. */
function onDisc(a: number, b: number): [number, number] {
  if (!a && !b) return [0, 0]
  const wide = Math.abs(a) > Math.abs(b), r = wide ? a : b, w = wide ? (Math.PI / 4) * (b / a) : Math.PI / 2 - (Math.PI / 4) * (a / b)
  return [r * Math.cos(w), r * Math.sin(w)]
}

/** 1 in the open, darker close to things that stand in the snow. */
function openness(x: number, z: number, sign: boolean) {
  let o = 1
  const near = (d: number, wide: number, deep: number) => { if (d < wide * 2.6) o *= 1 - deep * Math.exp(-((Math.max(0, d) / wide) ** 2)) }
  near(dist(x - TOWER.x, z - TOWER.z) - TOWER.r * 0.8, 0.2, 0.5)
  for (const h of HOUSES) near(dist(x - h.x, z - h.z) - h.r * 0.75, 0.2, 0.5)
  for (const t of TREES) near(dist(x - t.x, z - t.z) - t.r * 0.5, 0.18, 0.45)
  for (const l of LAMPS) near(dist(x - l.x, z - l.z), 0.09, 0.4)
  near(dist(x - VISITOR.x, z - VISITOR.z) - 0.12, 0.2, 0.3)
  if (sign) near(dist(x - SIGN.x, z - SIGN.z) - 0.2, 0.16, 0.3)
  return o
}

export function* buildGround(kit: Kit, extra: Extra, sign: boolean, lights: readonly Light[]): Slowly {
  const n = kit.high ? 148 : 96, side = n + 1, R = 3.07
  const pos = new Float32Array(side * side * 3), col = new Float32Array(side * side * 3), away = new Float32Array(side * side), idx: number[] = []
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    if (!i && j % 32 === 31) yield
    const [ux, uz] = onDisc((i / n) * 2 - 1, 1 - (j / n) * 2), x = ux * R, z = uz * R, r = dist(x, z), o = (j * side + i) * 3
    let y = snowAt(x, z)
    const p = (away[j * side + i] = fromPath(x, z))
    if (p < 0.24) y += 0.02 * (noise(x * 11, z * 11) - 0.5) * smooth(0.24, 0.14, p)
    // The ice lies in the snow, not on it.
    if (extra === 'rink') y -= 0.07 * smooth(EXTRA.r * 0.97, EXTRA.r * 0.88, dist(x - EXTRA.x, z - EXTRA.z))
    pos[o] = x
    pos[o + 1] = y - 0.06 * smooth(SOIL_R - 0.04, R, r)
    pos[o + 2] = z
    if (i < n && j < n) {
      const a = j * side + i, b = a + side
      // The diagonal turns so that it always runs along the rings.
      if ((i < n / 2) === (j < n / 2)) idx.push(a, a + 1, b, a + 1, b + 1, b)
      else idx.push(a, a + 1, b + 1, a, b + 1, b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1))
  g.computeVertexNormals()
  yield
  const nor = g.attributes.normal!.array, c = new THREE.Color()
  const h = (i: number, j: number) => pos[(clamp(j, 0, n) * side + clamp(i, 0, n)) * 3 + 1]!
  const k = kit.high ? 5 : 3
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    if (!i && j % 64 === 63) yield
    const o = (j * side + i) * 3, x = pos[o]!, z = pos[o + 2]!
    // Hollows gather blue, crests catch the moon.
    const bump = h(i, j) - (h(i - k, j) + h(i + k, j) + h(i, j - k) + h(i, j + k)) / 4
    const soft = noise(x * 1.4 + 9, z * 1.4 + 2) * 0.6 + noise(x * 4.2, z * 4.2 + 6) * 0.4
    c.copy(SHADE).lerp(SNOW, clamp(0.7 + bump * 17 + (soft - 0.5) * 0.7 + (nor[o + 1]! - 0.97) * 2 - 0.28 * smooth(1.7, 3, dist(x, z)))).lerp(CREST, clamp(bump * 17 + (soft - 0.5) * 0.8))
    const path = smooth(0.23, 0.12, away[j * side + i]!), open = openness(x, z, sign)
    if (path) c.lerp(SHADE, path * (0.12 + 0.26 * noise(x * 9, z * 9)))
    c.lerp(SHADE, 1 - open).multiplyScalar(mix(0.74, 1, open))
    c.toArray(col, o)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  yield
  const parts = [shine(g, 1, lights)]
  yield
  parts.push(shine(merge(steps(extra, sign)), 1, lights))
  yield
  parts.push(shine(rimSnow(kit), 1))
  kit.mesh(merge(parts), stuff(kit), { cast: false })
}

/** A dent in the snow: a patch lying on the ground whose normals bend as if it were pressed in. */
function dent(x: number, z: number, yaw: number, w: number, l: number, deep: number): Geo {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  const g = sheet(6, 6, (u, v) => {
    const a = u * 2 - 1, b = 1 - v * 2, k = Math.max(Math.abs(a), Math.abs(b)) / (dist(a, b) || 1), px = a * k * w, pz = b * k * l
    const wx = x + px * c + pz * s, wz = z - px * s + pz * c
    return [wx, snowAt(wx, wz) + 0.007, wz]
  })
  const p = g.attributes.position!, nor = g.attributes.normal!, col = new Float32Array(p.count * 3), tone = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i) - x, dz = p.getZ(i) - z, a = (dx * c - dz * s) / w, b = (dx * s + dz * c) / l, r = Math.min(1, dist(a, b))
    // The walls lean inwards; the sole and the edge are level.
    const lean = -deep * Math.sin(Math.PI * clamp((r - 0.3) / 0.7)) / (r || 1)
    nor.setXYZ(i, nor.getX(i) + (a * c + b * s) * lean, 1, nor.getZ(i) + (b * c - a * s) * lean)
    tone.copy(SNOW).lerp(SHADE, smooth(1, 0.55, r)).multiplyScalar(mix(0.8, 1, smooth(0.5, 1, r)))
    tone.toArray(col, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** Who has been about: boots on the path, a cat's paws, and somebody's sledge. */
function steps(extra: Extra, sign: boolean): Geo[] {
  const rand = rng(88), out: Geo[] = []
  const walk = (route: readonly (readonly [number, number])[], stride: number, wide: number, w: number, l: number, deep: number) => {
    let left = 0, foot = 1
    for (let i = 1; i < route.length; i++) {
      const [ax, az] = route[i - 1]!, [bx, bz] = route[i]!, len = dist(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az)
      for (; left < len; left += stride) {
        const t = left / len, x = mix(ax, bx, t) + Math.cos(yaw) * wide * foot + (rand() - 0.5) * 0.02, z = mix(az, bz, t) - Math.sin(yaw) * wide * foot
        foot = -foot
        if (dist(x, z) < 2.86 && !insideSolid(x, z, -0.05, extra, sign)) out.push(dent(x, z, yaw + foot * 0.12, w, l, deep))
      }
      left -= len
    }
  }
  walk(PATH, 0.16, 0.052, 0.027, 0.05, 1.5)
  // From the front doors to the path.
  walk([[-0.88, 0], [-0.4, 0.2], [0.18, 0.16]], 0.15, 0.045, 0.026, 0.048, 1.4)
  walk([[1.72, 0.66], [1.2, 0.9], [0.56, 1.0]], 0.15, 0.045, 0.026, 0.048, 1.4)
  walk([[2.3, 1.62], [1.7, 2.02], [0.95, 1.9], [0.75, 1.05], [1.25, 0.55], [1.5, 0.1]], 0.085, 0.022, 0.016, 0.019, 1.2)
  return out
}

/** The bowl's profile over the lip as in bowl.ts, from just under the snow inside to the outer wall. */
const LIP: [number, number][] = [[3.0, 0.0], [3.055, 0.07], [3.1, 0.145], [3.16, 0.16], [3.215, 0.135], [3.23, 0.07], [3.2, 0.0]]
function onLip(q: number): [number, number] {
  const f = clamp(q) * (LIP.length - 1), i = Math.min(LIP.length - 2, Math.floor(f)), t = f - i
  return [mix(LIP[i]![0], LIP[i + 1]![0], t), mix(LIP[i]![1], LIP[i + 1]![1], t)]
}
/** Where snow has settled on the rim: middle and half length in radians, how much. Zero is the front, right is positive. */
const SETTLED = [[-0.72, 0.36, 1], [0.98, 0.3, 1], [1.72, 0.24, 0.8], [2.5, 0.5, 1.15], [-2.66, 0.42, 1.05], [-1.6, 0.32, 0.95]] as const
function rimSnow(kit: Kit): Geo {
  return merge(SETTLED.map(([mid, half, much], i) => blanket(kit.high ? 10 : 7, Math.round(half * (kit.high ? 90 : 50)), (s, t) => {
    const a = mid + half * t, ends = Math.sqrt(1 - Math.min(1, Math.abs(t)) ** 2.2)
    // It begins in the bowl and now and then hangs over the outside.
    const [r, y] = onLip(mix(0.02, Math.max(0.05, mix(0.42, 0.68, noise(a * 9 + i * 3, 1.5)) * ends), (s + 1) / 2)), k = 1 + 0.0035 * Math.sin(a * 2 + 0.7) + 0.002 * Math.sin(a * 5 + 2)
    return [Math.sin(a) * r * k, y + 0.008 * Math.sin(a * 3 + 1), Math.cos(a) * r * k]
  }, (s, t) => {
    const a = mid + half * t
    return much * (0.004 + 0.085 * Math.sqrt(Math.max(0, 1 - s * s)) * (0.45 + 0.8 * noise(a * 8 + i, s * 0.8 + 4)) * (1 - Math.min(1, Math.abs(t)) ** 1.8))
  }, 1.75)))
}
