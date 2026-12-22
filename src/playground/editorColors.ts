// Colored squares before vec3(…) colors, like the ones VS Code puts before rgb(…).

import { CHECKER } from '@/components/ColorPicker'
import { colorLiterals } from '@/glsl/colors'
import { monaco } from '@/glsl/language'
import { toHex } from '@/lib/color'

/** Which color was clicked, and where its square is on the screen. */
export interface Picking {
  index: number
  square: DOMRect
}

export function showColors(editor: monaco.editor.IStandaloneCodeEditor, onPick: (p: Picking) => void): monaco.IDisposable {
  const marks = editor.createDecorationsCollection()
  // Monaco styles text only through classes, so every color gets one.
  const style = document.head.appendChild(document.createElement('style'))
  const draw = () => {
    const model = editor.getModel()
    if (!model) return
    const found = colorLiterals(model.getValue()).map((c) => ({ ...c, hex: toHex(c.color) + Math.round((c.alpha ?? 1) * 255).toString(16).padStart(2, '0') }))
    style.textContent = [...new Set(found.map((c) => c.hex))].map((h) => `.glsl-color.c${h.slice(1)}{background:linear-gradient(${h},${h}),${CHECKER}}`).join('')
    marks.set(
      found.map((c, i) => ({
        range: monaco.Range.fromPositions(model.getPositionAt(c.from), model.getPositionAt(c.end)),
        options: {
          before: {
            content: ' ',
            inlineClassName: `glsl-color c${c.hex.slice(1)} at-${i}`,
            inlineClassNameAffectsLetterSpacing: true,
            cursorStops: monaco.editor.InjectedTextCursorStops.None,
          },
        },
      })),
    )
  }
  draw()
  let pressed: Picking | null = null
  const subs = [
    editor.onDidChangeModelContent(draw),
    editor.onMouseDown((e) => {
      const el = e.target.element
      const at = el?.classList.contains('glsl-color') && /\bat-(\d+)/.exec(el.className)
      pressed = el && at ? { index: Number(at[1]), square: el.getBoundingClientRect() } : null
      if (pressed) e.event.preventDefault()
    }),
    // The editor holds the mouse until it is released, so what is under it then is unknown.
    editor.onMouseUp(() => {
      const picking = pressed
      pressed = null
      // After the click has ended, or the picker would take it for a click outside.
      if (picking) setTimeout(() => onPick(picking))
    }),
  ]
  return {
    dispose: () => {
      for (const s of subs) s.dispose()
      marks.clear()
      style.remove()
    },
  }
}
