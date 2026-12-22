import type { ReactElement } from 'react'
import { Image, Plus, Spline } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { createDoc, type Where } from '@/state/session'

/** "New": a shader, or a function on its own. `button` is what opens it. */
export function NewMenu({ button, where }: { button: ReactElement; where?: Where }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={button}>
        <Plus /> New
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onClick={() => createDoc('2d', where)}>
          <Image /> Shader
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => createDoc('1d', where)}>
          <Spline /> Standalone function
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
