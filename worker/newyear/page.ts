import { isLang, type Lang } from '../../shared/lang.ts'
import { TOWN_LIMITS, type TownView } from '../../shared/newyear.ts'
import { mayVisit } from '../codes.ts'
import type { Env } from '../index.ts'
import { type About, fillPage } from '../page.ts'
import { prepareSchema } from '../schema.ts'
import { findTown, friendMark, TOWN, viewOf } from './town.ts'
import { TOWN_PREVIEWS } from './words.ts'

/** What friends read before they open the link, in the language the town was made in. */
function describe(view: TownView, lang: Lang): About {
  const { send, waiting, after, image } = TOWN_PREVIEWS[lang]
  const full = view.counts.firework + view.counts.lantern >= TOWN_LIMITS.sky
  const say = view.open ? after : view.closed || full ? waiting : send
  return { lang, ...say(view.name), image }
}

/** The New Year edition's page for every address under /newyear. A town's own address gets its name and, for visitors, the town. */
export async function townPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const id = /^\/newyear\/t\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1]
  const asked = /^\/newyear\/(\w+)\/?$/.exec(url.pathname)?.[1]
  const lang = isLang(asked) ? asked : 'en'
  let about: About = { lang, ...TOWN_PREVIEWS[lang].home, image: TOWN_PREVIEWS[lang].image }
  let path = lang === 'en' ? '/newyear' : `/newyear/${lang}`
  let data: TownView | undefined
  if (id) {
    try {
      await prepareSchema(env.DB)
      const town = await findTown(env, id)
      // A locked town's page says nothing about it, not even whose it is.
      if (town && mayVisit(request, town, TOWN)) {
        const view = await viewOf(env, town, await friendMark(request, id))
        about = describe(view, isLang(town.lang) ? town.lang : 'en')
        path = `/newyear/t/${id}`
        // Visitors get the town inside the page, which saves a second request. An owner's browser asks for its own view.
        if (!(request.headers.get('Cookie') ?? '').includes(`${TOWN.key}_${id}=`)) data = view
      }
    } catch (error) {
      // The preview is a nicety. The page can still load and explain what's wrong.
      console.error(error)
    }
  }

  if (url.pathname === '/') path = '/'
  const page = await fillPage(url, env, path, about, data, { file: '/newyear', data: 'town-data' })
  if (url.pathname.startsWith('/newyear/t/')) {
    page.headers.set('X-Robots-Tag', 'noindex')
    // The page holds the server's clock, so a browser must never bring back an old copy of it.
    page.headers.set('Cache-Control', 'no-store')
  }
  return page
}
