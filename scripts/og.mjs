// Link preview pictures: public/og.jpg and public/og/<page>.jpg. Run `npm run og` after adding a docs page.
// Needs Chrome; CHROME=/path/to/chrome if it isn't in a usual place.

import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { NAMES, slug } from '../src/docs/toc.ts'

const fract = (x) => x - Math.floor(x)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const wave = (x) => Math.sin(x * 12.6)

/** What each picture shows: the expression and the same thing in JavaScript. */
const CURVES = {
  '': ['sin(x * n)', wave],
  gl_FragCoord: ['uv = gl_FragCoord.xy / u_resolution', (x) => x],
  sin: ['sin(x * 12.6)', wave],
  cos: ['cos(x * 12.6)', (x) => Math.cos(x * 12.6)],
  fract: ['fract(x * 4.0)', (x) => fract(x * 4)],
  mod: ['mod(floor(x * 9.0), 3.0) / 2.0', (x) => (Math.floor(x * 9) % 3) / 2],
  abs: ['abs(sin(x * 12.6))', (x) => Math.abs(wave(x))],
  clamp: ['clamp(x * 3.0 - 1.0, 0.0, 1.0)', (x) => clamp(x * 3 - 1, 0, 1)],
  min: ['min(x, 1.0 - x)', (x) => Math.min(x, 1 - x)],
  max: ['max(sin(x * 12.6), 0.0)', (x) => Math.max(wave(x), 0)],
  step: ['step(0.5, fract(x * 5.0))', (x) => (fract(x * 5) >= 0.5 ? 1 : 0)],
  smoothstep: ['smoothstep(0.2, 0.8, x)', (x) => smooth(0.2, 0.8, x)],
  mix: ['mix(a, b, x)', (x) => 0.2 + 0.7 * x, (x) => [1 - 0.8 * x, 0.4 - 0.1 * x, 0.2 + 0.7 * x]],
  '+': ['sin(x * 6.3) * 0.7 + sin(x * 38.0) * 0.2', (x) => Math.sin(x * 6.3) * 0.7 + Math.sin(x * 38) * 0.2],
  '*': ['fract(x * 6.0) * step(0.5, x)', (x) => fract(x * 6) * (x >= 0.5 ? 1 : 0)],
  pow: ['1.0 - pow(abs(x * 2.0 - 1.0), 3.0)', (x) => 1 - Math.abs(x * 2 - 1) ** 3],
  sqrt: ['sqrt(x)', Math.sqrt],
}

const W = 1040
const H = 250
function picture(name) {
  const [code, f, color] = CURVES[name]
  const xs = Array.from({ length: W + 1 }, (_, i) => Math.min(i / W, 0.99999))
  const low = Math.min(...xs.map(f)) < -0.01 ? -1.1 : -0.1
  const y = (v) => ((1.1 - v) / (1.1 - low)) * H
  let line = ''
  xs.forEach((x, i) => {
    const jump = i && Math.abs(f(x) - f(xs[i - 1])) > 0.3
    line += `${i && !jump ? 'L' : 'M'}${i} ${y(f(x)).toFixed(1)}`
  })
  const strip = xs
    .filter((_, i) => i % 4 === 0)
    .map((x, i) => {
      const c = (color?.(x) ?? [f(x), f(x), f(x)]).map((v) => Math.round(clamp(v, 0, 1) * 255))
      return `<rect x="${i * 4}" width="4" height="34" shape-rendering="crispEdges" fill="rgb(${c})"/>`
    })
    .join('')
  const font = (file) => readFileSync(new URL(`../node_modules/@fontsource-variable/${file}`, import.meta.url)).toString('base64')
  const title = name ? name : 'Type a function. See what it does.'
  return `<style>
@font-face{font-family:Sans;font-weight:100 900;src:url(data:font/woff2;base64,${font('geist/files/geist-latin-wght-normal.woff2')})}
@font-face{font-family:Mono;font-weight:100 900;src:url(data:font/woff2;base64,${font('geist-mono/files/geist-mono-latin-wght-normal.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;padding:44px 80px 0;background:#0a0a0a;color:#fafafa;font-family:Sans;display:flex;flex-direction:column}
header{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600}header svg{width:44px;height:44px;flex:none}header span{color:#a1a1a1;font-weight:400}
h1{font:600 ${name ? 76 : 58}px ${name ? 'Mono' : 'Sans'};letter-spacing:-.03em;margin-top:26px;line-height:1.1}
p{font:28px Mono;color:#a1a1a1;margin:8px 0 20px}
</style><header>${readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')}Frag <span>${name ? 'GLSL functions, live' : 'A playground for learning GLSL'}</span></header>
<h1>${title}</h1><p>${code}</p>
<svg style="flex:none" width="${W}" height="${H + 50}" viewBox="0 0 ${W} ${H + 50}"><g>${strip}</g><g transform="translate(0 50)">
<rect y="${y(1)}" width="${W}" height="${y(0) - y(1)}" fill="#161616"/><path d="M0 ${y(0)}H${W}" stroke="#555"/><path d="M0 ${y(1)}H${W}" stroke="#333"/>
<path d="${line}" fill="none" stroke="#ff9d73" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/></g></svg>`
}

const chrome = [
  process.env.CHROME,
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p))
if (!chrome) throw new Error('Chrome not found. Set CHROME to its path.')

mkdirSync('public/og', { recursive: true })
const browser = await puppeteer.launch({ executablePath: chrome })
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 630 })
for (const name of ['', ...NAMES]) {
  await page.setContent(picture(name))
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  await page.screenshot({ path: name ? `public/og/${slug(name)}.jpg` : 'public/og.jpg', type: 'jpeg', quality: 88 })
}
await browser.close()
console.log(`${NAMES.length + 1} pictures`)
