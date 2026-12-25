import * as THREE from 'three'
import { TOWN_LOOKS, type TownLook } from '../../../shared/newyear'
import { rng } from '../../scene/util'
import { NIGHTS } from '../nights'

type SkyName = TownLook['sky']
const KINDS: readonly SkyName[] = TOWN_LOOKS.sky

/** Where the sky is seen from. Everything is in heights of the screen, so it looks alike on every shape of screen. */
export type SkyView = {
  /** Size of the picture in CSS pixels, and how many real ones each of them is. */
  w: number; h: number; ratio: number
  /** The town's middle across the screen, 0 to 1. The moon keeps beside it. */
  centre: number
  /** How high the bowl's foot stands on the screen, 0 to 1. The horizon of the ember night is behind it. */
  foot: number
  /** 0 to 1: the whole screen is sky, so the moon can step further aside. */
  open: number
  /** Where the words beside the town end, from -1 to 1 across the screen, or -2 when there are none. */
  edge: number
  theta: number; phi: number
}
export type Sky = {
  group: THREE.Group
  set(sky: SkyName, now: number, at?: boolean): void
  /** `hush` 0 to 1 dims everything up there, so fireworks stand out. */
  step(time: number, now: number, view: SkyView, hush: number): void
  /** Haze round a burst takes its colour. `x` and `y` run from 0 to 1, from the bottom left. */
  flash(colour: THREE.Color, power: number, x: number, y: number): void
  /** True while one night turns into another. */
  readonly turning: boolean
  dispose(): void
}

/** How fast the sky slides by as the town is turned. A real one would race past. */
const SLIDE = 0.3
/** Width of the star map in screen heights. It repeats after that. */
const WIDE = 2.6
const TURN = 900
/** Kinds in the order of TOWN_LOOKS.sky: how many of its stars each night shows, and how strongly. */
const STARS: Record<SkyName, [share: number, power: number]> = { clear: [1, 1], moon: [0.42, 0.7], aurora: [0.7, 0.8], snowfall: [0, 0], ember: [0.6, 0.72] }

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(4)).join(', ')})`
}

/** Soft noise that repeats, baked once: one look at it stands for four octaves worked out by a phone. */
function noiseMap() {
  const N = 128, out = new Uint8Array(N * N * 4)
  for (let ch = 0; ch < 2; ch++) {
    const rand = rng(311 + ch * 97), sum = new Float32Array(N * N)
    let low = 9, top = -9
    for (let oct = 0, cells = 4, amp = 1; oct < 4; oct++, cells *= 2, amp *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, rand)
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (i / N) * cells, y = (j / N) * cells, xi = Math.floor(x), yi = Math.floor(y)
        const u = (x - xi) ** 2 * (3 - 2 * (x - xi)), v = (y - yi) ** 2 * (3 - 2 * (y - yi))
        const at = (a: number, b: number) => grid[((yi + b) % cells) * cells + ((xi + a) % cells)]!
        sum[j * N + i]! += amp * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v)
      }
    }
    for (const v of sum) { low = Math.min(low, v); top = Math.max(top, v) }
    for (let i = 0; i < sum.length; i++) out[i * 4 + ch] = Math.round(((sum[i]! - low) / (top - low)) * 255)
  }
  const map = new THREE.DataTexture(out, N, N)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

const VERTEX = `varying vec2 vUv;
  void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`

/** Colours in here are the ones on the screen (sRGB), like in a painting program. Light is laid on with \`glow\`, which never burns out. */
const FRAGMENT = `
  varying vec2 vUv;
  uniform sampler2D uNoise;
  uniform vec2 uSlide, uFlashAt;
  uniform vec3 uMoon, uFlash;
  uniform float uAspect, uTime, uFade, uHush, uFoot;
  uniform int uFrom, uTo;

  /** How much of a pixel is moon. It keeps shining while the sky round it is dimmed. */
  float face = 0.;

  float cloud(vec2 p) { return texture2D(uNoise, p).r; }
  float other(vec2 p) { return texture2D(uNoise, p).g; }
  vec3 glow(vec3 c, vec3 light) { return 1. - (1. - c) * (1. - clamp(light, 0., 1.)); }

  /** One hanging curtain of northern light: sharp at its lower hem, rays fading upwards. */
  vec2 curtain(vec2 p, float hem, float seed, float t) {
    float bend = cloud(vec2(p.x * .22 + seed, t * .011 + seed)) - .5;
    float fold = other(vec2(p.x * .55 + bend * .9 - t * .004, seed + t * .006));
    float y = p.y - hem - bend * .42 - (fold - .5) * .1;
    float rays = other(vec2(p.x * 1.9 + bend * 1.6 + t * .008, seed * 3.));
    rays = .35 + .9 * rays * rays + .5 * smoothstep(.45, .8, fold);
    float tall = .1 + .2 * cloud(vec2(p.x * .5 - t * .006, seed + .5));
    return vec2(smoothstep(-.012, .035, y) * exp(-max(y, 0.) / tall) * rays, clamp(y / tall, 0., 3.));
  }

  vec3 night(int kind, vec2 q, vec2 p) {
    float y = q.y;
    if (kind == 0) {
      vec3 c = mix(${rgb(NIGHTS.clear.bottom)}, ${rgb(NIGHTS.clear.top)}, smoothstep(-.12, 1., y));
      c = glow(c, vec3(.10, .16, .24) * exp(-max(y - .05, 0.) * 5.) * .55);
      vec2 m = mat2(.82, .57, -.57, .82) * (p - vec2(-.05, .72));
      float d = m.y + (cloud(m * .45 + .2) - .5) * .16;
      float band = exp(-d * d * 26.), core = exp(-d * d * 120.);
      float dust = smoothstep(.42, .72, other(m * vec2(.9, 2.1) + .37)) * exp(-(d + .02) * (d + .02) * 130.);
      float mist = cloud(m * vec2(.8, 1.7) + .61);
      return glow(c, vec3(.42, .52, .80) * (band * (.05 + .20 * mist * mist) + core * .07 * mist) * (1. - .75 * dust));
    }
    if (kind == 1) {
      vec3 c = mix(${rgb(NIGHTS.moon.bottom)}, ${rgb(NIGHTS.moon.top)}, smoothstep(-.1, 1.02, y));
      float d = length(q - uMoon.xy), r = uMoon.z;
      float drift = uTime * .0025;
      float thin = cloud(p * vec2(.42, 1.25) + vec2(drift, .1)) * .6 + other(p * vec2(.9, 2.9) + vec2(drift * 1.7, .4)) * .4;
      thin = smoothstep(.42, .82, thin);
      float halo = exp(-d / (r * 1.5)) * .55 + exp(-d / (r * 6.)) * .34;
      // The faint ring that promises snow.
      halo += .05 * smoothstep(r * .8, 0., abs(d - r * 4.4));
      c = glow(c, vec3(.62, .74, .98) * halo);
      vec2 on = (q - uMoon.xy) / r;
      float disc = smoothstep(1.02, .96, length(on));
      face = disc;
      float seas = smoothstep(.45, .7, cloud(on * .17 + vec2(.23, .66)));
      vec3 surface = mix(vec3(1., .985, .93), vec3(.80, .85, .93), seas * .62) * (1. - .10 * dot(on, on));
      c = mix(c, surface, disc);
      float lit = exp(-d / (r * 5.5));
      return mix(c, mix(vec3(.17, .25, .42), vec3(.66, .76, .95), lit), thin * (.10 + .42 * lit) * smoothstep(.2, .6, y));
    }
    if (kind == 2) {
      vec3 c = mix(${rgb(NIGHTS.aurora.bottom)}, ${rgb(NIGHTS.aurora.top)}, smoothstep(-.1, .95, y));
      vec2 a = curtain(p, .62, .13, uTime), b = curtain(p * 1.25 + vec2(.7, 0.), .93, .57, uTime * .8);
      vec3 light = mix(mix(vec3(.50, .98, .62), vec3(.12, .74, .72), smoothstep(0., .9, a.y)), vec3(.10, .34, .68), smoothstep(.8, 2.4, a.y)) * a.x * .62;
      light += mix(vec3(.22, .82, .70), vec3(.08, .40, .66), smoothstep(0., 1.6, b.y)) * b.x * .34;
      // The curtain steps back for the fireworks.
      c = glow(c, light * (1. - .62 * uHush));
      return glow(c, vec3(.10, .34, .30) * exp(-pow((y - .55) * 2.6, 2.)) * .30);
    }
    if (kind == 3) {
      vec3 c = mix(${rgb(NIGHTS.snowfall.bottom)}, ${rgb(NIGHTS.snowfall.top)}, smoothstep(-.05, 1.05, y));
      float t = uTime * .003;
      float low = cloud(p * vec2(.38, .8) + vec2(t, 0.)) * .62 + other(p * vec2(.85, 1.9) + vec2(t * 1.8, .3)) * .38;
      c = mix(c, vec3(.42, .50, .66), smoothstep(.35, .85, low) * .34 * smoothstep(.12, .7, y));
      return glow(c, vec3(.52, .50, .46) * exp(-pow((y - .34) * 3.2, 2.)) * (.10 + .16 * low));
    }
    // The horizon lies behind the bowl, and it is dark again below, where the words are.
    y = y < uFoot ? y / uFoot * .2 : .2 + (y - uFoot) / (1. - uFoot) * .8;
    p.y = y;
    // Copper over a city beyond the hills. The way there goes through grey, or it would turn purple.
    vec3 c = mix(vec3(.235, .262, .345), ${rgb(NIGHTS.ember.top)}, smoothstep(.40, .98, y));
    c = mix(vec3(.43, .275, .205), c, smoothstep(.14, .54, y));
    c = mix(${rgb(NIGHTS.ember.bottom)}, c, smoothstep(.0, .24, y));
    float beyond = exp(-pow((y - .27) * 5.2, 2.)) * exp(-pow(p.x * .8, 2.));
    c = glow(c, vec3(.80, .40, .16) * beyond * .34);
    float bank = cloud(p * vec2(.3, 2.4) + vec2(uTime * .0012, .2)) * .6 + other(p * vec2(.7, 5.2) + vec2(uTime * .002, .7)) * .4;
    bank = smoothstep(.48, .78, bank) * smoothstep(.16, .34, y) * smoothstep(.86, .46, y);
    return mix(c, vec3(.17, .17, .235), bank * .42);
  }

  void main() {
    vec2 q = vec2((vUv.x - .5) * uAspect, vUv.y), p = q + uSlide;
    vec3 c = night(uTo, q, p);
    if (uFade < 1.) c = mix(night(uFrom, q, p), c, uFade);
    c *= 1. - .34 * uHush * smoothstep(.0, .7, q.y + .25) * (1. - .7 * face);
    vec2 f = (vUv - uFlashAt) * vec2(uAspect, 1.);
    c = glow(c, uFlash * (.10 * exp(-dot(f, f) * 16.) + .01));
    // Night is made of few steps between dark colours. A grain finer than one step hides them.
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    gl_FragColor = vec4(c + (grain - .5) * (1.5 / 255.), 1.);
  }`

function makeStars(high: boolean) {
  const n = high ? 1500 : 900, rand = rng(1931)
  const at = new Float32Array(n * 3), look = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    let x = rand() * WIDE - WIDE / 2, y = rand() * 1.3 - 0.1
    // A third of them gather along the Milky Way of the clear night.
    if (i % 3 === 0) {
      const along = (rand() - 0.5) * 2.4, off = (rand() + rand() + rand() - 1.5) * 0.2
      x = -0.05 + along * 0.82 - off * 0.57
      y = 0.72 + along * 0.57 + off * 0.82
    }
    at.set([x, y, rand()], i * 3)
    // Few are bright, most are dust.
    const size = 0.75 + 2.1 * rand() ** 7 + 0.35 * rand()
    look.set([size, 0.16 + 0.84 * rand() ** 2.4, rand(), rand() * 40], i * 4)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3))
  g.setAttribute('look', new THREE.BufferAttribute(look, 4))
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
    uniforms: { uSlide: { value: new THREE.Vector2() }, uMoon: { value: new THREE.Vector3() }, uAspect: { value: 1 }, uTime: { value: 0 }, uPx: { value: 1 }, uShare: { value: 1 }, uPower: { value: 1 }, uNear: { value: 0 }, uEdge: { value: -2 } },
    // position.z is a star's number in the queue: a brighter night only lets the first ones out.
    vertexShader: `attribute vec4 look; varying vec4 vColour; varying float vSoft;
      uniform vec2 uSlide; uniform vec3 uMoon; uniform float uAspect, uTime, uPx, uShare, uPower, uNear, uEdge;
      void main() {
        vec2 p = position.xy - uSlide;
        p.x = mod(p.x + ${(WIDE / 2).toFixed(2)}, ${WIDE.toFixed(2)}) - ${(WIDE / 2).toFixed(2)};
        float shine = look.y * uPower * smoothstep(.30, .72, p.y) * smoothstep(uShare, uShare - .08, position.z);
        shine *= .9 + .1 * sin(uTime * (.5 + look.z) + look.w);
        // Behind words a star would look like a full stop.
        shine *= mix(.3, 1., smoothstep(uEdge - .05, uEdge + .12, p.x / uAspect * 2.));
        shine *= mix(1., smoothstep(uMoon.z * 1.2, uMoon.z * 8., distance(p, uMoon.xy)), uNear);
        vColour = vec4(mix(vec3(1., .84, .66), vec3(.74, .84, 1.), smoothstep(.1, .55, look.z)), shine);
        float big = look.x * uPx;
        vSoft = smoothstep(1.9, 2.8, look.x);
        gl_PointSize = big * mix(1.7, 3.6, vSoft);
        gl_Position = shine < .01 ? vec4(2., 2., 2., 1.) : vec4(p.x / uAspect * 2., p.y * 2. - 1., .99999, 1.);
      }`,
    fragmentShader: `varying vec4 vColour; varying float vSoft;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float a = mix(smoothstep(1., .25, d), smoothstep(.34, .16, d) + .28 * pow(max(1. - d, 0.), 2.5), vSoft);
        gl_FragColor = vec4(vColour.rgb * vColour.a * a, 0.);
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  points.renderOrder = -20
  return points
}

export function createSky(high: boolean): Sky {
  const map = noiseMap()
  const uniforms = {
    uNoise: { value: map }, uSlide: { value: new THREE.Vector2() }, uFlashAt: { value: new THREE.Vector2() },
    uMoon: { value: new THREE.Vector3(0, 0.8, 0.05) }, uFlash: { value: new THREE.Color(0, 0, 0) },
    uAspect: { value: 1 }, uTime: { value: 0 }, uFade: { value: 1 }, uFoot: { value: 0.2 }, uHush: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 },
  }
  const veil = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthWrite: false })
  // One large triangle. It lies behind everything and is drawn after what is solid, so pixels under the town cost nothing.
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const back = new THREE.Mesh(sheet, veil)
  back.frustumCulled = false
  back.renderOrder = 1000
  const stars = makeStars(high)
  const s = stars.material.uniforms
  const group = new THREE.Group()
  group.add(back, stars)

  let from: SkyName = 'clear', to: SkyName = 'clear', since = -Infinity, fade = 1
  const blend = (of: (sky: SkyName) => number) => of(from) + (of(to) - of(from)) * fade

  return {
    group,
    get turning() { return fade < 1 },
    set(sky, now, at = false) {
      if (sky === to) return
      from = at ? sky : to
      to = sky
      since = at ? -Infinity : now
    },
    step(time, now, view, hush) {
      const k = Math.min(1, (now - since) / TURN)
      fade = k * k * (3 - 2 * k)
      const aspect = view.w / view.h
      uniforms.uFrom.value = KINDS.indexOf(from)
      uniforms.uTo.value = KINDS.indexOf(to)
      uniforms.uFade.value = fade
      uniforms.uAspect.value = s.uAspect!.value = aspect
      uniforms.uTime.value = s.uTime!.value = time
      uniforms.uHush.value = hush
      uniforms.uFoot.value = Math.min(0.62, Math.max(0.12, view.foot))
      uniforms.uSlide.value.set(view.theta * SLIDE, (view.phi - 1.2) * SLIDE)
      s.uSlide!.value.copy(uniforms.uSlide.value)
      // The moon keeps to the side of the town where there is sky, and comes round again when the town is turned.
      const lap = Math.max(Math.PI * 2 * SLIDE, aspect + 0.6)
      const x = (view.centre - 0.5) * aspect + (Math.min(0.13 + aspect * 0.12, 0.34) * (1 - view.open) + Math.min(0.4 * aspect, 0.56) * view.open) - (view.theta - 0.32) * SLIDE
      uniforms.uMoon.value.set(x - lap * Math.round(x / lap), 0.8 - (view.phi - 1.2) * SLIDE, Math.min(0.056, 0.03 + aspect * 0.016))
      s.uMoon!.value.copy(uniforms.uMoon.value)
      s.uPx!.value = view.ratio
      s.uShare!.value = blend((sky) => STARS[sky][0])
      s.uPower!.value = blend((sky) => STARS[sky][1]) * (1 - 0.45 * hush)
      s.uEdge!.value = view.edge
      s.uNear!.value = blend((sky) => (sky === 'moon' ? 1 : 0))
      stars.visible = s.uPower!.value > 0.01
    },
    flash(colour, power, x, y) {
      uniforms.uFlash.value.copy(colour).multiplyScalar(power)
      uniforms.uFlashAt.value.set(x, y)
    },
    dispose() {
      map.dispose()
      sheet.dispose()
      veil.dispose()
      stars.geometry.dispose()
      stars.material.dispose()
    },
  }
}

/** What the glaze and wet eyes reflect: a dark blue room with one large soft moon, a low band of light and a lamp or two. */
export function nightRoom(sky: SkyName) {
  const c = NIGHTS[sky]
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(c.top) }, uLow: { value: new THREE.Color(c.bottom) } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vAt; uniform vec3 uTop, uLow;
      float spot(vec3 at, float from, float to) { return smoothstep(from, to, dot(normalize(vAt), normalize(at))); }
      void main() {
        vec3 c = mix(uLow * 3., uTop * 4., smoothstep(-.1, .8, vAt.y));
        c = mix(uLow * .8, c, smoothstep(-.5, .05, vAt.y));
        c += vec3(.80, .88, 1.) * 16. * spot(vec3(.42, .80, .50), .945, .972);
        c += vec3(.70, .80, 1.) * 5. * spot(vec3(-.85, .42, .25), .90, .95);
        // A long low light in front of the bowl, for the line that runs along its wall.
        c += vec3(.62, .74, 1.) * 2.6 * smoothstep(.16, .05, abs(vAt.y - .26)) * smoothstep(.1, .8, vAt.z);
        c += vec3(1., .62, .28) * 4. * spot(vec3(-.3, .02, .95), .97, .985);
        gl_FragColor = vec4(c, 1.);
      }`,
  })
  const ball = new THREE.SphereGeometry(5, 32, 20)
  const room = new THREE.Scene()
  room.add(new THREE.Mesh(ball, m))
  return { room, dispose: () => { ball.dispose(); m.dispose() } }
}
