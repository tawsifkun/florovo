import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { takeKeyFromAddress } from './store'

/** Steps inside a page live in history.state, so the browser's back button moves between them. */
export type Place = { path: string; step: string }

const townHome = document.documentElement.dataset.edition === 'newyear' && location.hostname === 'florovo.app' && location.pathname === '/'
const browserPath = (path: string) => townHome && path === '/newyear' ? '/' : path

const read = (): Place => ({
  path: townHome && location.pathname === '/' ? '/newyear' : location.pathname.replace(/(.)\/+$/, '$1'),
  step: (history.state as { step?: string } | null)?.step ?? '',
})

const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listen) => listen())

/** False until the first move, so the page doesn't grab focus as it loads. */
export let hasMoved = false
/** For changes that swap the heading without changing the address. */
export function markMoved() {
  hasMoved = true
  document.documentElement.dataset.moved = ''
}

export function go(path: string, step = '', replace = false) {
  markMoved()
  history[replace ? 'replaceState' : 'pushState']({ step }, '', browserPath(path))
  tell()
}

addEventListener('popstate', () => {
  markMoved()
  takeKeyFromAddress()
  tell()
})

export function usePlace(): Place {
  const [place, setPlace] = useState(read)
  useEffect(() => {
    const listen = () => setPlace(read())
    listeners.add(listen)
    listen()
    return () => void listeners.delete(listen)
  }, [])
  return place
}

export function Link(props: { to: string; class?: string; children: ComponentChildren; 'aria-label'?: string }) {
  const { to, children, ...rest } = props
  return (
    <a
      {...rest}
      href={browserPath(to)}
      onClick={(event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        go(to)
      }}
    >
      {children}
    </a>
  )
}
