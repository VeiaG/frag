import { beforeEach, describe, expect, it } from 'vitest'
import { newDoc, serialize } from '@/playground/doc'
import { createApp } from '../server/app.ts'
import { loadConfig, type Config } from '../server/config.ts'
import { openDb } from '../server/db.ts'

const cfg = { ...loadConfig({}), distDir: undefined }
let app: Awaited<ReturnType<typeof createApp>>
const fresh = async (over: Partial<Config> = {}) => (app = await createApp(openDb(':memory:'), { ...cfg, ...over }))
beforeEach(() => fresh())

const headers = (cookie?: string) => ({ 'content-type': 'application/json', origin: cfg.baseUrl, ...(cookie ? { cookie } : {}) })
const register = (email: string) =>
  app.request('/api/auth/sign-up/email', { method: 'POST', headers: headers(), body: JSON.stringify({ email, password: 'correct-horse-battery', name: email.split('@')[0] }) })
async function signUp(email: string) {
  const r = await register(email)
  if (r.status !== 200) throw new Error(await r.text())
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
}
async function call(cookie: string | undefined, method: string, path: string, body?: unknown) {
  const r = await app.request(`/api${path}`, { method, headers: headers(cookie), body: body === undefined ? undefined : JSON.stringify(body) })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: r.status, body: (await r.json()) as any }
}
const data = (code = 'float f(float x) { return x; }') => serialize(newDoc('1d', code))

describe('cloud', () => {
  it('makes the first account the admin, or the ones from ADMIN_EMAIL', async () => {
    const [a, b] = [await signUp('a@frag.test'), await signUp('b@frag.test')]
    expect((await call(a, 'GET', '/me')).body.admin).toBe(true)
    expect((await call(b, 'GET', '/me')).body).toMatchObject({ admin: false, fileLimit: 20 })
    await fresh({ adminEmails: ['boss@frag.test'] })
    expect((await call(await signUp('first@frag.test'), 'GET', '/me')).body.admin).toBe(false)
    expect((await call(await signUp('Boss@frag.test'), 'GET', '/me')).body.admin).toBe(true)
  })

  it('keeps files, each for its owner only', async () => {
    await signUp('admin@frag.test')
    const [ann, bob] = [await signUp('ann@frag.test'), await signUp('bob@frag.test')]
    expect((await call(undefined, 'GET', '/files')).status).toBe(401)
    const made = await call(ann, 'POST', '/files', { name: ' Wave ', data: data() })
    expect(made).toMatchObject({ status: 201, body: { name: 'Wave', version: 1, data: data() } })
    const path = `/files/${made.body.id}`
    for (const method of ['GET', 'DELETE']) expect((await call(bob, method, path)).status).toBe(404)
    expect((await call(bob, 'PUT', path, { name: 'mine' })).status).toBe(404)
    expect((await call(bob, 'GET', '/files')).body).toEqual([])
    expect((await call(ann, 'POST', '/files', { data: { l: [] } })).status).toBe(400)
    expect((await call(ann, 'DELETE', path)).status).toBe(200)
    expect((await call(ann, 'GET', '/files')).body).toEqual([])
  })

  it('refuses to overwrite a newer version', async () => {
    const me = await signUp('a@frag.test')
    const { id } = (await call(me, 'POST', '/files', { data: data() })).body
    expect((await call(me, 'PUT', `/files/${id}`, { data: data('// one'), baseVersion: 1 })).body.version).toBe(2)
    expect((await call(me, 'PUT', `/files/${id}`, { data: data('// two'), baseVersion: 1 })).status).toBe(409)
    expect((await call(me, 'GET', `/files/${id}`)).body.data.c).toBe('// one')
  })

  it('has limits that an admin sets, and that do not apply to admins', async () => {
    const [admin, user] = [await signUp('admin@frag.test'), await signUp('u@frag.test')]
    expect((await call(user, 'PUT', '/admin/settings', { defaultFileLimit: 99 })).status).toBe(403)
    expect((await call(user, 'GET', '/admin/users')).status).toBe(403)
    const set = (s: object) => call(admin, 'PUT', '/admin/settings', s)
    const add = (who: string, code?: string) => call(who, 'POST', '/files', { data: data(code) }).then((r) => r.status)
    await set({ defaultFileLimit: 1, maxBytes: 1000 })
    expect(await add(user, 'x'.repeat(2000))).toBe(413)
    expect(await add(user)).toBe(201)
    expect(await add(user)).toBe(403)
    expect([await add(admin), await add(admin, 'x'.repeat(2000))]).toEqual([201, 201])
    const users = (await call(admin, 'GET', '/admin/users')).body as { id: string; email: string }[]
    const { id } = users.find((u) => u.email === 'u@frag.test')!
    await call(admin, 'PATCH', `/admin/users/${id}`, { fileLimit: 5 })
    expect(await add(user)).toBe(201)

    // The whole database is full: no new files, and the old ones can't grow.
    await set({ globalBytesCap: 100 })
    expect(await add(user)).toBe(507)
    const mine = (await call(user, 'GET', '/files')).body[0]
    expect((await call(user, 'PUT', `/files/${mine.id}`, { data: data('x'.repeat(300)) })).status).toBe(507)
    expect((await call(user, 'PUT', `/files/${mine.id}`, { data: data('') })).status).toBe(200)
    expect(await add(admin)).toBe(201)
  })

  it('can close sign-ups', async () => {
    const admin = await signUp('admin@frag.test')
    await call(admin, 'PUT', '/admin/settings', { registrationOpen: false })
    expect((await call(undefined, 'GET', '/config')).body.registrationOpen).toBe(false)
    expect((await register('late@frag.test')).status).not.toBe(200)
  })
})
