import * as THREE from 'three'
import type { Geo, Paint } from '../../scene/world/kit'

// Hundreds of little shapes are bent, turned and painted before the first picture. Three.js goes through each of their
// corners with a handful of calls and three vectors; here are the same sums straight on the numbers, down to the last bit.

const plain = (a: THREE.BufferAttribute) => a.array instanceof Float32Array && a.itemSize === 3 && !a.normalized && !('isInterleavedBufferAttribute' in a)

const geometry = THREE.BufferGeometry.prototype, attribute = THREE.BufferAttribute.prototype
const { computeVertexNormals } = geometry, { applyMatrix4, applyNormalMatrix } = attribute

geometry.computeVertexNormals = function () {
  const at = this.attributes.position as THREE.BufferAttribute | undefined, have = this.attributes.normal
  if (!this.index || !at || have || !plain(at)) return computeVertexNormals.call(this)
  const p = at.array, idx = this.index.array, n = new Float32Array(at.count * 3)
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]! * 3, b = idx[i + 1]! * 3, c = idx[i + 2]! * 3, bx = p[b]!, by = p[b + 1]!, bz = p[b + 2]!
    const ux = p[c]! - bx, uy = p[c + 1]! - by, uz = p[c + 2]! - bz, vx = p[a]! - bx, vy = p[a + 1]! - by, vz = p[a + 2]! - bz
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    // All three are read before any is written: a corner may be in one triangle twice.
    const ax = n[a]! + x, ay = n[a + 1]! + y, az = n[a + 2]! + z, qx = n[b]! + x, qy = n[b + 1]! + y, qz = n[b + 2]! + z, rx = n[c]! + x, ry = n[c + 1]! + y, rz = n[c + 2]! + z
    n[a] = ax; n[a + 1] = ay; n[a + 2] = az
    n[b] = qx; n[b + 1] = qy; n[b + 2] = qz
    n[c] = rx; n[c + 1] = ry; n[c + 2] = rz
  }
  for (let i = 0; i < n.length; i += 3) {
    const x = n[i]!, y = n[i + 1]!, z = n[i + 2]!, one = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[i] = x * one; n[i + 1] = y * one; n[i + 2] = z * one
  }
  this.setAttribute('normal', new THREE.BufferAttribute(n, 3))
}

attribute.applyMatrix4 = function (m) {
  if (!plain(this)) return applyMatrix4.call(this, m)
  const a = this.array, [e0, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e13, e14, e15] = m.elements as unknown as number[] & { length: 16 }
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!, w = 1 / (e3! * x + e7! * y + e11! * z + e15!)
    a[i] = (e0! * x + e4! * y + e8! * z + e12!) * w
    a[i + 1] = (e1! * x + e5! * y + e9! * z + e13!) * w
    a[i + 2] = (e2! * x + e6! * y + e10! * z + e14!) * w
  }
  return this
}

attribute.applyNormalMatrix = function (m) {
  if (!plain(this)) return applyNormalMatrix.call(this, m)
  const a = this.array, [e0, e1, e2, e3, e4, e5, e6, e7, e8] = m.elements as unknown as number[] & { length: 9 }
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!
    const nx = e0! * x + e3! * y + e6! * z, ny = e1! * x + e4! * y + e7! * z, nz = e2! * x + e5! * y + e8! * z, one = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
    a[i] = nx * one
    a[i + 1] = ny * one
    a[i + 2] = nz * one
  }
  return this
}

/** The kit's paint(), which every corner of the town goes through at least once. */
export function paint(g: Geo, p: string | THREE.Color | Paint): Geo {
  const at = g.attributes.position!.array, nor = g.attributes.normal!.array, out = new Float32Array(at.length), c = new THREE.Color(), n = new THREE.Vector3()
  if (typeof p !== 'function') c.set(p)
  for (let i = 0; i < at.length; i += 3) {
    if (typeof p === 'function') {
      n.x = nor[i]!
      n.y = nor[i + 1]!
      n.z = nor[i + 2]!
      p(at[i]!, at[i + 1]!, at[i + 2]!, n, c)
    }
    out[i] = c.r
    out[i + 1] = c.g
    out[i + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return g
}
