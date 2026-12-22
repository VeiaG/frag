import { useState } from 'react'
import { ChevronDown, Cloud, CloudUpload, Copy, Download, HardDriveDownload, Image, LayoutGrid, Pencil, Spline, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCloud } from '@/state/cloud'
import { createDoc, deleteDoc, duplicateDoc, exportDocs, moveDoc, openFiles, renameDoc, whereOf } from '@/state/session'
import { InlineName } from './InlineName'

/** The open file's name in the header; everything that isn't needed all the time is in its menu. */
export function FileMenu({ id, name }: { id: string; name: string }) {
  const [renaming, setRenaming] = useState(false)
  const signedIn = useCloud((s) => !!s.me)
  const cloud = whereOf(id) === 'cloud'
  if (renaming) {
    return (
      <InlineName
        value={name}
        className="h-7 max-w-60 text-sm font-semibold"
        onDone={(to) => {
          setRenaming(false)
          if (to !== null) renameDoc(id, to)
        }}
      />
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="max-w-72 min-w-0 font-semibold" />}>
        {cloud ? <Cloud className="text-muted-foreground" aria-label="In the cloud" /> : null}
        <span className="truncate">{name}</span>
        <ChevronDown className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onClick={() => openFiles()}>
          <LayoutGrid /> All files
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => createDoc('2d')}>
          <Image /> New shader
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => createDoc('1d')}>
          <Spline /> New standalone function
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem title="Keep this version and continue in a copy" onClick={() => duplicateDoc(id, true)}>
          <Copy /> Duplicate
          <DropdownMenuShortcut>Ctrl+Shift+S</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setRenaming(true)}>
          <Pencil /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportDocs(id)}>
          <Download /> Export to file
        </DropdownMenuItem>
        {signedIn ? (
          <DropdownMenuItem onClick={() => moveDoc(id, cloud ? 'browser' : 'cloud')}>
            {cloud ? <HardDriveDownload /> : <CloudUpload />} {cloud ? 'Move to this browser' : 'Move to the cloud'}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => deleteDoc(id)}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
