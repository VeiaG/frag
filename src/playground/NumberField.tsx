import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

/** Small numeric field that commits on Enter or blur. */
export function NumberField({ value, onCommit, label, strong }: { value: number; onCommit: (v: number) => void; label: string; strong?: boolean }) {
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!editing) setText(String(value))
  }, [value, editing])
  return (
    <input
      aria-label={label}
      title={label}
      className={cn(
        'w-11 shrink-0 rounded-sm bg-transparent px-1 py-0.5 text-center font-mono text-[11px] text-muted-foreground outline-none hover:bg-muted focus:bg-muted focus:text-foreground',
        strong && 'w-13 bg-muted/60 text-foreground',
      )}
      value={text}
      onFocus={(e) => {
        setEditing(true)
        e.target.select()
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setEditing(false)
        const v = Number(text.replace(',', '.'))
        if (text.trim() !== '' && Number.isFinite(v) && v !== value) onCommit(v)
        setText(String(value))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setText(String(value))
      }}
    />
  )
}
