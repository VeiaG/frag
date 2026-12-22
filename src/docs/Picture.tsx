import { useEffect, useRef, useState } from 'react'
import { ExternalLink, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { drawShader, H, W } from '@/gpu/thumbnail'
import { cn } from '@/lib/utils'
import { Expression, openInPlayground } from './Block'
import { isExpression, pictureDoc } from './expression'

/** An expression over the whole screen. Point at it to see where a pixel is. */
export function Picture({ expr: first }: { expr: string }) {
  const [expr, setExpr] = useState(first)
  const [ok, setOk] = useState(true)
  const [at, setAt] = useState<[number, number] | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      const ctx = canvas.current?.getContext('2d')
      if (ctx) setOk(isExpression(expr) && drawShader(pictureDoc(expr), ctx))
    }, 120)
    return () => clearTimeout(timer)
  }, [expr])

  return (
    <div className="mt-5 overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-1 border-b py-1.5 pr-1.5 pl-3">
        <Expression value={expr} onChange={setExpr} />
        {expr !== first ? (
          <Button variant="ghost" size="icon-xs" aria-label="Reset" title="Back to how it was" onClick={() => setExpr(first)}>
            <RotateCcw />
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-xs" aria-label="Open in playground" title="Open in playground" disabled={!ok} onClick={() => void openInPlayground(expr, pictureDoc(expr))}>
          <ExternalLink />
        </Button>
      </div>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={`Picture of ${expr}`}
        className={cn('block aspect-[8/5] w-full cursor-crosshair', !ok && 'opacity-40')}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const cell = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n))) + 0.5
          setAt([cell((e.clientX - r.left) / r.width, W), cell(1 - (e.clientY - r.top) / r.height, H)])
        }}
        onPointerLeave={() => setAt(null)}
      />
      <p className={cn('border-t px-3 py-2 font-mono text-xs text-muted-foreground', !ok && 'text-destructive')}>
        {!ok ? 'This must be one expression that gives a vec3.' : at ? `gl_FragCoord ${at[0]}, ${at[1]} · uv ${(at[0] / W).toFixed(2)}, ${(at[1] / H).toFixed(2)}` : `${W} × ${H} pixels. Point at one.`}
      </p>
    </div>
  )
}
