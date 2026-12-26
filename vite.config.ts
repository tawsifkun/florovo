import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vite'
import { SITE } from './shared/garden.ts'
import { COMMON } from './shared/words.ts'
import { midnightButton } from './scripts/midnight.mjs'

/** The New Year edition is a page of its own, so neither edition loads the other's code. In production worker/page.ts does this. */
const newYearPages: Plugin = {
  name: 'new-year-pages',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (/^\/newyear(?:[/?#]|$)/.test(request.url ?? '')) request.url = '/newyear.html'
      next()
    })
  },
}

/**
 * The town's own code is by far the largest file, and the page would only hear of it once its first script has run. This
 * way it is on its way from the start, behind the words and the fonts. Only in the built New Year page.
 */
const townAhead: Plugin = {
  name: 'town-ahead',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { path, bundle }) => {
      const town = path === '/newyear.html' && Object.values(bundle ?? {}).find((file) => file.type === 'chunk' && file.facadeModuleId?.endsWith('/src/newyear/scene/scene.ts'))
      return town ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: `/${town.fileName}` }, injectTo: 'head' }] : []
    },
  },
}

export default defineConfig(({ mode }) => ({
  plugins: [
    preact(),
    { name: 'site-name', transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE).replaceAll('%HEADLINE%', COMMON.en.headline) },
    newYearPages,
    townAhead,
    midnightButton(),
  ],
  // Built one after the other: together they would share chunks, and the garden would load code that only the town needs.
  build: mode === 'newyear' ? { rolldownOptions: { input: 'newyear.html' }, emptyOutDir: false } : {},
  // `npm run dev:api` runs the Worker and its local database; the dev site forwards /api to it.
  server: { proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8788}` } },
}))
