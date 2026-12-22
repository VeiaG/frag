// One self-contained playground. A whole shader opens its functions in tabs, each with a
// graph and sliders. It gets its document through the store and knows nothing about saving, routes or the rest of the app.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import { addFunction } from '@/glsl/scan'
import { Clock } from './clock'
import { CodeEditor } from './CodeEditor'
import { ErrorPanel } from './ErrorPanel'
import { PlotPane } from './PlotPane'
import { PreviewPane } from './PreviewPane'
import { SliderPanel } from './SliderControl'
import { openFunction, PlaygroundContext, usePlayground, type PlaygroundStore } from './store'
import { Tabs } from './Tabs'
import { TimeBar } from './TimeBar'

export interface PaneProps {
  theme: 'dark' | 'light'
  /** The GPU gave up on the shader. */
  onLost: () => void
  /** Running shaders is impossible here at all. */
  onFail: (message: string) => void
}

const SPLIT_KEY = 'frag:split'

interface BodyProps {
  theme: 'dark' | 'light'
  /** Don't run the shader until asked: it crashed the last time. */
  startStopped?: boolean
  onCrash?: () => void
  onRun?: () => void
  covered?: boolean
  onOpenFunction?: (name: string) => void
  /** A function's tab: the shader around it, and a way to show a place in it. */
  shader?: PlaygroundStore
  onOpenShader?: (line: number, column: number) => void
}

/** Code on the left, picture on the right. */
function Body({ theme, startStopped = false, onCrash, onRun, covered, onOpenFunction, shader, onOpenShader }: BodyProps) {
  const { store } = usePlayground()
  const [stopped, setStopped] = useState(startStopped)
  const [failure, setFailure] = useState<string | null>(null)
  const [split, setSplit] = useState(() => Number(localStorage.getItem(SPLIT_KEY)) || 42)
  const root = useRef<HTMLDivElement>(null)
  const { kind } = store.getState()

  const crash = useRef(onCrash)
  useEffect(() => {
    crash.current = onCrash
  })
  const onLost = useCallback(() => {
    setStopped(true)
    crash.current?.()
  }, [])

  const resize = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = root.current!.getBoundingClientRect()
      const next = Math.min(75, Math.max(20, ((ev.clientX - r.left) / r.width) * 100))
      setSplit(next)
      localStorage.setItem(SPLIT_KEY, String(next))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  return (
      <div ref={root} className="flex min-h-0 flex-1">
        <section aria-label="Code" className="flex min-w-0 flex-col" style={{ width: `${split}%` }}>
          <div className="relative min-h-0 flex-1">
            <CodeEditor covered={covered} onOpenFunction={onOpenFunction} />
          </div>
          <ErrorPanel shader={shader} onOpenShader={onOpenShader} />
          {kind === '1d' ? <SliderPanel /> : null}
        </section>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize"
          onPointerDown={resize}
          className="relative w-px shrink-0 cursor-col-resize touch-none bg-border after:absolute after:inset-y-0 after:-left-1.5 after:z-10 after:w-3 hover:bg-ring"
        />
        <section aria-label="Result" className="flex min-w-0 flex-1 flex-col">
          {failure || stopped ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm">
              <p className="max-w-sm">{failure ?? 'The graphics card stopped this shader. A loop that is too long is the usual reason. Fix the code, then run it again.'}</p>
              {failure ? null : (
                <Button
                  onClick={() => {
                    onRun?.()
                    setStopped(false)
                  }}
                >
                  Run again
                </Button>
              )}
            </div>
          ) : kind === '1d' ? (
            <PlotPane theme={theme} onLost={onLost} onFail={setFailure} />
          ) : (
            <PreviewPane theme={theme} onLost={onLost} onFail={setFailure} paused={covered} />
          )}
          <TimeBar />
        </section>
      </div>
  )
}

interface Props extends Pick<BodyProps, 'theme' | 'startStopped' | 'onCrash' | 'onRun'> {
  store: PlaygroundStore
}

export function Playground({ store, ...body }: Props) {
  const context = useMemo(() => ({ store, clock: new Clock() }), [store])
  const tabs = useStore(store, (s) => s.tabs)
  const tab = useStore(store, (s) => s.tab)
  const { kind } = store.getState()
  // The store of the function in front. Made anew each time a tab is opened: the shader around it may have changed.
  const [fn, setFn] = useState<{ store: PlaygroundStore; key: number } | null>(null)

  const opened = useRef(0)

  const select = (name: string | null) => {
    if (name === tab) return
    const { setTab, closeTab } = store.getState()
    const next = name === null ? null : openFunction(store, name)
    if (name !== null && !next) {
      closeTab(name)
      setFn(null)
      toast(`There is no function ${name} in this shader any more.`)
      return
    }
    setTab(name)
    setFn(next && { store: next, key: ++opened.current })
  }
  const close = (name: string) => {
    if (name === tab) setFn(null)
    store.getState().closeTab(name)
  }
  const openShader = (line: number, column: number) => {
    select(null)
    store.getState().goTo(line, column)
  }
  const add = () => {
    const { code, name } = addFunction(store.getState().code)
    store.getState().setCode(code)
    select(name)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {kind === '2d' ? <Tabs tabs={tabs} current={tab} onSelect={select} onClose={close} onAdd={add} /> : null}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <PlaygroundContext value={context}>
          <div className="flex min-h-0 flex-1 flex-col" inert={!!fn}>
            <Body {...body} covered={!!fn} onOpenFunction={select} />
          </div>
        </PlaygroundContext>
        {fn ? (
          <PlaygroundContext value={{ store: fn.store, clock: context.clock }}>
            {/* The shader's editor stays alive underneath, with its undo history and scroll. */}
            <div key={fn.key} className="absolute inset-0 z-20 flex flex-col bg-background">
              <Body theme={body.theme} onCrash={body.onCrash} onRun={body.onRun} shader={store} onOpenShader={openShader} />
            </div>
          </PlaygroundContext>
        ) : null}
      </div>
    </div>
  )
}
