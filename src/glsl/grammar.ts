// The GLSL grammar, without the editor around it.

import { createHighlighterCoreSync, type LanguageRegistration, type ThemeRegistrationRaw } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import grammarJson from './textmate/glsl.json'
import { THEMES } from './themes'

const highlighter = createHighlighterCoreSync({
  engine: createJavaScriptRegexEngine(),
  themes: [],
  langs: [{ ...grammarJson, name: 'glsl' } as unknown as LanguageRegistration],
})

export const grammar = highlighter.getLanguage('glsl')

/** One line cut into colored pieces. */
export function colorize(line: string, themeId: string): { text: string; color?: string; italic: boolean }[] {
  const { theme, mode } = THEMES.find((t) => t.id === themeId) ?? THEMES[0]
  const name = `frag:${themeId}`
  if (!highlighter.getLoadedThemes().includes(name))
    highlighter.loadThemeSync({ name, type: mode, colors: theme.colors, settings: theme.tokenColors } as ThemeRegistrationRaw)
  return highlighter.codeToTokensBase(line, { lang: 'glsl', theme: name }).flat().map((t) => ({ text: t.content, color: t.color, italic: !!((t.fontStyle ?? 0) & 1) }))
}
