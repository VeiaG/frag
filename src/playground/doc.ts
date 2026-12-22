// What one playground document holds, and its compact saved form (IndexedDB records and links).

export type Kind = '1d' | '2d'

/** Shape of the 2D picture; auto fills the pane. */
export const ASPECTS = ['auto', '1:1', '16:9'] as const
export type Aspect = (typeof ASPECTS)[number]

/** The largest picture of that shape inside a box. */
export function fitAspect(aspect: Aspect, w: number, h: number): [number, number] {
  if (aspect === 'auto') return [w, h]
  const ratio = aspect === '1:1' ? 1 : 16 / 9
  return w / h > ratio ? [h * ratio, h] : [w, w / ratio]
}

export interface Slider {
  value: number
  min: number
  max: number
  step: number
}

/** Plot window: center, width in x units, and how much taller a y unit is than an x unit (1 = equal). */
export interface View {
  cx: number
  cy: number
  w: number
  ratio: number
}

export interface Doc {
  kind: Kind
  code: string
  sliders: Record<string, Slider>
  /** null = the default 0…1 window. */
  view: View | null
  /** vec3 and vec4 functions: draw the R, G, B (and A) curves too. */
  rgb: boolean
  /** 1D strip: clamp to 0…1 like a screen, without hatching. */
  asScreen: boolean
  /** 2D: functions open in tabs. */
  tabs: string[]
  /** 2D: shape of the picture. */
  aspect: Aspect
  /** Right end of the time scrubber, in seconds. */
  timeMax: number
}

export const TEMPLATES: Record<Kind, string> = {
  '1d': `float f(float x) {
  return x;
}
`,
  '2d': `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_time;

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  outColor = vec4(uv, 0.5 + 0.5 * sin(u_time), 1.0);
}
`,
}

export const newDoc = (kind: Kind, code = TEMPLATES[kind]): Doc => ({
  kind,
  code,
  sliders: {},
  view: null,
  rgb: false,
  asScreen: false,
  tabs: [],
  aspect: 'auto',
  timeMax: 10,
})

export interface SDoc {
  v: 1
  k: Kind
  c: string
  s?: Record<string, [value: number, min: number, max: number, step: number]>
  w?: [cx: number, cy: number, w: number, ratio: number]
  r?: 1
  a?: 1
  /** Older form of p: '1:1'. */
  q?: 1
  p?: Aspect
  o?: string[]
  t?: number
}

export function serialize(d: Doc): SDoc {
  const out: SDoc = { v: 1, k: d.kind, c: d.code }
  const sliders = Object.entries(d.sliders)
  if (sliders.length) out.s = Object.fromEntries(sliders.map(([n, s]) => [n, [s.value, s.min, s.max, s.step]]))
  if (d.view) out.w = [d.view.cx, d.view.cy, d.view.w, d.view.ratio]
  if (d.rgb) out.r = 1
  if (d.asScreen) out.a = 1
  if (d.tabs.length) out.o = d.tabs
  if (d.aspect !== 'auto') out.p = d.aspect
  if (d.timeMax !== 10) out.t = d.timeMax
  return out
}

const numbers = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x))
const entries = (v: unknown): [string, unknown][] =>
  v && typeof v === 'object' ? Object.entries(v).filter(([k]) => /^[A-Za-z_]\w*$/.test(k) && k !== '__proto__') : []

/** Read a saved document. Links come from other people, so nothing in it is trusted. */
export function deserialize(input: unknown): Doc | null {
  const s = input as SDoc | null
  if (!s || s.v !== 1 || (s.k !== '1d' && s.k !== '2d') || typeof s.c !== 'string') return null
  const d = newDoc(s.k, s.c.replace(/\r\n?/g, '\n'))
  for (const [n, v] of entries(s.s)) if (numbers(v, 4) && v[1] < v[2] && v[3] > 0) d.sliders[n] = { value: v[0], min: v[1], max: v[2], step: v[3] }
  if (numbers(s.w, 4) && s.w[2] > 0 && s.w[3] > 0) d.view = { cx: s.w[0], cy: s.w[1], w: s.w[2], ratio: s.w[3] }
  d.rgb = !!s.r
  d.asScreen = !!s.a
  if (Array.isArray(s.o)) d.tabs = [...new Set(s.o)].filter((n) => typeof n === 'string' && /^[A-Za-z_]\w*$/.test(n)).slice(0, 50)
  d.aspect = ASPECTS.find((a) => a === s.p) ?? (s.q ? '1:1' : 'auto')
  if (typeof s.t === 'number' && s.t > 0 && Number.isFinite(s.t)) d.timeMax = s.t
  return d
}

/** "Circle" → "Circle 2", "Circle 2" → "Circle 3": the first free name. */
export function copyName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const m = /^(.*\S)\s+(\d+)$/.exec(name)
  const base = m ? m[1] : name
  for (let i = m ? Number(m[2]) + 1 : 2; ; i++) if (!used.has(`${base} ${i}`)) return `${base} ${i}`
}
