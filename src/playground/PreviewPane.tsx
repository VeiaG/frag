import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Ratio } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ASPECTS, type Aspect } from './doc'
import { PreviewView, type Pixel } from './PreviewView'
import { usePg, usePlayground } from './store'
import type { PaneProps } from './Playground'

const label = (a: Aspect) => (a === 'auto' ? 'Auto' : a)

export function PreviewPane({ onLost, onFail, paused = false }: PaneProps & { paused?: boolean }) {
  const { store, clock } = usePlayground()
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<PreviewView | null>(null)
  const aspect = usePg((s) => s.aspect)
  const [pixel, setPixel] = useState<Pixel | null>(null)

  useEffect(() => {
    try {
      const v = new PreviewView(host.current!, store, clock, onLost, setPixel)
      view.current = v
      return () => {
        view.current = null
        v.dispose()
      }
    } catch (e) {
      onFail((e as Error).message)
    }
  }, [store, clock, onLost, onFail])

  useEffect(() => {
    if (view.current) view.current.paused = paused
  }, [paused])

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-4 border-b px-3 font-mono text-xs whitespace-nowrap">
        {pixel ? (
          <>
            <span>
              <span className="text-muted-foreground">pixel </span>
              {pixel.x}, {pixel.y}
            </span>
            <span>
              <span className="text-muted-foreground">uv </span>
              {((pixel.x + 0.5) / pixel.width).toFixed(3)}, {((pixel.y + 0.5) / pixel.height).toFixed(3)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm border" style={{ background: `rgb(${pixel.rgb.join(' ')})` }} />
              {pixel.rgb.map((c) => (c / 255).toFixed(3)).join(', ')}
            </span>
          </>
        ) : (
          <span className="font-sans text-muted-foreground">Point at the picture to read a pixel</span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button className="ml-auto font-sans" size="sm" variant="ghost" aria-label={`Picture shape: ${aspect}`} title="Shape of the picture" />}>
            <Ratio /> {label(aspect)} <ChevronDown className="text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-32">
            <DropdownMenuRadioGroup value={aspect} onValueChange={(v) => store.getState().patch({ aspect: v as Aspect })}>
              {ASPECTS.map((a) => (
                <DropdownMenuRadioItem key={a} value={a} closeOnClick>
                  {label(a)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div ref={host} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden" />
    </>
  )
}
