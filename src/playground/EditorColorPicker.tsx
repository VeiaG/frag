import { useEffect, useMemo, type RefObject } from 'react'
import { Picker } from '@/components/ColorSwatch'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { colorLiterals, type ColorLiteral } from '@/glsl/colors'
import { monaco } from '@/glsl/language'
import { float, type Color } from '@/lib/color'
import type { Picking } from './editorColors'

interface Props {
  editor: RefObject<monaco.editor.IStandaloneCodeEditor | null>
  picking: Picking
  /** The color as it was when the square was clicked. */
  first: ColorLiteral
  onClose: () => void
}

/** The picker of one color in the code. Mounted while it is open. */
export function EditorColorPicker({ editor, picking, first, onClose }: Props) {
  const anchor = useMemo(() => ({ getBoundingClientRect: () => picking.square }), [picking])

  // Everything until the picker closes is one step of undo.
  useEffect(() => {
    const e = editor.current
    e?.pushUndoStop()
    return () => {
      e?.pushUndoStop()
    }
  }, [editor])

  const write = (c: Color, alpha?: number) => {
    const e = editor.current
    const model = e?.getModel()
    const at = model && colorLiterals(model.getValue())[picking.index]
    if (!e || !at) return
    const range = monaco.Range.fromPositions(model.getPositionAt(at.start), model.getPositionAt(at.end))
    e.executeEdits('color', [{ range, text: [...c, ...(alpha === undefined ? [] : [alpha])].map(float).join(', ') }])
  }

  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (open) return
        onClose()
        editor.current?.focus()
      }}
    >
      <PopoverContent align="start" className="w-auto" anchor={anchor}>
        <Picker color={first.color} alpha={first.alpha} onChange={write} />
      </PopoverContent>
    </Popover>
  )
}
