// State of one playground. A factory, not a singleton: several can live on one page.

import { createContext, useContext } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import { applyFix, type Fix, type GlslError } from '@/glsl/errors'
import { functions, isSlider, namesUsedBy, scan, uniformInsertLine, type Scan, type UniformDecl } from '@/glsl/scan'
import type { Clock } from './clock'
import type { Doc, Slider } from './doc'

export interface PlaygroundState extends Doc {
  /** A function's tab edits a piece of a shader: this is the rest of it. */
  around: { before: string; after: string } | null
  /** Functions of `code`, uniforms of the whole source. */
  scan: Scan
  errors: GlslError[]
  /** The function on the graph (see activeFn). */
  active: string | null
  setCode: (code: string) => void
  fix: (fix: Fix) => void
  setErrors: (errors: GlslError[]) => void
  /** Where the editor should put the cursor. A new object each time, so the same place works twice. */
  target: { line: number; column: number } | null
  goTo: (line: number, column: number) => void
  setSlider: (name: string, p: Partial<Slider>) => void
  setActive: (name: string) => void
  /** The tab in front: a function's name, or null for the whole shader. */
  tab: string | null
  setTab: (name: string | null) => void
  closeTab: (name: string) => void
  renameTab: (from: string, to: string) => void
  patch: (p: Partial<Pick<Doc, 'view' | 'rgb' | 'asScreen' | 'aspect' | 'timeMax'>>) => void
}

export type PlaygroundStore = StoreApi<PlaygroundState>

type Source = Pick<PlaygroundState, 'code' | 'around'>

export const fullSource = ({ code, around }: Source) => (around ? around.before + code + around.after : code)

const scanAll = (s: Source): Scan => (s.around ? { fns: scan(s.code).fns, uniforms: scan(fullSource(s)).uniforms } : scan(s.code))

export const activeFn = (s: PlaygroundState) => s.scan.fns.find((f) => f.name === s.active) ?? s.scan.fns[0]

/** Uniforms worth a control: all of a note's, but only what the function uses when the rest of the shader is out of sight. */
export function shownUniforms(s: PlaygroundState): UniformDecl[] {
  if (!s.around) return s.scan.uniforms
  const fn = activeFn(s)
  if (!fn) return []
  const used = namesUsedBy(fullSource(s), fn.name)
  return s.scan.uniforms.filter((u) => used.has(u.name))
}

/** If exactly one name went away and one appeared, it was renamed: settings follow it. */
function renamed<T>(old: string[], now: string[], map: Record<string, T>): Record<string, T> {
  const gone = old.filter((n) => !now.includes(n))
  const added = now.filter((n) => !old.includes(n))
  if (gone.length !== 1 || added.length !== 1 || !map[gone[0]] || map[added[0]]) return map
  const { [gone[0]]: moved, ...rest } = map
  return { ...rest, [added[0]]: moved }
}

/** Every declared slider has settings; those of missing ones wait in case the code comes back. */
function reconcile(old: Record<string, Slider>, next: Scan, prev?: Scan): Record<string, Slider> {
  const decls = next.uniforms.filter(isSlider)
  const sliders = { ...(prev ? renamed(prev.uniforms.filter(isSlider).map((u) => u.name), decls.map((u) => u.name), old) : old) }
  for (const u of decls) if (!Object.hasOwn(sliders, u.name)) sliders[u.name] = u.type === 'int' ? { value: 1, min: 0, max: 10, step: 1 } : { value: 1, min: 0, max: 5, step: 0.01 }
  return sliders
}

export function createPlaygroundStore(doc: Doc, around: PlaygroundState['around'] = null): PlaygroundStore {
  const first = scanAll({ code: doc.code, around })
  return createStore<PlaygroundState>((set, get) => {
    const change = (p: Partial<Source>) => {
      const s = get()
      const next = scanAll({ code: s.code, around: s.around, ...p })
      const gone = s.scan.fns.filter((f) => !next.fns.some((g) => g.name === f.name))
      const added = next.fns.filter((f) => !s.scan.fns.some((g) => g.name === f.name))
      if (gone.length === 1 && added.length === 1) s.renameTab(gone[0].name, added[0].name)
      set({ ...p, scan: next, sliders: reconcile(s.sliders, next, s.scan) })
    }
    return {
      ...doc,
      around,
      sliders: reconcile(doc.sliders, first),
      scan: first,
      errors: [],
      active: null,
      tab: null,
      setTab: (tab) => set((s) => ({ tab, tabs: tab === null || s.tabs.includes(tab) ? s.tabs : [...s.tabs, tab] })),
      closeTab: (name) => set((s) => ({ tabs: s.tabs.filter((t) => t !== name), tab: s.tab === name ? null : s.tab })),
      renameTab: (from, to) => {
        const s = get()
        if (from === to || !s.tabs.includes(from)) return
        set({ tabs: s.tabs.filter((t) => t !== to).map((t) => (t === from ? to : t)), tab: s.tab === from ? to : s.tab })
      },
      setCode: (code) => {
        if (code !== get().code) change({ code })
      },
      fix: (fix) => {
        const { code, around: rest } = get()
        // Declarations live at the top of the shader, not next to the function.
        if (rest) change({ around: { ...rest, before: applyFix(rest.before, fix, uniformInsertLine(rest.before)) } })
        else change({ code: applyFix(code, fix, uniformInsertLine(code)) })
      },
      setErrors: (errors) => {
        if (errors.length || get().errors.length) set({ errors })
      },
      target: null,
      goTo: (line, column) => set({ target: { line, column } }),
      setSlider: (name, p) => set((s) => ({ sliders: { ...s.sliders, [name]: { ...s.sliders[name], ...p } } })),
      setActive: (active) => {
        if (active !== get().active) set({ active })
      },
      patch: (p) => set(p),
    }
  })
}

/**
 * A function's tab: a store that holds one function of a shader and writes every change
 * straight back into it. Returns null if the function is gone.
 */
export function openFunction(shader: PlaygroundStore, name: string): PlaygroundStore | null {
  const s = shader.getState()
  const fn = functions(s.code).find((f) => f.name === name && f.plottable)
  if (!fn) return null
  const { kind: _, ...rest } = s
  const store = createPlaygroundStore({ ...rest, kind: '1d', code: s.code.slice(fn.start, fn.end) }, { before: s.code.slice(0, fn.start), after: s.code.slice(fn.end) })
  let label = name
  store.subscribe((now, prev) => {
    if (now.code !== prev.code || now.around !== prev.around) {
      shader.getState().setCode(fullSource(now))
      // The tab keeps its last good name while the new one is being typed.
      const typed = now.scan.fns[0]?.name
      if (typed) {
        shader.getState().renameTab(label, typed)
        label = typed
      }
    }
    if (now.sliders !== prev.sliders) shader.setState({ sliders: now.sliders })
    const { view, rgb, asScreen, timeMax } = now
    if (view !== prev.view || rgb !== prev.rgb || asScreen !== prev.asScreen || timeMax !== prev.timeMax) shader.getState().patch({ view, rgb, asScreen, timeMax })
  })
  return store
}

export interface PlaygroundContextValue {
  store: PlaygroundStore
  clock: Clock
}

export const PlaygroundContext = createContext<PlaygroundContextValue | null>(null)

export function usePlayground(): PlaygroundContextValue {
  const c = useContext(PlaygroundContext)
  if (!c) throw new Error('usePlayground outside of <Playground>')
  return c
}

export const usePg = <T,>(select: (s: PlaygroundState) => T): T => useStore(usePlayground().store, select)
