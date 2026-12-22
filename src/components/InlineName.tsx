import { useRef, useState } from 'react'
import { Input } from '@/components/ui/input'

/** Text field that commits on Enter or blur and cancels on Escape (onDone(null)). */
export function InlineName({ value, onDone, className }: { value: string; onDone: (v: string | null) => void; className?: string }) {
  const [text, setText] = useState(value)
  const done = useRef(false)
  const finish = (v: string | null) => {
    if (done.current) return
    done.current = true
    onDone(v)
  }
  return (
    <Input
      autoFocus
      aria-label="Name"
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(text)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(text)
        if (e.key === 'Escape') finish(null)
      }}
      className={className}
    />
  )
}
