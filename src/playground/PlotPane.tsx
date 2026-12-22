import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { wholeView } from './plotMath'
import { PlotView } from './PlotView'
import { activeFn, usePg, usePlayground } from './store'
import type { PaneProps } from './Playground'

export function PlotPane({ theme, onLost, onFail }: PaneProps) {
  const { store, clock } = usePlayground()
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<PlotView | null>(null)
  const fns = usePg((s) => s.scan.fns)
  const active = usePg(activeFn)
  const rgb = usePg((s) => s.rgb)
  const asScreen = usePg((s) => s.asScreen)

  useEffect(() => {
    try {
      const v = new PlotView(host.current!, store, clock, onLost)
      view.current = v
      return () => {
        view.current = null
        v.dispose()
      }
    } catch (e) {
      onFail((e as Error).message)
    }
  }, [store, clock, onLost, onFail])

  useEffect(() => view.current?.setTheme(theme), [theme])

  const { setActive, patch } = store.getState()
  return (
    <>
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b px-3 py-1.5">
        {fns.length > 1
          ? fns.map((f) => (
              <Button key={f.name} size="sm" variant={f === active ? 'secondary' : 'ghost'} aria-pressed={f === active} className="font-mono" onClick={() => setActive(f.name)}>
                {f.name}
              </Button>
            ))
          : active && <span className="px-2 font-mono text-sm">{active.name}</span>}
        {active ? null : <span className="text-xs text-muted-foreground">Write a function that takes one float and returns float, vec3 or vec4.</span>}
        <span className="ml-auto" />
        {active && active.type !== 'float' ? (
          <Button size="sm" variant={rgb ? 'secondary' : 'ghost'} aria-pressed={rgb} title={active.type === 'vec4' ? 'Draw the red, green, blue and alpha curves' : 'Draw the red, green and blue curves'} onClick={() => patch({ rgb: !rgb })}>
            {active.type === 'vec4' ? 'RGBA' : 'RGB'}
          </Button>
        ) : null}
        <Button size="sm" variant={asScreen ? 'secondary' : 'ghost'} aria-pressed={asScreen} title="The strip clamps to 0…1, like a real screen, instead of hatching what is outside" onClick={() => patch({ asScreen: !asScreen })}>
          As on screen
        </Button>
        <Button size="sm" variant="ghost" title="Show 0…1" onClick={() => patch({ view: null })}>
          0…1
        </Button>
        <Button size="sm" variant="ghost" title="Show −1…1" onClick={() => view.current && patch({ view: wholeView(view.current.plotSize()) })}>
          −1…1
        </Button>
      </div>
      <div ref={host} className="relative min-h-0 flex-1" />
      <p className="shrink-0 px-3 py-1 text-[11px] text-muted-foreground">wheel: zoom in · drag: move</p>
    </>
  )
}
