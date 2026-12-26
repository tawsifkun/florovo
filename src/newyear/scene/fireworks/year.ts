import * as THREE from 'three'
import { rng } from '../../../scene/util'
import { job, type Slowly } from '../slowly'
import type { Quality } from '../types'
import { drawNumerals, needsFont, type Numerals } from './numerals'
import { BODY_BLEND, bodyFragment, bodyVertex, LIGHT_BLEND, sparkFragment, yearVertex } from './shaders'
import { strokeGeometry } from './sparks'

/** Seconds from the opening burst until the last spark is in its place. */
export const GATHER = 1.5
/** Seconds the glitter takes to fall once the numerals let go. */
const FALL = 2.8

/** The one text in the sky. Its points are worked out ahead of time, so nothing stutters at midnight. */
export function yearText(quality: Quality, calm: boolean, view: THREE.IUniform<THREE.Vector2>) {
  const high = quality === 'high'
  const outline = high ? 760 : 460, inside = high ? 560 : 240, most = Math.ceil((outline + inside) * 1.1)
  const u = {
    uView: view, uTime: { value: 0 }, uLet: { value: 9 }, uWidth: { value: 1 }, uTall: { value: 0.3 }, uBody: { value: 0 }, uText: { value: null as THREE.Texture | null },
    uAt: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uBack: { value: new THREE.Vector3(0, 0, 1) }, uPad: { value: new THREE.Vector2(1, 1) },
  }
  const geometry = strokeGeometry(high ? 8 : 4)
  const data = new Float32Array(most * 12)
  const buffer = new THREE.InstancedInterleavedBuffer(data, 12)
  ;['aOut', 'aTo', 'aWhen'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  const sparks = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...LIGHT_BLEND, vertexShader: yearVertex, fragmentShader: sparkFragment, uniforms: u, defines: calm ? { CALM: '' } : {} }))
  const body = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...BODY_BLEND, vertexShader: bodyVertex, fragmentShader: bodyFragment, uniforms: u }))
  sparks.frustumCulled = body.frustumCulled = false
  sparks.renderOrder = 14
  body.renderOrder = 13
  const group = new THREE.Group().add(body, sparks)

  let made: { text: string; real: boolean; n: Numerals } | undefined
  let clock = Infinity, gone = false

  /** Works out where the sparks belong. Once with whatever font there is, and again when the real one has arrived. */
  function* prepare(text: string): Slowly {
    const real = !needsFont(text) || !document.fonts || document.fonts.check('400 64px "Young Serif"', text)
    if (made?.text === text && (made.real || !real)) return
    const n = yield* drawNumerals(text, outline, inside)
    made = { text, real, n }
    const r = rng(text.length * 77 + 5), p = n.points
    const count = Math.min(most, n.count)
    for (let i = 0; i < count; i++) {
      const x = p[i * 3]!, y = p[i * 3 + 1]!, edge = p[i * 3 + 2]!
      // Thrown out all round, but leaning towards where it belongs, so few have to cross the whole sky.
      const a = r() * Math.PI * 2, lift = r() * 2 - 1, flat = Math.sqrt(1 - lift * lift), speed = 3.6 + r() * 2.6
      const go = 0.18 + r() * 0.34
      data.set([(Math.cos(a) * flat * 0.75 + x * 1.5) * speed, (lift * 0.75 + y * 1.5) * speed, Math.sin(a) * flat * speed * 0.6, 0], i * 12)
      data.set([x, y, r(), (r() - 0.5) * 1.1], i * 12 + 4)
      // They let go one by one, the outline last, so the numerals can be read to the end.
      data.set([go, 0.72 + r() * 0.26, edge * 0.18 + r() * 0.5, (edge ? 0.0033 : 0.0026) * (0.85 + r() * 0.35)], i * 12 + 8)
    }
    geometry.instanceCount = count
    buffer.needsUpdate = true
    u.uText.value?.dispose()
    const t = new THREE.DataTexture(n.picture.data, n.picture.w, n.picture.h, THREE.RGBAFormat)
    t.magFilter = t.minFilter = THREE.LinearFilter
    t.needsUpdate = true
    u.uText.value = t
    u.uTall.value = n.tall
    u.uPad.value.set(...n.picture.span)
  }
  let ahead: { text: string; work: ReturnType<typeof job> } | undefined

  return {
    group,
    get busy() { return clock !== Infinity },
    /** Bit by bit, between the frames: it takes a slow phone a tenth of a second. */
    async prepare(text: string) {
      if (gone || ahead?.text === text) return
      const { work } = (ahead = { text, work: job(prepare(text)) })
      await work.grow(4)
      if (!needsFont(text)) return
      document.fonts?.load('400 64px "Young Serif"', text).then(() => { if (!gone && clock === Infinity) job(prepare(text)).finish() }, () => {})
    },
    /** `hold` is how many seconds it can be read. */
    write(text: string, at: THREE.Vector3, width: number, hold: number) {
      ahead?.work.finish()
      job(prepare(text)).finish()
      u.uAt.value.copy(at)
      u.uWidth.value = width
      u.uLet.value = GATHER + hold
      clock = 0
      return { tall: made!.n.tall * width, points: made!.n.points, count: made!.n.count }
    },
    /** What is written lets go now. */
    release() {
      if (clock < u.uLet.value) u.uLet.value = Math.max(clock, GATHER * 0.8)
    },
    /** How brightly it shines, 0 to 1. */
    step(dt: number, camera: THREE.PerspectiveCamera) {
      if (clock === Infinity) return 0
      clock += dt
      const over = clock - u.uLet.value
      if (over > FALL) clock = Infinity
      u.uTime.value = clock === Infinity ? 0 : clock
      const e = camera.matrixWorld.elements
      u.uRight.value.set(e[0]!, e[1]!, e[2]!)
      u.uUp.value.set(e[4]!, e[5]!, e[6]!)
      u.uBack.value.set(e[8]!, e[9]!, e[10]!)
      const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
      return (u.uBody.value = clock === Infinity ? 0 : smooth(0.75, GATHER + 0.1, clock) * (1 - smooth(0, 0.7, over)))
    },
    clear() {
      clock = Infinity
      u.uTime.value = u.uBody.value = 0
    },
    dispose() {
      gone = true
      ahead?.work.drop()
      geometry.dispose()
      body.geometry.dispose()
      sparks.material.dispose()
      body.material.dispose()
      u.uText.value?.dispose()
    },
  }
}
