// 1D: runs the user's functions along the x axis on the GPU and reads the numbers back.
// The values come from a fragment shader, so they are exactly what a real shader would get.

import { parseLog, type GlslError } from '@/glsl/errors'
import { asLibrary, scan, type FnType, type PlotFn } from '@/glsl/scan'
import type { Slider } from '@/playground/doc'
import { build, setSliders, type Program } from './gl'

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n#line 1\n'

/** How a result of each type fills the four numbers of a pixel. */
const OUTPUT: Record<FnType, (call: string) => string> = {
  float: (call) => `vec4(${call}, 0.0, 0.0, 1.0)`,
  vec3: (call) => `vec4(${call}, 1.0)`,
  vec4: (call) => call,
}

const tail = (fn: PlotFn) => `
uniform float frag_x0_;
uniform float frag_dx_;
layout(location = 0) out vec4 frag_out_;
void main() {
  float frag_x_ = frag_x0_ + (gl_FragCoord.x - 0.5) * frag_dx_;
  frag_out_ = ${OUTPUT[fn.type](`${fn.name}(frag_x_)`)};
}
`

/** A WebGL context that draws rows of numbers. Browsers allow only a few, so many engines can share one. */
export class CurveContext {
  readonly canvas = document.createElement('canvas')
  readonly maxSamples: number
  readonly gl: WebGL2RenderingContext
  private width = 0

  constructor() {
    const gl = this.canvas.getContext('webgl2')
    if (!gl) throw new Error('This browser has no WebGL2, and Frag needs it to run shaders.')
    if (!gl.getExtension('EXT_color_buffer_float'))
      throw new Error("This graphics card can't draw into float textures (EXT_color_buffer_float), so curves can't be computed.")
    this.gl = gl
    this.maxSamples = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
  }

  get lost(): boolean {
    return this.gl.isContextLost()
  }

  resize(count: number) {
    const { gl } = this
    if (this.width === count) return
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, count, 1, 0, gl.RGBA, gl.FLOAT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0)
    this.width = count
  }
}

export class CurveEngine {
  private context: CurveContext
  private shared: boolean
  private programs = new Map<string, { fn: PlotFn; program: Program }>()

  constructor(shared?: CurveContext) {
    this.context = shared ?? new CurveContext()
    this.shared = !!shared
  }

  private get gl() {
    return this.context.gl
  }

  get canvas() {
    return this.context.canvas
  }

  get maxSamples() {
    return this.context.maxSamples
  }

  /** Compile the code. With errors, the functions from the last good version stay. */
  compile(source: string): GlslError[] {
    const { gl } = this
    const { fns } = scan(source)
    const library = asLibrary(source)
    const check = build(gl, `${HEAD}${library}\nvoid main() {}\n`)
    if ('log' in check) return parseLog(check.log, source)
    gl.deleteProgram(check.program)

    const next: typeof this.programs = new Map()
    const errors: GlslError[] = []
    for (const fn of fns) {
      const program = build(gl, HEAD + library + tail(fn))
      if ('log' in program) errors.push(...parseLog(program.log, source))
      else next.set(fn.name, { fn, program })
    }
    if (errors.length) {
      for (const p of next.values()) gl.deleteProgram(p.program.program)
      return errors
    }
    for (const p of this.programs.values()) gl.deleteProgram(p.program.program)
    this.programs = next
    return []
  }

  get lost(): boolean {
    return this.context.lost
  }

  get fns(): PlotFn[] {
    return [...this.programs.values()].map((p) => p.fn)
  }

  /** RGBA values of a function at x0, x0 + dx, … (a float function uses only R). */
  sample(name: string, x0: number, dx: number, count: number, sliders: Record<string, Slider>, time: number): Float32Array {
    const { gl } = this
    const out = new Float32Array(count * 4)
    const p = this.programs.get(name)?.program
    if (!p) return out
    this.context.resize(count)
    gl.viewport(0, 0, count, 1)
    gl.useProgram(p.program)
    setSliders(gl, p, sliders, time)
    gl.uniform1f(p.uniforms.get('frag_x0_')?.location ?? null, x0)
    gl.uniform1f(p.uniforms.get('frag_dx_')?.location ?? null, dx)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(0, 0, count, 1, gl.RGBA, gl.FLOAT, out)
    return out
  }

  dispose() {
    for (const p of this.programs.values()) this.gl.deleteProgram(p.program.program)
    this.programs.clear()
    if (!this.shared) this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
