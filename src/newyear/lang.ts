import type { Lang } from '../../shared/lang'
import { chooseLang, lang, startLang } from '../lang'
import shared, { type Words } from '../words/en'
import en, { type TownWords } from './words/en'

/** Everything the New Year pages say, in the language in use. The words they share with the garden are `t` in ../lang. */
export let w: TownWords = en

const load: Record<Lang, () => Promise<TownWords>> = {
  en: async () => en,
  es: async () => (await import('./words/es')).default,
  pt: async () => (await import('./words/pt')).default,
}
const loadShared: Record<Lang, () => Promise<Words>> = {
  en: async () => shared,
  es: async () => (await import('../words/es')).default,
  pt: async () => (await import('../words/pt')).default,
}

/** Puts this edition's own wording over the few shared sentences that speak of eggs and gardens. Only ever runs on these pages. */
async function fetchWords(next: Lang) {
  const [words, common] = await Promise.all([load[next](), loadShared[next]()])
  Object.assign(common, words.instead)
  return words
}

/** Fetched before ../lang tells the page to draw again, so both sets of words change together. Rejects if they can't be. */
export async function chooseTownLang(next: Lang) {
  const before = w
  const words = await fetchWords(next)
  w = words
  try {
    await chooseLang(next)
  } catch (error) {
    w = before
    throw error
  }
}

/** /newyear/es and /newyear/pt say which, then what was chosen before, then what the browser asks for. */
export async function startTownLang() {
  const asked = /^\/newyear\/(es|pt)\/?$/.exec(location.pathname)?.[1] as Lang | undefined
  if (asked) history.replaceState(history.state, '', `/newyear${location.search}${location.hash}`)
  try {
    if (asked) return await chooseTownLang(asked)
    await startLang()
    w = await fetchWords(lang)
  } catch (error) {
    console.error(error)
  }
}
