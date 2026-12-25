import { useEffect, useRef, useState } from 'preact/hooks'
import { type FireworkStyle, type GiftKind, PAPERS, SPARKS } from '../../../shared/newyear'
import { t } from '../../lang'
import { w } from '../lang'
import type { ShowItem } from '../plan'
import type { Light, TownScene } from '../scene/types'
import { useStage } from '../stage'
import { usePlaying } from './show'

/** What the paper tag says: whose it is, or why that can't be said. */
export type Tag = { from: string; wish?: string } | { note: string }

type Sky = {
  /** What the numbers in the scene's lights point at. */
  items: () => readonly ShowItem[]
  /** Whose town it is. Everyone but them is told only which ones are their own. */
  owner: string
  /** What is said about something that still stands in the snow. */
  standing?: (kind: GiftKind, nth: number) => Tag | null
}

const tagFor = (item: ShowItem | undefined, owner: string): Tag | null =>
  !item ? null : item.from !== undefined ? { from: item.from, wish: item.message } : { note: item.mine ? w.yours : w.onlyOwner(owner) }
const glowOf = (item: ShowItem) => (item.kind === 'firework' ? SPARKS[item.style.main] : item.kind === 'lantern' ? PAPERS[item.style.paper] : '#ffffff')

/** For everything whose time hasn't come. */
export const sealed = (kind: GiftKind): Tag => ({ note: kind === 'capsule' ? w.secretCapsule : w.secret })

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}

/** Room for the glow round a name, in ems. As in ../style.css. */
const GLOW = 1.5
/** Seconds a lantern's name is under it, counted from when it left the snow. By then it is clear of the roofs. */
const LANTERN_NAMED = [2.1, 7] as const
/** A finger covers what it points at, so its tag is higher up and stays for a while. */
const TAPPED = 2800
/** Sparks go out quickly, and whoever points at them is still reading. */
const LINGER = 700

/**
 * Names in the sky. As a firework opens, its sender's name comes up in the heart of it and goes out with the sparks.
 * Pointing at one, or tapping it, brings out a paper tag with the name and the beginning of the wish.
 */
export function Names({ scene, sky, current }: { scene: TownScene; sky: Sky; /** The one whose wish is on the screen already. */ current?: () => number | undefined }) {
  const layer = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [tag, setTag] = useState<Tag | null>(null)
  const last = useRef<Tag | null>(null)
  if (tag) last.current = tag
  const now = useRef({ sky, current })
  now.current = { sky, current }

  useEffect(() => {
    type Name = { element: HTMLSpanElement; half: number; tall: number; x: number; y: number; /** Another name has come up on top of this one, at this age. */ until: number }
    const names = new Map<number, Name>()
    /** Answers to the firework whose turn it is. Its name is up already. */
    const answers = new Set<number>()
    let frame = 0
    let pointer: { x: number; y: number; until: number } | undefined
    let shown: { what: string; until: number } | undefined

    /** The name for this one right now, or nothing when it has none of its own. */
    const nameOf = (light: Light, item: ShowItem) => {
      if (light.part === 'lantern' ? light.age < LANTERN_NAMED[0] || light.age > LANTERN_NAMED[1] : answers.has(light.key)) return ''
      if (light.part === 'echo' && !names.has(light.key) && light.item === now.current.current?.()) {
        answers.add(light.key)
        return ''
      }
      return item.from ?? (item.mine ? w.yours : '')
    }
    const make = (light: Light, item: ShowItem, text: string): Name => {
      const element = document.createElement('span')
      element.textContent = text
      element.style.setProperty('--glow', glowOf(item))
      // As large as fits into the burst, and never too small to read.
      const room = light.part === 'lantern' ? clamp(innerHeight * 0.026, 17, 26) : Math.min(light.r * 0.28, 46, (light.r * 1.6) / (Array.from(text).length * 0.5))
      const size = Math.max(15, room)
      element.style.fontSize = `${size.toFixed(1)}px`
      layer.current!.append(element)
      return { element, half: element.offsetWidth / 2 - size * GLOW, tall: element.offsetHeight - size * GLOW * 2, x: 0, y: 0, until: Infinity }
    }
    const write = (lights: Light[], items: readonly ShowItem[], pointed: number | undefined) => {
      const kept = new Set<number>()
      for (const light of lights) {
        const item = items[light.item]
        const text = item ? nameOf(light, item) : ''
        if (!item || !text) continue
        kept.add(light.key)
        let name = names.get(light.key)
        const fresh = !name
        if (!name) names.set(light.key, (name = make(light, item, text)))
        const paper = light.part === 'lantern'
        const age = paper ? light.age - LANTERN_NAMED[0] : light.age
        const lasts = paper ? LANTERN_NAMED[1] - LANTERN_NAMED[0] : light.lasts
        // It grows with the sparks, holds, and sinks with them as they go out.
        const come = calm ? 1 : 1 - (1 - clamp((age - 0.1) / 0.75, 0, 1)) ** 4
        const sink = calm ? 0 : 5 * age * age * 0.4
        const x = clamp(light.x, name.half + 12, innerWidth - name.half - 12)
        const y = Math.max(name.tall / 2 + 8, paper ? light.y + light.r + name.tall * 0.8 : light.y + sink)
        Object.assign(name, { x, y })
        // Two names never lie across each other: the one that was there first goes out quickly.
        if (fresh) for (const [key, other] of names) if (key !== light.key && other.until === Infinity && Math.abs(other.x - x) < other.half + name.half && Math.abs(other.y - y) < (other.tall + name.tall) * 0.6) other.until = 0
        if (name.until === 0) name.until = age + 0.3
        const ends = Math.min(lasts, name.until)
        const gone = smooth(ends - (ends < lasts ? 0.3 : 0.8), ends, age)
        name.element.style.opacity = light.key === pointed ? '0' : (smooth(0.1, 0.42, age) * (1 - gone)).toFixed(3)
        name.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(0.7 + 0.3 * come).toFixed(3)})`
      }
      for (const [key, { element }] of names) {
        if (kept.has(key)) continue
        element.remove()
        names.delete(key)
      }
      if (!lights.length) answers.clear()
    }

    /** The light under the pointer. Small ones count as a little larger than they are. */
    const lightAt = (lights: Light[], x: number, y: number) => {
      let best: Light | undefined
      let near = 1
      for (const light of lights) {
        const away = Math.hypot(light.x - x, light.y - y) / Math.max(light.r * 0.95, 28)
        if (away < near) [best, near] = [light, away]
      }
      return best
    }
    const point = (lights: Light[], items: readonly ShowItem[], time: number) => {
      if (pointer && time > pointer.until) pointer = undefined
      const { sky, current } = now.current
      const light = pointer && lightAt(lights, pointer.x, pointer.y)
      let what = ''
      let next: Tag | null = null
      if (light) {
        what = `sky ${light.item}`
        next = tagFor(items[light.item], sky.owner)
        // Its wish can be read below already.
        if (next && 'from' in next && light.item === current?.()) next = { from: next.from }
      } else if (pointer && sky.standing) {
        const found = scene.standing(pointer.x, pointer.y)
        if (found) {
          what = `snow ${found.kind} ${found.nth}`
          next = sky.standing(found.kind, found.nth)
        }
      }
      if (next) {
        if (shown?.what !== what) setTag(next)
        shown = { what, until: time + LINGER }
      } else if (shown && (!pointer || time > shown.until)) {
        shown = undefined
        setTag(null)
      }
      if (box.current && pointer && next) {
        const half = box.current.offsetWidth / 2 + 12
        const x = clamp(pointer.x, half, Math.max(half, innerWidth - half))
        const y = Math.max(box.current.offsetHeight + 8, pointer.y - (pointer.until === Infinity ? 10 : 30))
        box.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
      }
      return light?.key
    }
    const step = (time: number) => {
      frame = requestAnimationFrame(step)
      const lights = scene.lights()
      const items = now.current.sky.items()
      write(lights, items, point(lights, items, time))
    }
    frame = requestAnimationFrame(step)

    // Only over the picture itself: whoever reaches for a button isn't asking about the sky behind it.
    const onSky = (event: PointerEvent) => event.target instanceof HTMLCanvasElement
    let from: [number, number] = [0, 0]
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer = onSky(event) && !event.buttons ? { x: event.clientX, y: event.clientY, until: Infinity } : undefined
    }
    const down = (event: PointerEvent) => void (from = [event.clientX, event.clientY])
    const up = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return move(event)
      if (onSky(event) && Math.hypot(event.clientX - from[0], event.clientY - from[1]) < 10) pointer = { x: event.clientX, y: event.clientY, until: performance.now() + TAPPED }
    }
    // A finger leaves the page every time it is lifted, and its tag stays.
    const leave = (event: PointerEvent) => { if (event.pointerType === 'mouse') pointer = undefined }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      document.documentElement.removeEventListener('pointerleave', leave)
      names.forEach(({ element }) => element.remove())
    }
  }, [scene])

  const words = tag ?? last.current
  return (
    <>
      <div ref={layer} class="names-up" aria-hidden="true" />
      <div ref={box} class="tag who" aria-hidden="true" data-shown={tag ? '' : undefined}>
        <span>
          {words && 'from' in words ? (
            <>
              {t.from} <b>{words.from}</b>
              {words.wish && <i>{words.wish}</i>}
            </>
          ) : (
            words?.note
          )}
        </span>
      </div>
    </>
  )
}

let over: Sky | null = null
const listeners = new Set<() => void>()
function put(next: Sky | null) {
  over = next
  listeners.forEach((tell) => tell())
}

/** Says what is in the sky and the snow of this page's town, for as long as the page is there. */
function useSky(sky: Sky | null, key: string) {
  useEffect(() => {
    if (!sky) return
    put(sky)
    // The next page may have said something else by now.
    return () => void (over === sky && put(null))
  }, [key])
}

/** Outside the page, whose edges fade out, so a name near them stays whole. */
export function NamesLayer() {
  const { scene } = useStage()
  const [sky, setSky] = useState(over)
  const showing = usePlaying() !== null
  useEffect(() => {
    const listen = () => setSky(over)
    listeners.add(listen)
    listen()
    return () => void listeners.delete(listen)
  }, [])
  return scene && sky && !showing ? <Names scene={scene} sky={sky} /> : null
}

/** After the show, the fireworks friends sent go on going up over the town, one every few seconds. Says whether there are any. */
export function useTheirSky(gifts: readonly ShowItem[], owner: string, on = true) {
  const { scene } = useStage()
  const fireworks = gifts.filter((gift) => gift.kind === 'firework')
  const key = on ? JSON.stringify([owner, fireworks]) : ''
  const any = on && !!scene && fireworks.length > 0
  useSky(on ? { items: () => fireworks, owner, standing: sealed } : null, key)
  useEffect(() => {
    if (!scene || !any) return
    scene.ambient(true, fireworks.map((gift) => gift.style as FireworkStyle))
    return () => scene.ambient(false)
  }, [scene, any, key])
  return any
}

/** What the rockets, lanterns and mounds in the snow say when someone points at them. */
export function useStanding(owner: string, standing: NonNullable<Sky['standing']>, key: string, on = true) {
  useSky(on ? { items: () => [], owner, standing } : null, `${on} ${owner} ${key}`)
}
