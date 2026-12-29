/**
 * The sounds and the music of midnight, all made by scripts/make-night-sounds.mjs. They share the garden's AudioContext and
 * its switch, and have a bus of their own, so that twenty fireworks at once stay soft.
 */
import { audio, onSound, soundOn, wake } from '../sound'

const files = import.meta.glob<string>('./sounds/*.m4a', { query: '?url', import: 'default', eager: true })

/** How loud each one is played. The files are all about as loud as they can be; this is the mix. */
const LOUD = {
  whistle: 0.3, boom: 1, boomFar: 0.36, crackle: 0.8, glitter: 0.4, bell: 0.85, tick: 0.7, lift: 0.36, plant: 1, dig: 0.63, cheer: 0.28, send: 0.8,
}
export type NightSound = keyof typeof LOUD
const MUSIC = 0.4
/** A few takes of the same thing, so repeats don't sound the same. */
const TAKES: Partial<Record<NightSound, string[]>> = { boom: ['boom1', 'boom2', 'boom3'] }
/** How far the speed may wander from one time to the next. */
const VARY: Partial<Record<NightSound, number>> = { boom: 0.07, boomFar: 0.07, whistle: 0.08, crackle: 0.05, glitter: 0.03 }
/** The part of the music file that goes round, in seconds. A little of it is repeated on both sides. Both numbers come from the script. */
const LOOP = { from: 0.1, long: 65.536 }
/** More than this at once only makes a phone sweat. */
const MOST = 26

// ------------------------------------------------------------------ loading

const ready = new Map<string, AudioBuffer>()
const loading = new Map<string, Promise<void>>()
const asked = { effects: false, music: false }

function load(name: string, channels: number, rate: number): Promise<void> {
  const url = files[`./sounds/${name}.m4a`]
  if (!url || ready.has(name)) return Promise.resolve()
  const going = loading.get(name) ?? fetch(url)
    .then((answer) => answer.arrayBuffer())
    // Decoding needs no permission; playing does.
    .then((data) => (audio() ?? new OfflineAudioContext(channels, 1, rate)).decodeAudioData(data))
    .then((buffer) => void ready.set(name, buffer))
    // Midnight without sound is still midnight. The next call tries again.
    .catch(() => void loading.delete(name))
  loading.set(name, going)
  return going
}
/** Fetches the effects. Call it once the town is on screen. */
export async function loadNightSounds() {
  asked.effects = true
  if (!soundOn() || (!audio() && typeof OfflineAudioContext === 'undefined')) return
  await Promise.all(Object.keys(LOUD).flatMap((name) => TAKES[name as NightSound] ?? [name]).map((name) => load(name, 1, 44100)))
}
/** Fetches the music. Call it when a show is near. */
export async function loadMusic() {
  asked.music = true
  // Some browsers let a page they know play without a tap, so it is worth asking.
  wake()
  if (!soundOn() || (!audio() && typeof OfflineAudioContext === 'undefined')) return
  // Kept at the rate it was made at: a third less memory than 48 kHz.
  await load('music', 2, 32000)
  follow()
}

// ------------------------------------------------------------------ the bus

/** Effects are pressed together gently when many come at once. After that nothing, music included, can pass the ceiling. */
export function nightBus(context: BaseAudioContext) {
  const effects = context.createGain()
  const press = context.createDynamicsCompressor()
  press.threshold.value = -20
  press.knee.value = 14
  press.ratio.value = 4
  press.attack.value = 0.004
  press.release.value = 0.22
  // Browsers turn a compressor's result up by themselves. This takes it back.
  const back = context.createGain()
  back.gain.value = 0.77
  const music = context.createGain()
  // Untouched up to 0.6, then bending towards 0.92. The curve covers -2 to 2, hence the half before it.
  const half = context.createGain()
  half.gain.value = 0.5
  const ceiling = context.createWaveShaper()
  ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const v = i / 1024 - 2, size = Math.abs(v)
    return size <= 0.6 ? v : Math.sign(v) * (0.6 + 0.32 * Math.tanh((size - 0.6) / 0.32))
  })
  effects.connect(press).connect(back).connect(half)
  music.connect(half)
  half.connect(ceiling).connect(context.destination)
  return { effects, music }
}
let bus: ReturnType<typeof nightBus> | undefined
/** The context and the bus, or nothing if a sound started now wouldn't be heard. */
function open() {
  const context = audio()
  if (!soundOn() || still || context?.state !== 'running') return
  return { context, bus: (bus ??= nightBus(context)) }
}

// ------------------------------------------------------------------ effects

/** One sound in the air. `at` is the context's time when it started, or will, and `from` where in the recording that was. */
type Ringing = { buffer: AudioBuffer; loud: number; rate: number; pan: number; at: number; from: number; source?: AudioBufferSourceNode; volume?: GainNode }
const ringing = new Set<Ringing>()
/** What `hold` stopped, with how long each still had to wait. */
let frozen: { ring: Ringing; wait: number }[] = []

function ring(one: Ringing, { context, bus }: NonNullable<ReturnType<typeof open>>) {
  const source = context.createBufferSource()
  source.buffer = one.buffer
  source.playbackRate.value = one.rate
  const volume = context.createGain()
  volume.gain.value = one.loud
  // Picking up in the middle would click.
  if (one.from) { volume.gain.setValueAtTime(0, one.at); volume.gain.linearRampToValueAtTime(one.loud, one.at + 0.05) }
  const side = context.createStereoPanner()
  side.pan.value = one.pan
  source.connect(volume).connect(side).connect(bus.effects)
  source.start(one.at, one.from)
  source.onended = () => { side.disconnect(); if (one.source === source) ringing.delete(one) }
  one.source = source
  one.volume = volume
  ringing.add(one)
}

const crowd = new Map<NightSound, { at: number; many: number }>()
let last = 0
/**
 * `pan` is -1 to 1, `delay` in seconds, `rate` changes speed and pitch together. 'boom' picks one of three by itself.
 * A sound that can't be heard right now is skipped, never saved up.
 */
export function playNight(name: NightSound, { gain = 1, rate = 1, pan = 0, delay = 0 } = {}) {
  const now = open()
  if (!now) return
  const takes = TAKES[name]
  // Never the same take twice running.
  if (takes) last = (last + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length
  const file = takes ? takes[last]! : name
  const buffer = ready.get(file)
  if (!buffer) {
    const start = performance.now()
    void load(file, 1, 44100).then(() => {
      if (ready.has(file) && performance.now() - start < 800 && !document.hidden) playNight(name, { gain, rate, pan, delay })
    })
    return
  }
  if (ringing.size >= MOST && name !== 'boom' && name !== 'bell') return
  const at = now.context.currentTime + delay
  // The more of one kind there have been in the last second or two, the quieter the next. The bell always strikes the same.
  const before = crowd.get(name)
  const many = 1 + (before ? before.many * Math.exp(-Math.max(0, at - before.at) / 1.4) : 0)
  crowd.set(name, { at, many })
  const vary = VARY[name] ?? 0
  ring({
    buffer, at, from: 0,
    loud: LOUD[name] * gain * (name === 'bell' || name === 'tick' ? 1 : many ** -0.4),
    rate: rate * (1 + (Math.random() * 2 - 1) * vary),
    // Nothing is ever in one ear only.
    pan: Math.max(-1, Math.min(1, pan)) * 0.7,
  }, now)
  if (name === 'bell') {
    // The music steps back for each stroke.
    const { gain: level } = now.bus.music
    level.cancelScheduledValues(at)
    level.setTargetAtTime(0.5, at, 0.05)
    level.setTargetAtTime(1, at + 1.1, 0.8)
  }
}

// ------------------------------------------------------------------ music

/** Milliseconds that don't count what was spent paused, so the music knows where it would be by now. */
const clock = () => (stillSince || performance.now()) - lost
let stillSince = 0
let lost = 0

let wanted = false
let fadeIn = 1.5
/** On the clock, when the music began. Undefined until it has been heard. */
let began: number | undefined
let playing: { source: AudioBufferSourceNode; volume: GainNode } | undefined

/** Starts the music if it is wanted and can be heard, and isn't playing yet. */
function follow() {
  const now = open(), buffer = ready.get('music')
  if (!wanted || playing || !now || !buffer) return
  const { context, bus } = now
  const fade = began === undefined ? fadeIn : 0.5
  began ??= clock()
  const source = context.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.loopStart = LOOP.from
  source.loopEnd = LOOP.from + LOOP.long
  const volume = context.createGain()
  volume.gain.setValueAtTime(0, context.currentTime)
  volume.gain.linearRampToValueAtTime(MUSIC, context.currentTime + Math.max(0.02, fade))
  source.connect(volume).connect(bus.music)
  source.start(0, LOOP.from + (((clock() - began) / 1000) % LOOP.long))
  playing = { source, volume }
}
function fall(fade: number) {
  const context = audio()
  if (!playing || !context) return
  const { source, volume } = playing
  playing = undefined
  const { gain } = volume, now = context.currentTime, was = gain.value
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(was, now)
  gain.linearRampToValueAtTime(0, now + fade)
  source.stop(now + fade + 0.02)
  source.onended = () => volume.disconnect()
}
/** Starts from the beginning, or fades away. It waits for the file and for the browser's permission by itself. */
export function music(on: boolean, fade = 1.5) {
  if (on === wanted) return
  wanted = on
  fadeIn = fade
  began = undefined
  if (on) {
    void loadMusic()
    follow()
  } else fall(fade)
}

// ------------------------------------------------------------------ pausing, and the switch

let held = false
/** True while paused, or while the page is hidden. */
let still = false
function settle() {
  const context = audio()
  if (still === (held || document.hidden)) return
  if (!still) {
    if (context) {
      const now = context.currentTime
      frozen = [...ringing].map((one) => {
        one.volume!.gain.setTargetAtTime(0, now, 0.012)
        one.source!.stop(now + 0.07)
        return { ring: { ...one, from: one.from + Math.max(0, now - one.at) * one.rate }, wait: Math.max(0, one.at - now) }
      })
      ringing.clear()
    }
    fall(0.08)
    stillSince = performance.now()
    still = true
  } else {
    still = false
    lost += performance.now() - stillSince
    stillSince = 0
    const now = open()
    if (now) for (const { ring: one, wait } of frozen) if (one.from < one.buffer.duration) ring({ ...one, at: now.context.currentTime + wait }, now)
    frozen = []
    follow()
  }
}
/** Freezes whatever is sounding, and carries on from there. */
export function hold(paused: boolean) {
  held = paused
  settle()
}
document.addEventListener('visibilitychange', settle)
// It may have been opened in the background.
settle()

onSound(() => {
  if (!soundOn()) {
    // Cut off, so nothing old is left to sound when it is switched on again.
    for (const one of ringing) { one.volume!.disconnect(); one.source!.stop() }
    ringing.clear()
    frozen = []
    playing?.volume.disconnect()
    playing?.source.stop()
    playing = undefined
    return
  }
  if (asked.effects) void loadNightSounds()
  if (asked.music) void loadMusic()
  follow()
})

/** True when sound is on but the browser is still waiting for a tap before it plays any. */
export const needsTap = () => soundOn() && audio()?.state !== 'running'
/** Call it from a tap. Resolves to whether sound can be heard now. */
export async function unlock(): Promise<boolean> {
  if (!soundOn()) return false
  wake()
  const context = audio()
  // Without a real tap this would stay open for ever.
  await Promise.race([context?.resume().catch(() => {}), new Promise((done) => setTimeout(done, 600))])
  return audio()?.state === 'running'
}


// A real gesture can resume an interrupted iOS context, including after switching apps.
let primed = false
export function primeNight() {
  if (!soundOn() || typeof AudioContext === 'undefined') return
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session && session.type !== 'playback') session.type = 'playback'
  } catch { /* Embedded browsers may deny the audio session request. */ }
  wake()
  const ctx = audio()
  if (!ctx || (primed && ctx.state === 'running')) return
  const tap = ctx.createBufferSource()
  tap.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
  tap.connect(ctx.destination)
  tap.start()
  primed = true
  void loadNightSounds()
}
for (const event of ['pointerdown', 'touchend', 'click', 'keydown']) {
  addEventListener(event, primeNight, { capture: true, passive: true })
}
