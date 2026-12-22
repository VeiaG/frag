// What the names in a shader stand for. The grammar sees one line at a time and can't know that.

import { blankComments, functions, scan } from './scan'

/** TextMate scopes, so that every theme already has a color for them. */
export const NAME_SCOPES = ['variable.other.constant', 'variable.parameter', 'support.function'] as const
export type NameScope = (typeof NAME_SCOPES)[number]

export interface NameToken {
  /** 0-based. */
  line: number
  column: number
  length: number
  scope: NameScope
}

/**
 * Uniforms and constants (they don't change while the shader runs), parameters inside their
 * function, and built-in functions. Everything else is left to the grammar.
 */
export function nameTokens(source: string, builtins: ReadonlySet<string>): NameToken[] {
  const code = blankComments(source).replace(/^[ \t]*#[^\n]*/gm, (s) => ' '.repeat(s.length))
  const constants = new Set(scan(source).uniforms.map((u) => u.name))
  for (const m of code.matchAll(/\bconst\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+(\w+)\s*(?:\[[^\]]*\]\s*)?=/g)) constants.add(m[1])
  const own = functions(source)
  const ownNames = new Set(own.map((f) => f.name))
  const params = own.map((f) => {
    const text = code.slice(f.start, f.end)
    const list = text.slice(text.indexOf('(') + 1, text.indexOf(')'))
    return new Set(list.split(',').flatMap((p) => /\w+\s+(\w+)\s*(?:\[[^\]]*\])?\s*$/.exec(p)?.[1] ?? []))
  })

  const out: NameToken[] = []
  let line = 0
  let lineStart = 0
  let fn = 0
  for (const m of code.matchAll(/\n|(?<![\w.])[A-Za-z_]\w*/g)) {
    if (m[0] === '\n') {
      line++
      lineStart = m.index + 1
      continue
    }
    while (fn < own.length && own[fn].end <= m.index) fn++
    const name = m[0]
    const called = /^\s*\(/.test(code.slice(m.index + name.length, m.index + name.length + 20))
    let scope: NameScope | undefined
    if (called) scope = builtins.has(name) && !ownNames.has(name) ? 'support.function' : undefined
    else if (own[fn] && own[fn].start <= m.index && params[fn].has(name)) scope = 'variable.parameter'
    else if (constants.has(name)) scope = 'variable.other.constant'
    if (scope) out.push({ line, column: m.index - lineStart, length: name.length, scope })
  }
  return out
}
