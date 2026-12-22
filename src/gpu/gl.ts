// The few WebGL2 steps both pages share.

import type { Slider } from '@/playground/doc'

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

export interface Program {
  program: WebGLProgram
  uniforms: Map<string, { location: WebGLUniformLocation; type: number }>
}

/** Compile and link. On failure returns the log: `stage` tells whose fault it is. */
export function build(gl: WebGL2RenderingContext, fragment: string): Program | { log: string } {
  const program = gl.createProgram()
  const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, src]) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(program, s)
    return s
  })
  const fragOk = gl.getShaderParameter(shaders[1], gl.COMPILE_STATUS)
  let log = fragOk ? '' : gl.getShaderInfoLog(shaders[1]) || 'The shader failed to compile.'
  if (fragOk) {
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) log = gl.getProgramInfoLog(program) || 'The shader failed to link.'
  }
  for (const s of shaders) gl.deleteShader(s)
  if (log) {
    gl.deleteProgram(program)
    return { log }
  }
  const uniforms: Program['uniforms'] = new Map()
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i)!
    const location = gl.getUniformLocation(program, info.name)
    if (location) uniforms.set(info.name, { location, type: info.type })
  }
  return { program, uniforms }
}

export function setSliders(gl: WebGL2RenderingContext, p: Program, sliders: Record<string, Slider>, time: number) {
  for (const [name, u] of p.uniforms) {
    if (name === 'u_time' && u.type === gl.FLOAT) gl.uniform1f(u.location, time)
    else if (Object.hasOwn(sliders, name)) {
      if (u.type === gl.FLOAT) gl.uniform1f(u.location, sliders[name].value)
      else if (u.type === gl.INT) gl.uniform1i(u.location, Math.round(sliders[name].value))
    }
  }
}
