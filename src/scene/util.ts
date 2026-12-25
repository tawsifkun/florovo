import * as THREE from 'three'

export const SOIL_R = 3

/** Small seeded random generator, so a garden looks the same on every device. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Height of the lawn at a point in the garden. */
export function heightAt(x: number, z: number) {
  const r = Math.min(1, Math.hypot(x, z) / SOIL_R)
  return (1 - r * r) * (0.4 + 0.08 * Math.sin(x * 1.7 + 0.6) * Math.cos(z * 1.5 - 0.4))
}

/** Shared by every material that moves in the wind. scene.ts advances uTime. */
export const wind = { uTime: { value: 0 }, uWind: { value: 1 } }

/**
 * Makes an InstancedMesh material sway, and light softly from a per-instance normal.
 * Needs an instanced `aN` vec3 attribute on the geometry. `amount` is the sway in world units
 * at local height 1 (y in the instance's own geometry), so roots stay put.
 */
export function windy<T extends THREE.Material>(mat: T, amount: number, wholeInstance = false): T {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind.uTime
    s.uniforms.uWind = wind.uWind
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aN;\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix * aN);')
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        float gust = sin(uTime * 1.1 + root.x * 1.3 + root.z * 0.9) + 0.5 * sin(uTime * 2.3 + root.z * 2.1 + root.y * 1.7);
        float bend = ${wholeInstance ? '1.0' : 'transformed.y'} * ${amount.toFixed(4)} * uWind;
        mvPosition.x += gust * bend;
        mvPosition.z += gust * bend * 0.6;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    )
  }
  mat.customProgramCacheKey = () => `windy-${amount}-${wholeInstance}`
  return mat
}
