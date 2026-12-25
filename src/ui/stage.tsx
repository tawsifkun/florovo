import { loadSounds } from '../sound'
import { createContext, type RefObject } from 'preact'
import { useContext, useEffect, useLayoutEffect, useState } from 'preact/hooks'
import type { Look, Spot } from '../../shared/garden'
import { lang } from '../lang'
import type { GardenSceneApi } from '../scene/types'

/** `trouble` is set when the garden can't be drawn. Forms keep working without it. */
export type Stage = { scene: GardenSceneApi | null; trouble: '' | 'unsupported' | 'offline' }

export const StageContext = createContext<Stage>({ scene: null, trouble: '' })
export const useStage = () => useContext(StageContext)

/**
 * What index.html's loading egg listens to. Nothing: still waiting, the egg shows. `ready`: the garden
 * fades in. `none`: there will be no garden.
 */
function setGarden(state: 'waiting' | 'ready' | 'none') {
  const { dataset } = document.documentElement
  if (state === 'waiting') delete dataset.garden
  else dataset.garden = state
}

/** Asked for as soon as this file runs, so the garden downloads while the first words are being drawn. */
const sceneModule = import('../scene/scene')
sceneModule.catch(() => {
  // Reported by useScene.
})

export function useScene(canvas: RefObject<HTMLCanvasElement | null>): Stage {
  const [stage, setStage] = useState<Stage>({ scene: null, trouble: '' })
  useEffect(() => {
    let scene: GardenSceneApi | undefined
    let gone = false
    void (async () => {
      let module: typeof import('../scene/scene')
      try {
        module = await sceneModule
      } catch (error) {
        console.error(error)
        if (gone) return
        setGarden('none')
        setStage({ scene: null, trouble: 'offline' })
        return
      }
      if (gone || !canvas.current) return
      try {
        scene = module.createScene(canvas.current)
        setStage({ scene, trouble: '' })
      } catch (error) {
        console.error(error)
        setGarden('none')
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

/** Must match the layout query in style.css. */
const BESIDE = '(min-width: 900px), (orientation: landscape) and (max-height: 500px)'

/** Tells the scene which part of the screen the controls leave free. */
export function useInsets(
  scene: GardenSceneApi | null,
  header: RefObject<HTMLElement | null>,
  area: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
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
      scene?.setInsets(insets)
      // Only an area that really scrolls takes touches away from the garden behind it.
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
  }, [scene])
}

const SKY_TOP: Record<Look['sky'], string> = {
  morning: '#cfe3ea', noon: '#a9d3e6', dusk: '#e8b4a4', moonlit: '#1c2948', lavender: '#cdbfe6', rain: '#b9c7cf',
}

/**
 * Dresses the page and the garden, with `name` on its wooden sign. While `look` is unknown the garden
 * stays out of sight, so the wrong one never shows.
 */
export function useLook(look: Look | undefined, name?: string) {
  const { scene } = useStage()
  const sky = look?.sky
  useLayoutEffect(() => {
    if (!sky) return
    document.documentElement.dataset.sky = sky
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SKY_TOP[sky])
  }, [sky])
  useEffect(() => {
    if (!scene) return
    if (!look) {
      // A garden that arrives quickly replaces the last one directly. A slow one gets the loading egg.
      const timer = setTimeout(() => setGarden('waiting'), 400)
      return () => clearTimeout(timer)
    }
    let frame = 0
    let gone = false
    void scene.setLook(look, name || undefined).then(() => {
      if (gone) return
      // Two frames on, the new garden has been drawn and can fade in smoothly.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          setGarden('ready')
          loadSounds()
        })
      })
    })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
    }
  }, [scene, look?.tree, look?.flowers, look?.bowl, look?.paint, look?.visitor, look?.extra, look?.sky, name, lang])
}

/** Eggs already welcomed on this visit, by garden, so coming back from another screen doesn't start it all again. */
const welcomed = new Map<string, number>()
/** Opening a garden brings its eggs tumbling out of the sky. With `more`, eggs that arrive while it's open drop in too. */
export function useShower(garden: string, count: number, { active = true, more = false } = {}) {
  const { scene } = useStage()
  useEffect(() => {
    if (!scene || !active) return
    const before = welcomed.get(garden)
    if (before !== undefined && (!more || count <= before)) return
    welcomed.set(garden, count)
    scene.shower(count - (before ?? 0))
  }, [scene, garden, count, active, more])
}
/** True the first time only. */
export function firstTime(garden: string) {
  if (welcomed.has(garden)) return false
  welcomed.set(garden, 0)
  return true
}

/** The lawn's height needs three.js, so it loads with the garden and not with the page. */
const lawn = async (x: number, z: number): Promise<Spot> => {
  const { heightAt } = await import('../scene/util')
  return { x, y: heightAt(x, z) + 0.1, z }
}
export const onLawn = (spots: readonly (readonly [number, number])[]) => Promise.all(spots.map(([x, z]) => lawn(x, z)))

/** Somewhere on the open grass, never inside a rock or the tree, where an egg could not be found. */
export async function anySpot(extra: Look['extra']): Promise<Spot> {
  const { insideSolid } = await import('../scene/world/layout')
  for (;;) {
    const angle = Math.random() * Math.PI * 2
    const r = 2.5 * Math.sqrt(Math.random())
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    if (Math.hypot(x + 0.5, z + 0.7) > 0.6 && !insideSolid(x, z, 0.2, extra, true)) return lawn(x, z)
  }
}
