// Limits and switches an admin can change at runtime (stored in the settings table).

import type { DatabaseSync } from 'node:sqlite'

export interface Settings {
  /** New accounts allowed. */
  registrationOpen: boolean
  /** Cloud files per regular user, unless the admin set a personal limit. */
  defaultFileLimit: number
  /** All regular users together: at most this many cloud files… */
  globalFileCap: number
  /** …and this many bytes of file data. Admins' files don't count. */
  globalBytesCap: number
  /** One file. */
  maxBytes: number
  /** Saves per user per minute (the editor autosaves, so keep this comfortable). */
  writesPerMinute: number
}

export const DEFAULT_SETTINGS: Settings = {
  registrationOpen: true,
  defaultFileLimit: 20,
  globalFileCap: 5000,
  globalBytesCap: 200 * 1024 * 1024,
  maxBytes: 128 * 1024,
  writesPerMinute: 120,
}

const NUMERIC = ['defaultFileLimit', 'globalFileCap', 'globalBytesCap', 'maxBytes', 'writesPerMinute'] as const

export function getSettings(db: DatabaseSync): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS }
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  for (const { key, value } of rows) {
    if (!(key in out)) continue
    try {
      ;(out as unknown as Record<string, unknown>)[key] = JSON.parse(value)
    } catch {
      /* ignore a corrupt value; the default stays */
    }
  }
  return out
}

/** Validate and store a partial update; returns the new settings or throws a readable error. */
export function updateSettings(db: DatabaseSync, patch: Record<string, unknown>): Settings {
  const clean: Partial<Settings> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'registrationOpen') {
      if (typeof value !== 'boolean') throw new Error('registrationOpen must be true or false')
      clean.registrationOpen = value
    } else if ((NUMERIC as readonly string[]).includes(key)) {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw new Error(`${key} must be a whole number ≥ 0`)
      ;(clean as Record<string, number>)[key] = value
    } else throw new Error(`Unknown setting: ${key}`)
  }
  const put = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  for (const [k, v] of Object.entries(clean)) put.run(k, JSON.stringify(v))
  return getSettings(db)
}
