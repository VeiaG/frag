import { expect, test } from 'vitest'
import { nameTokens } from '../src/glsl/names'

const names = (code: string) => {
  const lines = code.split('\n')
  return nameTokens(code, new Set(['sin', 'mix'])).map((t) => `${lines[t.line].slice(t.column, t.column + t.length)}:${t.scope.split('.').pop()}@${t.line}`)
}

test('uniforms, constants, parameters and built-in functions', () => {
  expect(
    names(`#define N 3
uniform float n; // n sin(x)
const float K = 2.0;
float f(float x, in vec3 p[2]) {
  return sin(x * n) + p[0].x * K;
}
void main() { float x = f(n, p); }`),
  ).toEqual(['n:constant@1', 'K:constant@2', 'x:parameter@3', 'p:parameter@3', 'sin:function@4', 'x:parameter@4', 'n:constant@4', 'p:parameter@4', 'K:constant@4', 'n:constant@6'])
})

test('a parameter hides a uniform, and your own function hides a built-in one', () => {
  expect(names('uniform float a;\nfloat mix(float a) { return a; }\nfloat g(float b) { return mix(a); }')).toEqual([
    'a:constant@0', 'a:parameter@1', 'a:parameter@1', 'b:parameter@2', 'a:constant@2',
  ])
})
