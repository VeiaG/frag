import { describe, expect, it } from 'vitest'
import { graphSource, isExpression, moves, toDoc, toSliders, type BlockState } from '@/docs/expression'
import { scan } from '@/glsl/scan'
import { deserialize, serialize } from '@/playground/doc'

const block = (expr: string, axis: BlockState['axis'] = 'x', knobs = {}): BlockState => ({ expr, axis, sliders: toSliders(knobs), x: [0, 1], y: [-1.2, 1.2] })

describe('live blocks', () => {
  it('takes one expression and nothing that breaks out of it', () => {
    expect(isExpression('sin(x * n) * 0.5 + 0.5')).toBe(true)
    for (const bad of ['x; }', 'x // note', '#define A', '{ x }']) expect(isExpression(bad)).toBe(false)
  })

  it('draws a time graph without the uniform it replaces', () => {
    const s = block('sin(u_time)', 'u_time')
    expect(moves(s)).toBe(false)
    expect(graphSource(s)).not.toContain('uniform')
    expect(moves(block('sin(x + u_time)'))).toBe(true)
  })

  it('opens as a function with the same sliders', () => {
    const doc = toDoc(block('sin(x * n)', 'x', { n: [12.6, 0, 40] }))
    expect(scan(doc.code).fns.map((f) => f.name)).toEqual(['f'])
    expect(deserialize(serialize(doc))?.sliders.n).toEqual({ value: 12.6, min: 0, max: 40, step: 0.1 })
  })

  it('opens a color block as a vec3 function', () => {
    const doc = toDoc({ ...block('mix(a, b, x)'), colors: { a: [1, 0.4, 0.2], b: [0, 0, 1] } })
    expect(scan(doc.code).fns[0].type).toBe('vec3')
    expect(doc.code).toContain('const vec3 a = vec3(1.0, 0.4, 0.2);')
    expect(doc.rgb).toBe(true)
  })

  it('opens a time block as a shader, with knobs as numbers', () => {
    const doc = toDoc(block('sin(u_time * speed)', 'u_time', { speed: [2, 0, 5] }))
    expect(doc.kind).toBe('2d')
    expect(doc.code).toContain('const float speed = 2.0;')
  })
})
