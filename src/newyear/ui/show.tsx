import type { JSX } from 'preact'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { GiftStyle } from '../../../shared/newyear'
import { lang, t } from '../../lang'
import { setSound, soundOn } from '../../sound'
import { CloseIcon, SoundIcon } from '../../ui/icons'
import { w } from '../lang'
import { planShow, type ShowItem } from '../plan'
import type { ShowControl, TownScene } from '../scene/types'
import { loadMusic } from '../sound'
import { useStage } from '../stage'
import { GiftMark, NextIcon, PauseIcon, PlayIcon } from './icons'
import { Names } from './names'

/** `early`: left before midnight struck. `left`: left after that. `over`: watched to the end. */
export type Ending = 'early' | 'left' | 'over'
type Playing = {
  /** Milliseconds counted down before the stroke. */
  lead: number
  /** Whose town it is. With a name the wishes are shown; without one it is a visitor's show, which has no words. */
  name?: string
  /** Whose sky a visitor is watching. */
  owner?: string
  /** What goes up, or how to fetch it once midnight has struck. null means there is nothing to show after all. */
  gifts: readonly ShowItem[] | (() => Promise<readonly ShowItem[] | null>)
  onEnd: (how: Ending) => void
}

let playing: Playing | null = null
// Loaded again in the middle of a show: that step in the history is an ordinary one now.
if ((history.state as { show?: boolean } | null)?.show) history.replaceState({ ...(history.state as object), show: false }, '')
/** What had the focus when the show began. */
let before: Element | null = null
const listeners = new Set<() => void>()
function put(next: Playing | null) {
  playing = next
  listeners.forEach((tell) => tell())
}
/** On pages a show can start from, so its music is there in time. */
export function useMusic() {
  useEffect(() => void loadMusic(), [])
}

/** Takes over the whole screen until it ends. */
export function playShow(next: Playing) {
  // A sheet of paper left open would lie on top of the sky.
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((sheet) => sheet.close())
  before = document.activeElement
  // A step of its own in the history, so a phone's back button leaves the show and not the town.
  history.pushState({ ...(history.state as object | null), show: true }, '')
  put(next)
}
/** Ends it, and then calls `after` with the history as it was before the show. */
function leave(after: () => void) {
  put(null)
  let done = false
  const finish = () => {
    if (done) return
    done = true
    clearTimeout(timer)
    removeEventListener('popstate', finish)
    after()
    // Whatever page comes back, the keyboard goes on from its heading or from the button that started the show.
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      const target = before?.isConnected && before !== document.body ? before : document.querySelector('main h1')
      ;(target as HTMLElement | null)?.focus({ preventScroll: true })
    })
  }
  const timer = setTimeout(finish, 500)
  if (!(history.state as { show?: boolean } | null)?.show) return finish()
  addEventListener('popstate', finish)
  history.back()
}
export const isPlaying = () => playing !== null

export function usePlaying() {
  const [now, setNow] = useState(playing)
  useEffect(() => {
    const listen = () => setNow(playing)
    listeners.add(listen)
    listen()
    return () => void listeners.delete(listen)
  }, [])
  return now
}

/** Keeps the screen from going dark while there is something to wait for. */
export function useAwake() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let gone = false
    const hold = () => {
      if (document.hidden) return
      navigator.wakeLock.request('screen').then(
        (held) => (gone ? void held.release() : (lock = held)),
        () => {
          // Low battery, or not allowed here. The show goes on.
        },
      )
    }
    hold()
    // The browser lets go of it whenever the page is out of sight.
    document.addEventListener('visibilitychange', hold)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [])
}

type Line =
  | { is: 'greeting'; text: string }
  | { is: 'wish'; gift: GiftStyle; from: string; message: string }
  | { is: 'yours'; gift: GiftStyle }
  | { is: 'cast'; line: string; names: string[] }

const LEAVE = 340
/** One line at a time: the last one has gone before the next one comes. */
function useTurns(wanted: Line | null) {
  const [shown, setShown] = useState<Line | null>(null)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (wanted === shown) return setLeaving(false)
    if (!shown) return setShown(wanted)
    setLeaving(true)
    const timer = setTimeout(() => {
      setShown(wanted)
      setLeaving(false)
    }, LEAVE)
    return () => clearTimeout(timer)
  }, [wanted, shown])
  return [shown, leaving] as const
}

const LINES = 5
/** As large as the style sheet asks for, and smaller only as far as a long wish needs to stay within its lines and its place. */
function Fitted({ class: name, children }: { class: string; children: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const fit = () => {
      element.style.fontSize = ''
      const box = element.closest<HTMLElement>('.words')!
      const line = element.parentElement!
      let size = parseFloat(getComputedStyle(element).fontSize)
      const tooBig = () => element.scrollHeight > size * 1.24 * LINES + 2 || line.scrollHeight > box.clientHeight - parseFloat(getComputedStyle(box).paddingBottom)
      while (size > 10 && tooBig()) element.style.fontSize = `${--size}px`
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [children])
  return (
    <p ref={ref} class={name}>
      {children}
    </p>
  )
}

function Words({ line, leaving }: { line: Line; leaving: boolean }) {
  return (
    <div class={`line ${line.is}`} data-leaving={leaving ? '' : undefined}>
      {line.is === 'greeting' && <Fitted class="say">{line.text}</Fitted>}
      {line.is === 'wish' && (
        <>
          <Fitted class="say">{line.message}</Fitted>
          <p class="from">
            {t.from} {line.from}
            <GiftMark gift={line.gift} size={30} />
          </p>
        </>
      )}
      {line.is === 'yours' && (
        <p class="from">
          {w.yours}
          <GiftMark gift={line.gift} size={30} />
        </p>
      )}
      {line.is === 'cast' && (
        <>
          <p class="from">{line.line}</p>
          <Fitted class="say names">{new Intl.ListFormat(lang, { type: 'conjunction' }).format(line.names)}</Fitted>
        </>
      )}
    </div>
  )
}

/** Everyone who sent something, once each, as many as fit under the finale. */
const NAMED = 9
function cast(items: readonly ShowItem[]): Line | null {
  const names = [...new Set(items.flatMap((item) => (item.from ? [item.from] : [])))]
  if (!names.length) return null
  // Never "and 1 more" where the name itself would fit.
  const shown = names.length <= NAMED + 1 ? names : names.slice(0, NAMED)
  return { is: 'cast', ...w.sentBy(shown, names.length - shown.length) }
}

const SHY = 3000

function Show({ scene, lead, name, owner = name ?? '', gifts, onEnd }: Playing & { scene: TownScene }) {
  const root = useRef<HTMLDivElement>(null)
  const control = useRef<ShowControl | null>(null)
  const items = useRef<readonly ShowItem[]>([])
  /** The gift whose turn it is. */
  const turn = useRef<number | undefined>(undefined)
  const [count, setCount] = useState<number | null>(null)
  const [wanted, setWanted] = useState<Line | null>(null)
  const [line, leaving] = useTurns(wanted)
  const [paused, setPaused] = useState(false)
  const [sound, showSound] = useState(soundOn)
  const [handy, setHandy] = useState(false)
  useAwake()

  const finished = useRef(false)
  const struck = useRef(false)
  const end = useCallback((over = false) => {
    if (finished.current) return
    finished.current = true
    control.current?.stop()
    leave(() => onEnd(over ? 'over' : struck.current ? 'left' : 'early'))
  }, [])
  useEffect(() => {
    const back = () => end()
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])

  useEffect(() => {
    let gone = false
    let after = 0
    const feed = async () => {
      const given = typeof gifts === 'function' ? await gifts() : gifts
      if (gone) return
      if (!given) {
        // Not midnight after all, or the town has gone. Nothing has been watched.
        struck.current = false
        return end()
      }
      items.current = given
      control.current?.feed(given, planShow(given))
    }
    control.current = scene.startShow({
      lead,
      on: {
        count(left) {
          setCount(left || null)
          if (left === 0 && typeof gifts === 'function') void feed()
        },
        cue(cue) {
          turn.current = cue?.item
          const item = cue && items.current[cue.item]
          if (!item) setWanted(null)
          else if (name !== undefined && item.message !== undefined) setWanted({ is: 'wish', gift: item, from: item.from ?? '', message: item.message.replaceAll('\n', ' ') })
          else setWanted(item.mine ? { is: 'yours', gift: item } : null)
        },
        part(part) {
          if (part !== 'count') struck.current = true
          if (part === 'year') setWanted(name === undefined ? null : { is: 'greeting', text: w.happyNewYear(name) })
          else if (part === 'finale') setWanted(name === undefined ? null : cast(items.current))
          else setWanted(null)
          // A breath of quiet sky before the page comes back.
          if (part === 'end') after = window.setTimeout(() => end(true), 1600)
        },
      },
    })
    if (typeof gifts !== 'function') void feed()
    root.current?.focus({ preventScroll: true })
    return () => {
      gone = true
      clearTimeout(after)
      control.current?.stop()
    }
  }, [scene])

  const toggle = () => {
    const now = control.current
    if (!now) return
    if (now.paused) now.resume()
    else now.pause()
    setPaused(now.paused)
  }
  const next = () => {
    if (control.current?.paused) toggle()
    control.current?.next()
  }

  // The buttons stay out of the picture until someone reaches for them.
  const shy = useRef(0)
  const show = (on = true) => {
    clearTimeout(shy.current)
    setHandy(on)
    if (on) shy.current = window.setTimeout(() => setHandy(false), SHY)
  }
  const reach = useRef((_on?: boolean) => {})
  reach.current = (on = !handy) => show(on)
  useEffect(() => {
    // Heard from the window, because the layer itself lets fingers through to the town, which can still be turned.
    let from: [number, number] = [0, 0]
    const down = (event: PointerEvent) => void (from = [event.clientX, event.clientY])
    const move = (event: PointerEvent) => event.pointerType === 'mouse' && reach.current(true)
    const up = (event: PointerEvent) => {
      const tapped = Math.hypot(event.clientX - from[0], event.clientY - from[1]) < 10
      if (event.pointerType !== 'mouse' && tapped && !(event.target as Element).closest('button')) reach.current()
    }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    return () => {
      clearTimeout(shy.current)
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
    }
  }, [])

  const keys = useRef({ toggle, next, end })
  keys.current = { toggle, next, end }
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape') keys.current.end()
      else if (event.key === 'ArrowRight') keys.current.next()
      // On a button, the space bar already presses that button.
      else if (event.key === ' ' && !(event.target as Element).closest?.('button')) keys.current.toggle()
      else return
      event.preventDefault()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])

  const button = (label: string, icon: JSX.Element, onClick: () => void, pressed?: boolean) => (
    <button
      type="button"
      class="sound"
      aria-label={label}
      aria-pressed={pressed}
      onClick={() => {
        onClick()
        show()
      }}
    >
      {icon}
    </button>
  )
  return (
    <div
      ref={root}
      class="show"
      role="region"
      aria-label={w.theShow}
      tabIndex={-1}
      data-handy={handy || paused ? '' : undefined}
    >
      <Names scene={scene} sky={{ items: () => items.current, owner }} current={() => turn.current} />
      <div class="numeral" aria-hidden="true">
        {count !== null && <span key={count}>{count}</span>}
      </div>
      <div class="words" aria-hidden="true">
        {line && <Words key={JSON.stringify(line)} line={line} leaving={leaving} />}
      </div>
      <p class="hidden" aria-live="polite">
        {line?.is === 'wish' ? `${w.wishFrom(line.from)}: ${line.message}` : line?.is === 'greeting' ? line.text : line?.is === 'yours' ? w.yours : ''}
      </p>
      <div class="controls">
        {button(paused ? w.resume : w.pause, paused ? <PlayIcon /> : <PauseIcon />, toggle)}
        {button(w.nextOne, <NextIcon />, next)}
        {button(
          t.sound,
          <SoundIcon on={sound} />,
          () => {
            setSound(!sound)
            showSound(!sound)
          },
          sound,
        )}
        {button(w.leaveShow, <CloseIcon />, () => end())}
      </div>
    </div>
  )
}

export function ShowLayer() {
  const { scene, trouble } = useStage()
  const now = usePlaying()
  // The town can't be drawn after all, so there is nothing to wait for.
  useEffect(() => {
    if (now && trouble) leave(() => now.onEnd('early'))
  }, [now, trouble])
  return now && scene ? <Show scene={scene} {...now} /> : null
}
