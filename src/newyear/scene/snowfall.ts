import * as THREE from 'three'
import { rng } from '../../scene/util'

const TAU = Math.PI * 2
/** Under the bowl's foot. Flakes are gone before they get there, so none fall across the words below. */
const GROUND = -1.35

export type Snowfall = {
  points: THREE.Points
  /** 0.35 is a quiet evening, 1 is thick. */
  amount: number
  /** `half` and `top` are how far the picture reaches sideways and up, in world units. `unit` is how many real pixels one world unit is at distance 1. Flakes are faint to the left of `edge`, from -1 to 1 across the screen: words stand there. */
  step(dt: number, half: number, top: number, unit: number, edge: number): void
  /** The colour of the light the flakes are falling through. */
  tint(colour: THREE.Color): void
  dispose(): void
}

/** Flakes falling through the whole picture, thickest round the bowl. They move on the graphics chip, so a phone only passes on the time. */
export function createSnowfall(high: boolean, calm: boolean): Snowfall {
  const most = high ? 1900 : 950
  const r = rng(2412)
  const at = new Float32Array(most * 3), look = new Float32Array(most * 4)
  for (let i = 0; i < most; i++) {
    at.set([r() * 2 - 1, r(), r() * 2 - 1], i * 3)
    // Mostly specks, now and then a proper flake.
    look.set([0.016 + 0.018 * r() + 0.034 * r() ** 5, 0.36 + 0.34 * r(), r() * TAU, 0.55 + 0.45 * r()], i * 4)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3))
  g.setAttribute('look', new THREE.BufferAttribute(look, 4))
  const uniforms = {
    uTime: { value: 0 }, uBox: { value: new THREE.Vector2(5, 8) }, uUnit: { value: 1000 }, uSoft: { value: 1 }, uEdge: { value: -2 },
    uColour: { value: new THREE.Color('#dfe9ff') },
  }
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `attribute vec4 look; varying float vShow;
      uniform float uTime, uUnit, uSoft, uEdge; uniform vec2 uBox;
      void main() {
        float fall = mod(position.y * uBox.y - uTime * look.y, uBox.y);
        // One slow wind for all, a sway of its own for each.
        float x = position.x * uBox.x + uTime * .16 + .35 * sin(uTime * .21) + .2 * sin(uTime * (.5 + look.w) + look.z);
        x = mod(x + uBox.x, uBox.x * 2.) - uBox.x;
        vec3 p = vec3(x, ${GROUND.toFixed(2)} + fall, position.z * 4.6 + .16 * cos(uTime * (.4 + look.w) + look.z * 2.));
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float size = look.x * uSoft * uUnit / -mv.z;
        vShow = look.w * smoothstep(0., .9, fall) * smoothstep(uBox.y, uBox.y - 1., fall) * smoothstep(uBox.x, uBox.x * .86, abs(x));
        // A flake smaller than a pixel gets fainter instead of flickering.
        vShow *= min(1., size / 2.2);
        vShow *= mix(.3, 1., smoothstep(uEdge - .05, uEdge + .12, gl_Position.x / gl_Position.w));
        gl_PointSize = max(size, 2.2);
      }`,
    fragmentShader: `varying float vShow; uniform vec3 uColour;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(uColour, vShow * smoothstep(1., .3, d));
        #include <colorspace_fragment>
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  points.renderOrder = 20
  const plain = new THREE.Color('#dfe9ff')
  let time = 60
  return {
    points,
    amount: 0.35,
    step(dt, half, top, unit, edge) {
      uniforms.uEdge.value = edge
      time += calm ? dt * 0.12 : dt
      const box = uniforms.uBox.value.set(Math.min(13, Math.max(4.4, half * 1.06)), Math.min(15, Math.max(6, top - GROUND + 0.6)))
      uniforms.uTime.value = time
      uniforms.uUnit.value = unit
      uniforms.uSoft.value = 0.8 + this.amount * 0.55
      // As many for each piece of sky on a narrow screen as on a wide one.
      g.setDrawRange(0, Math.round(Math.min(1, (box.x * box.y) / 100) * this.amount * most))
    },
    tint(colour) {
      uniforms.uColour.value.copy(plain).add(colour)
    },
    dispose() {
      g.dispose()
      m.dispose()
    },
  }
}

export type Puffs = {
  points: THREE.Points
  /** A little cloud of snow where something lands. `size` 1 is a rocket's. */
  snow(at: THREE.Vector3, size?: number): void
  /** A handful of warm sparks jumping up and out, for a capsule that opens. */
  sparks(at: THREE.Vector3, size: number): void
  step(dt: number, unit: number): void
  readonly busy: boolean
  dispose(): void
}

/** Small loose things that jump and fall: they share one buffer, and the oldest make room for new ones. */
export function createPuffs(high: boolean): Puffs {
  const most = high ? 420 : 240
  const from = new THREE.BufferAttribute(new Float32Array(most * 3), 3), way = new THREE.BufferAttribute(new Float32Array(most * 3), 3)
  // Birth, life, size, and 0 for snow or 1 for a spark.
  const look = new THREE.BufferAttribute(new Float32Array(most * 4).fill(-99), 4)
  const g = new THREE.BufferGeometry()
  for (const [name, a] of [['position', from], ['way', way], ['look', look]] as const) g.setAttribute(name, a.setUsage(THREE.DynamicDrawUsage))
  const uniforms = { uTime: { value: 0 }, uUnit: { value: 1000 } }
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 way; attribute vec4 look; varying vec4 vColour; varying float vSpark;
      uniform float uTime, uUnit;
      void main() {
        float age = (uTime - look.x) / look.y;
        if (age < 0. || age > 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        float s = uTime - look.x, spark = look.w;
        // Air stops loose snow almost at once, sparks fly on.
        float drag = mix(5.5, 2.2, spark);
        vec3 p = position + way * (1. - exp(-s * drag)) / drag;
        p.y -= mix(.32, .55, spark) * s * s;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, look.z * length(modelMatrix[0].xyz) * uUnit / -mv.z * mix(.6 + .9 * age, 1. - .7 * age, spark));
        vColour = mix(vec4(.90, .94, 1., .85 * (1. - age) * (1. - age)), vec4(mix(vec3(1., .93, .70), vec3(1., .55, .18), age), 1. - age * age), spark);
        vSpark = spark;
      }`,
    fragmentShader: `varying vec4 vColour; varying float vSpark;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float a = vColour.a * mix(smoothstep(1., .1, d), smoothstep(.5, .2, d) + .35 * pow(max(1. - d, 0.), 2.), vSpark);
        gl_FragColor = vec4(vColour.rgb * a, a * (1. - vSpark));
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  points.renderOrder = 22
  let next = 0, time = 0, until = -1
  const add = (at: THREE.Vector3, x: number, y: number, z: number, spread: number, life: number, size: number, spark: 0 | 1) => {
    const i = next++ % most
    from.setXYZ(i, at.x + x * spread, at.y + Math.max(0, y) * spread, at.z + z * spread)
    way.setXYZ(i, x, y, z)
    look.setXYZW(i, time, life, size, spark)
    until = Math.max(until, time + life)
    from.needsUpdate = way.needsUpdate = look.needsUpdate = true
  }
  return {
    points,
    snow(at, size = 1) {
      for (let i = 0; i < (high ? 26 : 15); i++) {
        const a = Math.random() * TAU, out = (0.5 + Math.random() * 1.1) * size
        add(at, Math.cos(a) * out, (0.5 + Math.random() * 1.7) * size, Math.sin(a) * out, 0.05, 0.5 + Math.random() * 0.5, (0.04 + Math.random() * 0.07) * size, 0)
      }
    },
    sparks(at, size) {
      for (let i = 0; i < (high ? 60 : 36); i++) {
        const a = Math.random() * TAU, out = (0.15 + Math.random() * 0.9) * size
        add(at, Math.cos(a) * out, (0.9 + Math.random() * 1.9) * size, Math.sin(a) * out, 0.04, 0.7 + Math.random() * 1.1, (0.02 + Math.random() * 0.03) * size, 1)
      }
    },
    step(dt, unit) {
      time += dt
      uniforms.uTime.value = time
      uniforms.uUnit.value = unit
      points.visible = time < until
    },
    get busy() { return time < until },
    dispose() {
      g.dispose()
      m.dispose()
    },
  }
}
