// Compiler output → errors on the user's lines, each with a plain explanation when we have one.

import { BUILTIN_UNIFORMS, blankComments } from './scan'

export type Fix = { label: string } & ({ kind: 'uniform'; decl: string; slider?: true } | { kind: 'version' })

export interface GlslError {
  line: number
  /** 1-based columns of the part to underline. */
  from: number
  to: number
  /** The compiler's own words. */
  message: string
  /** The function window: the error is elsewhere in the shader, `line` counts from its top. */
  outside?: boolean
  hint?: string
  fix?: Fix
}

/** Columns of `token` in a line, or the whole line when it isn't there. */
function locate(text: string, token: string): [number, number] {
  if (token) {
    const word = /^\w+$/.test(token)
    const i = word ? text.search(new RegExp(`\\b${token}\\b`)) : text.indexOf(token)
    if (i >= 0) return [i + 1, i + 1 + token.length]
  }
  const start = text.search(/\S/)
  return start < 0 ? [1, 2] : [start + 1, text.trimEnd().length + 1]
}

export function makeError(source: string, line: number, token: string, message: string, extra: Partial<GlslError> = {}): GlslError {
  const [from, to] = locate(source.split('\n')[line - 1] ?? '', token)
  return { line, from, to, message, ...extra }
}

function explain(token: string, text: string, lineText: string): Pick<GlslError, 'hint' | 'fix'> {
  if (/undeclared identifier/.test(text)) {
    const builtin = BUILTIN_UNIFORMS[token]
    if (builtin) {
      return {
        hint: `${token} has to be declared, like in any shader.`,
        fix: { kind: 'uniform', label: `Declare ${token}`, decl: `uniform ${builtin} ${token};` },
      }
    }
    if (token === 'gl_FragColor') return { hint: 'That is the older GLSL. In 3.00 you name the output yourself: out vec4 outColor; above main, then outColor = … inside.' }
    if (/^texture(2D|Cube)/.test(token)) return { hint: 'That is the older GLSL. In 3.00 the function is called texture().' }
    if (new RegExp(`\\b${token}\\s*\\(`).test(lineText)) return { hint: `There is no function called ${token} above this line.` }
    return {
      hint: `Nothing called ${token} exists here.`,
      fix: { kind: 'uniform', label: `Create slider ${token}`, decl: `uniform float ${token};`, slider: true },
    }
  }
  if (/no matching overloaded function/.test(text))
    return { hint: `${token} doesn't accept these arguments. Check their count and types. GLSL never turns an int into a float: write 2.0, not 2.` }
  if (/wrong operand types/.test(text))
    return { hint: `The two sides of ${token} have types that don't go together. If one is a whole number, write 2.0 instead of 2.` }
  if (/cannot convert from/.test(text))
    return { hint: /'(const )?(\w+ )?int'/.test(text) ? 'GLSL never turns an int into a float: write 1.0, not 1.' : 'The value has a different type than the place it goes to.' }
  if (/function return is not matching type|return.*not matching/.test(text))
    return { hint: 'The returned value has a different type than the function promises. For whole numbers write 1.0, not 1.' }
  if (/does not return a value/.test(text)) return { hint: 'Add a return with the result.' }
  if (/syntax error/.test(text)) return { hint: 'The compiler got lost here. Often a ; is missing on the line before, or a bracket has no pair.' }
  if (/redefinition|already has a body/.test(text)) return { hint: 'This name is already taken above.' }
  if (/l-value required/.test(text)) return { hint: "This can't be changed: it is a constant, a uniform or an input." }
  if (/No precision specified/i.test(text)) return { hint: 'Add this line near the top: precision highp float;' }
  if (/field selection|illegal vector field/.test(text)) return { hint: 'This value has no such component. A vec2 has x and y, a vec3 has x, y and z.' }
  if (/not enough data|too many arguments/.test(text)) return { hint: 'The number of components inside the constructor is wrong.' }
  return {}
}

/** Parse a WebGL info log (`ERROR: 0:12: 'pow' : no matching…`). */
export function parseLog(log: string, source: string): GlslError[] {
  const lines = source.split('\n')
  const out: GlslError[] = []
  for (const raw of log.replace(/\0/g, '').split('\n')) {
    const m = /^ERROR:\s*\d+:(\d+):\s*(.*)$/.exec(raw.trim())
    if (!m) continue
    const wanted = Number(m[1])
    const past = wanted > lines.length
    const line = Math.min(Math.max(1, wanted), lines.length)
    const t = /^'([^']*)'\s*:\s*(.*)$/.exec(m[2])
    const token = t && !past ? t[1] : ''
    const message = m[2].trim()
    const extra = past ? { hint: 'The code ends too early. A { or ( probably has no closing pair.' } : explain(token, t ? t[2] : message, lines[line - 1])
    if (!out.some((e) => e.line === line && e.message === message)) out.push(makeError(source, line, token, message, extra))
  }
  if (!out.length && log.trim()) out.push(makeError(source, 1, '', log.replace(/\0/g, '').trim()))
  return out
}

/** Things the page itself asks for, checked before the compiler runs. */
export function checkVersion(source: string): GlslError | null {
  if (/^#version 300 es[ \t]*(\r?\n|$)/.test(source)) return null
  const line = blankComments(source).split('\n').findIndex((l) => /^\s*#\s*version\b/.test(l)) + 1
  return makeError(source, line || 1, '', '#version 300 es must be the very first line', {
    hint: 'Without it the browser reads the code as the older GLSL ES 1.00.',
    fix: { kind: 'version', label: 'Put it there' },
  })
}

export function applyFix(source: string, fix: Fix, insertLine: number): string {
  const lines = source.split('\n')
  if (fix.kind === 'version') return ['#version 300 es', ...lines.filter((l) => !/^\s*#\s*version\b/.test(l))].join('\n')
  lines.splice(insertLine - 1, 0, fix.decl)
  // Keep the new declaration apart from the code under it.
  if (lines[insertLine]?.trim() && !/^\s*(uniform|out|in)\b/.test(lines[insertLine])) lines.splice(insertLine, 0, '')
  return lines.join('\n')
}
