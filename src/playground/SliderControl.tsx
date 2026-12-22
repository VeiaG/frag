// Sliders of the uniforms, under the code.

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { NumberField } from './NumberField'
import { isSlider } from '@/glsl/scan'
import { shownUniforms, usePg, usePlayground } from './store'

const decimals = (step: number) => /\.(\d+)/.exec(String(step))?.[1].length ?? 0

export function SliderPanel() {
  const names = usePg((s) => shownUniforms(s).filter(isSlider).map((u) => u.name).join(' '))
  if (!names) return null
  return (
    <div className="max-h-2/5 shrink-0 overflow-y-auto border-t px-3 py-1.5">
      {names.split(' ').map((n) => (
        <SliderControl key={n} name={n} />
      ))}
    </div>
  )
}

function SliderControl({ name }: { name: string }) {
  const { store } = usePlayground()
  const s = usePg((st) => st.sliders[name])
  const isInt = usePg((st) => st.scan.uniforms.find((u) => u.name === name)?.type === 'int')
  const [playing, setPlaying] = useState(false)
  // The exact position while playing: the stored value is rounded.
  const exact = useRef(0)

  // Ping-pong across [min, max], about 4 seconds one way.
  useEffect(() => {
    if (!playing) return
    let dir = 1
    let last = performance.now()
    exact.current = store.getState().sliders[name]?.value ?? 0
    let raf = requestAnimationFrame(function tick(now: number) {
      raf = requestAnimationFrame(tick)
      const cur = store.getState().sliders[name]
      if (!cur) return
      const span = cur.max - cur.min
      let next = exact.current + (dir * span * (now - last)) / 4000
      last = now
      if (next >= cur.max) {
        next = cur.max
        dir = -1
      } else if (next <= cur.min) {
        next = cur.min
        dir = 1
      }
      exact.current = next
      store.getState().setSlider(name, { value: isInt ? Math.round(next) : Number(next.toFixed(4)) })
    })
    return () => cancelAnimationFrame(raf)
  }, [playing, name, isInt, store])

  if (!s) return null
  const set = store.getState().setSlider
  const whole = (v: number) => (isInt ? Math.round(v) : v)
  return (
    <div className="flex h-9 items-center gap-1.5">
      <span className="w-16 shrink-0 truncate font-mono text-sm" title={name}>
        {name}
      </span>
      <Button variant="ghost" size="icon-xs" aria-label={playing ? `Pause ${name}` : `Play ${name}`} onClick={() => setPlaying((p) => !p)}>
        {playing ? <Pause /> : <Play />}
      </Button>
      <NumberField label={`${name} minimum`} value={s.min} onCommit={(v) => whole(v) < s.max && set(name, { min: whole(v), value: Math.max(whole(v), s.value) })} />
      <Slider
        className="flex-1"
        aria-label={name}
        min={s.min}
        max={s.max}
        step={s.step}
        value={Math.min(s.max, Math.max(s.min, s.value))}
        onValueChange={(v) => {
          setPlaying(false)
          set(name, { value: whole(Number((Array.isArray(v) ? v[0] : (v as number)).toFixed(Math.max(decimals(s.step), decimals(s.min))))) })
        }}
      />
      <NumberField label={`${name} maximum`} value={s.max} onCommit={(v) => whole(v) > s.min && set(name, { max: whole(v), value: Math.min(whole(v), s.value) })} />
      <NumberField
        label={`${name} value`}
        strong
        value={s.value}
        onCommit={(v) => {
          setPlaying(false)
          set(name, { value: whole(v), min: Math.min(s.min, whole(v)), max: Math.max(s.max, whole(v)) })
        }}
      />
      <span className="text-[10px] text-muted-foreground">step</span>
      <NumberField label={`${name} step`} value={s.step} onCommit={(v) => v > 0 && set(name, { step: isInt ? Math.max(1, Math.round(v)) : v })} />
    </div>
  )
}
