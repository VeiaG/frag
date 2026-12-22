import { Check, ChevronDown, CircleX } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { useSettings } from '@/state/settings'
import { useStore } from 'zustand'
import type { GlslError } from '@/glsl/errors'
import { usePg, usePlayground, type PlaygroundStore } from './store'

interface Props {
  /** A function's tab: the shader it belongs to. Its errors are in the list too. */
  shader?: PlaygroundStore
  onOpenShader?: (line: number, column: number) => void
}

/** The list of compiler errors under the editor: what the compiler said, what it means, and a fix when there is one. */
export function ErrorPanel({ shader, onOpenShader }: Props) {
  const { store } = usePlayground()
  const own = usePg((s) => s.errors)
  const all = useStore(shader ?? store, (s) => s.errors)
  const errors = shader ? [...own, ...elsewhere(all, own, store)] : own
  const kind = usePg((s) => s.kind)
  const open = useSettings((s) => s.problemsOpen)
  const count = errors.length
  return (
    <section aria-label="Problems" className="flex max-h-2/5 shrink-0 flex-col border-t">
      <button
        type="button"
        aria-expanded={open && count > 0}
        disabled={!count}
        onClick={() => useSettings.setState({ problemsOpen: !open })}
        className="flex h-8 shrink-0 items-center gap-2 px-3 text-xs text-muted-foreground outline-none enabled:hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {count ? <CircleX className="size-3.5 text-destructive" /> : <Check className="size-3.5" />}
        <span role="status">{count ? `${count} ${count === 1 ? 'problem' : 'problems'}` : 'No problems'}</span>
        {count ? <ChevronDown className={cn('ml-auto size-3.5 transition-transform', !open && 'rotate-180')} /> : null}
      </button>
      {open && count ? (
        <ul className="min-h-0 overflow-y-auto pb-1">
          {errors.map((e, i) => (
            <li key={i} className="flex items-start gap-2 pr-3 focus-within:bg-muted/60 hover:bg-muted/60">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-start gap-2 py-1 pl-3 text-left outline-none"
                onClick={() => (e.outside ? onOpenShader?.(e.line, e.from) : store.getState().goTo(e.line, e.from))}
              >
                <CircleX className="mt-[3px] size-3.5 shrink-0 text-destructive" />
                <span className="min-w-0 flex-1 text-xs leading-5">
                  <span className="font-mono break-words">{e.message}</span>{' '}
                  <span className="whitespace-nowrap text-muted-foreground">
                    {e.outside ? 'Image, ' : ''}Ln {e.line}
                  </span>
                  {e.hint ? <span className="block text-muted-foreground">{e.hint}</span> : null}
                </span>
              </button>
              {/* There are no sliders for the whole shader. */}
              {e.fix && !((kind === '2d' || e.outside) && e.fix.kind === 'uniform' && e.fix.slider) ? (
                <Button size="xs" variant="secondary" className="mt-0.5" onClick={() => store.getState().fix(e.fix!)}>
                  {e.fix.label}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** Errors of the shader that are not inside this function. The graph is compiled without main() and misses those. */
function elsewhere(all: GlslError[], own: GlslError[], store: PlaygroundStore): GlslError[] {
  const { around, code } = store.getState()
  if (!around) return []
  const first = around.before.split('\n').length
  const last = first + code.split('\n').length - 1
  return all
    .filter((e) => (e.line < first || e.line > last) && !own.some((o) => o.outside && o.line === e.line && o.message === e.message))
    .map((e) => ({ ...e, outside: true }))
}
