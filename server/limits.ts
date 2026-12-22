// What a user may store, and why not when they can't. Admins are never limited, and
// their files don't count toward the server-wide caps.

import type { DatabaseSync } from 'node:sqlite'
import type { Settings } from './settings.ts'

export class HttpError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export interface Member {
  id: string
  role: string | null
  fileLimit: number | null
  banned?: number | null
}

export const isAdmin = (u: Pick<Member, 'role'>) => (u.role ?? '').split(',').includes('admin')

export function memberOf(db: DatabaseSync, userId: string): Member | null {
  const row = db.prepare('SELECT id, role, fileLimit, banned FROM "user" WHERE id = ?').get(userId) as Member | undefined
  return row ?? null
}

/** The user's cloud-file limit (null = unlimited). */
export const fileLimitOf = (u: Member, s: Settings): number | null => (isAdmin(u) ? null : (u.fileLimit ?? s.defaultFileLimit))

/** Totals over regular users' files (what the server-wide caps measure). */
export function regularTotals(db: DatabaseSync) {
  return db
    .prepare(
      `SELECT count(*) AS files, coalesce(sum(g.bytes), 0) AS bytes
         FROM files g JOIN "user" u ON u.id = g.owner
        WHERE coalesce(u.role, '') NOT LIKE '%admin%'`,
    )
    .get() as { files: number; bytes: number }
}

export const SERVER_FULL = 'The server can’t take more cloud files right now. Keep this one in the browser.'

/** Check a new file against the user's and the server's limits. */
export function assertCanCreate(db: DatabaseSync, u: Member, s: Settings, bytes: number) {
  if (isAdmin(u)) return
  const limit = fileLimitOf(u, s)!
  const { n } = db.prepare('SELECT count(*) AS n FROM files WHERE owner = ?').get(u.id) as { n: number }
  if (n >= limit) {
    throw new HttpError(403, 'file_limit', `You can keep ${limit} cloud ${limit === 1 ? 'file' : 'files'}. Move one to this browser or delete it to make room.`)
  }
  const t = regularTotals(db)
  if (t.files >= s.globalFileCap || t.bytes + bytes > s.globalBytesCap) throw new HttpError(507, 'server_full', SERVER_FULL)
}

/** Check a file's contents; returns the JSON to store and its size. */
export function checkFileData(data: unknown, u: Member, s: Settings) {
  const d = data as { k?: unknown; c?: unknown } | null | undefined
  if (typeof d !== 'object' || (d?.k !== '1d' && d?.k !== '2d') || typeof d.c !== 'string') throw new HttpError(400, 'bad_data', 'That doesn’t look like a file.')
  const json = JSON.stringify(data)
  const bytes = Buffer.byteLength(json)
  if (!isAdmin(u) && bytes > s.maxBytes) throw new HttpError(413, 'too_large', `A cloud file can be at most ${Math.round(s.maxBytes / 1024)} KB.`)
  return { json, bytes }
}

export function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.trim().slice(0, 100) : ''
  return n || 'Untitled'
}

/** Naive per-user write limiter: at most `perMinute` writes in any 60 s (admins exempt). */
export type WriteLimiter = (u: Member, perMinute: number) => void

export function createWriteLimiter(): WriteLimiter {
  const hits = new Map<string, number[]>()
  return (u: Member, perMinute: number) => {
    if (isAdmin(u)) return
    const now = Date.now()
    const recent = (hits.get(u.id) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= perMinute) throw new HttpError(429, 'slow_down', 'Too many saves in a minute. Wait a moment.')
    recent.push(now)
    hits.set(u.id, recent)
  }
}
