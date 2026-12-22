// A light look at GLSL source: which functions and uniforms it declares. It never evaluates
// anything, the browser's compiler does that. No dependency on React, Monaco or WebGL.

export type FnType = 'float' | 'vec3' | 'vec4'

/** How many numbers a function gives: one, a color, or a color with alpha. */
export const CHANNELS: Record<FnType, number> = { float: 1, vec3: 3, vec4: 4 }

/** A function that can be plotted: exactly one `float` parameter, returning float, vec3 or vec4. */
export interface PlotFn {
  name: string
  type: FnType
  /** 1-based line of the name. */
  line: number
}

export interface UniformDecl {
  name: string
  type: string
  /** 1-based line where the declaration ends. */
  line: number
}

export interface Scan {
  fns: PlotFn[]
  uniforms: UniformDecl[]
}

/** Any function definition, as offsets into the source. */
export interface FnRange {
  name: string
  type: string
  /** Start of its first line, so that columns stay true when it is cut out. */
  start: number
  end: number
  line: number
  endLine: number
  /** Takes exactly one float and returns float, vec3 or vec4. */
  plottable: boolean
}

const spaces = (s: string) => s.replace(/[^\n]/g, ' ')

/** Replace comments with spaces, so that every offset and line number stays the same. */
export const blankComments = (code: string) => code.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g, spaces)

/** Keep only what is outside of { }: function bodies become spaces. */
function topLevel(code: string): string {
  let depth = 0
  let out = ''
  for (const ch of code) {
    if (ch === '}') depth = Math.max(0, depth - 1)
    out += depth === 0 || ch === '\n' ? ch : ' '
    if (ch === '{') depth++
  }
  return out
}

export const lineAt = (code: string, offset: number) => code.slice(0, offset).split('\n').length

const FN = /\b(\w+)\s+([A-Za-z_]\w*)\s*\(([^()]*)\)\s*\{/g
const FLOAT_PARAM = /^\s*(?:const\s+)?(?:in\s+)?(?:(?:highp|mediump|lowp)\s+)?float(?:\s+[A-Za-z_]\w*)?\s*$/
const UNIFORM = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;{}]+);/g

/** The source without comments, directives and function bodies; offsets unchanged. */
const outline = (source: string) => topLevel(blankComments(source).replace(/^[ \t]*#[^\n]*/gm, spaces))

export function functions(source: string): FnRange[] {
  const code = outline(source)
  return [...code.matchAll(FN)].map((m) => {
    const [, type, name, params] = m
    const lineStart = code.lastIndexOf('\n', m.index) + 1
    const start = /^\s*(?:(?:highp|mediump|lowp)\s+)?$/.test(code.slice(lineStart, m.index)) ? lineStart : m.index
    const close = code.indexOf('}', m.index)
    const end = close < 0 ? code.length : close + 1
    return {
      name,
      type,
      start,
      end,
      line: lineAt(code, m.index + m[0].indexOf(name, type.length)),
      endLine: lineAt(code, end),
      plottable: name !== 'main' && Object.hasOwn(CHANNELS, type) && FLOAT_PARAM.test(params),
    }
  })
}

export function scan(source: string): Scan {
  const code = outline(source)
  const fns: PlotFn[] = []
  for (const f of functions(source)) if (f.plottable && !fns.some((g) => g.name === f.name)) fns.push({ name: f.name, type: f.type as FnType, line: f.line })

  const uniforms: UniformDecl[] = []
  for (const m of code.matchAll(UNIFORM)) {
    const line = lineAt(code, m.index + m[0].length - 1)
    for (const part of m[2].split(',')) {
      const name = part.trim()
      if (/^[A-Za-z_]\w*$/.test(name) && !uniforms.some((u) => u.name === name)) uniforms.push({ name, type: m[1], line })
    }
  }
  return { fns, uniforms }
}

/** Every name a function uses, also through the functions it calls. */
export function namesUsedBy(source: string, name: string): Set<string> {
  const text = blankComments(source)
  const all = functions(source)
  const seen = new Set<string>()
  const queue = [name]
  while (queue.length) {
    const next = queue.pop()!
    for (const f of all.filter((g) => g.name === next)) {
      for (const [id] of text.slice(f.start, f.end).matchAll(/[A-Za-z_]\w*/g)) {
        if (seen.has(id)) continue
        seen.add(id)
        queue.push(id)
      }
    }
  }
  return seen
}

/**
 * A whole shader turned into something the graph can call functions from: without #version and
 * main(), and with its outputs as plain globals. Lines and columns don't move.
 */
export function asLibrary(source: string): string {
  let out = source
  const blank = (from: number, to: number) => (out = out.slice(0, from) + spaces(out.slice(from, to)) + out.slice(to))
  for (const f of functions(source)) if (f.name === 'main') blank(f.start, f.end)
  for (const m of outline(source).matchAll(/(?:\blayout\s*\([^)]*\)\s*)?\bout\s+(?=(?:(?:highp|mediump|lowp)\s+)?\w+\s+\w+\s*;)/g)) blank(m.index, m.index + m[0].length)
  const version = /^[ \t]*#[ \t]*version\b[^\n]*/m.exec(blankComments(source))
  if (version) blank(version.index, version.index + version[0].length)
  return out
}

/** Uniforms the page fills in by itself. */
export const BUILTIN_UNIFORMS: Record<string, string> = { u_time: 'float', u_resolution: 'vec2', u_mouse: 'vec2' }

export const isSlider = (u: UniformDecl) => (u.type === 'float' || u.type === 'int') && !(u.name in BUILTIN_UNIFORMS)

/** 1-based line before which a new `uniform …;` line belongs. */
export function uniformInsertLine(source: string): number {
  const { uniforms } = scan(source)
  if (uniforms.length) return Math.max(...uniforms.map((u) => u.line)) + 1
  let last = 0
  blankComments(source)
    .split('\n')
    .forEach((l, i) => {
      if (/^\s*(#\s*(version|extension)\b|precision\b)/.test(l)) last = i + 1
    })
  return last + 1
}

/** Add a new one-float function above main(). Returns the new source and the function's name. */
export function addFunction(source: string): { code: string; name: string } {
  const used = new Set(source.match(/[A-Za-z_]\w*/g))
  let name = ''
  for (let i = 1; !name; i++) name = ['f', 'g', 'h'].map((n) => (i > 1 ? n + i : n)).find((n) => !used.has(n)) ?? ''
  const text = `float ${name}(float x) {\n  return x;\n}\n`
  const main = functions(source).find((f) => f.name === 'main')
  if (!main) return { code: `${source.trimEnd()}\n\n${text}`.trimStart(), name }
  // A comment right above main() stays with it.
  const above = source.slice(0, main.start).split('\n')
  let line = above.length - 1
  while (line > 0 && /^\s*\/\//.test(above[line - 1])) line--
  const at = above.slice(0, line).join('\n').length + (line ? 1 : 0)
  return { code: `${source.slice(0, at)}${text}\n${source.slice(at)}`, name }
}
