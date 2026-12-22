// Cloud files. Limits are checked here.

import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { assertCanCreate, checkFileData, cleanName, HttpError, isAdmin, regularTotals, SERVER_FULL, type Member } from './limits.ts'
import { getSettings } from './settings.ts'

interface FileRow {
  id: string
  owner: string
  name: string
  data: string
  bytes: number
  version: number
  created_at: number
  updated_at: number
}

export const fileOut = (r: FileRow) => ({
  id: r.id,
  name: r.name,
  data: JSON.parse(r.data) as unknown,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

/** Cloud ids start with "c-"; ids of files kept in a browser have no dash. */
const newFileId = () => 'c-' + randomBytes(8).toString('hex')

export function fileStore(db: DatabaseSync) {
  const get = (owner: string, id: string) => {
    const row = db.prepare('SELECT * FROM files WHERE id = ? AND owner = ?').get(id, owner) as FileRow | undefined
    if (!row) throw new HttpError(404, 'not_found', 'There is no such file in your account.')
    return row
  }

  return {
    get,

    list: (owner: string) => db.prepare('SELECT * FROM files WHERE owner = ? ORDER BY updated_at DESC').all(owner) as unknown as FileRow[],

    create(u: Member, input: { name?: unknown; data?: unknown; createdAt?: unknown }) {
      const s = getSettings(db)
      const { json, bytes } = checkFileData(input.data, u, s)
      assertCanCreate(db, u, s, bytes)
      const now = Date.now()
      const created = typeof input.createdAt === 'number' && input.createdAt > 0 && input.createdAt <= now ? input.createdAt : now
      const id = newFileId()
      db.prepare('INSERT INTO files (id, owner, name, data, bytes, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)').run(id, u.id, cleanName(input.name), json, bytes, created, now)
      return get(u.id, id)
    },

    /** With `baseVersion`, refuses (409) when another tab or device saved in between. */
    update(u: Member, id: string, input: { name?: unknown; data?: unknown; baseVersion?: unknown }) {
      const s = getSettings(db)
      const row = get(u.id, id)
      if (typeof input.baseVersion === 'number' && input.baseVersion !== row.version) throw new HttpError(409, 'conflict', 'This file was changed somewhere else.')
      const { json, bytes } = input.data === undefined ? { json: row.data, bytes: row.bytes } : checkFileData(input.data, u, s)
      if (!isAdmin(u) && bytes > row.bytes && regularTotals(db).bytes + bytes - row.bytes > s.globalBytesCap) throw new HttpError(507, 'server_full', SERVER_FULL)
      const name = input.name === undefined ? row.name : cleanName(input.name)
      const now = Date.now()
      const version = row.version + 1
      db.prepare('UPDATE files SET name = ?, data = ?, bytes = ?, version = ?, updated_at = ? WHERE id = ?').run(name, json, bytes, version, now, id)
      return { version, updatedAt: now }
    },

    remove(owner: string, id: string) {
      db.prepare('DELETE FROM files WHERE id = ?').run(get(owner, id).id)
    },
  }
}
