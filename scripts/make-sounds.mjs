// Makes the site's own sounds. Run with `node scripts/make-sounds.mjs` on a Mac (it uses afconvert).
// An .mp3 with the same name in src/sounds/ is used instead of the .m4a made here.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 44100
const OUT = fileURLToPath(new URL('../src/sounds/', import.meta.url))
const TAU = Math.PI * 2
let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
const sound = (seconds) => new Float32Array(Math.round(seconds * RATE))

/** A round drop: the pitch slides up as it fades, which the ear hears as a bubble. */
function bubble(out, { from, to, slide, fade }) {
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    phase += (TAU * (from + (to - from) * (1 - Math.exp(-t / slide)))) / RATE
    const amp = Math.min(1, t / 0.003) * Math.exp(-t / fade)
    out[i] += amp * (Math.sin(phase) + 0.18 * Math.sin(phase * 2) + 0.05 * Math.sin(phase * 3))
  }
}
/** One plucked note, somewhere between a kalimba and a music box. */
function pluck(out, at, pitch, { loud = 1, fade = 0.4, bright = 0.3 } = {}) {
  const start = Math.round(at * RATE)
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / RATE
    const tone = Math.sin(TAU * pitch * t) * Math.exp(-t / fade)
    const ring = Math.sin(TAU * pitch * 2.997 * t) * Math.exp(-t / (fade * 0.28)) * bright
    const tick = Math.sin(TAU * pitch * 6.27 * t) * Math.exp(-t / 0.018) * bright * 0.5
    out[i] += loud * Math.min(1, t / 0.002) * (tone + ring + tick)
  }
}
/** A little room around it. */
function room(out, amount) {
  for (const [delay, level] of [[0.0297, 0.5], [0.0411, 0.42], [0.0533, 0.36], [0.0719, 0.3]]) {
    const gap = Math.round(delay * RATE)
    for (let i = gap; i < out.length; i++) out[i] += out[i - gap] * level * amount
  }
}
const note = (steps) => 523.25 * 2 ** (steps / 12) // from C5

const make = {
  plop: () => { const s = sound(0.26); bubble(s, { from: 300, to: 640, slide: 0.045, fade: 0.05 }); return s },
  pop: () => { const s = sound(0.13); bubble(s, { from: 620, to: 1180, slide: 0.018, fade: 0.022 }); return s },
  crack: () => {
    const s = sound(0.42)
    for (const [at, loud, fade] of [[0, 0.8, 0.006], [0.034, 0.45, 0.004], [0.061, 1, 0.009], [0.088, 0.35, 0.003], [0.118, 0.6, 0.006], [0.171, 0.3, 0.004], [0.214, 0.18, 0.003]]) {
      let low = 0, before = 0
      for (let i = Math.round(at * RATE), n = 0; i < s.length; i++, n++) {
        const t = n / RATE
        // Noise with the lows and the harshest highs taken out: dry, thin shell.
        low += (random() - low) * 0.5
        const mid = low - before
        before += (low - before) * 0.16
        s[i] += loud * (mid * 1.7 * Math.exp(-t / fade) + 0.35 * Math.sin(TAU * 1450 * t) * Math.exp(-t / (fade * 0.8)))
      }
    }
    room(s, 0.16)
    return s
  },
  twinkle: () => {
    const s = sound(1.5)
    ;[12, 16, 19, 24, 28, 31].forEach((step, i) => pluck(s, i * 0.062, note(step), { loud: 0.75 - i * 0.07, fade: 0.26, bright: 0.18 }))
    room(s, 0.4)
    return s
  },
  sent: () => {
    const s = sound(1.7)
    ;[0, 4, 7, 12].forEach((step, i) => pluck(s, i * 0.092, note(step), { loud: 0.8 + i * 0.07, fade: 0.36 }))
    pluck(s, 0.46, note(16), { loud: 0.45, fade: 0.42, bright: 0.2 })
    room(s, 0.34)
    return s
  },
  done: () => {
    const s = sound(2.8)
    ;[-5, 0, 4, 7].forEach((step, i) => pluck(s, i * 0.12, note(step), { loud: 0.75, fade: 0.36 }))
    ;[9, 7].forEach((step, i) => pluck(s, 0.52 + i * 0.14, note(step), { loud: 0.7, fade: 0.3 }))
    ;[0, 7, 12, 16].forEach((step, i) => pluck(s, 0.86 + i * 0.022, note(step), { loud: 0.72, fade: 0.72 }))
    ;[24, 28, 31].forEach((step, i) => pluck(s, 1.12 + i * 0.075, note(step), { loud: 0.2, fade: 0.4, bright: 0.1 }))
    room(s, 0.36)
    return s
  },
}

const folder = mkdtempSync(join(tmpdir(), 'florovo-'))
for (const [name, build] of Object.entries(make)) {
  const s = build()
  const tail = Math.round(0.03 * RATE)
  for (let i = 0; i < tail; i++) s[s.length - 1 - i] *= i / tail
  const top = s.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
  const wav = Buffer.alloc(44 + s.length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + s.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(s.length * 2, 40)
  s.forEach((v, i) => wav.writeInt16LE(Math.round((v / top) * 0.85 * 32767), 44 + i * 2))
  const from = join(folder, name + '.wav')
  writeFileSync(from, wav)
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', from, join(OUT, name + '.m4a')])
}
