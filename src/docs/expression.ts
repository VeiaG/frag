// A live block of the docs: one expression and its knobs. Here it becomes GLSL, for the graph and for a new file.

import { scan } from '@/glsl/scan'
import { float, type Color } from '@/lib/color'
import { newDoc, type Doc, type Slider } from '@/playground/doc'

/** [value, min, max, step] */
export type Knobs = Record<string, [value: number, min: number, max: number, step?: number]>

export interface BlockState {
  expr: string
  /** What runs along the graph: x across the screen, or time. */
  axis: 'x' | 'u_time'
  sliders: Record<string, Slider>
  /** Named colors. A block that has them gives a color itself, not a number. */
  colors?: Record<string, Color>
  /** The window of the graph. */
  x: [number, number]
  y: [number, number]
}

export const toSliders = (knobs: Knobs = {}): Record<string, Slider> =>
  Object.fromEntries(Object.entries(knobs).map(([name, [value, min, max, step = 0.1]]) => [name, { value, min, max, step }]))

const uses = (expr: string, name: string) => new RegExp(`\\b${name}\\b`).test(expr)

/** The graph moves by itself. */
export const moves = ({ expr, axis }: BlockState) => axis === 'x' && uses(expr, 'u_time')

const constants = (s: BlockState) =>
  Object.entries(s.colors ?? {})
    .map(([n, c]) => `const vec3 ${n} = vec3(${c.map(float).join(', ')});\n`)
    .join('')

const uniforms = (s: BlockState) => [...(moves(s) ? ['u_time'] : []), ...Object.keys(s.sliders)].map((n) => `uniform float ${n};\n`).join('') + constants(s)

/** What the graph is computed from. On a time graph u_time is simply the argument. */
export const graphSource = (s: BlockState) => `${uniforms(s)}${s.colors ? 'vec3' : 'float'} f(float ${s.axis}) {\n  return ${s.expr}\n;}`

/** The same thing as a file: a function to look at, or a shader whose whole screen shows the number. */
export function toDoc(s: BlockState): Doc {
  if (s.axis === 'x') {
    const head = uniforms(s)
    const doc = newDoc('1d', `${head}${head && '\n'}${s.colors ? 'vec3' : 'float'} f(float x) {\n  return ${s.expr};\n}\n`)
    // What the block shows, with some air. The plot cuts the height to its limit; null is 0…1 on both axes.
    const view = s.x[0] < 0 ? { cx: 0, cy: 0, w: 2.4, ratio: 8 } : s.y[0] < -0.5 ? { cx: 0.5, cy: 0, w: 1.2, ratio: 8 } : null
    return { ...doc, sliders: s.sliders, view, rgb: !!s.colors }
  }
  // A whole shader has no sliders of its own, so knobs become plain numbers there.
  const knobs = Object.entries(s.sliders).map(([n, k]) => `const float ${n} = ${float(k.value)};\n`)
  return newDoc(
    '2d',
    `#version 300 es
precision highp float;

uniform float u_time;
${knobs.join('')}${constants(s)}
out vec4 outColor;

void main() {
  ${s.colors ? 'vec3' : 'float'} v = ${s.expr};
  outColor = vec4(${s.colors ? 'v' : 'vec3(v)'}, 1.0);
}
`,
  )
}

/** A whole picture: uv goes from 0, 0 in the bottom left corner to 1, 1 in the top right one. */
export const pictureDoc = (expr: string): Doc =>
  newDoc(
    '2d',
    `#version 300 es
precision highp float;

uniform vec2 u_resolution;

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  outColor = vec4(${expr}, 1.0);
}
`,
  )

/** Is it still one expression? Anything else would break out of the function around it. */
export const isExpression = (expr: string) => !/[;{}#]|\/[/*]/.test(expr) && scan(expr).fns.length === 0
