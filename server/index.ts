// Frag server. Production: the built site and /api from one port. Development: runs next to
// Vite (`npm run dev`), which proxies /api here.
// Runs as TypeScript directly on Node ≥ 24 (type stripping): `node server/index.ts`.

import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { openDb } from './db.ts'

const cfg = loadConfig()
const app = await createApp(openDb(cfg.dataDir), cfg)

serve({ fetch: app.fetch, port: cfg.port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Frag listening on :${info.port} for ${cfg.baseUrl} (${cfg.production ? 'production' : 'development'}, data in ${cfg.dataDir})`)
})
