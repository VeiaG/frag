import { expect, test } from 'vitest'
import { applyFix, checkVersion, parseLog } from '@/glsl/errors'
import { addFunction, asLibrary, namesUsedBy, scan, uniformInsertLine } from '@/glsl/scan'

test('finds functions of one float and skips everything else', () => {
  const s = scan(`// float no(float x) {
uniform float n, k; uniform int steps;
uniform vec2 u_mouse;
float bump(float x) {
  float d = abs(x);
  return 1.0 - pow(d, n);
}
vec3 palette( in highp float t )
{ return vec3(t); }
float two(float a, float b) { return a + b; }
vec2 pair(float x) { return vec2(x); }
vec4 glow(float x) { return vec4(1.0, 0.5, 0.0, x); }
float proto(float x);
`)
  expect(s.fns).toEqual([
    { name: 'bump', type: 'float', line: 4 },
    { name: 'palette', type: 'vec3', line: 8 },
    { name: 'glow', type: 'vec4', line: 12 },
  ])
  expect(s.uniforms.map((u) => [u.name, u.type, u.line])).toEqual([['n', 'float', 2], ['k', 'float', 2], ['steps', 'int', 2], ['u_mouse', 'vec2', 3]])
})

test('a whole shader becomes a library without moving anything', () => {
  const src = '#version 300 es\nprecision highp float;\nlayout(location = 0) out vec4 color;\nfloat f(float x) { return x; }\nvoid main() {\n  color = vec4(f(1.0));\n}\nfloat g(float x) { return f(x); }'
  const lib = asLibrary(src)
  expect(lib.length).toBe(src.length)
  expect(lib.split('\n').map((l) => l.trim())).toEqual(['', 'precision highp float;', 'vec4 color;', 'float f(float x) { return x; }', '', '', '', 'float g(float x) { return f(x); }'])
})

test('names are followed through called functions', () => {
  const src = 'uniform float n, k, z;\nfloat a(float x) { return x * n; }\nfloat b(float x) { return a(x) + k; } // z'
  const used = namesUsedBy(src, 'b')
  expect(['n', 'k', 'z'].filter((u) => used.has(u))).toEqual(['n', 'k'])
})

test('underlines the word the compiler names and explains it', () => {
  const src = 'float f(float x) {\n  return pow(x, 2);\n}'
  const [e] = parseLog("ERROR: 0:2: 'pow' : no matching overloaded function found\n\0", src)
  expect(e).toMatchObject({ line: 2, from: 10, to: 13 })
  expect(e.hint).toContain('2.0')
})

test('an unknown name offers a slider, u_time offers its declaration', () => {
  const src = 'float f(float x) {\n  return x * n + u_time;\n}'
  const [a, b] = parseLog("ERROR: 0:2: 'n' : undeclared identifier\nERROR: 0:2: 'u_time' : undeclared identifier", src)
  expect(a.fix).toMatchObject({ label: 'Create slider n' })
  expect(applyFix(src, a.fix!, uniformInsertLine(src))).toBe(`uniform float n;\n\n${src}`)
  expect(b.fix).toMatchObject({ decl: 'uniform float u_time;' })
})

test('an error past the end points at the last line', () => {
  expect(parseLog("ERROR: 0:9: '' : syntax error", 'float f(float x) {\n  return x;')[0]).toMatchObject({ line: 2, hint: expect.stringContaining('closing') })
})

test('new uniforms go after the old ones, or after precision', () => {
  expect(uniformInsertLine('#version 300 es\nprecision highp float;\nout vec4 c;')).toBe(3)
  expect(uniformInsertLine('uniform float a;\nfloat f(float x) { return x; }')).toBe(2)
})

test('#version 300 es has to be the first line, and the fix puts it there', () => {
  expect(checkVersion('#version 300 es\nvoid main() {}')).toBeNull()
  const src = '\n#version 300 es\nvoid main() {}'
  const e = checkVersion(src)!
  expect(checkVersion(applyFix(src, e.fix!, 1))).toBeNull()
})

test('a new function goes above main and its comment, with a free name', () => {
  expect(addFunction('float f;\n\n// draws\nvoid main() {}')).toEqual({ name: 'g', code: 'float f;\n\nfloat g(float x) {\n  return x;\n}\n\n// draws\nvoid main() {}' })
})
