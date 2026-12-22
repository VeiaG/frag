// /api: the signed-in user's cloud files, their usage, and the admin panel.

import type { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Auth } from './auth.ts'
import type { Config } from './config.ts'
import { fileOut, fileStore } from './files.ts'
import { createWriteLimiter, fileLimitOf, HttpError, isAdmin, memberOf, regularTotals, SERVER_FULL, type Member } from './limits.ts'
import { getSettings, updateSettings } from './settings.ts'

type Env = { Variables: { member: Member } }

export function apiRoutes(db: DatabaseSync, auth: Auth, cfg: Config) {
  const files = fileStore(db)
  const limitWrites = createWriteLimiter()
  const api = new Hono<Env>()

  api.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code, message: err.message }, err.status as 400)
    console.error(err)
    return c.json({ error: 'server_error', message: 'Something went wrong on the server.' }, 500)
  })

  api.use('*', bodyLimit({ maxSize: 4 * 1024 * 1024, onError: (c) => c.json({ error: 'too_large', message: 'That is too big.' }, 413) }))

  // Public: what the sign-in screen needs to know.
  api.get('/config', (c) => c.json({ registrationOpen: getSettings(db).registrationOpen, github: !!cfg.github }))

  // Everything below needs a signed-in, non-banned user.
  api.use('*', async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers })
    const member = session ? memberOf(db, session.user.id) : null
    if (!member) throw new HttpError(401, 'signed_out', 'Sign in to use cloud files.')
    c.set('member', member)
    await next()
  })

  api.get('/me', (c) => {
    const u = c.get('member')
    const s = getSettings(db)
    const usage = db.prepare('SELECT count(*) AS files, coalesce(sum(bytes), 0) AS bytes FROM files WHERE owner = ?').get(u.id) as {
      files: number
      bytes: number
    }
    const t = regularTotals(db)
    const full = !isAdmin(u) && (t.files >= s.globalFileCap || t.bytes >= s.globalBytesCap)
    return c.json({
      admin: isAdmin(u),
      usage,
      fileLimit: fileLimitOf(u, s),
      maxBytes: isAdmin(u) ? null : s.maxBytes,
      serverFull: full ? SERVER_FULL : null,
    })
  })

  // ── files ──

  api.get('/files', (c) => c.json(files.list(c.get('member').id).map(fileOut)))

  api.get('/files/:id', (c) => c.json(fileOut(files.get(c.get('member').id, c.req.param('id')))))

  api.post('/files', async (c) => {
    const u = c.get('member')
    const body = ((await c.req.json().catch(() => null)) ?? {}) as { name?: unknown; data?: unknown; createdAt?: unknown }
    limitWrites(u, getSettings(db).writesPerMinute)
    return c.json(fileOut(files.create(u, body)), 201)
  })

  api.put('/files/:id', async (c) => {
    const u = c.get('member')
    const body = ((await c.req.json().catch(() => null)) ?? {}) as { name?: unknown; data?: unknown; baseVersion?: unknown }
    limitWrites(u, getSettings(db).writesPerMinute)
    return c.json(files.update(u, c.req.param('id'), body))
  })

  api.delete('/files/:id', (c) => {
    files.remove(c.get('member').id, c.req.param('id'))
    return c.json({ ok: true })
  })

  // ── admin ──

  const adm = new Hono<Env>()
  adm.use('*', async (c, next) => {
    if (!isAdmin(c.get('member'))) throw new HttpError(403, 'forbidden', 'Admins only.')
    await next()
  })

  adm.get('/overview', (c) => {
    const s = getSettings(db)
    const users = (db.prepare('SELECT count(*) AS n FROM "user"').get() as { n: number }).n
    const all = db.prepare('SELECT count(*) AS files, coalesce(sum(bytes), 0) AS bytes FROM files').get()
    return c.json({ settings: s, users, regular: regularTotals(db), all })
  })

  adm.get('/users', (c) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.banned, u.fileLimit, u.createdAt,
                count(g.id) AS files, coalesce(sum(g.bytes), 0) AS bytes, max(g.updated_at) AS lastSave
           FROM "user" u LEFT JOIN files g ON g.owner = u.id
          GROUP BY u.id ORDER BY u.createdAt DESC`,
      )
      .all()
    return c.json(rows)
  })

  adm.patch('/users/:id', async (c) => {
    const id = c.req.param('id')
    const body = (await c.req.json().catch(() => ({}))) as { role?: unknown; fileLimit?: unknown }
    if (!memberOf(db, id)) throw new HttpError(404, 'not_found', 'No such user.')
    if (body.role !== undefined) {
      if (body.role !== 'admin' && body.role !== 'user') throw new HttpError(400, 'bad_role', 'Role must be "user" or "admin".')
      if (id === c.get('member').id && body.role !== 'admin') throw new HttpError(400, 'self', 'You can’t remove your own admin role.')
      db.prepare('UPDATE "user" SET role = ? WHERE id = ?').run(body.role, id)
    }
    if (body.fileLimit !== undefined) {
      const v = body.fileLimit
      if (v !== null && (typeof v !== 'number' || !Number.isInteger(v) || v < 0)) {
        throw new HttpError(400, 'bad_limit', 'The limit must be a whole number ≥ 0, or empty for the default.')
      }
      db.prepare('UPDATE "user" SET fileLimit = ? WHERE id = ?').run(v, id)
    }
    return c.json({ ok: true })
  })

  adm.put('/settings', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
    try {
      return c.json(updateSettings(db, body))
    } catch (e) {
      throw new HttpError(400, 'bad_setting', (e as Error).message)
    }
  })

  api.route('/admin', adm)
  return api
}
