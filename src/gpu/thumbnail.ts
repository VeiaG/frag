// Still pictures of saved files for the list. All of them share two hidden canvases:
// a WebGL context per card would run into the browser's limit.

import { checkVersion } from '@/glsl/errors'
import { CHANNELS } from '@/glsl/scan'
import { deserialize, fitAspect, type Doc } from '@/playground/doc'
import { overChecker } from '@/playground/plotDraw'
import { isJump, UNIT } from '@/playground/plotMath'
import type { Rec } from '@/state/session'
import { CurveEngine } from './curves'
import { build, setSliders } from './gl'

const [LO, HI] = UNIT
export const W = 480
export const H = 300
/** A moment when most animations have already moved away from their start. */
const TIME = 1

let shaderGl: WebGL2RenderingContext | null = null
let curves: CurveEngine | null = null

/** Draws a whole shader onto a W × H canvas. False if it doesn't compile. */
export function drawShader(doc: Doc, out: CanvasRenderingContext2D): boolean {
  if (checkVersion(doc.code)) return false
  if (!shaderGl || shaderGl.isContextLost()) {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    shaderGl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  }
  const gl = shaderGl
  if (!gl) return false
  const p = build(gl, doc.code)
  if ('log' in p) return false
  const [w, h] = fitAspect(doc.aspect, W, H).map(Math.round)
  gl.viewport(0, 0, w, h)
  gl.clearColor(0, 0, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.useProgram(p.program)
  setSliders(gl, p, doc.sliders, TIME)
  const resolution = p.uniforms.get('u_resolution')
  if (resolution?.type === gl.FLOAT_VEC2) gl.uniform2f(resolution.location, w, h)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  out.drawImage(gl.canvas, 0, H - h, w, h, (W - w) / 2, (H - h) / 2, w, h)
  gl.deleteProgram(p.program)
  return !gl.isContextLost()
}

function drawFunction(doc: Doc, out: CanvasRenderingContext2D): boolean {
  if (!curves || curves.lost) curves = new CurveEngine()
  if (curves.compile(doc.code).length) return false
  const fn = curves.fns[0]
  if (!fn) return false
  const values = curves.sample(fn.name, LO, (HI - LO) / (W - 1), W, doc.sliders, TIME)
  const strip = 60
  const img = out.createImageData(W, strip)
  for (let i = 0; i < W; i++) {
    for (let y = 0; y < strip; y++) {
      const o = (y * W + i) * 4
      const alpha = fn.type === 'vec4' ? values[i * 4 + 3] : 1
      const light = (Math.floor(i / 10) + Math.floor(y / 10)) % 2 === 0
      for (let c = 0; c < 3; c++) img.data[o + c] = overChecker(values[i * 4 + (fn.type === 'float' ? 0 : c)], alpha, light)
      img.data[o + 3] = 255
    }
  }
  out.putImageData(img, 0, 0)

  const Y = (v: number) => strip + ((HI - v) / (HI - LO)) * (H - strip)
  out.save()
  out.beginPath()
  out.rect(0, strip, W, H - strip)
  out.clip()
  out.strokeStyle = '#8885'
  out.beginPath()
  out.moveTo(0, Y(0))
  out.lineTo(W, Y(0))
  const zero = (-LO / (HI - LO)) * W
  out.moveTo(zero, strip)
  out.lineTo(zero, H)
  out.stroke()
  out.lineWidth = 3
  out.lineJoin = 'round'
  const channels = fn.type === 'float' ? ['#f0805a'] : ['#ff5c5c', '#3fcf6e', '#5b9dff', '#999999'].slice(0, CHANNELS[fn.type])
  channels.forEach((color, c) => {
    const at = (i: number) => Math.max(-1e5, Math.min(1e5, Y(values[i * 4 + c])))
    out.strokeStyle = color
    out.beginPath()
    let pen = false
    for (let i = 0; i < W; i++) {
      const ok = Number.isFinite(values[i * 4 + c])
      if (ok && pen) out.lineTo(i, at(i))
      else if (ok) out.moveTo(i, at(i))
      pen = ok && !(i + 1 < W && isJump(at, i, W))
    }
    out.stroke()
  })
  out.restore()
  return true
}

const cache = new Map<string, { updatedAt: number; url: string | null }>()
let queue: Promise<unknown> = Promise.resolve()

/**
 * Picture of a file as a data URL, or null if its code doesn't compile. One at a time, with a
 * pause in between, so that a long list doesn't freeze the page. Calls `onCrash` if the shader
 * takes the graphics card down.
 */
export function thumbnail(rec: Rec, wanted: () => boolean, onCrash: () => void): Promise<string | null> {
  const known = cache.get(rec.id)
  if (known?.updatedAt === rec.updatedAt) return Promise.resolve(known.url)
  const job = queue.then(async () => {
    if (!wanted()) return null
    await new Promise((r) => setTimeout(r))
    const doc = deserialize(rec.data)
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const out = canvas.getContext('2d')
    if (!doc || !out) return null
    let ok = false
    try {
      ok = doc.kind === '2d' ? drawShader(doc, out) : drawFunction(doc, out)
      if (doc.kind === '2d' ? shaderGl?.isContextLost() : curves?.lost) onCrash()
    } catch (e) {
      console.error(e)
    }
    const url = ok ? canvas.toDataURL() : null
    cache.set(rec.id, { updatedAt: rec.updatedAt, url })
    return url
  })
  queue = job
  return job
}
