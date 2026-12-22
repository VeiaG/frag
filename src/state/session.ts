// Which document is open, the saved list, and the address bar:
// /app is the list, /1d/<id> and /2d/<id> a file in the editor, /login, /account and /admin
// the account. Files live in this browser (IndexedDB) or, for signed-in people, in the cloud.

import { toast } from 'sonner'
import { create } from 'zustand'
import { copyName, deserialize, newDoc, serialize, type Kind, type SDoc } from '@/playground/doc'
import { createPlaygroundStore, type PlaygroundStore } from '@/playground/store'
import { download, fromBackup, toBackup } from './backup'
import { CloudError, createCloud, deleteCloud, getCloud, isCloudId, refreshCloud, updateCloud, useCloud } from './cloud'
import { deleteRecord, getRecord, listRecords, putRecord, type DocRecord } from './db'
import { decodeShare, encodeShare } from './share'
import { markUsed } from './used'

/** `version` is there for cloud files. */
export type Rec = DocRecord<SDoc> & { version?: number }
export type Where = 'browser' | 'cloud'

const ACCOUNT = ['login', 'account', 'admin'] as const
type AccountScreen = (typeof ACCOUNT)[number]

interface Session {
  /** null until the first file has loaded. */
  screen: 'files' | 'editor' | AccountScreen | null
  /** `rev` changes when the same file is replaced by its newer version. */
  open: { id: string; rev: number; name: string; kind: Kind; store: PlaygroundStore } | null
  /** Every saved document, here and in the cloud, most recently edited first. */
  list: Rec[]
}

export const useSession = create<Session>(() => ({ screen: null, open: null, list: [] }))

export const docPath = (r: Rec) => `/${r.data.k}/${r.id}`
export const whereOf = (id: string): Where => (isCloudId(id) ? 'cloud' : 'browser')

const newId = () => crypto.randomUUID().slice(0, 13).replace('-', '')
const names = () => useSession.getState().list.map((r) => r.name)

function freeName(base: string): string {
  const taken = names()
  return taken.includes(base) ? copyName(base, taken) : base
}

let local: Rec[] = []
function merge() {
  const list = [...local, ...useCloud.getState().files].sort((a, b) => b.updatedAt - a.updatedAt)
  useSession.setState({ list })
  markUsed(list.length > 0)
}

async function refresh() {
  local = await listRecords<SDoc>()
  merge()
}

function failed(e: unknown) {
  if (e instanceof CloudError) return void toast.error(e.message)
  console.error(e)
  toast.error("Couldn't save in this browser. Copy your code somewhere safe.", { id: 'save-failed' })
}

async function read(id: string): Promise<Rec | undefined> {
  return isCloudId(id) ? getCloud(id) : getRecord<SDoc>(id)
}

async function add(name: string, data: SDoc, times?: Partial<Pick<Rec, 'createdAt' | 'updatedAt'>>, where: Where = 'browser'): Promise<Rec> {
  if (where === 'cloud') return createCloud(name, data, times?.createdAt)
  const now = Date.now()
  const rec: Rec = { id: newId(), name, createdAt: times?.createdAt ?? now, updatedAt: times?.updatedAt ?? now, data }
  await putRecord(rec)
  await refresh()
  return rec
}

const remove = async (id: string) => {
  if (isCloudId(id)) return deleteCloud(id)
  await deleteRecord(id)
  await refresh()
}

// ── autosave ──

let current: { rec: Rec; saved: string } | null = null
let unsubscribe = () => {}
let timer = 0
/** One save at a time: two at once would look to the server like two people. */
let saving: Promise<void> = Promise.resolve()
let saveFailed = false

const snapshot = (name: string, data: SDoc) => JSON.stringify([name, data])

/** What is on the screen and not saved yet. */
function unsaved() {
  const { open } = useSession.getState()
  if (!current || !open || open.id !== current.rec.id) return null
  const data = serialize(open.store.getState())
  const json = snapshot(open.name, data)
  return json === current.saved ? null : { name: open.name, data, json }
}

async function save() {
  clearTimeout(timer)
  timer = 0
  const next = unsaved()
  if (!next || !current) return
  const saved = current
  const { id } = saved.rec
  const rec: Rec = { ...saved.rec, name: next.name, data: next.data, updatedAt: Date.now() }
  try {
    if (isCloudId(id)) Object.assign(rec, await updateCloud(id, { name: next.name, data: next.data }, rec.version))
    else await putRecord(rec)
    saved.rec = rec
    saved.saved = next.json
    if (saveFailed && isCloudId(id)) toast.success('Saved again', { id: 'save-failed' })
    saveFailed = false
    if (!isCloudId(id)) await refresh()
  } catch (e) {
    if (!(e instanceof CloudError)) return failed(e)
    if (e.status === 409) return conflict(id).catch(failed)
    saveFailed = true
    toast.error('Not saved to the cloud', { id: 'save-failed', description: `${e.message} If you leave this file, your version is kept in this browser.` })
    // Worth another try only if it may pass on its own.
    if (e.status === 0 || e.status === 429 || e.status >= 500) timer ||= window.setTimeout(() => void flush(), 10_000)
  }
}

export function flush() {
  return (saving = saving.then(save))
}

/** The file was changed on another device: show that version, and keep this one next to it. */
async function conflict(id: string) {
  const mine = unsaved()
  if (!mine) return
  const latest = await getCloud(id)
  const copy = await add(copyName(mine.name, names()), mine.data)
  mount(latest, 'none')
  toast.warning('This file was changed somewhere else', { duration: 12_000, description: `You see that version now. Yours is kept in this browser as “${copy.name}”.` })
}

/** Save before the open file goes away. What the cloud doesn't take stays in this browser. */
async function leave() {
  await flush()
  const lost = unsaved()
  if (lost && current && isCloudId(current.rec.id)) {
    const copy = await add(copyName(lost.name, names()), lost.data)
    toast.warning('The cloud did not take your last changes', { id: 'save-failed', duration: 12_000, description: `They are kept in this browser as “${copy.name}”.` })
  }
  clearTimeout(timer)
  timer = 0
  saveFailed = false
  unsubscribe()
  current = null
}

/** At most one write per half second, also while a slider plays; less often over the network. */
function schedule() {
  timer ||= window.setTimeout(() => void flush(), current && isCloudId(current.rec.id) ? 1500 : 500)
}

// ── opening ──

type History = 'push' | 'replace' | 'none'

function setPath(path: string, history: History) {
  if (history !== 'none' && location.pathname + location.hash !== path) window.history[history === 'push' ? 'pushState' : 'replaceState'](null, '', path)
}

let revs = 0
/** Put a file on the screen. The one before it is saved already. */
function mount(rec: Rec, history: History) {
  const doc = deserialize(rec.data) ?? newDoc(rec.data?.k === '1d' ? '1d' : '2d')
  unsubscribe()
  clearTimeout(timer)
  timer = 0
  const store = createPlaygroundStore(doc)
  current = { rec, saved: snapshot(rec.name, serialize(doc)) }
  useSession.setState({ screen: 'editor', open: { id: rec.id, rev: ++revs, name: rec.name, kind: doc.kind, store } })
  unsubscribe = store.subscribe(schedule)
  document.title = `${rec.name} · Frag`
  if (history === 'push') window.scrollTo(0, 0)
  setPath(`/${doc.kind}/${rec.id}`, history)
}

async function show(rec: Rec, history: History) {
  await leave()
  mount(rec, history)
}

const TITLES = { files: 'Frag', login: 'Sign in · Frag', account: 'Account · Frag', admin: 'Admin · Frag' }

/** Leave the editor for the list or an account page. */
async function showScreen(screen: keyof typeof TITLES, history: History) {
  await leave()
  useSession.setState({ screen, open: null })
  document.title = TITLES[screen]
  if (history === 'push') window.scrollTo(0, 0)
  setPath(screen === 'files' ? '/app' : `/${screen}`, history)
}

async function route() {
  const share = /^#s=(.+)$/.exec(location.hash)
  if (share) {
    const s = await decodeShare(share[1])
    if (s) return show(await add(freeName(s.name), s.data), 'replace')
    toast.error("This link is damaged, so it can't be opened.")
  }
  const page = ACCOUNT.find((p) => location.pathname.replace(/\/+$/, '') === `/${p}`)
  if (page) return showScreen(page, 'none')
  const m = /^\/(1d|2d)(?:\/([\w-]+))?\/?$/.exec(location.pathname)
  if (m?.[2]) {
    try {
      const rec = await read(m[2])
      if (rec) return await show(rec, rec.data.k === m[1] ? 'none' : 'replace')
      toast.error('That file is not saved in this browser.')
    } catch (e) {
      if (!(e instanceof CloudError)) throw e
      toast.error(e.status === 401 ? 'Sign in to open this file.' : e.message)
      if (e.status === 401) return showScreen('login', 'replace')
    }
  }
  await showScreen('files', 'replace')
}

/** Back in the tab: the open cloud file may have been changed on another device meanwhile. */
async function catchUp() {
  await Promise.all([refresh(), refreshCloud()])
  await saving
  const id = current?.rec.id
  const newer = useCloud.getState().files.find((f) => f.id === id)
  if (!id || !newer || newer.version <= (current?.rec.version ?? 0) || unsaved()) return
  const latest = await getCloud(id)
  if (current?.rec.id !== id) return
  // Typed while it was loading: the next save finds the conflict and keeps both.
  if (!unsaved()) mount(latest, 'none')
}

export async function start() {
  await refresh()
  useCloud.subscribe((s, before) => s.files !== before.files && merge())
  await route()
  window.addEventListener('popstate', () => void route().catch(failed))
  window.addEventListener('pagehide', () => void flush())
  window.addEventListener('beforeunload', (e) => {
    if (saveFailed && unsaved()) e.preventDefault()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else void catchUp().catch(() => {})
  })
}

// ── what the menu does ──

const guard =
  <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
  (...args: A) =>
    void fn(...args).catch(failed)

export const openFiles = guard(() => showScreen('files', 'push'))
export const openPage = guard((page: AccountScreen) => showScreen(page, 'push'))
/** After signing in, or when a page isn't for this person. */
export const redirect = guard((to: 'files' | 'login') => showScreen(to, 'replace'))

export const openDoc = guard(async (id: string) => {
  await flush()
  const rec = await read(id)
  if (rec) await show(rec, 'push')
})

export const createDoc = guard(async (kind: Kind, where: Where = 'browser') => {
  await flush()
  await show(await add(freeName('Untitled'), serialize(newDoc(kind)), {}, where), 'push')
})

/** Copy a document; with `open`, continue in the copy while the original stays as it is. */
export const duplicateDoc = guard(async (id: string, open: boolean) => {
  await flush()
  const rec = await read(id)
  if (!rec) return
  const copy = await add(copyName(rec.name, names()), rec.data, {}, whereOf(id))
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
  if (isCloudId(id)) return void (await updateCloud(id, { name }))
  const rec = await getRecord<SDoc>(id)
  if (!rec) return
  await putRecord({ ...rec, name })
  await refresh()
})

export const deleteDoc = guard(async (id: string) => {
  await flush()
  const rec = await read(id)
  if (!rec) return
  const wasOpen = current?.rec.id === id
  // Leaving first: nothing may autosave it back.
  if (wasOpen) await showScreen('files', 'push')
  await remove(id)
  toast(`Deleted “${rec.name}”`, {
    action: {
      label: 'Undo',
      onClick: guard(async () => {
        if (isCloudId(id)) return void (await add(rec.name, rec.data, rec, 'cloud'))
        await putRecord(rec)
        await refresh()
      }),
    },
  })
})

/** To the other place: copied first, then deleted here. An open file stays open. */
async function move(id: string, to: Where) {
  const isOpen = current?.rec.id === id
  if (isOpen) await flush()
  const rec = await read(id)
  if (!rec || whereOf(id) === to) return
  const moved = await add(rec.name, rec.data, rec, to)
  const { open } = useSession.getState()
  if (isOpen && open?.id === id) {
    // The editor goes on as it was, and saves to the new place from here.
    current = { rec: moved, saved: snapshot(rec.name, rec.data) }
    useSession.setState({ open: { ...open, id: moved.id } })
    setPath(docPath(moved), 'replace')
    if (unsaved()) schedule()
  }
  await remove(id)
}

export const moveDoc = guard(async (id: string, to: Where) => {
  const name = useSession.getState().list.find((r) => r.id === id)?.name
  await move(id, to)
  toast.success(`“${name}” is now in ${to === 'cloud' ? 'the cloud' : 'this browser'}`)
})

/** Move everything; stops at the first refusal and says how far it got. */
export async function moveAll(to: Where): Promise<boolean> {
  const ids = useSession.getState().list.filter((r) => whereOf(r.id) !== to).map((r) => r.id)
  let n = 0
  try {
    for (const id of ids) {
      await move(id, to)
      n++
    }
    toast.success(`Moved ${n} ${n === 1 ? 'file' : 'files'} to ${to === 'cloud' ? 'the cloud' : 'this browser'}`)
    return true
  } catch (e) {
    if (n && e instanceof CloudError) toast.error(`Moved ${n} of ${ids.length} files`, { description: e.message })
    else failed(e)
    return false
  }
}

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
