import { createContext, type RefObject } from 'preact'
import { useContext, useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { type Counts, DEFAULT_TOWN, type GiftStyle, TOWN_LOOKS, type TownLook } from '../../shared/newyear'
import { lang } from '../lang'
import { NIGHTS } from './nights'
import type { TownScene } from './scene/types'
import { loadNightSounds, playNight } from './sound'

/** `trouble` is set when the town can't be drawn. Everything but the picture keeps working without it. */
const small = matchMedia('(max-width: 600px), (max-width: 899px) and (max-height: 500px) and (pointer: coarse)')
export function usePhone() {
  const [phone, setPhone] = useState(small.matches)
  useLayoutEffect(() => {
    const update = () => setPhone(small.matches)
    small.addEventListener('change', update)
    return () => small.removeEventListener('change', update)
  }, [])
  return phone
}

type Stage = { scene: TownScene | null; trouble: '' | 'unsupported' | 'offline' }

export const StageContext = createContext<Stage>({ scene: null, trouble: '' })
export const useStage = () => useContext(StageContext)

/**
 * What the loading clock in newyear.html listens to. Nothing: still waiting, the clock shows. `ready`: the town
 * fades in. `none`: there will be no town. The canvas shares its rules with the garden, so the name stays.
 */
function setTown(state: 'waiting' | 'ready' | 'none') {
  const { dataset } = document.documentElement
  if (state === 'waiting') delete dataset.garden
  else dataset.garden = state
}

/** Asked for as soon as this file runs, so the town downloads while the first words are being drawn. */
const sceneModule = import('./scene/scene')
sceneModule.catch(() => {
  // Reported by useScene.
})

export function useScene(canvas: RefObject<HTMLCanvasElement | null>): Stage {
  const [stage, setStage] = useState<Stage>({ scene: null, trouble: '' })
  useEffect(() => {
    let scene: TownScene | undefined
    let gone = false
    void (async () => {
      let module: Awaited<typeof sceneModule>
      try {
        module = await sceneModule
      } catch (error) {
        console.error(error)
        if (gone) return
        setTown('none')
        setStage({ scene: null, trouble: 'offline' })
        return
      }
      if (gone || !canvas.current) return
      try {
        scene = module.createTownScene(canvas.current)
        setStage({ scene, trouble: '' })
      } catch (error) {
        console.error(error)
        setTown('none')
        setStage({ scene: null, trouble: 'unsupported' })
      }
    })()
    return () => {
      gone = true
      scene?.dispose()
    }
  }, [])
  return stage
}

/** Must match the layout query in ../style.css. */
const BESIDE = '(min-width: 900px), (orientation: landscape) and (max-height: 500px)'

/** Tells the scene which part of the screen the controls leave free. */
export function useInsets(
  scene: TownScene | null,
  header: RefObject<HTMLElement | null>,
  area: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  clear = false,
) {
  useLayoutEffect(() => {
    const head = header.current
    const outer = area.current
    const inner = content.current
    if (!head || !outer || !inner) return
    const beside = matchMedia(BESIDE)
    const measure = () => {
      const box = outer.getBoundingClientRect()
      const insets = beside.matches
        ? { top: 0, right: 0, bottom: 0, left: Math.round(inner.getBoundingClientRect().right) }
        : { top: Math.round(head.getBoundingClientRect().bottom), right: 0, bottom: Math.round(innerHeight - box.top), left: 0 }
      if (small.matches && !beside.matches && inner.querySelector('.town-front')) {
        insets.bottom -= Math.min(46, innerWidth * 0.12)
      }
      scene?.setInsets(clear ? { top: 0, right: 0, bottom: 0, left: 0 } : insets)
      // Only an area that really scrolls takes touches away from the town behind it.
      outer.toggleAttribute('data-scrolls', outer.scrollHeight > outer.clientHeight + 1)
      for (const [side, size] of Object.entries(insets)) document.documentElement.style.setProperty(`--free-${side}`, `${size}px`)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(inner)
    watch.observe(outer)
    watch.observe(head)
    addEventListener('resize', measure)
    measure()
    return () => {
      watch.disconnect()
      removeEventListener('resize', measure)
    }
  }, [scene, clear])
}

/** The five nights, laid behind the canvas. The one in `data-night` shows. */
export const Night = () => (
  <div class="sky" aria-hidden="true">
    {TOWN_LOOKS.sky.map((sky) => (
      <div key={sky} class={`night-${sky}`} style={{ background: `linear-gradient(${NIGHTS[sky].top}, ${NIGHTS[sky].bottom})` }} />
    ))}
  </div>
)

/**
 * Dresses the page and the town, with `name` on its wooden sign. While `look` is unknown the town stays out of sight,
 * so the wrong one never shows.
 */
export function useTownLook(look: TownLook | undefined, name?: string) {
  const { scene } = useStage()
  const sky = look?.sky
  useLayoutEffect(() => {
    if (!sky) return
    document.documentElement.dataset.night = sky
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', NIGHTS[sky].top)
  }, [sky])
  useEffect(() => {
    if (!scene) return
    if (!look) {
      // A town that arrives quickly replaces the last one directly. A slow one gets the loading clock.
      const timer = setTimeout(() => setTown('waiting'), 400)
      return () => clearTimeout(timer)
    }
    let frame = 0
    let gone = false
    void scene.setLook(look, name || undefined).then(() => {
      if (gone) return
      // Two frames on, the new town has been drawn and can fade in smoothly.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          setTown('ready')
          loadNightSounds()
        })
      })
    })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
    }
  }, [scene, look?.houses, look?.tower, look?.trees, look?.bowl, look?.paint, look?.visitor, look?.extra, look?.sky, look?.time, look?.snow, look?.walls, look?.bulbs, name, lang])
}

const NOTHING: Counts = { firework: 0, lantern: 0, capsule: 0 }
/** What each town had in its snow when it was last looked at, so coming back from another screen doesn't drop it all in again. */
const welcomed = new Map<string, Counts>()
/** The gift on its way down right now. The count waits for it, so it never stands there twice. */
let landing: Promise<void> = Promise.resolve()

/** Stands the gifts of a town in its snow. Those that arrive while someone is looking drop out of the sky. null leaves it to another part of the page. */
export function useWaiting(town: string, counts: Counts | null = NOTHING) {
  const { scene } = useStage()
  const { firework, lantern, capsule } = counts ?? NOTHING
  const known = counts !== null
  useEffect(() => {
    if (!scene || !known) return
    let gone = false
    const before = welcomed.get(town) ?? NOTHING
    void landing.then(() => {
      if (gone) return
      welcomed.set(town, { firework, lantern, capsule })
      scene.setWaiting({ firework, lantern, capsule }, firework > before.firework || lantern > before.lantern || capsule > before.capsule)
    })
    return () => void (gone = true)
  }, [scene, town, known, firework, lantern, capsule])
}

/** Lets the gift that was just sent come down. Its town counts it as landed from here on. */
export function plant(scene: TownScene | null, town: string, gift: GiftStyle, counts: Counts) {
  welcomed.set(town, counts)
  landing = scene ? scene.plant(gift).then(() => playNight('plant'), console.error) : Promise.resolve()
}

/** Holds a gift up for as long as it is being chosen and written. */
export function usePreview(gift: GiftStyle | null) {
  const { scene } = useStage()
  const what = gift && JSON.stringify(gift)
  useEffect(() => {
    scene?.preview(what ? (JSON.parse(what) as GiftStyle) : null)
  }, [scene, what])
  useEffect(() => () => scene?.preview(null), [scene])
}

/** The town as it comes, for pages that belong to nobody. */
export function usePlainTown() {
  useTownLook(DEFAULT_TOWN)
  useWaiting('nobody')
  const { scene } = useStage()
  useEffect(() => scene?.setClock(null), [scene])
}
