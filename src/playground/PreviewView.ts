// The 2D picture: the user's whole fragment shader on a canvas. No React.

import { checkVersion, parseLog, type GlslError } from '@/glsl/errors'
import { build, setSliders, type Program } from '@/gpu/gl'
import type { Clock } from './clock'
import { fitAspect } from './doc'
import type { PlaygroundStore } from './store'

export interface Pixel {
  /** gl_FragCoord of the pixel, without the half. */
  x: number
  y: number
  width: number
  height: number
  rgb: [number, number, number]
}

export class PreviewView {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private program: Program | null = null
  private raf = 0
  private dirty = true
  /** Covered by the function window: nobody sees it, so don't spend the graphics card on it. */
  paused = false
  private drawnTime = NaN
  private pointer: { x: number; y: number } | null = null
  private mouse: [number, number] = [0, 0]
  private cleanup: (() => void)[] = []
  private host: HTMLElement
  private store: PlaygroundStore
  private clock: Clock
  private onPixel: (p: Pixel | null) => void

  constructor(host: HTMLElement, store: PlaygroundStore, clock: Clock, onLost: () => void, onPixel: (p: Pixel | null) => void) {
    // Alpha is ignored, like on Shadertoy: the page never shines through.
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false })
    if (!gl) throw new Error('This browser has no WebGL2, and Frag needs it to run shaders.')
    this.gl = gl
    this.host = host
    this.store = store
    this.clock = clock
    this.onPixel = onPixel
    this.canvas.className = 'cursor-crosshair touch-none'
    host.append(this.canvas)

    const resize = new ResizeObserver(() => (this.dirty = true))
    resize.observe(host)
    let timer = 0
    const unsubscribe = store.subscribe((s, prev) => {
      if (s.code !== prev.code) {
        clearTimeout(timer)
        timer = window.setTimeout(() => this.compile(), 200)
      }
      this.dirty = true
    })
    const lost = (e: Event) => {
      e.preventDefault()
      onLost()
    }
    this.canvas.addEventListener('webglcontextlost', lost)
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect()
      const x = Math.floor(((e.clientX - r.left) / r.width) * this.canvas.width)
      const y = Math.floor((1 - (e.clientY - r.top) / r.height) * this.canvas.height)
      this.pointer = { x: Math.max(0, Math.min(this.canvas.width - 1, x)), y: Math.max(0, Math.min(this.canvas.height - 1, y)) }
      this.mouse = [this.pointer.x, this.pointer.y]
      this.dirty = true
    })
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer = null
      this.onPixel(null)
    })
    this.cleanup.push(
      () => resize.disconnect(),
      () => clearTimeout(timer),
      unsubscribe,
      () => this.canvas.removeEventListener('webglcontextlost', lost),
    )
    this.compile()
    this.raf = requestAnimationFrame(this.frame)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    for (const f of this.cleanup) f()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
    this.canvas.remove()
  }

  private compile() {
    const { code, setErrors } = this.store.getState()
    setErrors(this.tryCompile(code))
    this.dirty = true
  }

  /** With errors, the last good program keeps running. */
  private tryCompile(code: string): GlslError[] {
    const version = checkVersion(code)
    if (version) return [version]
    const next = build(this.gl, code)
    if ('log' in next) return parseLog(next.log, code)
    if (this.program) this.gl.deleteProgram(this.program.program)
    this.program = next
    return []
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    if (this.paused) return
    this.clock.tick(now)
    if (this.program?.uniforms.has('u_time') && this.clock.time !== this.drawnTime) this.dirty = true
    if (this.dirty) this.draw()
  }

  private draw() {
    const { gl, canvas, program } = this
    const s = this.store.getState()
    const box = this.host.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return
    const [cssW, cssH] = fitAspect(s.aspect, box.width, box.height)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(cssW * dpr))
    const h = Math.max(1, Math.round(cssH * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    canvas.style.width = `${cssW}px`
    canvas.style.height = `${cssH}px`
    canvas.style.opacity = s.errors.length ? '0.45' : ''
    this.dirty = false
    this.drawnTime = this.clock.time

    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (!program) return
    gl.useProgram(program.program)
    setSliders(gl, program, s.sliders, this.clock.time)
    const resolution = program.uniforms.get('u_resolution')
    if (resolution?.type === gl.FLOAT_VEC2) gl.uniform2f(resolution.location, w, h)
    const mouse = program.uniforms.get('u_mouse')
    if (mouse?.type === gl.FLOAT_VEC2) gl.uniform2f(mouse.location, ...this.mouse)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (this.pointer) {
      const px = new Uint8Array(4)
      const x = Math.min(this.pointer.x, w - 1)
      const y = Math.min(this.pointer.y, h - 1)
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      this.onPixel({ x, y, width: w, height: h, rgb: [px[0], px[1], px[2]] })
    }
  }
}
