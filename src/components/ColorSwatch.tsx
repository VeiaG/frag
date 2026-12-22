import { useState } from 'react'
import { fromHex, toHex, type Color } from '@/lib/color'
import { ColorPicker } from './ColorPicker'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

/** Keeps the exact picked color: the rounded one would make the picker's hue jump. */
export function Picker({ color, alpha: first, onChange }: { color: Color; alpha?: number; onChange: (c: Color, alpha?: number) => void }) {
  const [hex, setHex] = useState(() => toHex(color))
  const [alpha, setAlpha] = useState(first)
  // Moving only the opacity leaves the numbers of the color as they were written.
  const [exact, setExact] = useState(color)
  return (
    <ColorPicker
      value={hex}
      onChange={(h) => {
        const next = fromHex(h)
        setHex(h)
        setExact(next)
        onChange(next, alpha)
      }}
      alpha={alpha}
      onAlpha={(a) => {
        setAlpha(a)
        onChange(exact, a)
      }}
    />
  )
}

/** A named color that opens the picker. */
export function ColorSwatch({ name, color, onChange }: { name: string; color: Color; onChange: (c: Color) => void }) {
  return (
    <Popover>
      <PopoverTrigger className="flex cursor-pointer items-center gap-2 font-mono text-xs" aria-label={`Color ${name}`}>
        {name} <span className="h-5 w-9 rounded border" style={{ background: toHex(color) }} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto">
        <Picker color={color} onChange={onChange} />
      </PopoverContent>
    </Popover>
  )
}
