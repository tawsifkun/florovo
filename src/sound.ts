/** Small sounds. An .mp3 in ./sounds wins over the .m4a of the same name, so any of them can be swapped by adding a file. */
const files = import.meta.glob<string>('./sounds/*.{mp3,m4a}', { query: '?url', import: 'default', eager: true })

export type Sound = 'plop' | 'pop' | 'crack' | 'twinkle' | 'sent' | 'done'
const LOUD: Record<Sound, number> = { plop: 0.5, pop: 0.4, crack: 0.5, twinkle: 0.3, sent: 0.45, done: 0.5 }
/** Steps of one scale, so many eggs landing together make a tune and never clash. */
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]

const SAVED = 'florovo:sound'
let on = true
try {
  on = localStorage.getItem(SAVED) !== 'off'
} catch {
  // Blocked storage: sound starts on.
}
export const soundOn = () => on
export function setSound(next: boolean) {
  on = next
  try {
    localStorage.setItem(SAVED, on ? 'on' : 'off')
  } catch {
    // It still holds until the page closes.
  }
  if (on) {
    wake()
    play('pop')
  } else void context?.suspend()
  tell()
}

const told = new Set<() => void>()
const tell = () => told.forEach((hear) => hear())
/** `hear` runs whenever sound is switched on or off, and whenever the browser starts or stops allowing it. */
export const onSound = (hear: () => void) => void told.add(hear)
/** The page's one AudioContext, once there is one. */
export const audio = () => context

let context: AudioContext | undefined
const ready = new Map<Sound, AudioBuffer>()
let loading: Promise<void> | undefined

/** Fetched once the garden is on screen, so sounds never hold it up. Decoding needs no permission; playing does. */
export function loadSounds() {
  if (!on || typeof OfflineAudioContext === 'undefined') return
  loading ??= Promise.all(
    (Object.keys(LOUD) as Sound[]).map(async (name) => {
      const url = files[`./sounds/${name}.mp3`] ?? files[`./sounds/${name}.m4a`]
      if (!url) return
      const data = await (await fetch(url)).arrayBuffer()
      ready.set(name, tidy(await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data)))
    }),
  ).then(
    () => {},
    // A garden without sound is still a garden.
    () => void (loading = undefined),
  )
}

/** Drops the silence many files start with, and makes them all equally loud. */
function tidy(from: AudioBuffer): AudioBuffer {
  const all = Array.from({ length: from.numberOfChannels }, (_, i) => from.getChannelData(i))
  let top = 0
  for (const channel of all) for (const v of channel) top = Math.max(top, Math.abs(v))
  if (!top) return from
  const first = Math.min(...all.map((channel) => channel.findIndex((v) => Math.abs(v) > top * 0.02)).filter((i) => i >= 0))
  const start = Math.max(0, first - 60)
  const out = new AudioBuffer({ length: from.length - start, numberOfChannels: all.length, sampleRate: from.sampleRate })
  all.forEach((channel, i) => out.copyToChannel(channel.slice(start).map((v) => v / top), i))
  return out
}

/** Browsers stay silent until the first tap or key. */
export function wake() {
  if (!on) return
  loadSounds()
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' })
    context.onstatechange = tell
  }
  if (context.state !== 'running') void context.resume().catch(() => {})
}
for (const event of ['pointerdown', 'pointerup', 'keydown']) addEventListener(event, wake, { capture: true, passive: true })

let lastPlop = 0
/** `step` picks a note of the scale. A sound that can't play right now is skipped, never saved up. */
export function play(name: Sound, { step = 0, gain = 1, delay = 0 } = {}) {
  const buffer = ready.get(name)
  if (!on || document.hidden || !buffer || context?.state !== 'running') return
  const now = context.currentTime
  if (name === 'plop') {
    if (now - lastPlop < 0.03) return
    lastPlop = now
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = SCALE[step % SCALE.length]!
  const volume = context.createGain()
  volume.gain.value = LOUD[name] * gain
  source.connect(volume).connect(context.destination)
  source.start(now + delay)
}
if (import.meta.env.DEV) Object.assign(window, { soundDebug: { ready, state: () => context?.state } })
