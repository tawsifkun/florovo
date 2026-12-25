import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { SITE } from './shared/garden.ts'
import { COMMON } from './shared/words.ts'

export default defineConfig({
  plugins: [preact(), { name: 'site-name', transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE).replaceAll('%HEADLINE%', COMMON.en.headline) }],
  // `npm run dev:api` runs the Worker and its local database; the dev site forwards /api to it.
  server: { proxy: { '/api': 'http://127.0.0.1:8788' } },
})
