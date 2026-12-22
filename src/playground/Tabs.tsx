import type { ReactNode } from 'react'
import { Image, Plus, Spline, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface Props {
  tabs: string[]
  /** null = the whole shader. */
  current: string | null
  onSelect: (name: string | null) => void
  onClose: (name: string) => void
  onAdd: () => void
}

/** Tabs like in a code editor: the whole shader first, then the functions opened from it. */
export function Tabs({ tabs, current, onSelect, onClose, onAdd }: Props) {
  return (
    <div className="flex h-9 shrink-0 items-stretch border-b bg-muted/30">
      <div role="tablist" aria-label="Open code" className="flex min-w-0 items-stretch overflow-x-auto [scrollbar-width:none]">
        <Tab selected={current === null} onSelect={() => onSelect(null)}>
          <Image className="size-3.5" /> Image
        </Tab>
        {tabs.map((name) => (
          <Tab key={name} selected={current === name} onSelect={() => onSelect(name)} onClose={() => onClose(name)} closeLabel={`Close ${name}`}>
            <Spline className="size-3.5" /> <span className="font-mono">{name}</span>
          </Tab>
        ))}
      </div>
      <Button className="mx-1 self-center" size="icon-xs" variant="ghost" aria-label="New function" title="New function in this shader" onClick={onAdd}>
        <Plus />
      </Button>
    </div>
  )
}

function Tab({ selected, onSelect, onClose, closeLabel, children }: { selected: boolean; onSelect: () => void; onClose?: () => void; closeLabel?: string; children: ReactNode }) {
  return (
    <div
      className={cn('group relative flex shrink-0 items-center border-r text-muted-foreground hover:text-foreground', selected && 'bg-background text-foreground after:absolute after:inset-x-0 after:top-0 after:h-0.5 after:bg-foreground')}
      onAuxClick={(e) => e.button === 1 && onClose?.()}
      // No scroll cursor on middle click.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
    >
      <button type="button" role="tab" aria-selected={selected} onClick={onSelect} className={cn('flex h-full items-center gap-1.5 pl-3 text-xs outline-none focus-visible:underline', onClose ? 'pr-1' : 'pr-3')}>
        {children}
      </button>
      {onClose ? (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className={cn('mr-1.5 rounded-sm p-0.5 opacity-0 group-hover:opacity-100 hover:bg-muted focus-visible:opacity-100', selected && 'opacity-100')}
        >
          <X className="size-3" />
        </button>
      ) : null}
    </div>
  )
}
