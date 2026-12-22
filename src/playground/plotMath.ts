// Plot geometry without a canvas: windows, ticks, jumps.

import type { View } from './doc'

export interface Size {
  w: number
  h: number
}

/** Zoomed out all the way, an axis shows this far from the middle: shaders live in −1…1. */
const LIMIT = 1.2
/** Dragging reaches a bit further, so there is room to move even then. */
const REACH = 1.6
const MIN_WIDTH = 0.001

/** The window lo…hi on both axes, stretched over the whole area. */
export const square = (lo: number, hi: number, size: Size): View => ({ cx: (lo + hi) / 2, cy: (lo + hi) / 2, w: hi - lo, ratio: size.w / size.h })
export const wholeView = (size: Size) => square(-LIMIT, LIMIT, size)
/** What a new plot starts with: 0…1 with a little air around. */
export const UNIT = [-0.1, 1.1] as const
export const unitView = (size: Size) => square(...UNIT, size)

/** Keep a window inside the limits: first its size, then its place. */
export function clampView(v: View, size: Size): View {
  const w = Math.min(2 * LIMIT, Math.max(MIN_WIDTH, v.w))
  const h = Math.min(2 * LIMIT, Math.max(MIN_WIDTH, (w * v.ratio * size.h) / size.w))
  const inside = (c: number, span: number) => Math.max(-REACH + span / 2, Math.min(REACH - span / 2, c))
  return { cx: inside(v.cx, w), cy: inside(v.cy, h), w, ratio: (h * size.w) / (w * size.h) }
}

/**
 * Zoom by k around a point given as fractions of the window from its center (−0.5…0.5, y up).
 * An axis that has reached its limit stays put: zooming never turns into moving.
 */
export function zoomView(v: View, k: number, fx: number, fy: number, size: Size): View {
  const height = (u: View) => (u.w * u.ratio * size.h) / size.w
  const next = clampView({ ...v, w: v.w * k }, size)
  return clampView({ ...next, cx: v.cx + fx * (v.w - next.w), cy: v.cy + fy * (height(v) - height(next)) }, size)
}

/** 1, 2 or 5 × 10ⁿ: the smallest step at least `min` wide. */
export function niceStep(min: number): number {
  const p = 10 ** Math.floor(Math.log10(min))
  for (const k of [1, 2, 5]) if (k * p >= min * (1 - 1e-9)) return k * p
  return 10 * p
}

export function tickLabel(v: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  if (Math.abs(v) >= 1e6 || decimals > 6) return v.toExponential(2)
  const s = v.toFixed(decimals)
  return Number(s) === 0 ? '0' : s.replace('-', '−')
}

/** Is the step from i to i+1 a jump (step(), fract()) rather than a steep curve? `px` maps a value to pixels. */
export function isJump(px: (i: number) => number, i: number, count: number): boolean {
  const d = Math.abs(px(i + 1) - px(i))
  if (!(d > 8)) return false
  const before = i > 0 ? Math.abs(px(i) - px(i - 1)) : 0
  const after = i + 2 < count ? Math.abs(px(i + 2) - px(i + 1)) : 0
  return d > 8 * Math.max(before || 0, after || 0)
}

export function formatValue(v: number): string {
  if (Number.isNaN(v)) return 'NaN'
  if (!Number.isFinite(v)) return v > 0 ? '+Inf' : '−Inf'
  const a = Math.abs(v)
  const s = a !== 0 && (a >= 1e5 || a < 1e-3) ? v.toExponential(2) : v.toFixed(3)
  return (Number(s) === 0 ? '0.000' : s).replace('-', '−')
}

/** What a value looks like on the strip. */
export type Range = 'ok' | 'low' | 'high' | 'nan'

export function rangeOf(values: number[]): Range {
  if (values.some((v) => Number.isNaN(v))) return 'nan'
  if (values.some((v) => v > 1)) return 'high'
  return values.some((v) => v < 0) ? 'low' : 'ok'
}
