// Files as JSON: everything lives in one browser, so this is the only backup there is.

import { deserialize, serialize, type SDoc } from '@/playground/doc'
import type { Rec } from './session'

interface Backup {
  frag: 1
  files: { name: string; createdAt: number; updatedAt: number; data: SDoc }[]
}

export function toBackup(recs: Rec[]): string {
  const b: Backup = { frag: 1, files: recs.map(({ name, createdAt, updatedAt, data }) => ({ name, createdAt, updatedAt, data })) }
  return JSON.stringify(b, null, 2)
}

/** Files of a backup, checked one by one; null if it isn't one. */
export function fromBackup(text: string): Backup['files'] | null {
  let b: Backup
  try {
    b = JSON.parse(text) as Backup
  } catch {
    return null
  }
  if (b?.frag !== 1 || !Array.isArray(b.files)) return null
  const time = (t: unknown) => (typeof t === 'number' && Number.isFinite(t) && t > 0 ? Math.min(t, Date.now()) : Date.now())
  return b.files.flatMap((f) => {
    const doc = deserialize(f?.data)
    if (!doc) return []
    const name = typeof f.name === 'string' ? f.name.trim().slice(0, 100) : ''
    return [{ name: name || 'Untitled', createdAt: time(f.createdAt), updatedAt: time(f.updatedAt), data: serialize(doc) }]
  })
}

export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
