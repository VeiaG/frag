// Which document is open, the saved list, and the address bar:
// / is the list, /1d/<id> and /2d/<id> a file in the editor.

import { toast } from 'sonner'
import { create } from 'zustand'
import { copyName, deserialize, newDoc, serialize, type Kind, type SDoc } from '@/playground/doc'
import { createPlaygroundStore, type PlaygroundStore } from '@/playground/store'
import { deleteRecord, getRecord, listRecords, putRecord, type DocRecord } from './db'
import { download, fromBackup, toBackup } from './backup'
import { decodeShare, encodeShare } from './share'

export type Rec = DocRecord<SDoc>

interface Session {
  /** null until the first file has loaded. */
  screen: 'files' | 'editor' | null
  open: { id: string; name: string; kind: Kind; store: PlaygroundStore } | null
  /** Every saved document of both kinds, most recently edited first. */
  list: Rec[]
}

export const useSession = create<Session>(() => ({ screen: null, open: null, list: [] }))

export const docPath = (r: Rec) => `/${r.data.k}/${r.id}`

const newId = () => crypto.randomUUID().slice(0, 13).replace('-', '')
const names = () => useSession.getState().list.map((r) => r.name)

function freeName(base: string): string {
  const taken = names()
  return taken.includes(base) ? copyName(base, taken) : base
}

async function refresh() {
  useSession.setState({ list: await listRecords<SDoc>() })
}

function failed(e: unknown) {
  console.error(e)
  toast.error("Couldn't save in this browser. Copy your code somewhere safe.", { id: 'save-failed' })
}

async function add(name: string, data: SDoc, times?: Pick<Rec, 'createdAt' | 'updatedAt'>): Promise<Rec> {
  const now = Date.now()
  const rec: Rec = { id: newId(), name, createdAt: now, updatedAt: now, ...(times && { createdAt: times.createdAt, updatedAt: times.updatedAt }), data }
  await putRecord(rec)
  await refresh()
  return rec
}

// ── autosave ──

let current: { rec: Rec; saved: string } | null = null
let unsubscribe = () => {}
let timer = 0

export async function flush() {
  clearTimeout(timer)
  timer = 0
  const { open } = useSession.getState()
  if (!current || !open || open.id !== current.rec.id) return
  const data = serialize(open.store.getState())
  const json = JSON.stringify([open.name, data])
  if (json === current.saved) return
  current.saved = json
  current.rec = { ...current.rec, name: open.name, data, updatedAt: Date.now() }
  try {
    await putRecord(current.rec)
    await refresh()
  } catch (e) {
    failed(e)
  }
}

/** At most one write per half second, also while a slider plays. */
function schedule() {
  timer ||= window.setTimeout(() => void flush(), 500)
}

// ── opening ──

async function show(rec: Rec, history: 'push' | 'replace' | 'none') {
  await flush()
  const doc = deserialize(rec.data) ?? newDoc(rec.data?.k === '1d' ? '1d' : '2d')
  unsubscribe()
  const store = createPlaygroundStore(doc)
  current = { rec, saved: JSON.stringify([rec.name, serialize(doc)]) }
  useSession.setState({ screen: 'editor', open: { id: rec.id, name: rec.name, kind: doc.kind, store } })
  unsubscribe = store.subscribe(schedule)
  document.title = `${rec.name} · Frag`
  const path = `/${doc.kind}/${rec.id}`
  if (history === 'push') window.scrollTo(0, 0)
  if (history !== 'none' && location.pathname + location.hash !== path) window.history[history === 'push' ? 'pushState' : 'replaceState'](null, '', path)
}

/** Leave the editor for the list. */
async function showFiles(push: boolean) {
  await flush()
  unsubscribe()
  current = null
  useSession.setState({ screen: 'files', open: null })
  document.title = 'Frag'
  if (push) window.history.pushState(null, '', '/')
}

async function route() {
  const share = /^#s=(.+)$/.exec(location.hash)
  if (share) {
    const s = await decodeShare(share[1])
    if (s) return show(await add(freeName(s.name), s.data), 'replace')
    toast.error("This link is damaged, so it can't be opened.")
  }
  const m = /^\/(1d|2d)(?:\/([\w-]+))?\/?$/.exec(location.pathname)
  if (m?.[2]) {
    const rec = await getRecord<SDoc>(m[2])
    if (rec) return show(rec, rec.data.k === m[1] ? 'none' : 'replace')
    toast.error('That file is not saved in this browser.')
  }
  if (location.pathname + location.hash !== '/') window.history.replaceState(null, '', '/')
  await showFiles(false)
}

export async function start() {
  await refresh()
  await route()
  window.addEventListener('popstate', () => void route())
  window.addEventListener('pagehide', () => void flush())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else void refresh()
  })
}

// ── what the menu does ──

const guard =
  <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
  (...args: A) =>
    void fn(...args).catch(failed)

export const openFiles = guard(() => showFiles(true))

export const openDoc = guard(async (id: string) => {
  await flush()
  const rec = await getRecord<SDoc>(id)
  if (rec) await show(rec, 'push')
})

export const createDoc = guard(async (kind: Kind) => {
  await flush()
  await show(await add(freeName('Untitled'), serialize(newDoc(kind))), 'push')
})

/** Copy a document; with `open`, continue in the copy while the original stays as it is. */
export const duplicateDoc = guard(async (id: string, open: boolean) => {
  await flush()
  const rec = await getRecord<SDoc>(id)
  if (!rec) return
  const copy = await add(copyName(rec.name, names()), rec.data)
  if (!open) return void toast(`Duplicated “${rec.name}”`)
  await show(copy, 'push')
  toast(`Now editing “${copy.name}”`, { description: `“${rec.name}” is kept as it was.` })
})

export const renameDoc = guard(async (id: string, to: string) => {
  const name = to.trim().slice(0, 100)
  if (!name) return
  const { open } = useSession.getState()
  if (open?.id === id) {
    useSession.setState({ open: { ...open, name } })
    document.title = `${name} · Frag`
    await flush()
    return
  }
  const rec = await getRecord<SDoc>(id)
  if (!rec) return
  await putRecord({ ...rec, name })
  await refresh()
})

export const deleteDoc = guard(async (id: string) => {
  await flush()
  const rec = await getRecord<SDoc>(id)
  if (!rec) return
  const wasOpen = current?.rec.id === id
  // Leaving first: nothing may autosave it back.
  if (wasOpen) await showFiles(true)
  await deleteRecord(id)
  await refresh()
  toast(`Deleted “${rec.name}”`, {
    action: {
      label: 'Undo',
      onClick: guard(async () => {
        await putRecord(rec)
        await refresh()
      }),
    },
  })
})

/** Save one file, or everything, as JSON. */
export const exportDocs = guard(async (id?: string) => {
  await flush()
  const recs = useSession.getState().list.filter((r) => !id || r.id === id)
  if (!recs.length) return
  const name = id ? recs[0].name.replace(/[\\/:*?"<>|]/g, '_') : `frag-${new Date().toISOString().slice(0, 10)}`
  download(`${name}.json`, toBackup(recs))
})

export const importDocs = guard(async (file: File) => {
  const files = fromBackup(await file.text())
  if (!files?.length) {
    toast.error(`“${file.name}” is not a file exported from Frag.`)
    return
  }
  for (const f of files) await add(freeName(f.name), f.data, f)
  toast.success(`Imported ${files.length} ${files.length === 1 ? 'file' : 'files'}`)
})

export const shareDoc = guard(async () => {
  const { open } = useSession.getState()
  if (!open) return
  const url = `${location.origin}/${open.kind}#s=${await encodeShare({ name: open.name, data: serialize(open.store.getState()) })}`
  try {
    await navigator.clipboard.writeText(url)
    toast.success('Link copied', { description: 'It holds all the code. Whoever opens it gets their own copy.' })
  } catch {
    window.prompt('Copy this link:', url)
  }
})
