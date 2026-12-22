// The 1D picture: one function as a brightness strip and a curve over a shared x axis. Plain canvas, no React.

import { CurveEngine } from '@/gpu/curves'
import type { Clock } from './clock'
import type { View } from './doc'
import type { GlslError } from '@/glsl/errors'
import { CHANNELS } from '@/glsl/scan'
import { ALPHA, CURVE, drawCurve, drawGrid, drawStrip, overChecker, RGB, THEMES, type Curve } from './plotDraw'
import { clampView, formatValue, unitView, zoomView, type Size } from './plotMath'
import { activeFn, fullSource, shownUniforms, type PlaygroundStore } from './store'

const LEFT = 44
const RIGHT = 12
const BOTTOM = 24
const STRIP = 44
const TOP = 12 + STRIP + 12

export class PlotView {
  readonly canvas = document.createElement('canvas')
  private engine: CurveEngine
  private ctx = this.canvas.getContext('2d')!
  private curve: Curve | null = null
  private raf = 0
  private size: Size = { w: 0, h: 0 }
  private dirty = true
  /** The numbers are out of date, not only the picture. */
  private stale = true
  private drawnTime = NaN
  private pointer: { x: number; y: number } | null = null
  private cleanup: (() => void)[] = []
  private theme: keyof typeof THEMES = 'dark'
  private host: HTMLElement
  private store: PlaygroundStore
  private clock: Clock

  constructor(host: HTMLElement, store: PlaygroundStore, clock: Clock, onLost: () => void) {
    this.host = host
    this.store = store
    this.clock = clock
    this.engine = new CurveEngine()
    this.canvas.className = 'absolute inset-0 size-full touch-none cursor-crosshair'
    host.append(this.canvas)

    const resize = new ResizeObserver(() => this.invalidate())
    resize.observe(host)
    let timer = 0
    const unsubscribe = store.subscribe((s, prev) => {
      if (s.code !== prev.code || s.around !== prev.around) {
        clearTimeout(timer)
        timer = window.setTimeout(() => this.compile(), 120)
      }
      this.invalidate()
    })
    const lost = (e: Event) => {
      e.preventDefault()
      onLost()
    }
    this.engine.canvas.addEventListener('webglcontextlost', lost)
    this.cleanup.push(
      () => resize.disconnect(),
      () => clearTimeout(timer),
      unsubscribe,
      () => this.engine.canvas.removeEventListener('webglcontextlost', lost),
    )
    this.listen()
    this.compile()
    this.raf = requestAnimationFrame(this.frame)
  }

  setTheme(theme: 'dark' | 'light') {
    this.theme = theme
    this.dirty = true
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    for (const f of this.cleanup) f()
    this.engine.dispose()
    this.canvas.remove()
  }

  /** Area of the curves in CSS pixels. */
  private area() {
    return { x: LEFT, y: TOP, w: Math.max(10, this.size.w - LEFT - RIGHT), h: Math.max(10, this.size.h - TOP - BOTTOM) }
  }

  /** Size of the curve area, for "fit" buttons. */
  plotSize(): Size {
    const { w, h } = this.area()
    return { w, h }
  }

  private view(): View {
    const { view } = this.store.getState()
    const size = this.plotSize()
    return view ? clampView(view, size) : unitView(size)
  }

  private invalidate() {
    this.dirty = this.stale = true
  }

  private compile() {
    const s = this.store.getState()
    const errors = this.engine.compile(fullSource(s))
    const skip = s.around ? s.around.before.split('\n').length - 1 : 0
    const last = skip + s.code.split('\n').length
    s.setErrors(errors.map((e): GlslError => (e.line > skip && e.line <= last ? { ...e, line: e.line - skip } : { ...e, outside: true })))
    this.invalidate()
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    this.clock.tick(now)
    const usesTime = shownUniforms(this.store.getState()).some((u) => u.name === 'u_time')
    if (usesTime && this.clock.time !== this.drawnTime) this.invalidate()
    if (!this.dirty) return
    this.draw()
  }

  // ── pan, zoom, hover ──

  private listen() {
    const c = this.canvas
    let drag: { x: number; y: number; view: View } | null = null
    const at = (e: MouseEvent) => {
      const r = c.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const down = (e: PointerEvent) => {
      if (e.button > 1) return
      e.preventDefault()
      c.setPointerCapture(e.pointerId)
      drag = { ...at(e), view: this.view() }
      c.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      this.pointer = at(e)
      this.dirty = true
      if (!drag) return
      const unit = drag.view.w / this.area().w
      const { cx, cy, ratio } = drag.view
      this.setView({ ...drag.view, cx: cx - (this.pointer.x - drag.x) * unit, cy: cy + (this.pointer.y - drag.y) * unit * ratio })
    }
    const up = () => {
      drag = null
      c.style.cursor = ''
    }
    const leave = () => {
      this.pointer = null
      this.dirty = true
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 30 : 1)
      const k = Math.exp(Math.max(-300, Math.min(300, delta)) * 0.0015)
      const v = this.view()
      const a = this.area()
      const p = at(e)
      // The point under the cursor stays where it is.
      this.setView(zoomView(v, k, (p.x - a.x) / a.w - 0.5, 0.5 - (p.y - a.y) / a.h, this.plotSize()))
      drag = null
    }
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', leave)
    c.addEventListener('wheel', wheel, { passive: false })
  }

  private setView(view: View) {
    this.store.getState().patch({ view: clampView(view, this.plotSize()) })
  }

  // ── drawing ──

  private draw() {
    const dpr = window.devicePixelRatio || 1
    const box = this.host.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return
    const W = Math.round(box.width * dpr)
    const H = Math.round(box.height * dpr)
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W
      this.canvas.height = H
    }
    this.size = { w: box.width, h: box.height }

    const s = this.store.getState()
    const { ctx } = this
    const t = THEMES[this.theme]
    const a = this.area()
    const v = this.view()
    const ux = v.w / a.w
    const uy = ux * v.ratio
    const x0 = v.cx - v.w / 2
    // One sample per device pixel column.
    const left = Math.round(a.x * dpr)
    const count = Math.min(this.engine.maxSamples, Math.max(2, Math.round(a.w * dpr) + 1))
    const X = (x: number) => a.x + (x - x0) / ux
    const Y = (y: number) => a.y + a.h / 2 - Math.max(-1e6, Math.min(1e6, (y - v.cy) / uy))

    if (this.stale) {
      // While a broken edit hides the function, keep showing the one from before it.
      const wanted = activeFn(s)?.name ?? this.curve?.name
      const f = this.engine.fns.find((g) => g.name === wanted) ?? (s.errors.length ? this.engine.fns.find((g) => g.name === this.curve?.name) : undefined)
      this.curve = f ? { name: f.name, type: f.type, values: this.engine.sample(f.name, x0, ux / dpr, count, s.sliders, this.clock.time) } : null
    }
    this.stale = this.dirty = false
    this.drawnTime = this.clock.time

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = t.bg
    ctx.fillRect(0, 0, box.width, box.height)
    ctx.font = "11px 'Geist Mono Variable', monospace"
    ctx.textBaseline = 'middle'

    drawGrid(ctx, t, a, { X, Y, x0, w: v.w, cy: v.cy, ux, uy }, BOTTOM)

    // While the code is broken, the last good picture stays, dimmed.
    ctx.globalAlpha = s.errors.length ? 0.45 : 1
    if (this.curve) drawStrip(ctx, this.curve, left, Math.round(12 * dpr), count, Math.round(STRIP * dpr), dpr, s.asScreen, s.errors.length > 0)

    ctx.save()
    ctx.beginPath()
    ctx.rect(a.x, a.y, a.w, a.h)
    ctx.clip()
    ctx.lineJoin = 'round'
    const c = this.curve
    if (c) {
      const colors = c.type === 'float' ? [CURVE[this.theme]] : s.rgb ? this.channelColors(c.type) : []
      colors.forEach((color, ch) => drawCurve(ctx, c.values, ch, color, left, count, dpr, Y))
    }
    ctx.restore()
    ctx.globalAlpha = 1
    this.drawHover(a, Y, x0, ux, dpr, count, s.rgb)
  }

  /** Colors of the curves of a color function. */
  private channelColors(type: Curve['type']) {
    return [...RGB, ALPHA[this.theme]].slice(0, CHANNELS[type])
  }

  private drawHover(a: { x: number; y: number; w: number; h: number }, Y: (y: number) => number, x0: number, ux: number, dpr: number, count: number, rgb: boolean) {
    const p = this.pointer
    if (!p || p.x < a.x || p.x > a.x + a.w || p.y > a.y + a.h) return
    const { ctx } = this
    const t = THEMES[this.theme]
    const i = Math.max(0, Math.min(count - 1, Math.round((p.x - a.x) * dpr)))
    ctx.strokeStyle = t.axis
    ctx.lineWidth = 1
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(p.x, 6)
    ctx.lineTo(p.x, a.y + a.h)
    ctx.stroke()
    ctx.setLineDash([])

    const rows: { label: string; value: string; color: string; swatch?: [light: string, dark: string] }[] = [
      { label: 'x', value: formatValue(x0 + (i * ux) / dpr), color: t.text },
    ]
    const c = this.curve
    if (c) {
      const v = [...c.values.subarray(i * 4, i * 4 + CHANNELS[c.type])]
      const over = (light: boolean) => `rgb(${v.slice(0, 3).map((n) => Math.round(overChecker(n, v[3] ?? 1, light))).join(' ')})`
      rows.push({
        label: c.name,
        value: v.map(formatValue).join('  '),
        color: c.type === 'float' ? CURVE[this.theme] : t.text,
        swatch: c.type === 'float' ? undefined : [over(true), over(false)],
      })
      const dots = c.type === 'float' ? [[v[0], CURVE[this.theme]] as const] : rgb ? this.channelColors(c.type).map((color, k) => [v[k], color] as const) : []
      for (const [n, color] of dots) {
        const y = Y(n)
        if (!Number.isFinite(n) || y < a.y || y > a.y + a.h) continue
        ctx.beginPath()
        ctx.arc(p.x, y, 4, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
        ctx.strokeStyle = t.bg
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }

    const labelW = Math.max(...rows.map((r) => ctx.measureText(r.label).width))
    const valueW = Math.max(...rows.map((r) => ctx.measureText(r.value).width + (r.swatch ? 18 : 0)))
    const w = labelW + valueW + 34
    const h = rows.length * 18 + 12
    const x = p.x + 16 + w > a.x + a.w ? p.x - 16 - w : p.x + 16
    const y = Math.max(a.y + 4, Math.min(a.y + a.h - h - 4, p.y + 12))
    ctx.fillStyle = t.card
    ctx.strokeStyle = t.edge
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 6)
    ctx.fill()
    ctx.stroke()
    rows.forEach((r, k) => {
      const cy = y + 15 + k * 18
      ctx.textAlign = 'left'
      ctx.fillStyle = r.color
      ctx.fillText(r.label, x + 10, cy)
      ctx.textAlign = 'right'
      ctx.fillStyle = t.strong
      ctx.fillText(r.value, x + w - 10, cy)
      if (r.swatch) {
        const sx = x + labelW + 20
        ctx.fillStyle = r.swatch[0]
        ctx.fillRect(sx, cy - 5, 10, 10)
        ctx.fillStyle = r.swatch[1]
        ctx.fillRect(sx + 5, cy - 5, 5, 5)
        ctx.fillRect(sx, cy, 5, 5)
      }
    })
  }
}
