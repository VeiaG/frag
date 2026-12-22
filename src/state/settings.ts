// How the code editor looks. The same for every file, kept in this browser.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { THEMES } from '@/glsl/themes'

export type Mode = 'dark' | 'light'
export const FONT_SIZES = [12, 13, 14, 16, 18] as const

interface Settings {
  dark: string
  light: string
  fontSize: number
  bracketColors: boolean
  /** The list of errors under the code is unfolded. */
  problemsOpen: boolean
  /** Docs: strips clamp to 0…1 like a screen, without hatching. */
  docsAsScreen: boolean
  /** A theme being looked at in the settings, not chosen yet. */
  preview: string | null
}

const first = (mode: Mode) => THEMES.find((t) => t.mode === mode)!.id

export const useSettings = create<Settings>()(
  persist((): Settings => ({ dark: first('dark'), light: first('light'), fontSize: 14, bracketColors: true, problemsOpen: true, docsAsScreen: false, preview: null }), {
    name: 'frag:settings',
    partialize: (s) => ({ ...s, preview: null }),
  }),
)

/** The chosen theme, or the default one if it no longer exists. */
export const chosenTheme = (s: Settings, mode: Mode) => (THEMES.some((t) => t.id === s[mode] && t.mode === mode) ? s[mode] : first(mode))
