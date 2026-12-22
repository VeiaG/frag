// Which vec3(…) in the code is a color? GLSL doesn't know, so this is a guess.

import type { Color } from '@/lib/color'
import { blankComments } from './scan'

export interface ColorLiteral {
  /** Offset of the word vec3 or vec4. */
  from: number
  /** Offsets of the numbers, without the brackets. */
  start: number
  end: number
  color: Color
  /** Of a vec4. */
  alpha?: number
}

const NUMBER = String.raw`\s*((?:\d+\.?\d*|\.\d+)f?)\s*`
const LITERAL = new RegExp(String.raw`\b(?:vec3\s*\(${NUMBER},${NUMBER},${NUMBER}|vec4\s*\(${NUMBER},${NUMBER},${NUMBER},${NUMBER})\)`, 'g')

/** Names that say "a place or a direction". */
const NOT_COLOR = /^(?:u_)?(?:p|q|n|ro|rd|up|uv|pos|dir|nor|eye|right|forward|target|center|camera|(?:\w*_)?(?:position|direction|normal|axis|offset|size|scale|pos|dir)\d*)$|(?:Position|Direction|Normal|Axis|Offset|Size|Scale|Pos|Dir)\d*$/
/** Functions that take places and directions, or weights. */
const GEOMETRY = /^(?:normalize|dot|cross|length|distance|reflect|refract|faceforward|rotate\w*|sd[A-Z]\w*)$/

/** Name of the function whose brackets the offset is in. */
function callAround(code: string, at: number): string {
  let depth = 0
  for (let i = at - 1; i >= 0 && !';{}'.includes(code[i]); i--) {
    if (code[i] === ')') depth++
    else if (code[i] === '(' && depth-- === 0) return /(\w*)\s*$/.exec(code.slice(0, i))![1]
  }
  return ''
}

/** Three plain numbers from 0 to 1, unless the name or the function next to them says it's something else. */
export function colorLiterals(source: string): ColorLiteral[] {
  const code = blankComments(source)
  const out: ColorLiteral[] = []
  for (const m of code.matchAll(LITERAL)) {
    const color = (m[1] === undefined ? m.slice(4, 7) : m.slice(1, 4)).map(parseFloat) as Color
    const alpha = m[7] === undefined ? undefined : parseFloat(m[7])
    if (color.some((v) => v > 1) || (alpha ?? 0) > 1) continue
    const name = /(\w+)\s*[-+*]?=\s*$/.exec(code.slice(0, m.index))?.[1]
    if ((name && NOT_COLOR.test(name)) || GEOMETRY.test(callAround(code, m.index))) continue
    const inside = m.index + m[0].indexOf('(') + 1
    const numbers = code.slice(inside, m.index + m[0].length - 1)
    out.push({ from: m.index, start: inside + numbers.length - numbers.trimStart().length, end: inside + numbers.trimEnd().length, color, alpha })
  }
  return out
}
