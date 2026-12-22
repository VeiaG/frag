// Color themes of the code editor, in the format of VS Code themes.

import catppuccinLatte from 'shiki/themes/catppuccin-latte.mjs'
import catppuccinMocha from 'shiki/themes/catppuccin-mocha.mjs'
import githubDark from 'shiki/themes/github-dark.mjs'
import githubLight from 'shiki/themes/github-light.mjs'
import lightPlus from 'shiki/themes/light-plus.mjs'
import monokai from 'shiki/themes/monokai.mjs'
import oneDarkPro from 'shiki/themes/one-dark-pro.mjs'

export interface CodeColors {
  colors?: Record<string, string>
  tokenColors?: { scope?: string | string[]; settings: { foreground?: string; fontStyle?: string } }[]
}

export interface CodeTheme {
  id: string
  name: string
  mode: 'dark' | 'light'
  theme: CodeColors
}

const rules = (map: Record<string, string>) => Object.entries(map).map(([scope, foreground]) => ({ scope: scope.split(' '), settings: { foreground } }))

/** Syntax colors of VS Code Dark Modern on a darker background. */
const darkModern: CodeColors = {
  colors: {
    'editor.background': '#0a0a0a',
    'editor.foreground': '#d3d3d3',
    'editorCursor.foreground': '#ff8c42',
    'editor.selectionBackground': '#404040cc',
    'editor.lineHighlightBackground': '#ffffff0d',
    'editor.wordHighlightBackground': '#e4e4e41e',
    'editor.findMatchBackground': '#ff8c4266',
    'editor.findMatchHighlightBackground': '#ff8c4244',
    'editorBracketMatch.background': '#e4e4e41e',
    'editorBracketMatch.border': '#14141400',
    'editorIndentGuide.background1': '#e4e4e413',
    'editorIndentGuide.activeBackground1': '#e4e4e430',
    'editorLineNumber.foreground': '#e4e4e442',
    'editorLineNumber.activeForeground': '#e4e4e4eb',
    'editorWidget.background': '#141414',
    'editorHoverWidget.background': '#141414',
    'editorHoverWidget.border': '#e4e4e426',
    'editorSuggestWidget.background': '#141414',
    'editorSuggestWidget.border': '#e4e4e413',
    'editorSuggestWidget.selectedBackground': '#343434',
  },
  tokenColors: rules({
    comment: '#6a9955',
    'constant.language meta.preprocessor storage keyword': '#569cd6',
    'constant.numeric': '#b5cea8',
    'keyword.control': '#c586c0',
    'keyword.operator': '#d4d4d4',
    'entity.name.function support.function': '#dcdcaa',
    'entity.name.type': '#4ec9b0',
    variable: '#9cdcfe',
    'variable.other.constant': '#4fc1ff',
  }),
}

const fragDark: CodeColors = {
  colors: { 'editor.background': '#0a0a0a', 'editor.foreground': '#a1a1aa', 'editor.lineHighlightBackground': '#ffffff08', 'editorLineNumber.foreground': '#52525b' },
  tokenColors: rules({
    comment: '#6b7280',
    'meta.preprocessor': '#8b93a5',
    'storage.type entity.name.type': '#7cc7ff',
    'keyword.control storage.modifier constant.language': '#c89bff',
    'entity.name.function support.function': '#ffd479',
    'constant.numeric': '#8fe0a8',
    variable: '#e4e4e7',
    'variable.other.constant': '#ff9f7a',
  }),
}

const fragLight: CodeColors = {
  colors: { 'editor.background': '#ffffff', 'editor.foreground': '#52525b', 'editor.lineHighlightBackground': '#00000006' },
  tokenColors: rules({
    comment: '#8b8d98',
    'meta.preprocessor': '#64748b',
    'storage.type entity.name.type': '#0369a1',
    'keyword.control storage.modifier constant.language': '#7e22ce',
    'entity.name.function support.function': '#9a5b00',
    'constant.numeric': '#15803d',
    variable: '#18181b',
    'variable.other.constant': '#c2410c',
  }),
}

/** The first one of each mode is the default. */
export const THEMES: CodeTheme[] = [
  { id: 'dark-modern', name: 'VS Code Dark Modern', mode: 'dark', theme: darkModern },
  { id: 'frag-dark', name: 'Frag', mode: 'dark', theme: fragDark },
  { id: 'one-dark-pro', name: 'One Dark Pro', mode: 'dark', theme: oneDarkPro as CodeColors },
  { id: 'github-dark', name: 'GitHub Dark', mode: 'dark', theme: githubDark as CodeColors },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', mode: 'dark', theme: catppuccinMocha as CodeColors },
  { id: 'monokai', name: 'Monokai', mode: 'dark', theme: monokai as CodeColors },
  { id: 'light-plus', name: 'VS Code Light', mode: 'light', theme: lightPlus as CodeColors },
  { id: 'frag-light', name: 'Frag', mode: 'light', theme: fragLight },
  { id: 'github-light', name: 'GitHub Light', mode: 'light', theme: githubLight as CodeColors },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', mode: 'light', theme: catppuccinLatte as CodeColors },
]
