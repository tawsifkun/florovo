import type * as THREE from 'three'
import type { FireworkStyle } from '../../../shared/newyear'
import { HOUSE } from '../plan'
import type { Fireworks } from './types'

/** Instagram covers roughly the top 250 and the bottom 340 pixels of a story with its own buttons. */
export const STORY = { w: 1080, h: 1920, heading: 352, link: 1920 - 415, /** The bowl's foot. */ foot: 1920 - 500 } as const

/** Where bursts stand in the picture, in its own pixels, how big they are and how long ago they opened, the oldest first. */
const SPOTS = [
  { x: 842, y: 800, size: 1.3, age: 1.3 },
  { x: 232, y: 742, size: 1.4, age: 1.1 },
  { x: 560, y: 668, size: 1.05, age: 0.95 },
  { x: 128, y: 1090, size: 0.72, age: 0.85 },
  { x: 962, y: 1100, size: 0.72, age: 0.75 },
] as const

/** Three to five fireworks, each caught at its best moment. `place` turns a spot in the picture into the world. */
export function openAll(fireworks: Fireworks, camera: THREE.PerspectiveCamera, styles: readonly FireworkStyle[], place: (x: number, y: number) => THREE.Vector3) {
  const cast = styles.length ? styles : HOUSE
  const spots = SPOTS.slice(0, Math.min(SPOTS.length, Math.max(3, cast.length)))
  const run = (seconds: number) => {
    for (let left = seconds; left > 0.001; left -= 1 / 30) fireworks.step(Math.min(left, 1 / 30), camera, STORY.h)
  }
  spots.forEach((spot, i) => {
    fireworks.open(cast[i % cast.length]!, place(spot.x, spot.y), spot.size)
    run(spot.age - (spots[i + 1]?.age ?? 0))
  })
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && g.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else line = next
  }
  return [...lines, line]
}

/** Writes the words over the town and packs it up. */
export function finish(out: HTMLCanvasElement, heading: string, link: string, night: { top: string; ink: string }): Promise<Blob> {
  const g = out.getContext('2d')!
  // Sparks may pass behind the heading, so the sky is a little deeper there.
  const deep = g.createLinearGradient(0, 0, 0, 720)
  deep.addColorStop(0, `${night.top}cc`)
  deep.addColorStop(0.62, `${night.top}8c`)
  deep.addColorStop(1, `${night.top}00`)
  g.fillStyle = deep
  g.fillRect(0, 0, STORY.w, 720)

  g.fillStyle = night.ink
  g.textAlign = 'center'
  let size = 92
  let lines: string[]
  do {
    g.font = `400 ${size}px "Young Serif", serif`
    lines = wrap(g, heading, STORY.w - 180)
    size -= 6
  } while (lines.length > 3 && size > 48)
  const leading = (size + 6) * 1.12
  g.shadowColor = night.top
  g.shadowBlur = 28
  lines.forEach((t, i) => g.fillText(t, STORY.w / 2, STORY.heading + i * leading))
  g.font = '600 40px "Onest Variable", Onest, sans-serif'
  g.fillText(link, STORY.w / 2, STORY.link)
  return new Promise((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/jpeg', 0.92))
}
