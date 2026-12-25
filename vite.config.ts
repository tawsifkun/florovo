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

export default defineConfig(({ mode }) => ({
  plugins: [
    preact(),
    { name: 'site-name', transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE).replaceAll('%HEADLINE%', COMMON.en.headline) },
    newYearPages,
    midnightButton(),
  ],
  // Built one after the other: together they would share chunks, and the garden would load code that only the town needs.
  build: mode === 'newyear' ? { rolldownOptions: { input: 'newyear.html' }, emptyOutDir: false } : {},
  // `npm run dev:api` runs the Worker and its local database; the dev site forwards /api to it.
  server: { proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8788}` } },
}))
