import { useEffect, useRef, useState } from 'react'
import { colorLiterals, type ColorLiteral } from '@/glsl/colors'
import { monaco } from '@/glsl/language'
import { functions } from '@/glsl/scan'
import { EditorColorPicker } from './EditorColorPicker'
import { showColors, type Picking } from './editorColors'
import { useEditorSettings } from './editorSettings'
import { usePlayground } from './store'

/** Replace only the part of the text that differs, so the cursor and undo survive. */
function syncText(editor: monaco.editor.IStandaloneCodeEditor, next: string) {
  const model = editor.getModel()!
  const old = model.getValue()
  if (old === next) return
  let a = 0
  while (a < old.length && a < next.length && old[a] === next[a]) a++
  let b = 0
  while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++
  const range = monaco.Range.fromPositions(model.getPositionAt(a), model.getPositionAt(old.length - b))
  editor.pushUndoStop()
  editor.executeEdits('frag', [{ range, text: next.slice(a, next.length - b), forceMoveMarkers: true }])
  editor.pushUndoStop()
}

interface Props {
  /** Something lies on top; the editor takes the focus back when it goes away. */
  covered?: boolean
  /** Whole shaders: the graph icon next to a function was clicked. */
  onOpenFunction?: (name: string) => void
}

export function CodeEditor({ covered = false, onOpenFunction }: Props) {
  const { store } = usePlayground()
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const [picking, setPicking] = useState<{ at: Picking; first: ColorLiteral } | null>(null)
  // The editor is created once and always calls the latest handlers.
  const openFunction = useRef(onOpenFunction)
  useEffect(() => {
    openFunction.current = onOpenFunction
  })

  useEffect(() => {
    if (!covered) instance.current?.focus()
  }, [covered])

  useEffect(() => {
    const first = store.getState()
    const model = monaco.editor.createModel(first.code, 'glsl')
    model.setEOL(monaco.editor.EndOfLineSequence.LF)
    const editor = monaco.editor.create(host.current!, {
      model,
      automaticLayout: true,
      fontFamily: "'Geist Mono Variable', monospace",
      'semanticHighlighting.enabled': true,
      tabSize: 2,
      minimap: { enabled: false },
      glyphMargin: first.kind === '2d',
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 10,
      folding: false,
      scrollBeyondLastLine: false,
      scrollBeyondLastColumn: 0,
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      overviewRulerBorder: false,
      stickyScroll: { enabled: false },
      fixedOverflowWidgets: true,
      // Inside a shadow root the context menu gets none of the theme's colors.
      useShadowDOM: false,
      padding: { top: 12, bottom: 12 },
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
    })
    // Monaco measures the font once, possibly before it has loaded.
    void document.fonts.load("14px 'Geist Mono Variable'").then(() => monaco.editor.remeasureFonts())

    const layoutErrors = () => {
      monaco.editor.setModelMarkers(
        model,
        'glsl',
        store.getState().errors.filter((e) => !e.outside).map((e) => ({
          severity: monaco.MarkerSeverity.Error,
          message: e.hint ? `${e.message}\n${e.hint}` : e.message,
          startLineNumber: e.line,
          endLineNumber: e.line,
          startColumn: e.from,
          endColumn: e.to,
        })),
      )
    }

    const subs = [
      model.onDidChangeContent(() => store.getState().setCode(model.getValue())),
      showColors(editor, (at) => {
        const found = colorLiterals(model.getValue())[at.index]
        if (found) setPicking({ at, first: found })
      }),
    ]
    if (first.kind === '1d') {
      // The graph shows the function being edited.
      subs.push(
        editor.onDidChangeCursorPosition((e) => {
          const fn = functions(store.getState().code).find((f) => f.plottable && f.line <= e.position.lineNumber && e.position.lineNumber <= f.endLine)
          if (fn) store.getState().setActive(fn.name)
        }),
      )
    } else {
      // Point at a function (or put the cursor in it) and a graph icon appears next to its name.
      const icon = editor.createDecorationsCollection()
      const at = (line?: number) => functions(store.getState().code).find((f) => f.plottable && line && f.line <= line && line <= f.endLine)
      let mouseLine: number | undefined
      const place = () => {
        const fn = at(mouseLine) ?? at(editor.getPosition()?.lineNumber)
        icon.set(
          fn
            ? [{ range: new monaco.Range(fn.line, 1, fn.line, 1), options: { glyphMarginClassName: 'fn-graph', glyphMarginHoverMessage: { value: `Graph of ${fn.name} (Alt+G)` } } }]
            : [],
        )
      }
      subs.push(
        editor.onMouseMove((e) => {
          const line = e.target.position?.lineNumber
          if (line === mouseLine) return
          mouseLine = line
          place()
        }),
        editor.onMouseLeave(() => {
          mouseLine = undefined
          place()
        }),
        editor.onDidChangeCursorPosition(place),
        editor.onMouseDown((e) => {
          if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) return
          const fn = at(e.target.position?.lineNumber)
          if (fn && fn.line === e.target.position?.lineNumber) openFunction.current?.(fn.name)
        }),
        editor.addAction({
          id: 'frag.graph',
          label: 'Show Graph of This Function',
          keybindings: [monaco.KeyMod.Alt | monaco.KeyCode.KeyG],
          contextMenuGroupId: 'navigation',
          run: () => {
            const fn = at(editor.getPosition()?.lineNumber)
            if (fn) openFunction.current?.(fn.name)
          },
        }),
      )
    }
    const unsubscribe = store.subscribe((s, prev) => {
      if (s.code !== prev.code) syncText(editor, s.code)
      if (s.errors !== prev.errors) layoutErrors()
      if (s.target && s.target !== prev.target) {
        const at = { lineNumber: s.target.line, column: s.target.column }
        editor.setPosition(at)
        editor.revealPositionInCenterIfOutsideViewport(at)
        editor.focus()
      }
    })
    layoutErrors()
    editor.focus()
    instance.current = editor

    return () => {
      unsubscribe()
      for (const s of subs) s.dispose()
      instance.current = null
      editor.dispose()
      model.dispose()
    }
  }, [store])
  useEditorSettings(instance, store)

  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {picking ? <EditorColorPicker editor={instance} picking={picking.at} first={picking.first} onClose={() => setPicking(null)} /> : null}
    </>
  )
}
