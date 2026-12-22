// /account: who you are, cloud usage, export, sign out, delete the account.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Cloud, CloudUpload, Download, HardDriveDownload, Loader2, LogOut, Shield, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { authClient, authMessage, useAccount } from '@/lib/authClient'
import { useCloud } from '@/state/cloud'
import { formatBytes } from '@/lib/format'
import { exportDocs, moveAll, openFiles, redirect, useSession, whereOf } from '@/state/session'
import { Avatar, Header, signOut } from './Header'

export function AccountPage() {
  const { data: session, isPending } = useAccount()
  const me = useCloud((s) => s.me)
  const local = useSession((s) => s.list.filter((r) => whereOf(r.id) === 'browser').length)
  const [moving, setMoving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!isPending && !session) redirect('login')
  }, [isPending, session])
  if (!session) return null

  const { name, email } = session.user
  const used = me?.usage.files ?? 0
  const limit = me?.fileLimit ?? null

  const moveEverything = async (to: 'browser' | 'cloud') => {
    setMoving(true)
    const ok = await moveAll(to)
    setMoving(false)
    return ok
  }

  return (
    <div className="min-h-dvh">
      <Header title="Account" />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 pt-10 pb-24 sm:px-8">
        <section className="flex items-center gap-4">
          <Avatar name={name || email} className="size-14 text-xl" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{name || email}</h1>
            <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
              {email}
              {me?.admin ? (
                <span className="flex items-center gap-1 rounded-md border px-1.5 py-px text-xs text-foreground">
                  <Shield className="size-3" /> Admin
                </span>
              ) : null}
            </p>
          </div>
        </section>

        <Card title="Cloud files" icon={<Cloud className="size-4" />}>
          <div className="flex items-baseline justify-between text-sm">
            <span>
              <b className="text-2xl font-semibold tabular-nums">{used}</b>
              <span className="text-muted-foreground">{limit === null ? ' files · no limit' : ` of ${limit} files`}</span>
            </span>
            <span className="text-muted-foreground">{formatBytes(me?.usage.bytes ?? 0)}</span>
          </div>
          {limit !== null ? (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%` }} />
            </div>
          ) : null}
          <p className="mt-3 text-sm text-muted-foreground">
            Cloud files open on any device where you sign in. The rest stay in this browser, without limits.
          </p>
          {me?.serverFull ? <p className="mt-2 text-sm text-amber-600 dark:text-amber-400">{me.serverFull}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => exportDocs()}>
              <Download /> Export all files
            </Button>
            <Button variant="outline" size="sm" disabled={moving || !local} onClick={() => void moveEverything('cloud')}>
              <CloudUpload /> Move all to the cloud
            </Button>
            <Button variant="outline" size="sm" disabled={moving || !used} onClick={() => void moveEverything('browser')}>
              {moving ? <Loader2 className="animate-spin" /> : <HardDriveDownload />} Move all to this browser
            </Button>
          </div>
        </Card>

        <Card title="Session">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              <LogOut /> Sign out
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
              <Trash2 /> Delete account…
            </Button>
          </div>
        </Card>
      </main>
      <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} cloudCount={used} onMoveAll={() => moveEverything('browser')} />
    </div>
  )
}

function Card({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  )
}

function DeleteAccountDialog({
  open,
  onOpenChange,
  cloudCount,
  onMoveAll,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  cloudCount: number
  onMoveAll: () => Promise<boolean>
}) {
  const [password, setPassword] = useState('')
  const [keep, setKeep] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    // Not all of them are here yet: deleting now would lose the rest.
    if (keep && cloudCount && !(await onMoveAll())) return setBusy(false)
    const res = await authClient.deleteUser({ password: password || undefined })
    setBusy(false)
    if (res.error) {
      setError(authMessage(res.error))
      return
    }
    onOpenChange(false)
    toast.success('Your account is deleted')
    openFiles()
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes your account and its cloud files from the server. It can’t be undone. Files in this browser stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          id="delete-account"
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void confirm()
          }}
        >
          {cloudCount ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={keep} onCheckedChange={(v) => setKeep(!!v)} />
              First move my {cloudCount} cloud {cloudCount === 1 ? 'file' : 'files'} to this browser
            </label>
          ) : null}
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password (not needed with GitHub)" autoComplete="current-password" />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button type="submit" form="delete-account" variant="destructive" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null} Delete account
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
