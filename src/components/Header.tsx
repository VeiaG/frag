// Top bar of the list and the account pages.

import type { ReactNode } from 'react'
import { LogIn, LogOut, Shield, UserRound } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { authClient, useAccount } from '@/lib/authClient'
import { useCloud } from '@/state/cloud'
import { flush, openFiles, openPage, useSession } from '@/state/session'
import { SettingsButton } from './Settings'

/** A link inside the app: a plain click doesn't reload the page. */
export function PageLink({ to, className, children }: { to: 'files' | 'login'; className?: string; children: ReactNode }) {
  return (
    <a
      href={to === 'files' ? '/app' : `/${to}`}
      className={className}
      onClick={(e) => {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        if (to === 'files') openFiles()
        else openPage(to)
      }}
    >
      {children}
    </a>
  )
}

/** `title` is where you are, next to a way back to the files. */
export function Header({ title }: { title?: string }) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-8 text-sm">
        <a href="/" className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-6" /> Frag
        </a>
        {title ? (
          <>
            <span className="text-muted-foreground">/</span>
            <PageLink to="files" className="text-muted-foreground hover:text-foreground">
              Your files
            </PageLink>
            <span className="text-muted-foreground">/</span>
            {title}
          </>
        ) : null}
        <span className="ml-auto" />
        <a href="/docs" target="_blank" rel="noreferrer" className="rounded-md px-2 py-1 text-muted-foreground hover:text-foreground">
          Docs
        </a>
        <SettingsButton />
        <AccountButton />
      </div>
    </header>
  )
}

export async function signOut() {
  await flush()
  await authClient.signOut()
  openFiles()
}

function AccountButton() {
  const { data: session, isPending } = useAccount()
  const admin = useCloud((s) => s.me?.admin)
  const screen = useSession((s) => s.screen)
  if (isPending) return <span className="size-7" />
  if (!session) {
    return screen === 'login' ? null : (
      <PageLink to="login" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        <LogIn /> Sign in
      </PageLink>
    )
  }
  const { name, email } = session.user
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Account" />}>
        <Avatar name={name || email} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="truncate text-sm font-medium text-foreground">{name || email}</div>
            {name ? <div className="truncate text-xs text-muted-foreground">{email}</div> : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openPage('account')}>
          <UserRound /> Account
        </DropdownMenuItem>
        {admin ? (
          <DropdownMenuItem onClick={() => openPage('admin')}>
            <Shield /> Admin
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  let hue = 0
  for (const ch of name) hue = (hue * 31 + ch.charCodeAt(0)) % 360
  return (
    <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${className ?? ''}`} style={{ background: `oklch(0.6 0.15 ${hue})` }}>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}
