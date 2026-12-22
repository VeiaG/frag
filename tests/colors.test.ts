import { describe, expect, it } from 'vitest'
import { colorLiterals } from '@/glsl/colors'
import { fromHex, toHex } from '@/lib/color'

const found = (code: string) => colorLiterals(code).map((c) => code.slice(c.start, c.end))

describe('colorLiterals', () => {
  it('finds colors in vec3 and vec4', () => {
    expect(found('vec3 a = vec3(1.0, .4, 0.2);\noutColor = vec4( 1, 0.5, 0. , 1.0);')).toEqual(['1.0, .4, 0.2', '1, 0.5, 0. , 1.0'])
    expect(colorLiterals('vec4(1.0, 0.0, 0.0, 0.25)')[0].alpha).toBe(0.25)
    expect(colorLiterals('vec3(1.0, 0.0, 0.0)')[0].alpha).toBeUndefined()
    expect(found('mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), step(0.5, x))')).toHaveLength(2)
  })

  it('leaves alone what is not a plain color', () => {
    expect(found('vec3(uv, 0.0); vec3(0.5); vec3(2.0, 0.0, 0.0); vec3(-0.1, 0.0, 0.0); // vec3(1.0, 0.0, 0.0)')).toEqual([])
  })

  it('leaves alone places, directions and weights', () => {
    expect(found('vec3 lightDir = vec3(0.0, 1.0, 0.0); vec3 ro = vec3(0.0, 0.0, 1.0); vec3 up = vec3(0.0, 1.0, 0.0);')).toEqual([])
    expect(found('normalize(vec3(0.0, 1.0, 1.0)); dot(sqrt(c), vec3(0.299, 0.587, 0.114));')).toEqual([])
  })

  it('survives the way to hex and back', () => {
    expect(toHex([1, 0.4, 0.2])).toBe('#ff6633')
    expect(fromHex('#ff6633')).toEqual([1, 0.4, 0.2])
  })
})
