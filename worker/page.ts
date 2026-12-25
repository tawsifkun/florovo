import { HOLIDAYS, whose } from '../shared/garden.ts'
import { mayVisit } from './codes.ts'
import { findGarden } from './gardens.ts'
import type { GardenRow } from './gardens.ts'
import { countEggs, eggsFrom, publicView } from './index.ts'
import type { Env } from './index.ts'
import { prepareSchema } from './schema.ts'

/** HTMLRewriter escapes only quotes in attributes. The rest matters to sloppy preview readers, and to names like "&quot;". */
const attribute = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function describe(garden: GardenRow): { title: string; description: string } {
  const { label } = HOLIDAYS[garden.holiday]
  if (garden.closed || Date.now() >= garden.opens_at) {
    return { title: `${whose(garden.name)} garden`, description: 'A little garden full of hidden eggs. Make one of your own.' }
  }
  return {
    title: `Hide an egg in ${whose(garden.name)} garden`,
    description: `Paint an egg, write a note and hide it. ${garden.name} goes hunting on ${label}.`,
  }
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

  // Asked for without the browser's headers: a 304 here would have no page to fill in.
  const page = await env.ASSETS.fetch(new URL('/', url))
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

  if (garden) {
    const { title, description } = describe(garden)
    rewriter.on('title', { element: (element) => void element.setInnerContent(title) })
    setContent('meta[property="og:title"]', title)
    setContent('meta[name="twitter:title"]', title)
    setContent('meta[name="description"]', description)
    setContent('meta[property="og:description"]', description)
    setContent('meta[name="twitter:description"]', description)
  }
  // Visitors get the garden inside the page, which saves a second request. An owner's browser asks for its own view.
  const maybeOwner = (request.headers.get('Cookie') ?? '').includes(`garden_${id}=`)
  if (garden && !maybeOwner) {
    const data = JSON.stringify({ ...publicView(garden, count), mine }).replaceAll('<', '\\u003c')
    rewriter.on('body', { element: (element) => void element.append(`<script type="application/json" id="garden-data">${data}</script>`, { html: true }) })
  }
  setContent('meta[property="og:url"]', garden ? `${url.origin}/g/${garden.id}` : `${url.origin}/`)
  makeAbsolute('meta[property="og:image"]')
  makeAbsolute('meta[name="twitter:image"]')

  const headers = new Headers(page.headers)
  // The file's ETag doesn't describe the page once a name is in it.
  headers.delete('ETag')
  headers.delete('Last-Modified')
  headers.set('Cache-Control', 'no-cache')
  headers.set('X-Robots-Tag', 'noindex')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('Content-Security-Policy', "frame-ancestors 'none'")
  return rewriter.transform(new Response(page.body, { status: page.status, headers }))
}
