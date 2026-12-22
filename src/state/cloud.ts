// Files kept on the server for signed-in people (/api/files). Their ids start with "c-".

import { create } from 'zustand'
import type { SDoc } from '@/playground/doc'

export interface CloudFile {
  id: string
  name: string
  data: SDoc
  version: number
  createdAt: number
  updatedAt: number
}

export interface Me {
  admin: boolean
  usage: { files: number; bytes: number }
  /** null = no limit (admins). */
  fileLimit: number | null
  maxBytes: number | null
  /** Set when the server-wide cap is reached. */
  serverFull: string | null
}

export const isCloudId = (id: string) => id.startsWith('c-')

export class CloudError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function api<T>(path: string, method = 'GET', json?: unknown): Promise<T> {
  const body = json === undefined ? undefined : JSON.stringify(json)
  let res: Response
  try {
    // keepalive lets the last save finish after the tab is closed; browsers allow it up to 64 KB.
    res = await fetch(`/api${path}`, { method, body, headers: body ? { 'content-type': 'application/json' } : {}, keepalive: !!body && body.length < 20_000 })
  } catch {
    throw new CloudError(0, 'offline', "Can't reach the server. Check your connection.")
  }
  const out = (await res.json().catch(() => null)) as { error?: string; message?: string } | null
  if (!res.ok) throw new CloudError(res.status, out?.error ?? 'error', out?.message ?? `Server error (${res.status}).`)
  return out as T
}

interface CloudState {
  me: Me | null
  files: CloudFile[]
  signedIn: boolean
  /** Signed in last time, and the files haven't arrived yet: the list waits instead of jumping. */
  loading: boolean
}

const HINT = 'frag:signed-in'
export const useCloud = create<CloudState>(() => ({ me: null, files: [], signedIn: false, loading: localStorage.getItem(HINT) === '1' }))

export async function refreshCloud() {
  if (!useCloud.getState().signedIn) return
  const user = currentUser
  try {
    const [me, files] = await Promise.all([api<Me>('/me'), api<CloudFile[]>('/files')])
    if (user === currentUser) useCloud.setState({ me, files, loading: false })
  } catch (e) {
    if (user !== currentUser) return
    if (e instanceof CloudError && e.status === 401) useCloud.setState({ me: null, files: [], signedIn: false, loading: false })
    else useCloud.setState({ loading: false })
  }
}

let currentUser: string | null | undefined

/** The session changed: load that person's files, or forget them. */
export function setSignedIn(userId: string | null) {
  if (userId === currentUser) return
  currentUser = userId
  if (userId) localStorage.setItem(HINT, '1')
  else localStorage.removeItem(HINT)
  useCloud.setState({ signedIn: !!userId, me: null, files: [], loading: !!userId })
  void refreshCloud()
}

const path = (id: string) => `/files/${encodeURIComponent(id)}`

export async function getCloud(id: string) {
  const f = await api<CloudFile>(path(id))
  // The list may still have an older one.
  useCloud.setState((s) => ({ files: s.files.map((x) => (x.id === id ? f : x)) }))
  return f
}

export async function createCloud(name: string, data: SDoc, createdAt?: number) {
  const f = await api<CloudFile>('/files', 'POST', { name, data, createdAt })
  useCloud.setState((s) => ({ files: [f, ...s.files] }))
  void refreshCloud()
  return f
}

/** With `baseVersion`, refused (409) if someone else saved a newer one. */
export async function updateCloud(id: string, patch: { name?: string; data?: SDoc }, baseVersion?: number) {
  const r = await api<{ version: number; updatedAt: number }>(path(id), 'PUT', { ...patch, baseVersion })
  useCloud.setState((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, ...patch, ...r } : f)) }))
  return r
}

export async function deleteCloud(id: string) {
  await api(path(id), 'DELETE')
  useCloud.setState((s) => ({ files: s.files.filter((f) => f.id !== id) }))
  void refreshCloud()
}
