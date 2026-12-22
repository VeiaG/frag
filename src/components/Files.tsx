// The start screen (/app): everything saved in this browser and in the cloud, as cards with pictures.

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Cloud, CloudUpload, Copy, Download, ExternalLink, HardDrive, HardDriveDownload, Image, MoreHorizontal, Pencil, Search, Spline, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { thumbnail } from '@/gpu/thumbnail'
import { ago } from '@/lib/format'
import { useCloud } from '@/state/cloud'
import { hasCrashed, markCrashed } from '@/state/crash'
import { deleteDoc, docPath, duplicateDoc, exportDocs, importDocs, moveAll, moveDoc, openDoc, renameDoc, useSession, whereOf, type Rec, type Where } from '@/state/session'
import { Header, PageLink } from './Header'
import { InlineName } from './InlineName'
import { NewMenu } from './NewMenu'

type Sort = 'recent' | 'name'
type Filter = 'all' | Where

export function Files() {
  const list = useSession((s) => s.list)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const [chosen, setFilter] = useState<Filter>('all')
  const { me, loading } = useCloud()
  // Signed out, there is nothing to choose from.
  const filter = me ? chosen : 'all'
  const picker = useRef<HTMLInputElement>(null)

  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const hits = list.filter((r) => (filter === 'all' || whereOf(r.id) === filter) && (!q || r.name.toLowerCase().includes(q) || r.data.c.toLowerCase().includes(q)))
    return sort === 'name' ? [...hits].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) : hits
  }, [list, q, sort, filter])
  const local = list.filter((r) => whereOf(r.id) === 'browser').length

  return (
    <div className="min-h-dvh">
      <Header />

      <main className="mx-auto max-w-6xl px-8 pt-10 pb-24">
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h1 className="text-2xl font-semibold tracking-tight">Your files</h1>
            <p className="mt-1 flex items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <HardDrive className="size-3.5" /> {local} in this browser
              </span>
              {me ? (
                <span className="flex items-center gap-1.5">
                  <Cloud className="size-3.5" /> {list.length - local}
                  {me.fileLimit === null ? '' : ` of ${me.fileLimit}`} in the cloud
                </span>
              ) : loading ? null : (
                <PageLink to="login" className="flex items-center gap-1.5 underline-offset-2 hover:text-foreground hover:underline">
                  <Cloud className="size-3.5" /> Sign in for cloud files
                </PageLink>
              )}
            </p>
          </div>
          {me ? (
            <ToggleGroup variant="outline" size="sm" spacing={0} value={[filter]} onValueChange={(v: unknown[]) => v[0] && setFilter(v[0] as Filter)} className="h-8">
              <ToggleGroupItem value="all" className="h-8 px-2.5 text-xs">
                All
              </ToggleGroupItem>
              <ToggleGroupItem value="browser" className="h-8 px-2.5 text-xs">
                <HardDrive /> Browser
              </ToggleGroupItem>
              <ToggleGroupItem value="cloud" className="h-8 px-2.5 text-xs">
                <Cloud /> Cloud
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search names and code" aria-label="Search" className="pl-8" />
          </div>
          <ToggleGroup variant="outline" size="sm" spacing={0} value={[sort]} onValueChange={(v: unknown[]) => v[0] && setSort(v[0] as Sort)} className="h-8">
            <ToggleGroupItem value="recent" className="h-8 px-2.5 text-xs">
              Recent
            </ToggleGroupItem>
            <ToggleGroupItem value="name" className="h-8 px-2.5 text-xs">
              A–Z
            </ToggleGroupItem>
          </ToggleGroup>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More" />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => picker.current?.click()}>
                <Upload /> Import from file…
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportDocs()}>
                <Download /> Export everything
              </DropdownMenuItem>
              {me && local ? (
                <DropdownMenuItem onClick={() => void moveAll('cloud')}>
                  <CloudUpload /> Move all to the cloud
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          <NewMenu button={<Button />} where={filter === 'cloud' ? 'cloud' : 'browser'} />
        </div>

        {loading ? null : shown.length ? (
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((r) => (
              <Card key={r.id} rec={r} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">{q ? `Nothing matches “${query.trim()}”.` : filter === 'cloud' ? 'No cloud files yet. Press New, or move one here from its ⋯ menu.' : 'Nothing here yet. Press New to start.'}</p>
        )}
      </main>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) importDocs(f)
        }}
      />
    </div>
  )
}

const Card = memo(function Card({ rec }: { rec: Rec }) {
  const [renaming, setRenaming] = useState(false)
  const shader = rec.data.k === '2d'
  const cloud = whereOf(rec.id) === 'cloud'
  const rename = () => setRenaming(true)
  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger render={<div />} className="group flex flex-col overflow-hidden rounded-xl border bg-card transition focus-within:border-foreground/25 hover:border-foreground/25">
          <a
            href={docPath(rec)}
            aria-label={`Open ${rec.name}`}
            className="block aspect-[16/10] overflow-hidden border-b bg-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            onClick={(e) => {
              if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              openDoc(rec.id)
            }}
          >
            <Thumb rec={rec} />
          </a>
          <div className="flex items-center gap-2 py-2 pr-1.5 pl-3">
            <div className="min-w-0 flex-1">
              {renaming ? (
                <InlineName
                  value={rec.name}
                  className="h-7 text-sm font-medium"
                  onDone={(name) => {
                    setRenaming(false)
                    if (name !== null) renameDoc(rec.id, name)
                  }}
                />
              ) : (
                <div className="truncate text-sm font-medium" title={rec.name} onDoubleClick={rename}>
                  {rec.name}
                </div>
              )}
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                {shader ? <Image className="size-3" /> : <Spline className="size-3" />}
                {shader ? 'Shader' : 'Function'} · {ago(rec.updatedAt)}
                {cloud ? <Cloud className="ml-1 size-3" aria-label="In the cloud" /> : null}
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${rec.name}`} className="shrink-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100" />}
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <CardMenu kind="dropdown" rec={rec} onRename={rename} />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          <CardMenu kind="context" rec={rec} onRename={rename} />
        </ContextMenuContent>
      </ContextMenu>
    </li>
  )
})

const MENU = {
  dropdown: { Item: DropdownMenuItem, Separator: DropdownMenuSeparator },
  context: { Item: ContextMenuItem, Separator: ContextMenuSeparator },
}

/** The ⋯ button and the right click show the same items. */
function CardMenu({ kind, rec, onRename }: { kind: keyof typeof MENU; rec: Rec; onRename: () => void }) {
  const { Item, Separator } = MENU[kind]
  const signedIn = useCloud((s) => !!s.me)
  const cloud = whereOf(rec.id) === 'cloud'
  return (
    <>
      <Item onClick={() => openDoc(rec.id)}>
        <ArrowUpRight /> Open
      </Item>
      <Item onClick={() => window.open(docPath(rec), '_blank')}>
        <ExternalLink /> Open in new tab
      </Item>
      <Separator />
      <Item onClick={onRename}>
        <Pencil /> Rename
      </Item>
      <Item onClick={() => duplicateDoc(rec.id, false)}>
        <Copy /> Duplicate
      </Item>
      <Item onClick={() => exportDocs(rec.id)}>
        <Download /> Export to file
      </Item>
      {signedIn ? (
        <Item onClick={() => moveDoc(rec.id, cloud ? 'browser' : 'cloud')}>
          {cloud ? <HardDriveDownload /> : <CloudUpload />} {cloud ? 'Move to this browser' : 'Move to the cloud'}
        </Item>
      ) : null}
      <Separator />
      <Item variant="destructive" onClick={() => deleteDoc(rec.id)}>
        <Trash2 /> Delete
      </Item>
    </>
  )
}

/** The picture, or the code itself when it doesn't compile. */
function Thumb({ rec }: { rec: Rec }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        seen.disconnect()
        if (hasCrashed(rec.id)) return setUrl(null)
        void thumbnail(rec, () => alive, () => markCrashed(rec.id)).then((u) => alive && setUrl(u))
      },
      { rootMargin: '200px' },
    )
    seen.observe(host.current!)
    return () => {
      alive = false
      seen.disconnect()
    }
  }, [rec])

  return (
    <div ref={host} className="size-full">
      {url ? (
        <img src={url} alt="" className="size-full object-cover" draggable={false} />
      ) : url === null ? (
        <pre className="p-3 font-mono text-[9px] leading-3.5 text-muted-foreground">{rec.data.c.slice(0, 800)}</pre>
      ) : null}
    </div>
  )
}
