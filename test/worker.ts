/**
 * Runs the real Worker in workerd with its own throwaway D1, for the New Year tests.
 *
 * Every request can say what time it is, so a test can stand exactly at midnight in Kiritimati. Only the entry point below
 * knows about that: the Worker itself just finds that Date.now() says so, and each request keeps its own time. Given several
 * times, each look at the clock takes the next one, so midnight can strike halfway through a request.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

export const ORIGIN = 'https://eggs.test'
const root = fileURLToPath(new URL('..', import.meta.url))

const ENTRY = `
import { AsyncLocalStorage } from 'node:async_hooks'
import worker from './worker/index.ts'
const clock = new AsyncLocalStorage()
const real = Date.now.bind(Date)
Date.now = () => {
  const times = clock.getStore()
  return times ? (times.length > 1 ? times.shift() : times[0]) : real()
}
export default {
  fetch(request, env, ctx) {
    const at = request.headers.get('Test-Clock')
    return at ? clock.run(at.split(',').map(Number), () => worker.fetch(request, env, ctx)) : worker.fetch(request, env, ctx)
  },
  scheduled: (controller, env, ctx) => clock.run([controller.scheduledTime], () => worker.scheduled(controller, env, ctx)),
}`

const bundle = (contents: string) =>
  build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', target: 'es2023', write: false, logLevel: 'warning', external: ['node:async_hooks'] })
    .then((result) => result.outputFiles[0]!.text)
/** What `wrangler deploy` would send, near enough. */
export const shippedWorker = () => bundle(`export { default } from './worker/index.ts'`)

/** `pages` are the files of the built site by name. */
export async function startWorker(pages: Record<string, string>) {
  const folder = await mkdtemp(join(tmpdir(), 'florovo-'))
  await mkdir(join(folder, 'site'))
  await Promise.all(Object.entries(pages).map(([name, html]) => writeFile(join(folder, 'site', name), html)))
  // The real settings, so a path missing from run_worker_first fails here too. Comments are on lines of their own.
  const config = JSON.parse((await readFile(join(root, 'wrangler.jsonc'), 'utf8')).replace(/^\s*\/\/.*$/gm, ''))
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: await bundle(ENTRY),
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: ['nodejs_als'],
    d1Databases: ['DB'],
    d1Persist: join(folder, 'd1'),
    assets: {
      directory: join(folder, 'site'),
      binding: 'ASSETS',
      run_worker_first: config.assets.run_worker_first,
      routerConfig: { has_user_worker: true },
      assetConfig: { not_found_handling: config.assets.not_found_handling },
    },
  }))
  return {
    mf,
    db: await mf.getD1Database('DB'),
    async stop() {
      await mf.dispose()
      await rm(folder, { recursive: true, force: true })
    },
  }
}
