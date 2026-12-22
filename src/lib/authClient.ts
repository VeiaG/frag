// Better Auth client: same origin, /api/auth (Vite proxies it to the server in development).

import { adminClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({ basePath: '/api/auth', plugins: [adminClient()] })

export const useAccount = authClient.useSession

/** Better Auth error → a sentence. */
export function authMessage(err: { message?: string; code?: string } | null | undefined): string {
  if (err?.code === 'REGISTRATION_CLOSED' || err?.message?.toLowerCase().includes('registration_closed')) return 'New sign-ups are closed right now.'
  return err?.message || 'Something went wrong.'
}
