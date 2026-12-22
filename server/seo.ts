// What search engines and link previews see: per-page <head> tags in index.html,
// robots.txt and sitemap.xml. The site itself renders in the browser.

import { DESCRIPTIONS, nameAt, NAMES, pagePath, pageTitle, slug } from '../src/docs/toc.ts'

const TITLE = 'Frag · A playground for learning GLSL'
const DESCRIPTION =
  'Write a GLSL function and see its graph, brightness and colors as you type. Write a whole fragment shader and see the picture. ' +
  'A free online shader playground for learning, with live docs.'

interface Meta {
  title: string
  description: string
  path: string
  image: string
  /** false: exists, but has nothing for a search engine. null: there is no such page. */
  index: boolean | null
}

export function metaFor(path: string): Meta {
  const clean = path.replace(/\/+$/, '') || '/'
  const name = nameAt(clean)
  if (name || clean === '/docs') return { title: pageTitle(name), description: DESCRIPTIONS[name], path: clean, image: name ? `/og/${slug(name)}.jpg` : '/og.jpg', index: true }
  const known = clean === '/' ? true : /^\/(app|1d|2d|login|account|admin)(\/|$)/.test(clean) ? false : null
  return { title: TITLE, description: DESCRIPTION, path: clean, image: '/og.jpg', index: known }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** The tags between <!-- seo --> and <!-- /seo --> in index.html. */
export function headTags(m: Meta, baseUrl: string): string {
  const url = esc(baseUrl + m.path)
  return [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}" />`,
    m.index ? `<link rel="canonical" href="${url}" />` : '<meta name="robots" content="noindex" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Frag" />',
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${baseUrl}${m.image}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ')
}

/** index.html with the page's tags in place of the defaults. */
export const withHead = (html: string, m: Meta, baseUrl: string) =>
  html.replace(/<!-- seo -->[\s\S]*?<!-- \/seo -->/, () => `<!-- seo -->\n    ${headTags(m, baseUrl)}\n    <!-- /seo -->`)

// Files and links aren't listed here: a page has to be readable for its noindex to be seen.
export const robots = (baseUrl: string) => `User-agent: *\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`

export const sitemap = (baseUrl: string) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...['/', '/docs', ...NAMES.map(pagePath)].map((path) => `  <url><loc>${baseUrl}${path}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
