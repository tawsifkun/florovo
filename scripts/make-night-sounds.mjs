// Makes the sounds and the music of the New Year edition. Run with `node scripts/make-night-sounds.mjs` on a Mac (it uses afconvert).
// Name some to make only those: `node scripts/make-night-sounds.mjs bell boom1`. `--wav <folder>` also leaves the WAV files there.
// Everything is built from sines and noise here. The tune is "Auld Lang Syne", which is traditional and belongs to everyone.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/newyear/sounds/', import.meta.url))
const TAU = Math.PI * 2
const RATE = 44100

// ------------------------------------------------------------------ tools

let seed = 1
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const between = (a, b) => a + random() * (b - a)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
/** 0 to 1 between two moments, without corners. */
const ease = (t, a, b) => { const v = clamp((t - a) / (b - a), 0, 1); return v * v * (3 - 2 * v) }
const lerp = (a, b, v) => a + (b - a) * v

const sound = (seconds, fill) => {
  const out = new Float64Array(Math.round(seconds * RATE))
  if (fill) for (let i = 0; i < out.length; i++) out[i] = fill(i / RATE)
  return out
}
const hiss = (seconds, shape = () => 1) => sound(seconds, (t) => (random() * 2 - 1) * shape(t))
function add(to, from, loud = 1, at = 0) {
  const start = Math.round(at * RATE)
  for (let i = 0; i < from.length && start + i < to.length; i++) to[start + i] += from[i] * loud
  return to
}
/** Lets through the lows, a band or the highs. The pitch can move while it sounds: `at` is a number or a function of time. */
function filter(from, kind, at, q = 0.7) {
  const out = new Float64Array(from.length)
  let a = 0, b = 0
  for (let i = 0; i < from.length; i++) {
    const g = Math.tan((Math.PI * Math.min(typeof at === 'number' ? at : at(i / RATE), RATE * 0.45)) / RATE)
    const x = from[i], c = 1 / (1 + g * (g + 1 / q))
    const band = c * (a + g * (x - b)), low = b + g * band
    a = 2 * band - a
    b = 2 * low - b
    out[i] = kind === 'low' ? low : kind === 'band' ? band / q : x - band / q - low
  }
  return out
}
/** A sine whose pitch and loudness are functions of time. */
function tone(seconds, pitch, loud) {
  let phase = 0
  return sound(seconds, (t) => { phase += (TAU * pitch(t)) / RATE; return Math.sin(phase) * loud(t) })
}
/** Slow, smooth wandering between -1 and 1. */
function wander(seconds, perSecond) {
  const marks = Array.from({ length: Math.ceil(seconds * perSecond) + 3 }, () => random() * 2 - 1)
  return (t) => { const p = clamp(t * perSecond, 0, marks.length - 2), i = Math.floor(p); return lerp(marks[i], marks[i + 1], ease(p - i, 0, 1)) }
}

function fft(re, im, back = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { let v = re[i]; re[i] = re[j]; re[j] = v; v = im[i]; im[i] = im[j]; im[j] = v }
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((TAU * i) / n); sin[i] = Math.sin((TAU * i) / n) * (back ? 1 : -1) }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = n / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const a = start + k, b = a + half, c = cos[k * step], s = sin[k * step]
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c
        re[b] = re[a] - x; im[b] = im[a] - y
        re[a] += x; im[a] += y
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}
/** The sound as heard in a place. With `round`, whatever rings past the end comes back at the start, so a loop has no seam. */
function heardIn(place, dry, round = false) {
  const n = round ? dry.length : 2 ** Math.ceil(Math.log2(dry.length + place.length))
  const re = new Float64Array(n), im = new Float64Array(n)
  re.set(dry); im.set(place)
  fft(re, im)
  const outRe = new Float64Array(n), outIm = new Float64Array(n)
  // Both went through one transform, as the real and the imaginary part. This takes them apart and multiplies them.
  for (let i = 0; i < n; i++) {
    const j = (n - i) & (n - 1)
    const ar = (re[i] + re[j]) / 2, ai = (im[i] - im[j]) / 2, br = (im[i] + im[j]) / 2, bi = (re[j] - re[i]) / 2
    outRe[i] = ar * br - ai * bi; outIm[i] = ar * bi + ai * br
  }
  fft(outRe, outIm, true)
  return outRe.slice(0, dry.length)
}
/** A soft echo that loses its highs as it goes. `rate` differs for the music. */
function space({ seconds, fade, bright, dark, wait = 0, rate = RATE }) {
  const out = new Float64Array(Math.round(seconds * rate))
  let a = 0, b = 0, power = 0
  for (let i = Math.round(wait * rate); i < out.length; i++) {
    const t = i / rate - wait
    const k = 1 - Math.exp((-TAU * (dark + (bright - dark) * Math.exp(-t / (fade * 0.6)))) / rate)
    a += (random() * 2 - 1 - a) * k
    b += (a - b) * k
    out[i] = b * Math.exp(-t / fade) * Math.min(1, t / 0.004) * (1 - ease(t, seconds * 0.7, seconds - wait))
    power += out[i] ** 2
  }
  // The same loudness whatever its shape, so `wet` means the same everywhere.
  return out.map((v) => v / Math.sqrt(power))
}
/** Made to carry the same energy whatever went into it, so sounds can be mixed by plain numbers. */
const even = (from) => { const all = Math.sqrt(from.reduce((sum, v) => sum + v * v, 0)); return from.map((v) => v / all) }
const mixed = (dry, place, wet) => add(dry.slice(), heardIn(place, dry), wet)

// ------------------------------------------------------------------ sounds

/** The blow of something heavy and soft. Mostly noise, closing fast: a tone alone sounds like a drum. */
function thud(seconds, { low, fade, open }) {
  const s = sound(seconds)
  add(s, even(filter(filter(hiss(seconds, (t) => ease(t, 0, 0.006) * Math.exp(-t / fade)), 'low', (t) => 200 + open * Math.exp(-t / fade), 0.6), 'high', 80)))
  return add(s, even(tone(seconds, (t) => low * (1 + Math.exp(-t / 0.025)), (t) => ease(t, 0, 0.006) * Math.exp(-t / (fade * 1.2)))), 0.6)
}

/**
 * A firework heard from the far side of a valley: a round push of air, then the sound coming back from hills and snow,
 * lower and later each time. `open` is how much of the highs made it here, and with them what a phone's speaker can play.
 */
function boom({ low, hills, seconds = 3, soft = 0.009, open = 1, rolls = 0.42 }) {
  const near = sound(seconds)
  const torn = hiss(seconds, (t) => ease(t, 0, soft) * (Math.exp(-t / 0.095) + 0.3 * Math.exp(-t / 0.36) + 0.06 * Math.exp(-t / 0.95)))
  add(near, even(filter(filter(torn, 'low', (t) => 170 + 460 * open * Math.exp(-t / 0.2), 0.6), 'high', 65)))
  // One slow wave of air under it. This is the part that is felt.
  add(near, even(tone(0.6, (t) => low * (1 + 1.4 * Math.exp(-t / 0.03)), (t) => ease(t, 0, soft) * Math.exp(-t / 0.075))), 0.35)

  // Every return is a smear of the first sound, wider, darker and softer than the one before, and they run into each other.
  // `hills` is how long they keep answering.
  const roll = sound(seconds)
  for (let at = 0.09; at < seconds * 0.7; at += between(0.05, 0.15) * (1 + at * 0.5)) {
    const wide = 0.05 + at * 0.13
    const smear = hiss(wide * 6, (t) => ease(t, 0, wide) * Math.exp(-Math.max(0, t - wide) / wide) * (1 - ease(t, wide * 4, wide * 6)))
    add(roll, even(filter(filter(smear, 'low', (520 * open + 60) / (1 + at * 0.7), 0.6), 'high', 62)), Math.exp(-at / hills) * between(0.35, 1), at)
  }
  const drift = wander(seconds, 7)
  for (let i = 0; i < roll.length; i++) roll[i] *= 1 + 0.35 * drift(i / RATE)
  add(near, roll, rolls)
  // No smooth echo on top: that turns it into a kettledrum. The peaks are pressed down a little, which makes it rounder.
  const top = near.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
  return near.map((v, i) => Math.tanh((v / top) * 1.9) * (1 - ease(i / RATE, seconds * 0.6, seconds)))
}

/** A bell tuned to D, so its low minor third is an F and it can toll over a tune in F. Ratios and decays are those of a church bell of about a ton. */
const BELL = [
  // ratio to the strike note, loudness, seconds until it has faded to a third, difference between its two halves in Hz
  [0.5, 0.5, 2.6, 0.21], // hum
  [1.0, 0.42, 1.5, 0.34], // prime
  [1.2, 0.72, 1.7, 0.45], // tierce
  [1.503, 0.26, 0.75, 0.6], // quint
  [2.0, 1.0, 1.05, 0.52], // nominal
  [2.51, 0.2, 0.42, 0.9],
  [2.67, 0.24, 0.4, 1.1],
  [3.01, 0.78, 0.55, 0.8], // superquint
  [4.17, 0.6, 0.32, 1.2], // octave nominal
  [5.45, 0.36, 0.2, 1.7],
  [6.81, 0.22, 0.13, 2.1],
  [8.24, 0.13, 0.085, 2.6],
]

/** Tiny grains of frozen snow giving way: a few sharp ones, many faint ones. */
function crunch(out, { at, grains, spread, loud, low = 700, high = 3200 }) {
  for (let n = 0; n < grains; n++) {
    // Most of the grains go early, as the weight comes on, and the last ones are far apart.
    const when = at + spread * (0.7 * random() * random() + 0.3 * random())
    const fade = between(0.0009, 0.0035), start = between(0.0003, 0.0014)
    add(out, filter(filter(hiss(0.03, (t) => ease(t, 0, start) * Math.exp(-t / fade)), 'band', between(low, high), 1.1), 'low', 4200), loud * (0.12 + 0.88 * random() ** 2.6) * 2.4, when)
  }
}

/** Someone calling out for joy: the harmonics of a voice, shaped by the way the mouth moves from one vowel to another. Three resonances each: where, how wide, how loud. */
const VOWELS = {
  oo: [[380, 90, 1], [900, 110, 0.55], [2500, 200, 0.06]], ay: [[560, 100, 1], [1950, 150, 0.6], [2700, 200, 0.3]], ah: [[860, 130, 1], [1350, 140, 0.8], [2800, 220, 0.25]],
  ee: [[340, 80, 1], [2300, 160, 0.5], [3100, 220, 0.3]], eh: [[720, 120, 1], [1800, 150, 0.7], [2700, 200, 0.28]],
}
function voice({ seconds, pitch, from, to, size, turn, rough }) {
  const out = sound(seconds)
  const start = between(0.72, 0.9), peak = between(0.18, 0.42), end = between(0.82, 1.02)
  const shake = wander(seconds, 9), quick = wander(seconds, 45), throat = wander(seconds, 90)
  const count = Math.floor(4600 / pitch)
  const phases = Array.from({ length: count }, () => random() * TAU)
  const loud = new Float64Array(count)
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, along = t / seconds
    const f0 = pitch * lerp(start, 1, ease(along, 0, peak)) * lerp(1, end, ease(along, 0.45, 1)) * (1 + 0.03 * shake(t) + 0.012 * quick(t))
    if (i % 64 === 0) {
      const v = ease(along, turn[0], turn[1])
      for (let h = 0; h < count; h++) {
        const hz = f0 * (h + 1)
        let sum = 0
        for (let k = 0; k < 3; k++) {
          const [fa, wa, la] = VOWELS[from][k], [fb, wb, lb] = VOWELS[to][k]
          sum += lerp(la, lb, v) / (1 + ((hz - lerp(fa, fb, v) * size) / (lerp(wa, wb, v) * 1.2)) ** 2)
        }
        // A raised voice has strong overtones, unlike a horn.
        loud[h] = sum / (1 + (hz / 2400) ** 2)
      }
    }
    phase += (TAU * f0) / RATE
    let sum = 0
    for (let h = 0; h < count; h++) sum += loud[h] * Math.sin(phase * (h + 1) + phases[h] + rough * 2 * throat(t) * (h + 1) ** 0.5)
    out[i] = sum * ease(t, 0, 0.05) * (1 - ease(along, 0.5, 1)) * (1 + rough * 0.6 * throat(t))
  }
  const breath = hiss(seconds, (t) => ease(t, 0, 0.06) * (1 - ease(t / seconds, 0.4, 1)))
  const mouth = VOWELS[to]
  return add(add(even(out), even(filter(breath, 'band', mouth[0][0] * size, 3)), 0.12 + 0.3 * rough), even(filter(breath, 'band', mouth[1][0] * size, 4)), 0.1 + 0.3 * rough)
}

/** One tooth of a music box's comb: a clear note, its much higher and shorter overtone, and the pin letting go. Used by `send` and the music. */
function tooth(rate, hz, { bright = 1, long = 1 } = {}) {
  const fade = 1.05 * (700 / hz) ** 0.55 * long
  const out = new Float64Array(Math.round(Math.min(fade * 6.5, 6) * rate))
  const parts = [[1, 0.62, fade], [1 + 0.45 / hz, 0.38, fade * 1.25], [2.002, 0.075, fade * 0.42], [3.01, 0.03, fade * 0.22], [6.27, 0.11 * bright, fade * 0.075], [6.31, 0.05 * bright, fade * 0.11]].filter(([ratio]) => hz * ratio < rate * 0.45)
  let soft = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    let v = 0
    for (const [ratio, loud, gone] of parts) v += loud * Math.sin(TAU * hz * ratio * t) * Math.exp(-t / gone)
    if (t < 0.03) { soft += (random() * 2 - 1 - soft) * 0.4; v += soft * 0.16 * bright * Math.exp(-t / 0.0035) }
    out[i] = v * ease(t, 0, 0.0022) * (1 - ease(i / out.length, 0.75, 1))
  }
  return out
}

/** The bowl with its snow and little houses: close by, and without any boom of its own. */
const village = () => filter(space({ seconds: 1.1, fade: 0.2, bright: 3800, dark: 1100, wait: 0.018 }), 'high', 420)

const make = {
  whistle: () => {
    // Air torn by a small rocket: a rush of noise that climbs and thins out the higher it gets.
    const long = 1.3
    const gust = wander(long, 14), slow = wander(long, 6)
    const climb = (t) => 420 + 2500 * (1 - Math.exp(-t / 0.7)) + 90 * slow(t)
    const swell = (t) => ease(t, 0, 0.13) * (1 - 0.8 * ease(t, 0.24, 1.1)) * (1 - ease(t, 0.95, long)) * (1 + 0.22 * gust(t))
    const s = sound(long)
    // Twice through the filter: steep sides are what makes it rushing air and not a hiss.
    add(s, even(filter(filter(hiss(long, swell), 'band', climb, 1.5), 'band', climb, 1.5)), 1)
    add(s, even(filter(filter(hiss(long, swell), 'band', (t) => climb(t) * 1.9, 1.5), 'band', (t) => climb(t) * 1.9, 1.5)), 0.22)
    // A narrower thread of the same air, enough for the ear to follow it up.
    add(s, even(filter(filter(hiss(long, swell), 'band', climb, 6), 'band', climb, 3)), 0.15)
    // The puff as it leaves the snow.
    add(s, even(filter(hiss(0.5, (t) => ease(t, 0, 0.015) * Math.exp(-t / 0.08)), 'low', (t) => 320 + 900 * Math.exp(-t / 0.06))), 0.32)
    return filter(mixed(s, village(), 0.22), 'high', 150)
  },
  boom1: () => boom({ low: 62, hills: 0.75 }),
  boom2: () => boom({ low: 71, hills: 0.6, open: 1.3, soft: 0.007, seconds: 2.7 }),
  boom3: () => boom({ low: 55, hills: 0.95, open: 0.95, soft: 0.012, seconds: 3.3 }),
  // From the next valley: only the lows arrive, and the hills are as loud as the thing itself.
  boomFar: () => filter(boom({ low: 58, hills: 0.9, open: 0.8, soft: 0.03, rolls: 0.75 }), 'low', 520, 0.55),
  crackle: () => {
    const s = sound(1.7)
    for (let n = 0; n < 260; n++) {
      const at = 0.015 + 1.4 * random() ** 1.5
      const fade = between(0.0008, 0.0028)
      const pop = filter(hiss(0.025, (t) => Math.min(1, t / 0.0004) * Math.exp(-t / fade)), 'band', between(1400, 4300), 1)
      // A few loud ones among many faint ones, as real ones are.
      add(s, pop, (0.07 + 0.93 * random() ** 5) * (1 - 0.6 * (at / 1.4)), at)
    }
    return filter(filter(mixed(s, village(), 0.32), 'low', 5600, 0.6), 'high', 300)
  },
  glitter: () => {
    const long = 2.1
    const s = sound(long)
    // F G A C D: whatever the music is doing, these belong.
    const steps = [0, 2, 4, 7, 9]
    for (let n = 0; n < 190; n++) {
      const at = 1.75 * random() ** 1.25, down = at / 1.75
      const loud = (0.1 + 0.9 * random() ** 3) * (1 - 0.75 * down)
      if (n % 5) {
        // Embers going out: a fizz too short to be a note.
        const fade = between(0.002, 0.009)
        add(s, filter(hiss(0.06, (t) => Math.min(1, t / 0.0008) * Math.exp(-t / fade)), 'band', lerp(5600, 3000, down) * between(0.8, 1.2), 2.2), loud * 0.95, at)
      } else {
        const place = Math.round(lerp(12, 8, down) + between(-2, 2))
        const hz = 698.46 * 2 ** (Math.floor(place / 5) + steps[place % 5] / 12), fade = between(0.018, 0.06)
        add(s, tone(0.4, () => hz, (t) => ease(t, 0, 0.0015) * Math.exp(-t / fade)), loud * 0.3 * (2800 / hz) ** 0.7, at)
      }
    }
    const shimmer = wander(long, 24)
    add(s, filter(hiss(long, (t) => ease(t, 0, 0.12) * (1 - ease(t, 0.2, 1.9)) * (0.65 + 0.5 * shimmer(t))), 'band', (t) => 4800 - 1300 * t, 1.3), 0.12)
    return filter(mixed(s, village(), 0.3), 'low', 6500, 0.6)
  },
  bell: () => {
    const strike = 293.66, long = 5
    const s = sound(long)
    for (const [ratio, loud, fade, apart] of BELL) {
      const hz = strike * ratio
      // A cast bell is never quite round, so each partial is two, a hair apart, and the sound slowly breathes.
      const start = between(-0.9, 0.9)
      const near = 1 - 0.25 * random()
      const swell = 0.0008 + 0.7 / hz
      for (let i = 0; i < s.length; i++) {
        const t = i / RATE
        s[i] += loud * Math.min(1, t / swell) * Math.exp(-t / fade) * (Math.sin(TAU * hz * t) * near + Math.sin(TAU * (hz + apart) * t + start) * 0.45)
      }
    }
    // The clapper.
    add(s, filter(filter(hiss(0.08, (t) => ease(t, 0, 0.001) * Math.exp(-t / 0.009)), 'band', 1900, 0.8), 'low', 3400), 1.5)
    add(s, tone(0.1, (t) => 430 + 200 * Math.exp(-t / 0.01), (t) => ease(t, 0, 0.001) * Math.exp(-t / 0.018)), 0.5)
    const square = space({ seconds: 1.8, fade: 0.42, bright: 1900, dark: 420, wait: 0.035 })
    // Heard from down in the square, not from inside the tower.
    const heard = mixed(filter(s, 'low', 3600, 0.6), square, 0.3)
    for (let i = 0; i < heard.length; i++) heard[i] *= 1 - ease(i / RATE, 3.3, long)
    return heard
  },
  tick: () => {
    const s = sound(0.3)
    // The two sides of the escapement meet a moment apart.
    for (const [at, loud, up] of [[0, 0.5, 1.14], [0.019, 1, 1]]) {
      for (const [hz, level, fade] of [[349, 0.75, 0.03], [698, 1, 0.021], [1130, 0.55, 0.013], [1870, 0.3, 0.008], [2790, 0.13, 0.005]]) {
        add(s, tone(0.25, () => hz * up, (t) => ease(t, 0, 0.0012) * Math.exp(-t / fade)), loud * level, at)
      }
      add(s, filter(hiss(0.02, (t) => Math.exp(-t / 0.0018)), 'band', 1500, 0.9), loud * 0.5, at)
    }
    return mixed(s, space({ seconds: 0.25, fade: 0.045, bright: 2200, dark: 700, wait: 0.006 }), 0.3)
  },
  lift: () => {
    const long = 2.6
    const s = sound(long)
    const flame = wander(long, 8), slow = wander(long, 3)
    // The flame fills the paper, then it is only warm air going past.
    const breath = (t) => ease(t, 0, 0.6) * (1 - 0.88 * ease(t, 0.6, 1.8)) * (1 - ease(t, 1.5, 2.55)) * (1 + 0.08 * flame(t) + 0.12 * slow(t))
    const warm = (t) => 430 + 420 * ease(t, 0, 1)
    add(s, even(filter(filter(hiss(long, breath), 'band', warm, 1.2), 'band', warm, 1.2)), 1)
    add(s, even(filter(filter(hiss(long, breath), 'band', (t) => warm(t) * 2.2, 1.4), 'band', (t) => warm(t) * 2.2, 1.4)), 0.3)
    ;[1046.5, 1396.9, 1760].forEach((hz, i) => {
      add(s, even(tone(1.8, () => hz, (t) => ease(t, 0, 0.01) * Math.exp(-t / 0.4))), 0.3 - i * 0.05, 0.5 + i * 0.15)
      add(s, even(tone(1.8, () => hz * 1.0009, (t) => ease(t, 0, 0.016) * Math.exp(-t / 0.5))), 0.18 - i * 0.03, 0.5 + i * 0.15)
    })
    return filter(mixed(s, village(), 0.3), 'high', 150)
  },
  plant: () => {
    const s = sound(0.65)
    crunch(s, { at: 0.004, grains: 150, spread: 0.3, loud: 0.9 })
    // The snow closes round the stick.
    add(s, filter(filter(hiss(0.3, (t) => ease(t, 0, 0.02) * Math.exp(-t / 0.05)), 'band', (t) => 1700 - 2600 * t, 0.8), 'low', 3200), 0.45, 0.01)
    add(s, thud(0.4, { low: 105, fade: 0.035, open: 900 }), 8, 0.05)
    crunch(s, { at: 0.19, grains: 22, spread: 0.3, loud: 0.25 })
    return filter(mixed(s, village(), 0.2), 'high', 90)
  },
  dig: () => {
    const s = sound(1.25)
    const scoop = (at, long, loud) => {
      const rub = wander(long, 30)
      const push = (t) => ease(t, 0, long * 0.35) * (1 - ease(t, long * 0.45, long)) * (1 + 0.45 * rub(t))
      add(s, filter(filter(hiss(long, push), 'band', (t) => 800 + (1000 * t) / long, 0.8), 'low', 3400), 0.42 * loud, at)
      crunch(s, { at, grains: 170, spread: long * 1.25, loud: 0.75 * loud, low: 600, high: 2800 })
    }
    scoop(0, 0.3, 0.9)
    scoop(0.36, 0.34, 1)
    // Something with a lid settles, or comes free.
    add(s, thud(0.45, { low: 98, fade: 0.045, open: 800 }), 8, 0.76)
    crunch(s, { at: 0.77, grains: 50, spread: 0.34, loud: 0.45 })
    return filter(mixed(s, village(), 0.2), 'high', 90)
  },
  cheer: () => {
    // The most human of the crowds that were tried.
    seed = 2001
    const long = 2.8
    const s = sound(long)
    const calls = [['ee', 'eh', [0.03, 0.18]], ['oo', 'oo', [0.2, 0.9]], ['ee', 'ah', [0.03, 0.2]], ['ay', 'ay', [0.4, 0.8]], ['ah', 'ah', [0.1, 0.5]], ['ah', 'ay', [0.15, 0.5]], ['eh', 'ay', [0.1, 0.4]]]
    for (let n = 0; n < 22; n++) {
      const [from, to, turn] = calls[n % calls.length]
      // Children, women and men, all of them pitched up by the moment.
      const [pitch, size] = [[between(420, 720), between(1.2, 1.35)], [between(330, 560), between(1.08, 1.2)], [between(210, 390), between(0.94, 1.04)]][n % 3]
      const at = n < 6 ? between(0, 0.16) : between(0.08, 1.3)
      add(s, voice({ seconds: between(0.35, 1.2), pitch, from, to, size, turn, rough: random() ** 2 }), between(0.3, 1), at)
    }
    // Few enough voices to be people, and no echo: more of either and they melt into a horn.
    // Hands in mittens.
    for (let n = 0; n < 90; n++) add(s, even(filter(hiss(0.05, (t) => ease(t, 0, 0.0015) * Math.exp(-t / 0.008)), 'band', between(600, 1500), 1)), between(0.1, 0.3), between(0.2, 2.1))
    const far = filter(filter(s, 'low', 4200, 0.6), 'high', 300)
    for (let i = 0; i < far.length; i++) far[i] *= 1 - ease(i / RATE, 1.7, long)
    return far
  },
  send: () => {
    const s = sound(2)
    ;[698.46, 880, 1046.5, 1396.9].forEach((hz, i) => add(s, tooth(RATE, hz, { long: 0.55 + i * 0.1 }), 0.62 + i * 0.1, i * 0.1))
    add(s, tooth(RATE, 2093, { long: 0.7, bright: 0.5 }), 0.26, 0.47)
    // A little air under it, going up with the notes.
    add(s, filter(hiss(0.8, (t) => ease(t, 0, 0.3) * (1 - ease(t, 0.35, 0.8))), 'band', (t) => 700 + 2200 * t, 1.6), 0.1)
    return mixed(s, village(), 0.4)
  },
}

// ------------------------------------------------------------------ music

/** 2 to the 21st samples at 32 kHz: 65.536 seconds, a length the echo can go round and round in exactly. */
const MUSIC = { rate: 32000, length: 2 ** 21, /** Seconds of the loop repeated before and after it, so a decoder that shifts things a little never meets silence. */ spare: 0.2 }

/** "Auld Lang Syne" in F, four beats to a bar. Note, then beats. The first bar breathes and holds the pickup; the last one lets the end ring. */
const TUNE = `
  -:3 C5:1
  F5:1.5 F5:.5 F5:1 A5:1 | G5:1.5 F5:.5 G5:1 A5:1 | F5:1.5 F5:.5 A5:1 C6:1 | D6:3 D6:1
  C6:1.5 A5:.5 A5:1 F5:1 | G5:1.5 F5:.5 G5:1 A5:1 | F5:1.5 D5:.5 D5:1 C5:1 | F5:3 D6:1
  C6:1.5 A5:.5 A5:1 F5:1 | G5:1.5 F5:.5 G5:1 D6:1 | C6:1.5 A5:.5 A5:1 C6:1 | D6:3 D6:1
  C6:1.5 A5:.5 A5:1 F5:1 | G5:1.5 F5:.5 G5:1 A5:1 | F5:1.5 D5:.5 D5:1 C5:1 | F5:3 -:1
  -:4`
/** Felt piano, bar by bar: beat, bass, the notes above it. The second time round the bass walks down under the same tune. */
const CHORDS = [
  [[0, 'F2', 'C3 A3']],
  [[0, 'F2', 'C3 A3 C4'], [2, '', 'F3 A3']], [[0, 'C3', 'G3 Bb3 E4'], [2, '', 'G3 C4']], [[0, 'F2', 'C3 A3 C4'], [2, 'A2', 'Eb3 A3']], [[0, 'Bb2', 'F3 Bb3 D4'], [2, '', 'F3 Bb3']],
  [[0, 'A2', 'F3 C4'], [2, 'D3', 'F3 A3']], [[0, 'G2', 'F3 Bb3 D4'], [2, 'C3', 'E3 Bb3']], [[0, 'Bb2', 'F3 D4'], [2, 'C3', 'E3 Bb3']], [[0, 'F2', 'C3 A3 C4'], [2, '', 'C3 F3']],
  [[0, 'F3', 'A3 C4 F4'], [2, '', 'A3 C4']], [[0, 'E3', 'G3 C4'], [2, '', 'Bb3 C4']], [[0, 'D3', 'F3 A3 C4'], [2, 'Eb3', 'F3 A3 C4']], [[0, 'Bb2', 'F3 Bb3 D4'], [2, 'G2', 'F3 Bb3']],
  [[0, 'A2', 'F3 C4'], [2, 'D3', 'F3 A3']], [[0, 'G2', 'F3 Bb3 D4'], [2, 'C3', 'E3 Bb3']], [[0, 'Bb2', 'F3 D4'], [2, 'C3', 'E3 G3 Bb3']], [[0, 'F2', 'C3 A3 C4'], [2, '', 'F3 A3']],
  [[0, 'F2', 'D3 Bb3'], [2, '', 'C3 A3']],
]
/** The box answers itself while a long note rings: bar, beat, note. */
const ANSWERS = [[4, 1.5, 'Bb5'], [4, 2, 'F6'], [8, 1, 'A5'], [8, 1.5, 'C6'], [8, 2, 'F6'], [12, 1, 'Bb5'], [12, 1.5, 'D6'], [12, 2, 'F6'], [16, 1, 'A5'], [16, 1.5, 'C6'], [16, 2.5, 'F6'], [17, 0.5, 'D6'], [17, 1.5, 'Bb5'], [17, 2.5, 'A5'], [17, 3.5, 'F5']]
/** A second tooth under the tune in the chorus: bar, beat, note. */
const UNDER = [[9, 0, 'A5'], [9, 2, 'F5'], [10, 0, 'E5'], [10, 2, 'E5'], [11, 0, 'A5'], [11, 2, 'F5'], [12, 0, 'Bb5'], [13, 0, 'A5'], [13, 2, 'F5'], [14, 0, 'D5'], [14, 2, 'E5'], [15, 0, 'D5'], [15, 2, 'Bb4'], [16, 0, 'C5']]

const pitch = (name) => {
  const [, letter, bend, octave] = /^([A-G])(b?)(\d)$/.exec(name)
  return 440 * 2 ** ((({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 })[letter] - (bend ? 1 : 0)) / 12 + Number(octave) - 4)
}
const BARS = CHORDS.length
/** Seconds from the start of the loop to a bar and beat. Phrases slow a little as they end, the way a breath does. */
const when = (() => {
  const beats = Array.from({ length: BARS * 4 }, (_, i) => {
    const bar = Math.floor(i / 4), beat = i % 4
    if (bar === 0) return beat === 3 ? 1.02 : 0.96
    if (bar === BARS - 1) return 1.06
    if (bar % 8 === 0) return [1.03, 1.06, 1.1, 1.12][beat]
    if (bar % 4 === 0) return [1, 1.02, 1.05, 1.05][beat]
    if (bar % 8 === 7) return [1, 1, 1.03, 1.07][beat]
    return bar % 2 ? 0.975 : 0.99
  })
  const scale = MUSIC.length / MUSIC.rate / beats.reduce((a, b) => a + b)
  const starts = [0]
  for (const b of beats) starts.push(starts.at(-1) + b * scale)
  return (bar, beat) => { const at = bar * 4 + beat, i = Math.floor(at); return lerp(starts[i], starts[i + 1] ?? starts[i], at - i) }
})()
/** The tune as { at, hz, seconds }, and a check that every bar is full. */
function tune() {
  const notes = []
  let at = 0
  for (const [, name, beats] of TUNE.matchAll(/([A-G]b?\d|-):([\d.]+)/g)) {
    if (name !== '-') notes.push({ name, bar: Math.floor(at / 4), beat: at % 4, beats: Number(beats), at: when(Math.floor(at / 4), at % 4), hz: pitch(name) })
    if (Math.floor(at / 4) !== Math.floor((at + Number(beats) - 0.01) / 4)) throw new Error(`${name} at beat ${at} runs over the bar`)
    at += Number(beats)
  }
  if (at !== BARS * 4) throw new Error(`The tune has ${at} beats, the chords ${BARS * 4}`)
  return notes
}

/** A low string or two struck through felt: no edge, the overtones gone before the note is. */
function felt(hz, seconds, loud) {
  const { rate } = MUSIC
  const out = new Float64Array(Math.round((seconds + 1.2) * rate))
  const fade = 2.4 * (131 / hz) ** 0.45
  const parts = []
  for (let n = 1; n <= 14; n++) {
    const f = n * hz * Math.sqrt(1 + 0.00035 * n * n)
    if (f > 3800) break
    // A soft hammer: the higher the overtone the less of it, and none of the one it strikes at the node of.
    const level = (n ** -0.9 * Math.exp(-f / (400 + 200 * loud)) * Math.abs(Math.sin((Math.PI * n) / 7.6))) / 0.4
    const gone = fade / (1 + 0.32 * (n - 1))
    parts.push([f, level, gone], [f * 1.0004 + 0.08, level * 0.7, gone * 1.5])
  }
  let a = 0, b = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    let v = 0
    for (let p = 0; p < parts.length; p++) v += parts[p][1] * Math.sin(TAU * parts[p][0] * t) * Math.exp(-t / parts[p][2])
    // The felt itself.
    if (t < 0.15) { a += (random() * 2 - 1 - a) * 0.09; b += (a - b) * 0.09; v += b * 1.1 * Math.exp(-t / 0.022) }
    out[i] = v * loud * ease(t, 0, 0.011) * (t < seconds ? 1 : Math.exp(-(t - seconds) / 0.28)) * (1 - ease(t, seconds + 0.8, seconds + 1.2))
  }
  return out
}

function music() {
  seed = 27
  const { rate, length } = MUSIC
  const loop = length / rate
  const channels = () => [new Float64Array(length), new Float64Array(length)]
  const box = channels(), piano = channels(), drone = channels()
  /** `side` -1 to 1. Whatever rings past the end of the loop carries on at its start. */
  const lay = ([left, right], from, at, loud, side) => {
    const start = Math.round(at * rate) + length, l = loud * Math.cos((Math.PI / 4) * (1 + side)), r = loud * Math.sin((Math.PI / 4) * (1 + side))
    for (let i = 0; i < from.length; i++) { const to = (start + i) % length; left[to] += from[i] * l; right[to] += from[i] * r }
  }

  const notes = tune()
  notes.forEach((note, n) => {
    // Phrases swell to their third bar. The first note of a bar leans a little.
    const phrase = [0.86, 0.92, 1, 0.94][(note.bar + 3) % 4] * (note.bar > 8 ? 1.06 : 1)
    const loud = phrase * (note.beat === 0 ? 1.06 : note.beats < 1 ? 0.76 : 0.93) * between(0.96, 1.04)
    const played = tooth(rate, note.hz, { long: 0.42 + 0.26 * Math.min(note.beats, 3), bright: 1.7 })
    // A tooth is hushed just before it is plucked again, or the old note would eat the new one.
    const again = notes.slice(n + 1).find((other) => other.hz === note.hz)
    if (again) for (let i = 0; i < played.length; i++) played[i] *= 1 - ease(i / rate, again.at - note.at - 0.07, again.at - note.at - 0.012)
    // A comb has its low teeth on the left.
    lay(box, played, note.at + between(-0.005, 0.005), loud, Math.log2(note.hz / 740) * 0.5)
  })
  for (const [bar, beat, name] of ANSWERS) lay(box, tooth(rate, pitch(name), { bright: 0.6 }), when(bar, beat) + between(0, 0.012), 0.26, Math.log2(pitch(name) / 740) * 0.6)
  for (const [bar, beat, name] of UNDER) lay(box, tooth(rate, pitch(name), { bright: 0.5 }), when(bar, beat) + 0.012, 0.19, -0.35)

  CHORDS.forEach((bar, b) => bar.forEach(([beat, bass, above], i) => {
    const at = when(b, beat), until = when(b, bar[i + 1]?.[0] ?? 3.96)
    const soft = beat === 0 ? 1 : 0.68
    if (bass) lay(piano, felt(pitch(bass), (bar[i + 1] && !bar[i + 1][1] ? when(b, 3.96) : until) - at, 0.9 * soft), at, 0.62, -0.22)
    // Rolled upwards, one finger after another.
    above.split(' ').forEach((name, n) => lay(piano, felt(pitch(name), until - at - 0.03 * n, 0.62 * soft * between(0.92, 1.06)), at + 0.026 * (n + 1) + between(0, 0.008), 0.5, 0.05 + 0.13 * n))
  }))

  // The drone never stops, so every wave in it goes round the loop a whole number of times.
  for (const [hz, loud] of [[pitch('F2'), 1], [pitch('C3'), 0.62], [pitch('F3'), 0.3]]) {
    for (let n = 1; n <= 7; n++) {
      if (hz * n > 900) break
      for (const [apart, side] of [[-0.11, -0.7], [0.07, 0], [0.16, 0.7]]) {
        const turns = Math.round((hz + apart) * n * loop), breath = Math.round(between(3, 9)), start = random() * TAU, offset = random() * TAU
        const level = loud * n ** -1.35 * Math.exp((-hz * n) / 700) * 0.4
        const l = level * Math.cos((Math.PI / 4) * (1 + side)), r = level * Math.sin((Math.PI / 4) * (1 + side))
        const step = (TAU * turns) / length
        for (let i = 0; i < length; i++) {
          const v = Math.sin(step * i + start) * (0.72 + 0.28 * Math.sin((TAU * breath * i) / length + offset))
          drone[0][i] += v * l; drone[1][i] += v * r
        }
      }
    }
  }

  return [0, 1].map((side) => {
    const room = space({ seconds: 2.6, fade: 0.55, bright: 3400, dark: 700, wait: 0.022 + side * 0.004, rate })
    const dry = new Float64Array(length), sent = new Float64Array(length)
    for (let i = 0; i < length; i++) {
      dry[i] = box[side][i] * 0.46 + piano[side][i] * 0.19 + drone[side][i] * 0.045
      sent[i] = box[side][i] * 0.32 + piano[side][i] * 0.14
    }
    const wet = heardIn(room, sent, true)
    return dry.map((v, i) => v + wet[i] * 0.5)
  })
}

// ------------------------------------------------------------------ files

/** How loud the highest peak is, as a share of full scale. The compression to AAC adds a little, so none is close to 1. */
const PEAK = 0.72

function wav(channels, rate) {
  const frames = channels[0].length, wide = channels.length * 2
  const out = Buffer.alloc(44 + frames * wide)
  out.write('RIFF', 0); out.writeUInt32LE(36 + frames * wide, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20); out.writeUInt16LE(channels.length, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * wide, 28)
  out.writeUInt16LE(wide, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(frames * wide, 40)
  let top = 0
  for (const c of channels) for (const v of c) top = Math.max(top, Math.abs(v))
  // A trace of noise, so the quietest tails fade away instead of breaking up.
  for (let i = 0; i < frames; i++) channels.forEach((c, n) => out.writeInt16LE(Math.round((c[i] / top) * PEAK * 32767 + random() - random()), 44 + (i * channels.length + n) * 2))
  return out
}

const asked = process.argv.slice(2)
const keep = asked.includes('--wav') ? asked.splice(asked.indexOf('--wav'), 2)[1] : undefined
const folder = keep ?? mkdtempSync(join(tmpdir(), 'florovo-'))
mkdirSync(folder, { recursive: true })
mkdirSync(OUT, { recursive: true })

function save(name, channels, rate, bits) {
  const from = join(folder, name + '.wav')
  writeFileSync(from, wav(channels, rate))
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(bits), '-q', '127', from, join(OUT, name + '.m4a')])
}
Object.entries(make).forEach(([name, build], n) => {
  if (asked.length && !asked.includes(name)) return
  // Every sound has its own row of chance, so changing one leaves the others as they were.
  seed = 1000 + n * 77
  const s = build()
  const tail = Math.round(0.04 * RATE)
  for (let i = 0; i < tail; i++) s[s.length - 1 - i] *= i / tail
  save(name, [s], RATE, 56000)
})
if (!asked.length || asked.includes('music')) {
  const spare = Math.round(MUSIC.spare * MUSIC.rate)
  save('music', music().map((c) => {
    const out = new Float64Array(MUSIC.length + spare * 2)
    out.set(c.subarray(MUSIC.length - spare)); out.set(c, spare); out.set(c.subarray(0, spare), spare + MUSIC.length)
    return out
  }), MUSIC.rate, 80000)
}
if (keep) writeFileSync(join(keep, 'tune.json'), JSON.stringify({ notes: tune(), loop: MUSIC.length / MUSIC.rate, spare: MUSIC.spare }))
