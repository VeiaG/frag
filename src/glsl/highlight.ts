// Colors in the code: a TextMate grammar for one line at a time, then the names it can't tell
// apart (names.ts), then a theme.

import * as monaco from 'monaco-editor/editor/editor.api.js'
import { grammar } from './grammar'
import { NAME_SCOPES, nameTokens } from './names'
import { THEMES, type CodeTheme } from './themes'

type Stack = Parameters<typeof grammar.tokenizeLine>[1]

/** Where the grammar stands at the end of a line, for example inside a comment. */
class LineState implements monaco.languages.IState {
  readonly stack: Stack
  constructor(stack: Stack) {
    this.stack = stack
  }
  clone() {
    return this
  }
  equals(other: monaco.languages.IState) {
    if (!(other instanceof LineState)) return false
    return this.stack === other.stack || (!!this.stack && !!other.stack && this.stack.equals(other.stack))
  }
}

export function registerHighlighting(builtins: ReadonlySet<string>) {
  monaco.languages.setTokensProvider('glsl', {
    getInitialState: () => new LineState(null),
    tokenize(line, state) {
      const { tokens, ruleStack } = grammar.tokenizeLine(line, (state as LineState).stack)
      return { endState: new LineState(ruleStack), tokens: tokens.map((t) => ({ startIndex: t.startIndex, scopes: t.scopes.at(-1)! })) }
    },
  })

  // Monaco looks these up in the theme like any other token, so scopes work as types.
  // Its bundle only runs providers for the visible range, not for whole documents.
  monaco.languages.registerDocumentRangeSemanticTokensProvider('glsl', {
    getLegend: () => ({ tokenTypes: [...NAME_SCOPES], tokenModifiers: [] }),
    provideDocumentRangeSemanticTokens(model, range) {
      const data: number[] = []
      let line = 0
      let column = 0
      for (const t of nameTokens(model.getValue(monaco.editor.EndOfLinePreference.LF), builtins)) {
        if (t.line + 1 < range.startLineNumber || t.line + 1 > range.endLineNumber) continue
        if (t.line !== line) column = 0
        data.push(t.line - line, t.column - column, t.length, NAME_SCOPES.indexOf(t.scope), 0)
        line = t.line
        column = t.column
      }
      return { data: new Uint32Array(data) }
    },
  })

  for (const t of THEMES) monaco.editor.defineTheme(t.id, toMonaco(t))
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const sixDigits = (hex: string) => (hex.length < 6 ? [...hex.slice(1, 4)].map((c) => c + c).join('') : hex.slice(1, 7))

/** Menus, tooltips and inputs of the editor look like the rest of the page unless the theme has its own. */
const FRAME: Record<CodeTheme['mode'], Record<string, string>> = {
  dark: frame('#171717', '#fafafa', '#ffffff1a', '#ffffff14', '#262626'),
  light: frame('#ffffff', '#171717', '#0000001a', '#0000000d', '#f5f5f5'),
}
function frame(background: string, foreground: string, border: string, selected: string, input: string) {
  const out: Record<string, string> = {
    'menu.selectionBackground': selected,
    'menu.selectionForeground': foreground,
    'menu.separatorBackground': border,
    'input.background': input,
    'input.foreground': foreground,
  }
  for (const part of ['menu', 'editorWidget', 'editorHoverWidget', 'editorSuggestWidget', 'quickInput']) {
    out[`${part}.background`] = background
    out[`${part}.foreground`] = foreground
    out[`${part}.border`] = border
  }
  return out
}

function toMonaco({ mode, theme }: CodeTheme): monaco.editor.IStandaloneThemeData {
  const colors = { ...FRAME[mode], ...Object.fromEntries(Object.entries(theme.colors ?? {}).filter(([, v]) => HEX.test(v))) }
  colors['editorGutter.background'] = colors['editor.background']
  colors['editor.lineHighlightBorder'] = '#00000000'
  const rules: monaco.editor.ITokenThemeRule[] = [{ token: '', foreground: sixDigits(colors['editor.foreground'] ?? (mode === 'dark' ? '#d4d4d4' : '#000000')) }]
  for (const { scope, settings } of theme.tokenColors ?? []) {
    const { foreground, fontStyle } = settings
    const style = { ...(foreground && HEX.test(foreground) ? { foreground: sixDigits(foreground) } : {}), ...(fontStyle === undefined ? {} : { fontStyle }) }
    for (const s of [scope ?? []].flat().flatMap((x) => x.split(','))) {
      const token = s.trim()
      // Monaco knows no "inside of" selectors; GLSL has nothing nested to need them.
      if (token && !/\s/.test(token)) rules.push({ token, ...style })
    }
  }
  return { base: mode === 'dark' ? 'vs-dark' : 'vs', inherit: false, rules, colors }
}
