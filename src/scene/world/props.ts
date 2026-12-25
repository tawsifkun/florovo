import { rng } from '../util'
import { foliage, hearts, perch, sprig, type Puff } from './foliage'
import { ball, clamp, type Geo, hex, type Kit, merge, mix, noise, paint, place, slab, smooth, trim, tube, type Vec } from './kit'
import { BUSHES, FENCE, ground, ROCKS, STONES } from './layout'

/** Everything that stays the same in every garden: bushes, rocks, stepping stones and fence. */
export function buildFixed(kit: Kit) {
  const { parts, coarse } = buildStones(kit)
  const fence = buildFence(kit)
  const bushes = buildBushes(kit)
  kit.mesh(merge([...parts, fence, bushes]), kit.matt, { coarse: merge([...coarse, fence.clone(), bushes.clone()]) })
}

function buildBushes(kit: Kit): Geo {
  const puffs: Puff[] = [], owner: number[] = []
  BUSHES.forEach((b, k) => {
    const g = ground(b.x, b.z)
    const add = (dx: number, dy: number, dz: number, r: number) => {
      puffs.push({ x: b.x + dx * b.r, y: g + dy * b.r, z: b.z + dz * b.r, r: r * b.r })
      owner.push(k)
    }
    const f = k === 1 ? -1 : 1
    add(0, 0.62, 0, 0.8)
    add(0.62 * f, 0.4, 0.28, 0.54)
    add(-0.58 * f, 0.42, 0.24, 0.56)
    add(0.1 * f, 0.38, -0.55, 0.56)
    add(-0.16 * f, 1.02, 0.02, 0.5)
  })
  // Each bush is its own plant: sage, spring green, blue-green.
  const tones = [['#64865f', '#96b088', '#cbd8b8'], ['#6d8f4e', '#a0b76a', '#d6d999'], ['#54796a', '#84a892', '#b9cfb2']].map((t) => t.map(hex))
  const middles = BUSHES.map((b) => ({ x: b.x, y: ground(b.x, b.z), z: b.z }))
  const rand = rng(552)
  foliage(kit, sprig(1.08), puffs, kit.high ? 1550 : 760, rand, kit.high ? [0.14, 0.21] : [0.19, 0.28], (i) => middles[owner[i]!]!, (open, _high, i, c) => {
      const t = tones[owner[i]!]!
      c.copy(t[0]!).lerp(t[1]!, clamp(open * 0.7 + rand() * 0.4)).lerp(t[2]!, clamp((rand() - 0.5) * 1.1))
    })
  perch(kit, puffs)
  return hearts(puffs, 0.84, hex('#3f5f42'), hex('#5d7f55'))
}

/** Rocks, stepping stones: quiet warm greys, mossy where they meet the lawn. */
function buildStones(kit: Kit) {
  const parts: Geo[] = [], coarse: Geo[] = []
  const pale = hex('#cfc6b8'), shade = hex('#98908a'), moss = hex('#8ea55f')
  for (const r of ROCKS) {
    const k = r.seed, g = ground(r.x, r.z)
    const form = (f: number) => ball(f, (x, y, z) => r.r * (1
      + 0.13 * Math.sin(x * 2.3 + k) * Math.cos(z * 2.1 - k) + 0.08 * Math.sin(y * 3.1 + x * 1.7 + k * 2)
      + 0.035 * Math.sin(x * 6 + z * 5 + k) - 0.1 * smooth(0.5, 1, y)), [r.x, g + r.r * 0.3, r.z], [1.12, 0.8, 0.95])
    // The buried half is cut away.
    const above = (_x: number, y: number) => y > g - 0.05
    coarse.push(paint(trim(form(4), above), pale))
    parts.push(paint(trim(form(kit.high ? 8 : 5), above), (x, y, z, n, c) => {
      const v = noise(x * 6 + k, z * 6 + y * 5)
      c.copy(shade).lerp(pale, clamp(0.35 + n.y * 0.45 + (v - 0.5) * 0.5))
      const up = smooth(0.35, 0.9, n.y + (noise(x * 9, z * 9 + k) - 0.5) * 0.9)
      c.lerp(moss, clamp(0.7 * up * (x < r.x ? 1 : 0.25) + 0.75 * (1 - smooth(0.0, r.r * 0.45, y - g))))
      if (noise(x * 34 + k, z * 34 + y * 28) > 0.82) c.multiplyScalar(0.86)
    }))
  }
  STONES.forEach((s, i) => {
    const g = ground(s.x, s.z)
    const form = (f: number) => ball(f, (x, y, z) => {
      const a = Math.atan2(x, z), rad = s.r * (1 + 0.07 * Math.sin(a * 2 + i * 2) + 0.05 * Math.sin(a * 3 + i))
      const flat = Math.hypot(x, z), e = 4 // squircle section: flat top, round shoulder
      return 1 / ((flat / rad) ** e + (Math.abs(y) / 0.07) ** e) ** (1 / e)
    }, [s.x, g - 0.012, s.z])
    const above = (_x: number, y: number) => y > g - 0.03
    coarse.push(paint(trim(form(3), above), pale))
    parts.push(paint(trim(form(kit.high ? 6 : 4), above), (x, y, z, n, c) => {
      c.copy(shade).lerp(pale, clamp(0.45 + n.y * 0.4 + (noise(x * 7 + i, z * 7) - 0.5) * 0.5)).lerp(moss, 0.7 * (1 - smooth(0.0, 0.035, y - g)))
      if (noise(x * 40, z * 40 + i) > 0.84) c.multiplyScalar(0.88)
    }))
  })
  kit.ghost(merge(coarse.map((g) => g.clone())), kit.blockers)
  return { parts, coarse }
}

function buildFence(kit: Kit): Geo {
  const rand = rng(63), parts: Geo[] = []
  const step = 0.155 / FENCE.r, n = Math.round((FENCE.to - FENCE.from) / step)
  const rail = (y: number) => {
    const pts: Vec[] = []
    for (let i = 0; i <= 12; i++) {
      const a = mix(FENCE.from - 0.02, FENCE.to + 0.02, i / 12), r = FENCE.r - 0.03
      const x = Math.sin(a) * r, z = -Math.cos(a) * r
      pts.push([x, ground(x, z) + y, z])
    }
    return tube(pts, () => 0.019, kit.high ? 24 : 16, 4)
  }
  parts.push(rail(0.16), rail(0.33))
  for (let i = 0; i <= n; i++) {
    const a = mix(FENCE.from, FENCE.to, i / n), x = Math.sin(a) * FENCE.r, z = -Math.cos(a) * FENCE.r
    const w = 0.05, h = 0.43 + 0.035 * Math.sin(i * 0.9) + rand() * 0.02
    const outline: [number, number][] = [[-w, 0], [w, 0], [w, h - w]]
    for (let k = 1; k < 5; k++) outline.push([Math.cos((k / 5) * Math.PI) * w, h - w + Math.sin((k / 5) * Math.PI) * w * 1.3])
    outline.push([-w, h - w])
    parts.push(place(slab(outline, 0.04, 0.09), [x, ground(x, z) - 0.03, z], [(rand() - 0.5) * 0.05, -a, (rand() - 0.5) * 0.07]))
  }
  const top = hex('#f8eedd'), low = hex('#b9a88c')
  const geo = paint(merge(parts), (x, y, z, _n, c) => {
    c.copy(low).lerp(top, smooth(-0.02, 0.24, y - ground(x, z))).multiplyScalar(0.95 + 0.07 * noise(x * 11 + z * 11, y * 3))
  })
  kit.ghost(geo.clone(), kit.blockers)
  return geo
}
