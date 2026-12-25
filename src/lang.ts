import { useEffect, useState } from 'preact/hooks'
import { isLang, type Lang, pickLang } from '../shared/lang'
import en, { type Words } from './words/en'

/** Everything the site says, in the language in use. Read it while drawing, never once at the top of a file. */
export let t: Words = en
export let lang: Lang = 'en'

const SAVED = 'florovo:lang'
const load: Record<Lang, () => Promise<Words>> = {
  en: async () => en,
  es: async () => (await import('./words/es')).default,
  pt: async () => (await import('./words/pt')).default,
}
const listeners = new Set<(lang: Lang) => void>()
let latest = 0

async function use(next: Lang) {
  const turn = ++latest
  const words = await load[next]()
  // Someone may have picked another while this one was on its way.
  if (turn !== latest) return
  t = words
  lang = next
  document.documentElement.lang = next
  listeners.forEach((tell) => tell(next))
}

/** Rejects if the words can't be fetched. The page then stays as it was. */
export async function chooseLang(next: Lang) {
  await use(next)
  try {
    localStorage.setItem(SAVED, next)
  } catch {
    // Blocked: the choice lasts until the page closes.
  }
}

/** Before the first drawing: /es and /pt say which, then what was chosen before, then what the browser asks for. */
export async function startLang() {
  const asked = /^\/(es|pt)\/?$/.exec(location.pathname)?.[1]
  if (asked) history.replaceState(history.state, '', `/${location.search}${location.hash}`)
  let saved: string | null = null
  try {
    saved = localStorage.getItem(SAVED)
  } catch {
    // Blocked: go by the browser's own language.
  }
  try {
    if (isLang(asked)) await chooseLang(asked)
    else await use(isLang(saved) ? saved : pickLang(navigator.languages ?? [navigator.language]))
  } catch (error) {
    console.error(error)
  }
}

/** Draws again when the language changes. The app calls it once, at the top, and everything below follows. */
export function useLang() {
  const [now, setNow] = useState(lang)
  useEffect(() => {
    listeners.add(setNow)
    setNow(lang)
    return () => void listeners.delete(setNow)
  }, [])
  return now
}
