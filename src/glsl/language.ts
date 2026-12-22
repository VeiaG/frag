// GLSL for Monaco: completion and hover for the built-in functions.

import * as monaco from 'monaco-editor/editor/editor.api.js'
import 'monaco-editor/features/register.all.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import { hasPage, pagePath } from '@/docs/pages'
import { registerHighlighting } from './highlight'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

const T = 'T'
/** name → [signature, what it does]. T is float, vec2, vec3 or vec4. */
const FUNCTIONS: Record<string, [string, string]> = {
  radians: ['radians(T degrees)', 'Degrees to radians.'],
  degrees: ['degrees(T radians)', 'Radians to degrees.'],
  sin: ['sin(T angle)', 'Sine: a wave between -1 and 1. The angle is in radians.'],
  cos: ['cos(T angle)', 'Cosine: a sine shifted by a quarter turn.'],
  tan: ['tan(T angle)', 'Tangent.'],
  asin: ['asin(T x)', 'The angle whose sine is x. Undefined outside -1…1.'],
  acos: ['acos(T x)', 'The angle whose cosine is x. Undefined outside -1…1.'],
  atan: ['atan(T y, T x)', 'The angle of the point (x, y), from -π to π. atan(T y_over_x) takes one argument.'],
  sinh: ['sinh(T x)', 'Hyperbolic sine.'],
  cosh: ['cosh(T x)', 'Hyperbolic cosine.'],
  tanh: ['tanh(T x)', 'Hyperbolic tangent: squeezes everything into -1…1.'],
  pow: ['pow(T x, T y)', 'x to the power y. Undefined for x < 0.'],
  exp: ['exp(T x)', 'e to the power x.'],
  log: ['log(T x)', 'Natural logarithm. Undefined for x ≤ 0.'],
  exp2: ['exp2(T x)', '2 to the power x.'],
  log2: ['log2(T x)', 'Base 2 logarithm. Undefined for x ≤ 0.'],
  sqrt: ['sqrt(T x)', 'Square root. Undefined for x < 0.'],
  inversesqrt: ['inversesqrt(T x)', '1.0 / sqrt(x).'],
  abs: ['abs(T x)', 'Drops the sign.'],
  sign: ['sign(T x)', '-1, 0 or 1.'],
  floor: ['floor(T x)', 'Rounds down.'],
  ceil: ['ceil(T x)', 'Rounds up.'],
  round: ['round(T x)', 'Rounds to the nearest whole number.'],
  trunc: ['trunc(T x)', 'Rounds towards zero.'],
  fract: ['fract(T x)', 'x - floor(x): the part after the point. Repeats 0…1 over and over.'],
  mod: ['mod(T x, T y)', 'x - y * floor(x / y): the remainder. Repeats 0…y.'],
  min: ['min(T x, T y)', 'The smaller one.'],
  max: ['max(T x, T y)', 'The larger one.'],
  clamp: ['clamp(T x, T minVal, T maxVal)', 'Keeps x between minVal and maxVal.'],
  mix: ['mix(T a, T b, T t)', 'a * (1.0 - t) + b * t: from a at t = 0 to b at t = 1.'],
  step: ['step(T edge, T x)', '0.0 if x < edge, else 1.0.'],
  smoothstep: ['smoothstep(T edge0, T edge1, T x)', 'A smooth climb from 0 at edge0 to 1 at edge1. Undefined if edge0 ≥ edge1.'],
  isnan: ['isnan(T x)', 'Is it not a number?'],
  isinf: ['isinf(T x)', 'Is it infinite?'],
  length: ['float length(T v)', 'Length of a vector.'],
  distance: ['float distance(T a, T b)', 'length(a - b).'],
  dot: ['float dot(T a, T b)', 'Sum of the products of components.'],
  cross: ['vec3 cross(vec3 a, vec3 b)', 'A vector perpendicular to both.'],
  normalize: ['normalize(T v)', 'The same direction with length 1.'],
  reflect: ['reflect(T I, T N)', 'I reflected from a surface with normal N.'],
  refract: ['refract(T I, T N, float eta)', 'I refracted by a surface with normal N.'],
  faceforward: ['faceforward(T N, T I, T Nref)', 'N, flipped to face I if needed.'],
  dFdx: ['dFdx(T p)', 'How much p changes from this pixel to the next one along x.'],
  dFdy: ['dFdy(T p)', 'How much p changes from this pixel to the next one along y.'],
  fwidth: ['fwidth(T p)', 'abs(dFdx(p)) + abs(dFdy(p)): handy for edges exactly one pixel soft.'],
  texture: ['vec4 texture(sampler2D s, vec2 uv)', 'Color of a texture at uv.'],
}

const TYPES = 'void bool int uint float vec2 vec3 vec4 bvec2 bvec3 bvec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 mat2 mat3 mat4 sampler2D samplerCube'.split(' ')
const KEYWORDS =
  'const uniform in out inout layout precision highp mediump lowp if else for while do return break continue discard struct switch case default flat smooth invariant true false'.split(' ')
const VARIABLES: Record<string, string> = {
  gl_FragCoord: 'vec4: this pixel, counted from the bottom left corner. The first one is at (0.5, 0.5).',
  u_time: 'float: seconds since the start.',
  u_resolution: 'vec2: canvas size in pixels.',
  u_mouse: 'vec2: cursor position in pixels, from the bottom left corner.',
}

monaco.languages.register({ id: 'glsl', extensions: ['.glsl', '.frag'] })
monaco.languages.setLanguageConfiguration('glsl', {
  comments: { lineComment: '//', blockComment: ['/*', '*/'] },
  brackets: [['{', '}'], ['[', ']'], ['(', ')']],
  autoClosingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }],
  surroundingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }],
})
registerHighlighting(new Set(Object.keys(FUNCTIONS)))

const signature = (name: string) => {
  const s = FUNCTIONS[name][0]
  return s.startsWith(name) ? `${T} ${s}` : s
}

monaco.languages.registerCompletionItemProvider('glsl', {
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position)
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn)
    const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1)
    // Nothing to offer inside a comment, after a dot or in a number.
    if (/\/\/|\.$|\d$/.test(before)) return { suggestions: [] }
    const Kind = monaco.languages.CompletionItemKind
    return {
      suggestions: [
        ...Object.entries(FUNCTIONS).map(([label, [, doc]]) => ({
          label,
          kind: Kind.Function,
          detail: signature(label),
          documentation: doc,
          insertText: `${label}($0)`,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          command: { id: 'editor.action.triggerParameterHints', title: '' },
          range,
        })),
        ...Object.entries(VARIABLES).map(([label, documentation]) => ({ label, kind: Kind.Variable, documentation, insertText: label, range })),
        ...TYPES.map((label) => ({ label, kind: Kind.Struct, insertText: label, range })),
        ...KEYWORDS.map((label) => ({ label, kind: Kind.Keyword, insertText: label, range })),
      ],
    }
  },
})

monaco.languages.registerSignatureHelpProvider('glsl', {
  signatureHelpTriggerCharacters: ['(', ','],
  provideSignatureHelp(model, position) {
    const text = model.getValueInRange(new monaco.Range(Math.max(1, position.lineNumber - 5), 1, position.lineNumber, position.column))
    // Walk back to the bracket we are inside of, counting commas on the way.
    let depth = 0
    let commas = 0
    for (let i = text.length - 1; i >= 0; i--) {
      const ch = text[i]
      if (ch === ')') depth++
      else if (ch === ',' && depth === 0) commas++
      else if (ch === ';' || ch === '{') break
      else if (ch === '(' && depth-- === 0) {
        const name = /(\w+)\s*$/.exec(text.slice(0, i))?.[1]
        if (!name || !Object.hasOwn(FUNCTIONS, name)) break
        const label = signature(name)
        const parameters = label.slice(label.indexOf('(') + 1, -1).split(', ').map((p) => ({ label: p }))
        return { value: { signatures: [{ label, documentation: FUNCTIONS[name][1], parameters }], activeSignature: 0, activeParameter: commas }, dispose() {} }
      }
    }
    return null
  },
})

const docsLink = (name: string) => (hasPage(name) ? ` [Docs](${location.origin}${pagePath(name)})` : '')

monaco.languages.registerHoverProvider('glsl', {
  provideHover(model, position) {
    const word = model.getWordAtPosition(position)
    if (!word) return null
    if (Object.hasOwn(FUNCTIONS, word.word)) return { contents: [{ value: `\`\`\`glsl\n${signature(word.word)}\n\`\`\`` }, { value: FUNCTIONS[word.word][1] + docsLink(word.word) }] }
    if (Object.hasOwn(VARIABLES, word.word)) return { contents: [{ value: VARIABLES[word.word] + docsLink(word.word) }] }
    return null
  },
})

export { monaco }
