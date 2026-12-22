import { expect, test } from 'vitest'
import { copyName, deserialize, fitAspect, newDoc, serialize } from '@/playground/doc'
import { clampView, isJump, zoomView, niceStep, rangeOf, tickLabel } from '@/playground/plotMath'
import { createPlaygroundStore, openFunction, shownUniforms } from '@/playground/store'
import { fromBackup, toBackup } from '@/state/backup'
import { decodeShare, encodeShare } from '@/state/share'

test('a document survives saving and a link', async () => {
  const store = createPlaygroundStore(newDoc('1d', 'uniform float n;\nfloat f(float x) { return x * n; }'))
  store.getState().setSlider('n', { value: 2.5 })
  store.getState().patch({ view: { cx: 0, cy: 1, w: 3, ratio: 2 } })
  const data = serialize(store.getState())
  expect(serialize(deserialize(data)!)).toEqual(data)
  const link = await decodeShare(await encodeShare({ name: 'Коло', data }))
  expect(link).toEqual({ name: 'Коло', data })
})

test('damaged documents and links are refused, bad settings dropped', async () => {
  expect(deserialize(null)).toBeNull()
  expect(deserialize({ v: 1, k: '3d', c: '' })).toBeNull()
  expect(deserialize({ v: 1, k: '1d', c: 'x', s: { n: [1, 5, 0, 1] }, w: [0, 0, -1, 1] })).toMatchObject({ sliders: {}, view: null })
  expect(await decodeShare('nonsense')).toBeNull()
})

test('copies are numbered', () => {
  expect(copyName('Circle', ['Circle'])).toBe('Circle 2')
  expect(copyName('Circle 2', ['Circle', 'Circle 2', 'Circle 3'])).toBe('Circle 4')
})

test('a slider follows its renamed uniform', () => {
  const store = createPlaygroundStore(newDoc('1d', 'uniform float n;\nfloat f(float x) { return x; }'))
  store.getState().setSlider('n', { value: 3 })
  store.getState().setCode('uniform float nn;\nfloat f(float x) { return x; }')
  expect(store.getState().sliders.nn.value).toBe(3)
})

test('the function window writes back into the shader', () => {
  const shader = createPlaygroundStore(newDoc('2d', '#version 300 es\nprecision highp float;\nuniform float other;\n\nfloat f(float x) {\n  return x;\n}\n\nvoid main() {}\n'))
  const fn = openFunction(shader, 'f')!
  expect(fn.getState().code).toBe('float f(float x) {\n  return x;\n}')
  fn.getState().setCode('float f(float x) {\n  return x * n;\n}')
  fn.getState().fix({ kind: 'uniform', label: '', decl: 'uniform float n;' })
  fn.getState().setSlider('n', { value: 2 })
  expect(shader.getState().code).toBe('#version 300 es\nprecision highp float;\nuniform float other;\nuniform float n;\n\nfloat f(float x) {\n  return x * n;\n}\n\nvoid main() {}\n')
  expect(shader.getState().sliders.n.value).toBe(2)
  expect(shownUniforms(fn.getState()).map((u) => u.name)).toEqual(['n'])
  expect(openFunction(shader, 'main')).toBeNull()
})

test('the plot stays within its limits', () => {
  const size = { w: 800, h: 400 }
  const far = clampView({ cx: 50, cy: 0, w: 100, ratio: 1 }, size)
  expect(far.w).toBeCloseTo(2.4)
  expect(far.cx).toBeCloseTo(0.4)
  const v = clampView({ cx: 5, cy: -5, w: 1, ratio: 1 }, size)
  expect(v.cx).toBeCloseTo(1.1)
  expect(v.cy).toBeCloseTo(-1.35)
})

test('plot helpers', () => {
  expect([0.03, 0.2, 0.21, 7].map(niceStep)).toEqual([0.05, 0.2, 0.5, 10])
  expect(tickLabel(-0.5, 0.5)).toBe('−0.5')
  expect([rangeOf([0.5]), rangeOf([-0.1]), rangeOf([0, 2, 0]), rangeOf([NaN])]).toEqual(['ok', 'low', 'high', 'nan'])
  const step = [0, 0, 100, 100]
  expect(isJump((i) => step[i], 1, 4)).toBe(true)
  const steep = [0, 50, 110, 180]
  expect(isJump((i) => steep[i], 1, 4)).toBe(false)
})

test('tabs follow renamed functions and are saved', () => {
  const shader = createPlaygroundStore(newDoc('2d', 'float f(float x) {\n  return x;\n}\nvoid main() {}'))
  shader.getState().setTab('f')
  const fn = openFunction(shader, 'f')!
  // Erase the whole name, then type another one.
  fn.getState().setCode('float (float x) {\n  return x;\n}')
  expect(shader.getState().tabs).toEqual(['f'])
  fn.getState().setCode('float wave(float x) {\n  return x;\n}')
  expect([shader.getState().tabs, shader.getState().tab]).toEqual([['wave'], 'wave'])
  expect(deserialize(serialize(shader.getState()))!.tabs).toEqual(['wave'])
  shader.getState().closeTab('wave')
  expect(shader.getState()).toMatchObject({ tabs: [], tab: null })
})

test('a backup comes back whole, anything else is refused', () => {
  const rec = { id: 'a', name: 'Коло', createdAt: 1, updatedAt: 2, data: serialize(newDoc('2d')) }
  expect(fromBackup(toBackup([rec]))).toEqual([{ name: 'Коло', createdAt: 1, updatedAt: 2, data: rec.data }])
  expect(fromBackup('{"a":1}')).toBeNull()
  expect(fromBackup('nope')).toBeNull()
  expect(fromBackup('{"frag":1,"files":[null,{"data":{}}]}')).toEqual([])
})

test('zooming keeps the point under the cursor, and at the limit does nothing', () => {
  const size = { w: 800, h: 400 }
  const v = { cx: 0.5, cy: 0.5, w: 1, ratio: 2 }
  const z = zoomView(v, 0.5, 0.25, 0, size)
  expect(z.cx + 0.25 * z.w).toBeCloseTo(v.cx + 0.25 * v.w)
  const out = { cx: 0.1, cy: -0.2, w: 2.4, ratio: 2 }
  const same = zoomView(out, 1.5, 0.4, -0.4, size)
  expect([same.cx, same.cy, same.w]).toEqual([expect.closeTo(0.1), expect.closeTo(-0.2), expect.closeTo(2.4)])
})

test('picture shapes, also from files saved when there was only a square', () => {
  expect(fitAspect('auto', 800, 700)).toEqual([800, 700])
  expect(fitAspect('1:1', 800, 700)).toEqual([700, 700])
  expect(fitAspect('16:9', 800, 700)).toEqual([800, 450])
  expect(deserialize({ v: 1, k: '2d', c: '', q: 1 })!.aspect).toBe('1:1')
  expect(deserialize(serialize({ ...newDoc('2d'), aspect: '16:9' }))!.aspect).toBe('16:9')
})
