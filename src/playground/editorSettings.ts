import { useEffect, type RefObject } from 'react'
import { monaco } from '@/glsl/language'
import { chosenTheme, useSettings, type Mode } from '@/state/settings'

/** Monaco has one theme for all editors on the page. */
export function useCodeTheme(mode: Mode) {
  const id = useSettings((s) => s.preview ?? chosenTheme(s, mode))
  useEffect(() => {
    monaco.editor.setTheme(id)
  }, [id])
}

/** Keep an editor's font and brackets as in the settings. Call it after the effect that creates the editor. */
export function useEditorSettings(editor: RefObject<monaco.editor.IStandaloneCodeEditor | null>, key?: unknown) {
  const fontSize = useSettings((s) => s.fontSize)
  const bracketColors = useSettings((s) => s.bracketColors)
  useEffect(() => {
    editor.current?.updateOptions({
      fontSize,
      lineHeight: Math.round(fontSize * 1.57),
      // Only this spelling reaches Monaco's own settings; the nested one is ignored.
      ...{ 'bracketPairColorization.enabled': bracketColors },
    })
  }, [editor, key, fontSize, bracketColors])
}
