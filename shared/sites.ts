/**
 * Which address each edition lives at once the site has a domain of its own: easter.<domain> for the garden, newyear.<domain> for the
 * town. The domain itself and www lead to whichever is in season. Pure functions, for the Worker and its tests.
 *
 * What a browser remembers, such as "Go to my town", belongs to one address. So with a domain every page is served from its own address
 * and nowhere else. Without one, and on any address that isn't ours, both editions share an address as they always have: / and /newyear.
 */

import { NEW_YEAR } from './newyear.ts'
import { buryUntil } from './newyear-rules.ts'

export type Edition = 'easter' | 'newyear'
/** The editions' addresses, and which of ours was asked for: an edition's, the bare domain (`front`), or neither, as on workers.dev. */
export type Sites = Record<Edition, string> & { here: Edition | 'front' | undefined }

/** The domain in the setting ROOT_DOMAIN, however it was pasted: "https://www.Florovo.me/" is florovo.me. Empty if it isn't a domain. */
export function rootOf(setting: unknown): string {
  if (typeof setting !== 'string') return ''
  const host = setting.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/:].*$/, '').replace(/\.$/, '')
  return /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) ? host : ''
}

/** Undefined while there is no domain. */
export function sitesFor(setting: unknown, url: URL): Sites | undefined {
  const root = rootOf(setting)
  if (!root) return undefined
  // florovo.localhost tries this out on one computer, where there is a port and no https.
  const local = root.endsWith('.localhost')
  const at = (edition: Edition) => (local ? `${url.protocol}//${edition}.${root}${url.port && `:${url.port}`}` : `https://${edition}.${root}`)
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  const here = host === root || host === `www.${root}` ? 'front' : host === `easter.${root}` ? 'easter' : host === `newyear.${root}` ? 'newyear' : undefined
  return { easter: at('easter'), newyear: at('newyear'), here }
}

/** Such as a picture or robots.txt. They are the same at every address. */
export const isFile = (path: string) => /\.\w+$/.test(path)

const DAY = 86_400_000
/** New Year from December 1 until nothing more can be buried in the last town on Earth, two weeks after midnight. Then Easter. */
export function seasonOf(now: number): Edition {
  const first = Date.parse(`${NEW_YEAR}T00:00:00Z`) - 31 * DAY
  const last = buryUntil(Date.parse(`${NEW_YEAR}T00:00:00-12:00`))
  return now >= first && now < last ? 'newyear' : 'easter'
}

/**
 * The full address a page should have been asked for at, or undefined if this is it. Only for pages: the API answers wherever it is
 * called. A key after the # isn't sent to the server, and the browser carries it over by itself.
 */
export function movedTo(sites: Sites, url: URL, now: number): string | undefined {
  if (!sites.here) return undefined
  const { pathname, search } = url
  let edition: Edition = sites.here === 'front' ? seasonOf(now) : sites.here
  let path = pathname
  const town = /^\/newyear(?=\/|$)(.*)$/i.exec(pathname)
  if (town) {
    edition = 'newyear'
    path = `/newyear${town[1]}`
  } else if (pathname.startsWith('/g/')) {
    edition = 'easter'
  } else if (isFile(pathname)) {
    if (sites.here === 'front') return undefined
  } else if (edition === 'newyear' || pathname.startsWith('/t/')) {
    // The town's pages keep /newyear in front, but nobody has to type it: newyear.<domain>/t/maya-pk5ks will do.
    edition = 'newyear'
    path = `/newyear${pathname === '/' ? '' : pathname}`
  }
  // Put together as text, because new URL('//somewhere.else', site) would lead away from the site.
  // Keep the town on one origin so owner cookies survive the spring homepage switch.
  if (edition === 'newyear' && sites.newyear === 'https://newyear.florovo.app') {
    const home = path === '/newyear' || path === '/newyear/'
    const shortHome = home && seasonOf(now) === 'newyear'
    const target = 'https://florovo.app' + (shortHome ? '/' : path) + search
    return target === url.origin + pathname + search ? undefined : target
  }
  const address = sites[edition] + path + search
  return address === url.origin + pathname + search ? undefined : address
}
