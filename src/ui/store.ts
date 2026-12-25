import { useState } from 'preact/hooks'
import { readMine, writeMine } from '../../shared/garden'

/** Browser storage that falls back to memory when it is blocked or full. */
function safe(kind: 'localStorage' | 'sessionStorage') {
  const memory = new Map<string, string>()
  return {
    get<T>(name: string): T | null {
      let text = memory.get(name) ?? null
      try {
        text = window[kind].getItem(name) ?? text
      } catch {
        // Blocked: use what is in memory.
      }
      try {
        return text === null ? null : (JSON.parse(text) as T)
      } catch {
        return null
      }
    },
    set(name: string, value: unknown) {
      const text = JSON.stringify(value)
      memory.set(name, text)
      try {
        window[kind].setItem(name, text)
      } catch {
        // Kept in memory above.
      }
    },
    remove(name: string) {
      memory.delete(name)
      try {
        window[kind].removeItem(name)
      } catch {
        // Nothing to remove.
      }
    },
  }
}

export const local = safe('localStorage')
export const session = safe('sessionStorage')

/** A garden this browser owns. */
export type Owned = { id: string; key: string; name: string }

const GARDENS = 'egg-garden:gardens'

/** Newest first. */
export function ownedGardens(): Owned[] {
  const list = local.get<Owned[]>(GARDENS)
  return Array.isArray(list) ? list.filter((g) => typeof g?.id === 'string' && typeof g.key === 'string') : []
}
export const ownedGarden = (id: string) => ownedGardens().find((g) => g.id === id)

/** Every garden this browser is known to own, newest first, including ones only the server's cookie still remembers. */
export function myGardens(): { id: string; name: string }[] {
  const saved = ownedGardens()
  return [...saved, ...readMine(document.cookie).filter((g) => !saved.some(({ id }) => id === g.id))]
}

export function saveGarden(garden: Owned) {
  local.set(GARDENS, [garden, ...ownedGardens().filter((g) => g.id !== garden.id)])
}
export function forgetGarden(id: string) {
  local.set(GARDENS, ownedGardens().filter((g) => g.id !== id))
  const list = readMine(document.cookie)
  if (list.some((g) => g.id === id)) document.cookie = writeMine(list.filter((g) => g.id !== id))
}

/*
 * A key that arrived in a private link. It is kept apart until the server has accepted it, so a
 * broken or made-up link can never overwrite the real key.
 */
const arrived = (id: string) => `egg-garden:arrived:${id}`
export const arrivedKey = (id: string) => session.get<string>(arrived(id))
export const clearArrivedKey = (id: string) => session.remove(arrived(id))

/** Takes `#k=` out of the address bar so the key can't be shared by accident. */
export function takeKeyFromAddress() {
  const id = /^\/(?:g|newyear\/t)\/([a-z0-9-]+)\/?$/.exec(location.pathname)?.[1]
  const key = /^#k=([\w-]{1,128})$/.exec(location.hash)?.[1]
  if (!location.hash.startsWith('#k=')) return
  if (id && key) session.set(arrived(id), key)
  history.replaceState(history.state, '', location.pathname + location.search)
}

/** State that survives a reload, so nobody loses what they typed. */
export function useDraft<T extends object>(name: string, initial: T) {
  const key = `egg-garden:draft:${name}`
  const [draft, setDraft] = useState<T>(() => ({ ...initial, ...session.get<Partial<T>>(key) }))
  const change = (part: Partial<T>) =>
    setDraft((before) => {
      const next = { ...before, ...part }
      session.set(key, next)
      return next
    })
  const clear = () => session.remove(key)
  return [draft, change, clear] as const
}
