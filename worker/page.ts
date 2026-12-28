import { isLang, type Lang } from '../shared/lang.ts'
import { sitesFor } from '../shared/sites.ts'
import { COMMON } from '../shared/words.ts'
import { mayVisit } from './codes.ts'
import { findGarden } from './gardens.ts'
import type { GardenRow } from './gardens.ts'
import { countEggs, eggsFrom, publicView } from './index.ts'
import type { Env } from './index.ts'
import { prepareSchema } from './schema.ts'
import { PREVIEWS } from './words.ts'

/** HTMLRewriter escapes only quotes in attributes. The rest matters to sloppy preview readers, and to names like "&quot;". */
const attribute = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** `image` says what the preview's picture shows, if it isn't the garden's. */
export type About = { lang: Lang; title: string; description: string; image?: string }

/** In the language its owner made it in, which is most likely what their friends read. */
function describe(garden: GardenRow): About {
  const lang = isLang(garden.lang) ? garden.lang : 'en'
  const { gardenOf, hideIn } = COMMON[lang]
  if (garden.closed || Date.now() >= garden.opens_at) return { lang, title: gardenOf(garden.name), description: PREVIEWS[lang].over }
  return { lang, title: hideIn(garden.name), description: PREVIEWS[lang].invite(garden.name, garden.holiday) }
}

/** The app's own page with the garden's name in its title and link preview. An unknown garden gets it unchanged. */
export async function gardenPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const id = /^\/g\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1]
  let garden: GardenRow | null = null
  let count = 0
  let mine = 0
  if (id) {
    try {
      await prepareSchema(env.DB)
      garden = await findGarden(env, id)
      // A locked garden's page says nothing about it, not even whose it is.
      if (garden && !mayVisit(request, garden)) garden = null
      if (garden) [count, mine] = await Promise.all([countEggs(env, id), eggsFrom(request, env, id)])
    } catch (error) {
      // The preview is a nicety. The page can still load and explain what's wrong.
      console.error(error)
    }
  }

  // Visitors get the garden inside the page, which saves a second request. An owner's browser asks for its own view.
  const maybeOwner = (request.headers.get('Cookie') ?? '').includes(`garden_${id}=`)
  const data = garden && !maybeOwner ? { ...publicView(garden, count), mine } : undefined
  const response = await fillPage(url, env, garden ? `/g/${garden.id}` : '/', garden && describe(garden), data)
  response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

/** The front page for links meant for one language, such as /es. */
export function frontPage(request: Request, env: Env, lang: Lang): Promise<Response> {
  return fillPage(new URL(request.url), env, `/${lang}`, { lang, title: COMMON[lang].headline, description: PREVIEWS[lang].home })
}

/** The garden's front page, and its other pages that anyone may see, once the garden has an address of its own to put in them. */
export const homePage = (request: Request, env: Env): Promise<Response> => fillPage(new URL(request.url), env, '/', null)

/** The app's page, with its title and preview replaced by `about`, and `data` where the app will look for it. */
export async function fillPage(
  url: URL, env: Env, path: string, about: About | null, data?: unknown, from = { file: '/', data: 'garden-data' },
): Promise<Response> {
  // Asked for without the browser's headers: a 304 here would have no page to fill in.
  const page = await env.ASSETS.fetch(new URL(from.file, url))
  const rewriter = new HTMLRewriter()
  const setContent = (selector: string, value: string) =>
    rewriter.on(selector, { element: (element) => void element.setAttribute('content', attribute(value)) })
  const makeAbsolute = (selector: string) =>
    rewriter.on(selector, {
      element(element) {
        const src = element.getAttribute('content')
        if (src) element.setAttribute('content', new URL(src, url.origin).href)
      },
    })

  if (about) {
    const { lang, title, description, image = PREVIEWS[lang].image } = about
    rewriter.on('html', { element: (element) => void element.setAttribute('lang', lang) })
    setContent('meta[property="og:image:alt"]', image)
    setContent('meta[name="twitter:image:alt"]', image)
    rewriter.on('title', { element: (element) => void element.setInnerContent(title) })
    setContent('meta[property="og:title"]', title)
    setContent('meta[name="twitter:title"]', title)
    setContent('meta[name="description"]', description)
    setContent('meta[property="og:description"]', description)
    setContent('meta[name="twitter:description"]', description)
  }
  if (data) {
    const json = JSON.stringify(data).replaceAll('<', '\\u003c')
    rewriter.on('body', { element: (element) => void element.append(`<script type="application/json" id="${from.data}">${json}</script>`, { html: true }) })
  }
  setContent('meta[property="og:url"]', url.origin + path)
  const sites = sitesFor(env.ROOT_DOMAIN, url)
  if (sites?.here) {
    rewriter.on('head', { element: (element) => void element.append(`<link rel="canonical" href="${url.origin + path}" />`, { html: true }) })
    // The town's page leads to the garden, which is at another address then. src/newyear/ui/spring.tsx reads this.
    if (from.file === '/newyear') rewriter.on('html', { element: (element) => void element.setAttribute('data-easter', sites.easter) })
  }
  makeAbsolute('meta[property="og:image"]')
  makeAbsolute('meta[name="twitter:image"]')

  const headers = new Headers(page.headers)
  // The file's ETag doesn't describe the page once a name is in it.
  headers.delete('ETag')
  headers.delete('Last-Modified')
  headers.set('Cache-Control', 'no-cache')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('Content-Security-Policy', "frame-ancestors 'none'")
  return rewriter.transform(new Response(page.body, { status: page.status, headers }))
}
