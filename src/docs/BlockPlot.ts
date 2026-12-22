// The picture of one live block. No React. All blocks of a page share one WebGL context, and only
// those on the screen do any work.

import { CurveContext, CurveEngine } from '@/gpu/curves'
import type { GlslError } from '@/glsl/errors'
import type { Clock } from '@/playground/clock'
import { CURVE, drawCurve, drawGrid, drawStrip, RGB, THEMES, type Area, type Scale } from '@/playground/plotDraw'
import { formatValue } from '@/playground/plotMath'
import { graphSource, moves, type BlockState } from './expression'

export interface PlotInput extends BlockState {
  theme: 'dark' | 'light'
  /** Strips clamp to 0…1 like a screen, without hatching. */
  asScreen: boolean
  /** No numbers around the graph. */
  bare?: boolean
}

export const INSET = { left: 40, right: 8, top: 34, bottom: 22 }
const BARE = { left: 0, right: 0, top: 24, bottom: 0 }
const STRIP = 20

let context: CurveContext | null = null
const shared = () => (context && !context.lost ? context : (context = new CurveContext()))

const running = new Set<(now: number) => void>()
let raf = 0
const loop = (now: number) => {
  raf = running.size ? requestAnimationFrame(loop) : 0
  for (const f of running) f(now)
}
const run = (f: (now: number) => void) => {
  running.add(f)
  raf ||= requestAnimationFrame(loop)
}

export class BlockPlot {
  readonly canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d')!
  /** Everything that stays still while the dot moves. */
  private still = document.createElement('canvas')
  private engine = new CurveEngine(shared())
  private input: PlotInput
  private source = ''
  private values: Float32Array | null = null
  private scale: Scale | null = null
  private broken = false
  private stale = true
  private drawnTime = NaN
  private pointer: number | null = null
  private timer = 0
  private host: HTMLElement
  private clock: Clock
  private onValue: (v: number | null) => void
  private onErrors: (e: GlslError[]) => void
  private seen: IntersectionObserver
  private resized: ResizeObserver

  constructor(host: HTMLElement, clock: Clock, input: PlotInput, onValue: (v: number | null) => void, onErrors: (e: GlslError[]) => void) {
    this.host = host
    this.clock = clock
    this.input = input
    this.onValue = onValue
    this.onErrors = onErrors
    this.canvas.className = 'absolute inset-0 size-full touch-pan-y'
    host.append(this.canvas)
    this.canvas.addEventListener('pointermove', (e) => {
      this.pointer = e.clientX - this.canvas.getBoundingClientRect().left
      this.drawnTime = NaN
      this.scrub()
    })
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer = null
      this.drawnTime = NaN
      this.scrub()
    })
    this.seen = new IntersectionObserver((entries) => (entries.at(-1)!.isIntersecting ? run(this.frame) : running.delete(this.frame)), { rootMargin: '100px' })
    this.seen.observe(host)
    this.resized = new ResizeObserver(() => (this.stale = true))
    this.resized.observe(host)
    this.compile()
  }

  set(input: PlotInput) {
    this.input = input
    this.stale = true
    clearTimeout(this.timer)
    if (graphSource(input) !== this.source) this.timer = window.setTimeout(() => this.compile(), 120)
  }

  /** On a time graph the mouse holds the time; let go, and it runs on from there. */
  private scrub() {
    const s = this.scale
    if (this.input.axis !== 'u_time' || !s) return
    const a = this.area()
    this.clock.held = this.pointer !== null && this.pointer >= a.x && this.pointer <= a.x + a.w
    if (!this.clock.held) return
    const { time } = this.clock
    // Just short of the right edge, where the next round begins.
    this.clock.time = time - (time % s.w) + Math.min(s.w * 0.9999, (this.pointer! - a.x) * s.ux)
  }

  dispose() {
    this.clock.held = false
    clearTimeout(this.timer)
    running.delete(this.frame)
    this.seen.disconnect()
    this.resized.disconnect()
    this.engine.dispose()
    this.canvas.remove()
  }

  private compile() {
    this.source = graphSource(this.input)
    if (this.engine.lost) this.engine = new CurveEngine(shared())
    const errors = this.engine.compile(this.source)
    this.broken = errors.length > 0
    this.stale = true
    this.onErrors(errors)
  }

  private frame = (now: number) => {
    this.clock.tick(now)
    const { time } = this.clock
    if (time !== this.drawnTime && moves(this.input)) this.stale = true
    if (!this.stale && time === this.drawnTime) return
    if (this.stale && !this.drawStill()) return
    this.drawnTime = time
    this.drawMoving(time)
  }

  private get pad() {
    return this.input.bare ? BARE : INSET
  }

  private area(): Area {
    const { width, height } = this.host.getBoundingClientRect()
    const p = this.pad
    return { x: p.left, y: p.top, w: width - p.left - p.right, h: height - p.top - p.bottom }
  }

  private drawStill(): boolean {
    const a = this.area()
    if (a.w < 10 || a.h < 10) return false
    const { sliders, theme, bare } = this.input
    const pad = this.pad
    const [x0, x1] = this.input.x
    const [y0, y1] = this.input.y
    const dpr = window.devicePixelRatio || 1
    const ctx = this.still.getContext('2d')!
    this.still.width = this.canvas.width = Math.round((a.w + pad.left + pad.right) * dpr)
    this.still.height = this.canvas.height = Math.round((a.h + pad.top + pad.bottom) * dpr)
    const w = x1 - x0
    const cy = (y0 + y1) / 2
    const ux = w / a.w
    const uy = (y1 - y0) / a.h
    const s: Scale = {
      X: (x) => a.x + (x - x0) / ux,
      Y: (y) => a.y + a.h / 2 - Math.max(-1e6, Math.min(1e6, (y - cy) / uy)),
      x0, w, cy, ux, uy,
    }
    this.scale = s
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = "11px 'Geist Mono Variable', monospace"
    ctx.textBaseline = 'middle'
    if (!bare) drawGrid(ctx, THEMES[theme], a, s, INSET.bottom, [50, 26])

    // Ends a hair before the edge: rounding there would hatch the last pixel, and fract would jump.
    const count = Math.max(2, Math.round(a.w * dpr) + 1)
    const left = Math.round(a.x * dpr)
    const f = this.engine.fns[0]
    this.values = f ? this.engine.sample(f.name, x0, (w / (count - 1)) * 0.9999, count, sliders, this.clock.time) : null
    if (this.values) {
      drawStrip(ctx, { type: this.input.colors ? 'vec3' : 'float', values: this.values }, left, bare ? 0 : Math.round(6 * dpr), count, Math.round(STRIP * dpr), dpr, this.input.asScreen, this.broken)
      ctx.save()
      ctx.globalAlpha = this.broken ? 0.4 : 1
      ctx.beginPath()
      ctx.rect(a.x, a.y, a.w, a.h)
      ctx.clip()
      ctx.lineJoin = 'round'
      const colors = this.input.colors ? RGB : [CURVE[theme]]
      colors.forEach((c, ch) => drawCurve(ctx, this.values!, ch, c, left, count, dpr, s.Y))
      ctx.restore()
    }
    this.stale = false
    return true
  }

  /** The dot: at this moment on a time graph, under the cursor on the others. */
  private drawMoving(time: number) {
    const { ctx, scale: s, values } = this
    if (!s) return
    const { theme, axis } = this.input
    const t = THEMES[theme]
    const a = this.area()
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.still, 0, 0)
    const hovered = this.pointer !== null && this.pointer >= a.x && this.pointer <= a.x + a.w
    // One dot can't stand for three curves.
    if (!values || this.input.colors || (!hovered && axis === 'x')) return this.onValue(null)
    const x = axis === 'u_time' ? s.x0 + (time % s.w) : s.x0 + (this.pointer! - a.x) * s.ux
    const i = Math.max(0, Math.min(values.length / 4 - 1, Math.round((s.X(x) - a.x) * dpr)))
    const v = values[i * 4]
    this.onValue(v)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = t.axis
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(s.X(x), 6)
    ctx.lineTo(s.X(x), a.y + a.h)
    ctx.stroke()
    const y = s.Y(v)
    if (Number.isFinite(v) && y >= a.y && y <= a.y + a.h) {
      ctx.beginPath()
      ctx.arc(s.X(x), y, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = CURVE[theme]
      ctx.fill()
      ctx.strokeStyle = t.bg
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    if (!hovered) return
    ctx.font = "11px 'Geist Mono Variable', monospace"
    ctx.textBaseline = 'middle'
    const text = `${axis} ${formatValue(x)}   ${formatValue(v)}`
    const w = ctx.measureText(text).width + 16
    const bx = s.X(x) + 10 + w > a.x + a.w ? s.X(x) - 10 - w : s.X(x) + 10
    ctx.fillStyle = t.card
    ctx.strokeStyle = t.edge
    ctx.beginPath()
    ctx.roundRect(bx, a.y + 4, w, 20, 5)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = t.strong
    ctx.textAlign = 'left'
    ctx.fillText(text, bx + 8, a.y + 14.5)
  }
}
