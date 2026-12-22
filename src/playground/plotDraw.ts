// How a plot looks: grid, brightness strip and curves on a plain canvas. Used by the editor and the docs.

import { CHANNELS, type FnType } from '@/glsl/scan'
import { isJump, niceStep, rangeOf, tickLabel, type Range } from './plotMath'

export const CURVE = { dark: '#ff9f7a', light: '#c2410c' }
export const RGB = ['#ff5c5c', '#3fcf6e', '#5b9dff']
/** The alpha curve: gray, because it is not a color. */
export const ALPHA = { dark: '#d4d4d4', light: '#525252' }

/** 0…1 like a screen: clamps, and NaN is 0. */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v || 0))

/** One channel (0…255) of a color with alpha over a light or dark square of a checkerboard. */
export const overChecker = (v: number, alpha: number, light: boolean) => (clamp01(v) * clamp01(alpha) + (light ? 1 : 0.6) * (1 - clamp01(alpha))) * 255
const HATCH: Record<Exclude<Range, 'ok'>, [number, number, number]> = { low: [40, 120, 255], high: [255, 128, 20], nan: [255, 60, 190] }

export const THEMES = {
  dark: { bg: '#0a0a0a', band: '#131313', grid: '#1e1e1e', axis: '#5a5a5a', edge: '#383838', text: '#a1a1a1', strong: '#fafafa', card: '#1b1b1bf2' },
  light: { bg: '#ffffff', band: '#f6f6f6', grid: '#ebebeb', axis: '#8a8a8a', edge: '#cfcfcf', text: '#737373', strong: '#171717', card: '#fffffff2' },
}

export type Palette = (typeof THEMES)[keyof typeof THEMES]

export interface Curve {
  name: string
  type: FnType
  values: Float32Array
}

/** Where the curves go, in CSS pixels. */
export interface Area {
  x: number
  y: number
  w: number
  h: number
}

/** From values to pixels, and what the window shows. */
export interface Scale {
  X: (x: number) => number
  Y: (y: number) => number
  x0: number
  /** Width of the window, and the middle of its height. */
  w: number
  cy: number
  /** Units per pixel. */
  ux: number
  uy: number
}

export function drawGrid(ctx: CanvasRenderingContext2D, t: Palette, a: Area, { X, Y, x0, w, cy, ux, uy }: Scale, bottom: number, gap: [x: number, y: number] = [70, 40]) {
  const clampY = (y: number) => Math.max(a.y, Math.min(a.y + a.h, y))
  ctx.fillStyle = t.band
  ctx.fillRect(a.x, clampY(Y(1)), a.w, clampY(Y(0)) - clampY(Y(1)))

  const line = (x1: number, y1: number, x2: number, y2: number, color: string) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  ctx.lineWidth = 1
  const xs = niceStep(ux * gap[0])
  ctx.textAlign = 'center'
  for (let i = Math.ceil(x0 / xs); i * xs <= x0 + w; i++) {
    const x = X(i * xs)
    line(x, a.y, x, a.y + a.h, t.grid)
    ctx.fillStyle = t.text
    if (x > a.x + 8 && x < a.x + a.w - 8) ctx.fillText(tickLabel(i * xs, xs), x, a.y + a.h + bottom / 2)
  }
  const ys = niceStep(uy * gap[1])
  const y0 = cy - (a.h / 2) * uy
  ctx.textAlign = 'right'
  for (let i = Math.ceil(y0 / ys); i * ys <= y0 + a.h * uy; i++) {
    const y = Y(i * ys)
    line(a.x, y, a.x + a.w, y, t.grid)
    ctx.fillStyle = t.text
    if (y > a.y + 5) ctx.fillText(tickLabel(i * ys, ys), a.x - 8, y)
  }
  const inX = (x: number) => x >= a.x && x <= a.x + a.w
  const inY = (y: number) => y >= a.y && y <= a.y + a.h
  // The end of the screen; on a long axis, such as time, 1 means nothing.
  if (w < 5 && inX(X(1))) line(X(1), a.y, X(1), a.y + a.h, t.edge)
  if (inY(Y(1))) line(a.x, Y(1), a.x + a.w, Y(1), t.edge)
  if (inX(X(0))) line(X(0), a.y, X(0), a.y + a.h, t.axis)
  if (inY(Y(0))) line(a.x, Y(0), a.x + a.w, Y(0), t.axis)
}

/** Brightness (or color) of every sample; a see-through color lies on a checkerboard. What doesn't fit into 0…1 is hatched. Coordinates are device pixels. */
export function drawStrip(ctx: CanvasRenderingContext2D, c: Pick<Curve, 'type' | 'values'>, left: number, top: number, count: number, h: number, dpr: number, asScreen: boolean, dim: boolean) {
  const band = Math.max(3, Math.round(4 * dpr))
  const square = Math.max(3, Math.round(5 * dpr))
  const img = ctx.createImageData(count, h)
  const px = img.data
  for (let i = 0; i < count; i++) {
    const r = c.values[i * 4]
    const g = c.type === 'float' ? r : c.values[i * 4 + 1]
    const b = c.type === 'float' ? r : c.values[i * 4 + 2]
    const alpha = c.type === 'vec4' ? c.values[i * 4 + 3] : 1
    const range = asScreen ? 'ok' : rangeOf([...c.values.subarray(i * 4, i * 4 + CHANNELS[c.type])])
    const hatch = range === 'ok' ? null : HATCH[range]
    for (let y = 0; y < h; y++) {
      const o = (y * count + i) * 4
      const col = hatch && (i + y) % (band * 2) < band ? hatch : null
      const light = (Math.floor(i / square) + Math.floor(y / square)) % 2 === 0
      px[o] = col ? col[0] : overChecker(r, alpha, light)
      px[o + 1] = col ? col[1] : overChecker(g, alpha, light)
      px[o + 2] = col ? col[2] : overChecker(b, alpha, light)
      px[o + 3] = dim ? 115 : 255
    }
  }
  ctx.putImageData(img, left, top)
}

export function drawCurve(ctx: CanvasRenderingContext2D, values: Float32Array, ch: number, color: string, left: number, count: number, dpr: number, Y: (y: number) => number) {
  const at = (i: number) => Y(values[i * 4 + ch])
  const x = (i: number) => (left + i) / dpr
  const jumps: number[] = []
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  let pen = false
  for (let i = 0; i < count; i++) {
    const v = values[i * 4 + ch]
    if (!Number.isFinite(v)) {
      pen = false
      continue
    }
    if (pen) ctx.lineTo(x(i), at(i))
    else ctx.moveTo(x(i), at(i))
    pen = true
    if (i + 1 < count && isJump(at, i, count)) {
      jumps.push(i)
      pen = false
    }
  }
  ctx.stroke()
  // A jump is not part of the function: only a faint dashed link.
  if (jumps.length && jumps.length < 200) {
    ctx.save()
    ctx.globalAlpha *= 0.4
    ctx.lineWidth = 1
    ctx.setLineDash([3, 4])
    ctx.beginPath()
    for (const i of jumps) {
      ctx.moveTo(x(i), at(i))
      ctx.lineTo(x(i + 1), at(i + 1))
    }
    ctx.stroke()
    ctx.restore()
  }
}
