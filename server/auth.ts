// Accounts: Better Auth with email + password (and GitHub if configured), roles from its
// admin plugin. Sign-ups can be closed by an admin. Admins: ADMIN_EMAIL users, or else the first user.

import type { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { admin } from 'better-auth/plugins'
import type { Config } from './config.ts'
import { getSettings } from './settings.ts'

export function createAuth(db: DatabaseSync, cfg: Config) {
  const options = {
    database: db,
    baseURL: cfg.baseUrl,
    basePath: '/api/auth',
    secret: cfg.secret,
    trustedOrigins: [cfg.baseUrl],
    emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
    socialProviders: cfg.github ? { github: { clientId: cfg.github.clientId, clientSecret: cfg.github.clientSecret } } : {},
    user: {
      deleteUser: { enabled: true },
      additionalFields: {
        /** Cloud files this user may keep; null = the default from settings. Set by admins only. */
        fileLimit: { type: 'number', required: false, input: false },
      },
      validateUserInfo: ({ source }: { source: { action: string; method: string } }) => {
        if (source.action === 'create-user' && source.method !== 'admin' && !getSettings(db).registrationOpen) {
          return { error: 'registration_closed', errorDescription: 'New sign-ups are closed right now.' }
        }
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Admins: the ADMIN_EMAIL addresses; without ADMIN_EMAIL, whoever signs up first.
          before: async (user: { email: string } & Record<string, unknown>) => {
            const first = !cfg.adminEmails.length && !db.prepare('SELECT 1 FROM "user" LIMIT 1').get()
            return first || cfg.adminEmails.includes(user.email.toLowerCase()) ? { data: { ...user, role: 'admin' } } : undefined
          },
        },
      },
    },
    plugins: [admin()],
    advanced: { useSecureCookies: cfg.baseUrl.startsWith('https://') },
  } satisfies Parameters<typeof betterAuth>[0]

  const auth = betterAuth(options)

  /** Create / update Better Auth's tables, then promote ADMIN_EMAIL users that already exist. */
  async function migrate() {
    const { runMigrations } = await getMigrations(options)
    await runMigrations()
    if (cfg.adminEmails.length) {
      const set = db.prepare(`UPDATE "user" SET role = 'admin' WHERE lower(email) = ?`)
      for (const e of cfg.adminEmails) set.run(e)
    }
  }

  return { auth, migrate }
}

export type Auth = ReturnType<typeof createAuth>['auth']
