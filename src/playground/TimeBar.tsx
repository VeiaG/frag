import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { NumberField } from './NumberField'
import { shownUniforms, usePg, usePlayground } from './store'

/** Play, stop and scrub u_time. Shown only when the code uses it. */
export function TimeBar() {
  const { store, clock } = usePlayground()
  const used = usePg((s) => shownUniforms(s).some((u) => u.name === 'u_time'))
  const max = usePg((s) => s.timeMax)
  const [playing, setPlaying] = useState(clock.playing)
  const [time, setTime] = useState(clock.time)

  useEffect(() => {
    if (!used) return
    let raf = requestAnimationFrame(function tick() {
      raf = requestAnimationFrame(tick)
      setTime(clock.time)
    })
    return () => cancelAnimationFrame(raf)
  }, [used, clock])

  if (!used) return null
  const play = (on: boolean) => {
    clock.playing = on
    setPlaying(on)
  }
  const jump = (t: number) => {
    clock.time = t
    setTime(t)
  }
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-t px-3">
      <Button variant="ghost" size="icon-sm" aria-label={playing ? 'Pause time' : 'Play time'} onClick={() => play(!playing)}>
        {playing ? <Pause /> : <Play />}
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Back to 0" title="Back to 0" onClick={() => jump(0)}>
        <RotateCcw />
      </Button>
      <span className="w-32 font-mono text-xs whitespace-nowrap">
        <span className="text-muted-foreground">u_time</span> {time.toFixed(2)}
      </span>
      <Slider
        className="flex-1"
        aria-label="u_time"
        min={0}
        max={max}
        step={0.01}
        value={Math.min(time, max)}
        onValueChange={(v) => {
          play(false)
          jump(Array.isArray(v) ? v[0] : (v as number))
        }}
      />
      <NumberField label="Slider end, seconds" value={max} onCommit={(v) => v > 0 && store.getState().patch({ timeMax: v })} />
    </div>
  )
}
