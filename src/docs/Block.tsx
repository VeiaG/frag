// Live blocks for the pages: <Curve>, <Time> and <Steps>.

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import { ExternalLink, Pause, Play, RotateCcw } from 'lucide-react'
import { ColorSwatch } from '@/components/ColorSwatch'
import type { Color } from '@/lib/color'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { GlslError } from '@/glsl/errors'
import { colorize } from '@/glsl/grammar'
import { Clock } from '@/playground/clock'
import { serialize, type Doc } from '@/playground/doc'
import { chosenTheme, useSettings } from '@/state/settings'
import { encodeShare } from '@/state/share'
import { isExpression, moves, toDoc, toSliders, type BlockState, type Knobs } from './expression'
import { BlockPlot, INSET, type PlotInput } from './BlockPlot'

/** Two waves of sin, and close to 12 seconds. */
const TIME_SPAN = 12.566
const HEIGHT: [number, number] = [-1.2, 1.2]

function newClock() {
  const clock = new Clock()
  clock.playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  return clock
}

const useMode = (): 'dark' | 'light' => (useTheme().resolvedTheme === 'light' ? 'light' : 'dark')

/** GLSL in the colors chosen for the editor. */
export function Code({ children }: { children: string }) {
  const mode = useMode()
  const theme = useSettings((s) => chosenTheme(s, mode))
  return colorize(children, theme).map((t, i) => (
    <span key={i} style={{ color: t.color, fontStyle: t.italic ? 'italic' : undefined }}>
      {t.text}
    </span>
  ))
}

export async function openInPlayground(name: string, file: Doc) {
  // Opened inside the click, or the browser would block it.
  const tab = window.open('', '_blank')
  const doc = { ...file, asScreen: useSettings.getState().docsAsScreen }
  const url = `${location.origin}/${doc.kind}#s=${await encodeShare({ name: name.slice(0, 60), data: serialize(doc) })}`
  if (!tab) return void window.open(url, '_blank', 'noopener')
  tab.opener = null
  tab.location.href = url
}

interface PlotProps {
  /** Only the strip and the curve, without numbers around them. */
  bare?: boolean
  input: Omit<PlotInput, 'theme' | 'asScreen' | 'bare'>
  clock: Clock
  onValue?: (v: number | null) => void
  onErrors?: (e: GlslError[]) => void
  className?: string
}

export function Plot({ bare, input, clock, onValue, onErrors, className }: PlotProps) {
  const theme = useMode()
  const asScreen = useSettings((s) => s.docsAsScreen)
  const host = useRef<HTMLDivElement>(null)
  const plot = useRef<BlockPlot | null>(null)
  const [failure, setFailure] = useState('')
  const latest = useRef({ input, bare, theme, asScreen, onValue, onErrors })
  useEffect(() => {
    latest.current = { input, bare, theme, asScreen, onValue, onErrors }
    plot.current?.set({ ...input, bare, theme, asScreen })
  })
  useEffect(() => {
    try {
      const l = latest.current
      const p = new BlockPlot(host.current!, clock, { ...l.input, bare: l.bare, theme: l.theme, asScreen: l.asScreen }, (v) => latest.current.onValue?.(v), (e) => latest.current.onErrors?.(e))
      plot.current = p
      return () => {
        plot.current = null
        p.dispose()
      }
    } catch (e) {
      setFailure((e as Error).message)
    }
  }, [clock])
  return (
    <div ref={host} role="img" aria-label={`Graph of ${input.expr}`} className={cn('relative', input.axis === 'u_time' && 'cursor-ew-resize', className)}>
      {failure ? <p className="p-3 text-xs text-destructive">{failure}</p> : null}
    </div>
  )
}

interface BlockProps {
  /** The expression to start with, without a semicolon. */
  expr: string
  knobs?: Knobs
  /** Colors the expression blends. It gives a color then. */
  colors?: Record<string, Color>
  /** The window of the graph. */
  x?: [number, number]
  y?: [number, number]
}

/** An expression along x, from the left edge of the screen to the right one. */
export const Curve = (p: BlockProps) => <Block axis="x" {...p} />

/** An expression along time, next to a small screen that shows the number of this very moment. */
export const Time = (p: BlockProps) => <Block axis="u_time" {...p} />

function Block({ axis, expr: first, knobs, colors: firstColors, x = axis === 'x' ? [0, 1] : [0, TIME_SPAN], y = HEIGHT }: BlockProps & { axis: BlockState['axis'] }) {
  const [clock] = useState(newClock)
  const [playing, setPlaying] = useState(clock.playing)
  const [expr, setExpr] = useState(first)
  const [colors, setColors] = useState(firstColors)
  const [sliders, setSliders] = useState(() => toSliders(knobs))
  const [errors, setErrors] = useState<GlslError[]>([])
  const [screen, setScreen] = useState<'brightness' | 'position'>('brightness')
  const lamp = useRef<HTMLDivElement>(null)

  const ok = isExpression(expr)
  // Half-typed nonsense never reaches the compiler: the last good graph stays.
  const [good, setGood] = useState(expr)
  if (ok && good !== expr) setGood(expr)
  const state: BlockState = { expr: good, axis, sliders, colors, x, y }
  const animated = axis === 'u_time' || moves(state)
  const edited = expr !== first || colors !== firstColors || Object.entries(toSliders(knobs)).some(([n, s]) => s.value !== sliders[n].value)
  const error = ok ? errors[0] : { message: 'Only one expression fits here', hint: 'The playground takes whole functions.' }

  // The usual advice is about lines and semicolons, and there are none here.
  const hint = error?.message.includes('syntax error') ? 'Something is unfinished: a bracket without a pair, or a missing number or sign.' : error?.hint

  const show = (v: number | null) => {
    const el = lamp.current
    if (!el || v === null) return
    if (screen === 'brightness') el.style.background = `rgb(${[v, v, v].map((c) => Math.round(Math.min(1, Math.max(0, c || 0)) * 255)).join(' ')})`
    else el.style.top = `${((y[1] - v) / (y[1] - y[0])) * 100}%`
  }

  return (
    <div className="mt-5 overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-1 border-b py-1.5 pr-1.5 pl-3">
        <Expression value={expr} onChange={setExpr} />
        {edited ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Reset"
            title="Back to how it was"
            onClick={() => {
              setExpr(first)
              setSliders(toSliders(knobs))
              setColors(firstColors)
            }}
          >
            <RotateCcw />
          </Button>
        ) : null}
        {animated ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={playing ? 'Pause time' : 'Play time'}
            onClick={() => {
              clock.playing = !playing
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-xs" aria-label="Open in playground" title="Open in playground" disabled={!ok || errors.length > 0} onClick={() => void openInPlayground(good, toDoc(state))}>
          <ExternalLink />
        </Button>
      </div>

      <div className="flex bg-background">
        <Plot input={state} clock={clock} onValue={show} onErrors={setErrors} className="h-52 min-w-0 flex-1" />
        {axis === 'u_time' ? (
          <div className="flex w-32 shrink-0 flex-col pr-3" style={{ paddingTop: INSET.top }}>
            <div className="relative flex-1 overflow-hidden rounded-md border bg-black" aria-hidden>
              {screen === 'brightness' ? (
                <div key="b" ref={lamp} className="absolute inset-0" />
              ) : (
                <div key="p" ref={lamp} className="absolute left-1/2 size-4 -translate-1/2 rounded-full bg-white" />
              )}
            </div>
            <div className="flex items-center" style={{ height: INSET.bottom + 12 }}>
              <ToggleGroup aria-label="Use the number as" size="sm" spacing={0} value={[screen]} onValueChange={(v: unknown[]) => v[0] && setScreen(v[0] as typeof screen)} className="w-full">
                <ToggleGroupItem value="brightness" title="Use the number as brightness" className="h-6 flex-1 px-1 text-[11px]">
                  Light
                </ToggleGroupItem>
                <ToggleGroupItem value="position" title="Use the number as height" className="h-6 flex-1 px-1 text-[11px]">
                  Height
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="status" className="border-t px-3 py-2 text-xs leading-5">
          <span className="font-mono text-destructive">{error.message}</span>
          {hint ? <span className="block text-muted-foreground">{hint}</span> : null}
        </p>
      ) : null}
      {colors && Object.keys(colors).length ? (
        <div className="flex gap-5 border-t px-3 py-2">
          {Object.entries(colors).map(([name, c]) => (
            <ColorSwatch key={name} name={name} color={c} onChange={(next) => setColors((all) => ({ ...all, [name]: next }))} />
          ))}
        </div>
      ) : null}
      {Object.keys(sliders).length ? (
        <div className="border-t px-3 py-1.5">
          {Object.entries(sliders).map(([name, s]) => (
            <div key={name} className="flex h-8 items-center gap-3 font-mono text-xs">
              <span className="w-14 shrink-0">{name}</span>
              <Slider
                className="flex-1"
                aria-label={name}
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.value}
                onValueChange={(v) => {
                  const value = Number((Array.isArray(v) ? v[0] : (v as number)).toFixed(3))
                  setSliders((all) => ({ ...all, [name]: { ...all[name], value } }))
                }}
              />
              <span className="w-10 text-right text-muted-foreground">{s.value.toFixed(s.step < 0.1 ? 2 : 1)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** A one-line field with highlighted text: the letters of the input itself are invisible. */
export function Expression({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
      <div className="grid w-max min-w-full font-mono text-sm leading-6 whitespace-pre">
        <span aria-hidden className="pointer-events-none pr-4 [grid-area:1/1]">
          <Code>{value || ' '}</Code>
        </span>
        <input
          aria-label="Expression"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 bg-transparent text-transparent caret-foreground outline-none [grid-area:1/1]"
        />
      </div>
    </div>
  )
}

/** The same number after each step, side by side and in sync. */
export function Steps({ of, axis = 'u_time', x = axis === 'x' ? [0, 1] : [0, TIME_SPAN], y = HEIGHT }: { of: [expr: string, note: string][]; axis?: BlockState['axis']; x?: [number, number]; y?: [number, number] }) {
  const [clock] = useState(newClock)
  return (
    <ol className="mt-5 grid gap-3 sm:grid-cols-3">
      {of.map(([expr, note]) => (
        <Step key={expr} expr={expr} note={note} axis={axis} clock={clock} x={x} y={y} />
      ))}
    </ol>
  )
}

function Step({ expr, note, axis, clock, x, y }: { expr: string; note: string; clock: Clock } & Pick<BlockState, 'axis' | 'x' | 'y'>) {
  const lamp = useRef<HTMLSpanElement>(null)
  return (
    <li className="row-span-3 grid grid-rows-subgrid gap-y-0 overflow-hidden rounded-xl border bg-background">
      <div className="flex items-center gap-2 border-b bg-card px-3 py-2 font-mono text-xs">
        <span className="min-w-0 flex-1">
          <Code>{expr}</Code>
        </span>
        {axis === 'u_time' ? <span ref={lamp} aria-hidden className="size-4 shrink-0 rounded-sm border" /> : null}
      </div>
      <Plot
        input={{ expr, axis, sliders: {}, x, y }}
        clock={clock}
        className="h-36"
        onValue={(v) => {
          const c = Math.round(Math.min(1, Math.max(0, v || 0)) * 255)
          if (lamp.current) lamp.current.style.background = `rgb(${c} ${c} ${c})`
        }}
      />
      <p className="px-3 pb-2.5 text-xs leading-5 text-muted-foreground">{note}</p>
    </li>
  )
}
