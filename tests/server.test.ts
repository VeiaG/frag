import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DESCRIPTIONS, NAMES, slug } from '@/docs/toc'
import { createApp } from '../server/app.ts'
import { loadConfig, publicUrl } from '../server/config.ts'
import { openDb } from '../server/db.ts'

const BASE = 'https://frag.example'
const dist = mkdtempSync(join(tmpdir(), 'frag-dist-'))
writeFileSync(join(dist, 'index.html'), '<head>\n<!-- seo -->\n<title>Frag</title>\n<!-- /seo -->\n</head>')
const app = await createApp(openDb(':memory:'), { ...loadConfig({}), baseUrl: BASE, distDir: dist })
const get = async (path: string) => {
  const r = await app.request(path)
  return { status: r.status, text: await r.text() }
}

describe('server', () => {
  it('gives each page its own title, description, picture and canonical URL', async () => {
    const home = await get('/')
    expect(home.text).toContain(`<link rel="canonical" href="${BASE}/" />`)
    expect(home.text).toContain(`content="${BASE}/og.jpg"`)
    const page = await get('/docs/smoothstep')
    expect(page.text).toContain('<title>smoothstep() in GLSL · Frag docs</title>')
    expect(page.text).toContain(`content="${BASE}/og/smoothstep.jpg"`)
    expect(page.text).toContain(`href="${BASE}/docs/smoothstep"`)
  })

  it('has a page, a description and a picture for every name', () => {
    for (const n of NAMES) {
      expect(DESCRIPTIONS[n], n).toBeTruthy()
      expect(existsSync(`src/docs/pages/${slug(n)}.mdx`), n).toBe(true)
      expect(existsSync(`public/og/${slug(n)}.jpg`), n).toBe(true)
    }
  })

  it("keeps files out of the index and says 404 for what doesn't exist", async () => {
    for (const p of ['/app', '/1d/abc', '/2d', '/login', '/account', '/admin']) {
      const r = await get(p)
      expect(r.status).toBe(200)
      expect(r.text).toContain('noindex')
      expect(r.text).not.toContain('canonical')
    }
    for (const p of ['/nope', '/docs/nope', '/missing.js']) expect((await get(p)).status, p).toBe(404)
  })

  it('serves robots.txt, a sitemap and a health check', async () => {
    expect((await get('/robots.txt')).text).toContain(`Sitemap: ${BASE}/sitemap.xml`)
    expect((await get('/sitemap.xml')).text).toContain(`<loc>${BASE}/docs/multiply</loc>`)
    expect(await get('/healthz')).toEqual({ status: 200, text: 'ok' })
  })

  it("drops the container port that Coolify adds to its URL", () => {
    expect(publicUrl('https://frag.veiag.dev:3000/', 3000)).toBe('https://frag.veiag.dev')
    expect(publicUrl('http://localhost:3000', 3000)).toBe('http://localhost:3000')
  })
})
