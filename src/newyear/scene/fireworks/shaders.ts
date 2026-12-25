import * as THREE from 'three'

/**
 * Light laid over light. Screen instead of plain addition: many bursts on top of one another stay colours for much longer
 * before they turn white. It also leaves honest alpha behind, so it works over a sky mesh and over a see-through canvas.
 */
export const LIGHT_BLEND = {
  transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const

/** The same, but it can also hold back what is behind it. */
export const BODY_BLEND = { ...LIGHT_BLEND, blendDst: THREE.OneMinusSrcAlphaFactor } as const

const HASH = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }`

/** Turns a point of a trail into a corner of a soft ribbon, and a head into a square facing the screen. Thin things never get thinner than a pixel; they get fainter. */
const STROKE = `
  uniform vec2 uView;
  varying vec3 vAt;
  float stroke(vec3 here, vec3 ahead, float wide, float halo) {
    vec4 a = projectionMatrix * viewMatrix * vec4(here, 1.);
    float unit = uView.y * .5 * projectionMatrix[1][1] / a.w;
    float px = min(wide * unit, uView.y * .014), faint = 1.;
    vec2 off;
    if (position.z > .5) {
      px = max(px * halo, 2.2);
      off = position.xy * px;
      vAt = vec3(position.xy, 1.);
    } else {
      vec4 b = projectionMatrix * viewMatrix * vec4(ahead, 1.);
      vec2 along = (b.xy / b.w - a.xy / a.w) * uView;
      float far = length(along);
      along = far > .0001 ? along / far : vec2(0., 1.);
      faint = min(1., px / 1.1);
      px = max(px, 1.1);
      off = vec2(-along.y, along.x) * position.y * px;
      vAt = vec3(0., position.y, 0.);
    }
    gl_Position = a;
    gl_Position.xy += off * 2. / uView * a.w;
    return faint;
  }`

/**
 * One spark is a ribbon that follows its own path back in time, and a small glow at its head.
 * position: x runs from the head (0) to the end of the trail (1), y is the side, z is 1 for the corners of the glow.
 */
export const sparkVertex = `
  attribute vec4 aFrom, aOut, aSide, aHow, aMain, aSecond, aWave;
  uniform float uTime;
  uniform vec2 uWind;
  varying vec3 vTint;
  varying vec3 vGrain;
  varying float vHeat;
  ${HASH}
  ${STROKE}
  /* Thrown out, held back by the air, then carried down and off by the wind. aSide lets a path curl or waver. */
  vec3 path(float s) {
    float f = 1. - exp(-aHow.x * s), turn = aSide.w * f + aWave.x * sin(aWave.y * s);
    return aFrom.xyz + (aOut.xyz * cos(turn) + aSide.xyz * sin(turn)) * (f / aHow.x) + vec3(uWind.x, -aHow.y, uWind.y) * (s - f / aHow.x);
  }
  /* What a spark leaves behind hangs in the air and sinks. */
  vec3 trail(float s, float lag) { return path(s) + vec3(uWind.x * .5, -.1, uWind.y * .5) * lag; }
  void main() {
    float age = uTime - aFrom.w, life = aOut.w;
    vTint = vec3(0.); vGrain = vec3(0.); vHeat = 0.; vAt = vec3(1.);
    gl_Position = vec4(2., 2., 2., 1.);
    #ifdef CALM
      if (age <= 0. || age >= life) return;
      float shown = smoothstep(0., .6, age) * (1. - smoothstep(.45, 1., age / life));
      float s = (1.5 + age * .3) / aHow.x, lag = position.z > .5 ? 0. : min(aHow.z, s * .8) * position.x;
      float u = 0., burn = shown * .8, old = lag / aHow.z;
      s -= lag;
    #else
      if (age <= 0. || age >= life + aHow.z) return;
      float dead = max(0., age - life);
      float lag = position.z > .5 ? dead : mix(dead, min(aHow.z, age), pow(position.x, 1.4));
      float s = age - lag, u = s / life, old = lag / aHow.z;
      float burn = (1.12 - .34 * u) * (1. - smoothstep(.6, 1., u));
      /* The middle goes dark first, so the burst opens like a flower. */
      burn *= mix(1., smoothstep(0., .24, s), smoothstep(.2, .8, age) * step(position.z, .5));
      float flick = hash(vec2(aMain.w * 91., floor(uTime * 22. + aMain.w * 7.)));
      flick *= flick;
      burn = mix(burn, (1. - .7 * smoothstep(.7, 1., u)) * (1. - smoothstep(.97, 1., u)) * flick * flick * 3.4, aWave.w * smoothstep(.45, .8, u));
    #endif
    float fade = 1. - old;
    burn *= fade * sqrt(fade);
    vec3 here = trail(s, lag);
    /* The glow at the head stays small even on a thick trail. */
    float faint = stroke(here, trail(s + .012, lag), position.z > .5 ? min(aHow.w, .034) : aHow.w * (.35 + .65 * fade), 5.5);
    vec3 tint = mix(aMain.rgb, aSecond.rgb, smoothstep(aSecond.w - .07, aSecond.w + .07, u));
    float ember = max(smoothstep(.5, 1., u), old * .75);
    vTint = mix(tint, vec3(1., .4, .12) * dot(tint, vec3(.4, .45, .15)), ember * .55) * burn * faint;
    vGrain = vec3(s * 46., aMain.w * 57., aWave.z * (1. - position.z) * smoothstep(.04, .3, old));
    #ifndef CALM
      vHeat = exp(-s * 7.) * burn;
    #endif
  }`

export const sparkFragment = `
  precision highp float;
  uniform float uTime;
  varying vec3 vTint;
  varying vec3 vGrain;
  varying vec3 vAt;
  varying float vHeat;
  ${HASH}
  void main() {
    float f = max(0., 1. - dot(vAt.xy, vAt.xy));
    float f2 = f * f, f8 = f2 * f2 * f2 * f2, core = f8 * f8 * f8;
    /* A head is a hot point in a soft skirt of its own colour. A trail is a line that is brightest along its middle. */
    vec3 head = vTint * vTint * f2 * f * .34 + (vTint * .75 + .38 * dot(vTint, vec3(.33))) * core * 1.5;
    vec3 line = vTint * f2 * .85;
    float g = hash(vec2(floor(vGrain.x), floor(vGrain.y) + floor(uTime * 11.)));
    line *= mix(1., .22 + 2.6 * g * g * g, vGrain.z);
    vec3 light = mix(line, head, vAt.z) + vHeat * mix(f2 * f2, core, vAt.z) * .8;
    light = min(light, 1.);
    gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
  }`

/** The big soft things of a burst: its flash (kind 0), the glow round it (1) and the smoke it leaves (2). Smoke stays, and every later burst lights it again. */
export const glowVertex = `
  attribute vec4 aFrom, aTint, aHow, aDrift;
  uniform float uTime;
  uniform vec3 uSky;
  varying vec2 vAt;
  varying vec3 vTint;
  varying vec2 vCloud;
  void main() {
    float age = uTime - aFrom.w, life = aHow.y, u = age / life, kind = aTint.w;
    vAt = vec2(0.); vTint = vec3(0.); vCloud = vec2(0.);
    gl_Position = vec4(2., 2., 2., 1.);
    if (age <= 0. || u >= 1.) return;
    float size = aHow.x, power;
    vec3 tint = aTint.rgb;
    if (kind < .5) {
      size *= .45 + .55 * (1. - exp(-age * 26.));
      power = exp(-age * 15.) * (1. - u);
    } else if (kind < 1.5) {
      #ifdef CALM
        power = smoothstep(0., .7, age) * (1. - smoothstep(.4, 1., u)) * .6;
      #else
        size *= .7 + .3 * (1. - exp(-age * 5.));
        power = (1. - exp(-age * 30.)) * (.72 * exp(-age * 2.6) + .28 * (1. - u)) * (1. - u);
      #endif
    } else {
      float open = 1. - exp(-age * 1.1);
      size *= .45 + .55 * open + .25 * u;
      power = smoothstep(0., .5, age) * (1. - u) * (1. - u);
      tint = tint * exp(-age * 1.5) * 1.6 + uSky + vec3(.10, .13, .2);
    }
    vTint = tint * power * aHow.z;
    vAt = position.xy;
    float a = aHow.w * 6.2832 + age * .05 * (aHow.w - .5), c = cos(a), s = sin(a);
    vCloud = kind > 1.5 ? mat2(c, s, -s, c) * position.xy * .5 + .5 : vec2(-1., step(kind, .5));
    vec4 at = viewMatrix * vec4(aFrom.xyz + aDrift.xyz * age, 1.);
    at.xy += position.xy * size;
    gl_Position = projectionMatrix * at;
  }`

export const glowFragment = `
  precision highp float;
  uniform sampler2D uCloud;
  varying vec2 vAt;
  varying vec3 vTint;
  varying vec2 vCloud;
  ${HASH}
  void main() {
    float f = max(0., 1. - dot(vAt, vAt)), f3 = f * f * f, shape;
    /* A flash is white hot in the middle, a halo is soft all through. */
    if (vCloud.x < 0.) shape = f3 * (.45 + .55 * f * f) + vCloud.y * f3 * f3 * f3 * f3 * f3 * 1.3;
    else shape = texture2D(uCloud, vCloud).r * f;
    /* A little noise, so a wide faint glow doesn't show steps on a dark sky. */
    vec3 light = clamp(vTint * shape + (hash(gl_FragCoord.xy) - .5) / 200. * step(.002, shape), 0., 1.);
    gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
  }`

/** Gold glitter all over the sky. It lives in front of the camera and wraps round, so there is always just enough of it. */
export const rainVertex = `
  uniform float uTime, uRain, uFar, uSize;
  uniform vec2 uSpan;
  varying float vShine;
  void main() {
    float seed = fract(position.z * 57.31), deep = 1.05 + position.z * .5;
    float fall = uTime * (.045 + .05 * seed) / deep;
    vec2 at = vec2(position.x + sin(uTime * (.4 + seed) + seed * 40.) * .02, mod(position.y - fall, 1.));
    float spin = abs(sin(uTime * (1.3 + seed * 2.2) + seed * 71.));
    float turn = spin * spin;
    turn *= turn;
    vShine = (.12 + .95 * turn * turn) * smoothstep(seed, seed + .15, uRain * 1.15) * smoothstep(.16, .42, at.y) * smoothstep(1., .92, at.y);
    gl_Position = projectionMatrix * vec4((at.x * 2. - 1.) * uSpan.x * deep, (at.y * 2. - 1.) * uSpan.y * deep, -uFar * deep, 1.);
    gl_PointSize = uSize * (1. + 1.3 * position.z * seed + turn * .8);
  }`

export const rainFragment = `
  precision highp float;
  varying float vShine;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float f = max(0., 1. - dot(p, p)), f4 = f * f * f * f;
    vec3 light = min((vec3(1., .66, .2) * f * f * .4 + vec3(1., .88, .6) * f4 * f4) * vShine, 1.);
    gl_FragColor = vec4(light, light.r);
  }`

/**
 * The year. Every spark leaves the opening burst, is drawn to its own place in the numerals, stays, and lets go.
 * Places are measured in widths of the whole text, so one set of points serves any size.
 */
export const yearVertex = `
  attribute vec4 aOut, aTo, aWhen;
  uniform float uTime, uLet, uWidth, uTall;
  uniform vec3 uAt, uRight, uUp, uBack;
  varying vec3 vTint;
  varying vec3 vGrain;
  varying float vHeat;
  ${HASH}
  ${STROKE}
  float drawn(float s) {
    float m = clamp((s - aWhen.x) / aWhen.y, 0., 1.);
    return m * m * m * (m * (m * 6. - 15.) + 10.);
  }
  vec3 path(float s) {
    float m = drawn(s), e = (1. - exp(-3.2 * s)) / 3.2;
    vec3 free = aOut.xyz * e - vec3(0., .3 * (s - e), 0.);
    vec3 p = mix(free, vec3(aTo.xy * uWidth, 0.), m);
    /* They swing in on a curve rather than straight. */
    p.xy += vec2(-aTo.y, aTo.x) * uWidth * sin(m * 3.1416) * aTo.w;
    float q = max(0., s - uLet - aWhen.z), g = (1. - exp(-1.9 * q)) / 1.9;
    p += vec3(aOut.x * .1 * g + sin(q * 3. + aTo.z * 40.) * .05 * min(q, 1.), aOut.y * .05 * g - (.75 + .5 * aTo.z) * (q - g), aOut.z * .08 * g);
    return uAt + uRight * p.x + uUp * p.y + uBack * p.z;
  }
  void main() {
    vTint = vec3(0.); vGrain = vec3(0.); vHeat = 0.; vAt = vec3(1.);
    gl_Position = vec4(2., 2., 2., 1.);
    float falling = uTime - uLet - aWhen.z, over = falling / (1.1 + aTo.z * 1.1);
    if (uTime <= 0. || over >= 1.) return;
    float m = drawn(uTime);
    #ifdef CALM
      float lag = 0., s = aWhen.x + aWhen.y + max(0., falling) * .5, there = 1.;
      float burn = smoothstep(0., .7, uTime - aWhen.x * .5) * (1. - smoothstep(0., .8, falling));
    #else
      float loose = max(1. - smoothstep(.75, 1., m), step(.0001, falling));
      float lag = position.z > .5 ? 0. : min(mix(.03, .26, loose), uTime) * position.x;
      float s = uTime - lag, there = smoothstep(.9, 1., m) * (1. - smoothstep(0., .2, falling));
      float since = uTime - aWhen.x - aWhen.y;
      float flick = hash(vec2(aTo.z * 91., floor(uTime * 20. + aTo.z * 7.)));
      float burn = mix(.9, 1., there) + .45 * exp(-since * since * 90.) * step(.0001, m);
      burn *= falling > 0. ? (1. - over) * mix(1., flick * flick * 2.8, smoothstep(.05, .35, over)) : 1.;
    #endif
    /* A breath of light passes through the numerals, and single sparks flare up now and then. */
    float wave = aTo.x + aTo.y * .35 - (uTime - 1.5) * .55 + .5, glint = sin(uTime * (2.2 + aTo.z * 3.) + aTo.z * 80.);
    glint = glint * glint * glint * glint;
    float shine = there * (.8 * exp(-wave * wave * 90.) + .9 * glint * glint * glint);
    float faint = stroke(path(s), path(s + .012), aWhen.w * uWidth * (1. - .6 * position.x * step(position.z, .5)) * (1. + shine * .35), 5.);
    vec3 tint = mix(vec3(1., .5, .13), vec3(1., .86, .5), clamp(aTo.y / uTall + .55, 0., 1.));
    vTint = tint * burn * (.84 + shine) * (1. - .8 * position.x * step(position.z, .5)) * faint;
    vHeat = (.18 * there + shine * .5 + exp(-uTime * 6.)) * burn;
  }`

/** The body of the numerals: a low ember glow inside them and a haze round them, from a small picture of the text. */
export const bodyVertex = `
  uniform float uWidth, uTall;
  uniform vec3 uAt, uRight, uUp;
  uniform vec2 uPad;
  varying vec2 vUv;
  varying vec2 vPlace;
  void main() {
    vUv = position.xy * .5 + .5;
    vPlace = position.xy * uPad * .5;
    gl_Position = projectionMatrix * viewMatrix * vec4(uAt + (uRight * vPlace.x + uUp * vPlace.y) * uWidth, 1.);
  }`

export const bodyFragment = `
  precision highp float;
  uniform sampler2D uText;
  uniform float uBody, uTime, uTall;
  varying vec2 vUv;
  varying vec2 vPlace;
  ${HASH}
  void main() {
    vec4 t = texture2D(uText, vUv);
    float up = clamp(vPlace.y / uTall + .5, 0., 1.);
    float g = hash(floor(vPlace * 330.) + floor(uTime * 9.));
    float wave = vPlace.x + vPlace.y * .35 - (uTime - 1.5) * .55 + .5;
    vec3 body = mix(vec3(.86, .26, .03), vec3(1., .66, .2), up * up) * (.5 + .42 * g * g + .4 * exp(-wave * wave * 60.));
    float ink = t.r * uBody;
    vec3 light = body * ink * .62 + (vec3(1., .5, .14) * (t.g * .12 + t.b * .3)) * uBody * (1. - ink * .6) + (hash(gl_FragCoord.xy) - .5) / 255. * step(.01, t.b);
    /* Inside the numerals the blue of the night is held back, or the gold would turn to clay. */
    light = clamp(light, 0., 1.);
    gl_FragColor = vec4(light, max(ink * .72, max(light.r, max(light.g, light.b))));
  }`
