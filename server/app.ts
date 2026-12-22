// The Hono app: accounts, the API and (in production) the built site.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { compress } from 'hono/compress'
import { createAuth } from './auth.ts'
import type { Config } from './config.ts'
import { migrateApp } from './db.ts'
import { apiRoutes } from './routes.ts'
import { metaFor, robots, sitemap, withHead } from './seo.ts'

export async function createApp(db: DatabaseSync, cfg: Config) {
  const { auth, migrate } = createAuth(db, cfg)
  await migrate()
  migrateApp(db)

  const app = new Hono()
  app.get('/healthz', (c) => {
    db.prepare('SELECT 1').get()
    return c.text('ok')
  })
  app.use(compress())
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))
  app.route('/api', apiRoutes(db, auth, cfg))
  app.all('/api/*', (c) => c.json({ error: 'not_found', message: 'No such endpoint.' }, 404))
  if (cfg.distDir) serveSite(app, cfg.distDir, cfg.baseUrl)
  return app
}

function serveSite(app: Hono, root: string, baseUrl: string) {
  app.get('/robots.txt', (c) => c.text(robots(baseUrl)))
  app.get('/sitemap.xml', (c) => c.body(sitemap(baseUrl), 200, { 'Content-Type': 'application/xml; charset=utf-8' }))
  // Page paths get index.html with that page's title, description and preview tags; never cached,
  // so a deploy is picked up. Read once: the build doesn't change while running.
  let index: string | null = null
  app.get('*', async (c, next) => {
    if (/\.[a-z0-9]+$/i.test(c.req.path)) return next()
    index ??= await readFile(join(root, 'index.html'), 'utf8')
    c.header('Cache-Control', 'no-cache')
    const meta = metaFor(c.req.path)
    return c.html(withHead(index, meta, baseUrl), meta.index === null ? 404 : 200)
  })
  // Hashed build assets never change: cache them for a year.
  app.use(
    '/assets/*',
    serveStatic({
      root,
      onFound: (_path, c) => {
        c.header('Cache-Control', 'public, max-age=31536000, immutable')
      },
    }),
  )
  // Other files (favicon, …): short cache.
  app.use(
    '*',
    serveStatic({
      root,
      onFound: (_path, c) => {
        c.header('Cache-Control', 'public, max-age=3600')
      },
    }),
  )
  // A missing file stays a 404.
  app.get('*', (c) => c.notFound())
}
