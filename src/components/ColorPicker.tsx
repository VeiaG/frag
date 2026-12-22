import { useEffect, useRef, useState } from 'react'

// ── color math: hex ⇄ HSV (h in degrees, s and v in 0…1) ──

interface HSV {
  h: number
  s: number
  v: number
}

function hexToHsv(hex: string): HSV {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max }
}

function hsvToHex({ h, s, v }: HSV): string {
  const f = (k: number) => {
    const x = (k + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(x, 4 - x, 1))
  }
  return '#' + [f(5), f(3), f(1)].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')
}

const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s)

/** Track a pointer drag over an element, reporting the position as fractions 0…1. */
function useDrag(onMove: (x: number, y: number) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(onMove)
  useEffect(() => {
    cb.current = onMove
  })
  const handle = (e: React.PointerEvent) => {
    const el = ref.current!
    const update = (ev: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      cb.current(
        Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)),
        Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)),
      )
    }
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    update(e)
    const move = (ev: PointerEvent) => update(ev)
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  return { ref, onPointerDown: handle }
}

interface Props {
  value: string
  onChange: (hex: string) => void
  /** 0…1. Without it there is no opacity bar. */
  alpha?: number
  onAlpha?: (alpha: number) => void
}

/** A checkerboard: what shows through a transparent color. */
export const CHECKER = 'repeating-conic-gradient(#999 0 25%, #fff 0 50%) 0 0 / 8px 8px'

/** Saturation/value square + hue bar + opacity bar + hex field. Calls onChange live while dragging. */
export function ColorPicker({ value, onChange, alpha, onAlpha }: Props) {
  // Keep HSV locally so the hue survives when saturation or value hits 0.
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [hex, setHex] = useState(value)
  const last = useRef(value)

  useEffect(() => {
    if (value.toLowerCase() === last.current.toLowerCase()) return
    last.current = value
    setHsv(hexToHsv(value))
    setHex(value)
  }, [value])

  const emit = (next: HSV) => {
    setHsv(next)
    const h = hsvToHex(next)
    last.current = h
    setHex(h)
    onChange(h)
  }
  const pickHex = (h: string) => {
    last.current = h
    setHsv(hexToHsv(h))
    setHex(h)
    onChange(h)
  }

  const sv = useDrag((x, y) => emit({ ...hsv, s: x, v: 1 - y }))
  const hue = useDrag((x) => emit({ ...hsv, h: x * 360 }))
  const opacity = useDrag((x) => onAlpha?.(Math.round(x * 100) / 100))

  return (
    <div className="flex w-56 flex-col gap-2.5" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
      <div
        {...sv}
        className="relative h-28 w-full cursor-crosshair touch-none rounded-md"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${hsv.h} 100% 50%)`,
        }}
      >
        <div
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }}
        />
      </div>

      <div
        {...hue}
        className="relative h-3 w-full cursor-pointer touch-none rounded-full"
        style={{ background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
      >
        <div
          className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }}
        />
      </div>

      {alpha === undefined ? null : (
        <div
          {...opacity}
          role="slider"
          tabIndex={0}
          aria-label="Opacity"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={alpha}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01 }[e.key]
            if (step) onAlpha?.(Math.round(Math.min(1, Math.max(0, alpha + step)) * 100) / 100)
          }}
          className="relative h-3 w-full cursor-pointer touch-none rounded-full"
          style={{ background: `linear-gradient(to right, transparent, ${value}), ${CHECKER}` }}
        >
          <div
            className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
            style={{ left: `${alpha * 100}%` }}
          />
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="size-6 shrink-0 rounded-md border border-border" style={{ background: value }} />
        <input
          value={hex}
          spellCheck={false}
          onChange={(e) => {
            const t = e.target.value.trim()
            setHex(t)
            const full = t.startsWith('#') ? t : `#${t}`
            if (isHex(full)) pickHex(full.toLowerCase())
          }}
          onBlur={() => setHex(value)}
          className="h-7 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 font-mono text-xs uppercase outline-none focus:border-ring"
        />
        {alpha === undefined ? null : <span className="w-9 text-right font-mono text-xs text-muted-foreground">{Math.round(alpha * 100)}%</span>}
      </div>
    </div>
  )
}
