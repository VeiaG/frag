// /docs is a list of what you may need; /docs/<name> is the page of one function.

import { useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Search, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSettings } from '@/state/settings'
import { GROUPS, hasPage, pagePath } from './pages'
import { components } from './prose'
import { firstPage, usePage } from './router'

// Loaded before the first frame, so the page doesn't appear in two steps.
const first = await firstPage()

export default function DocsApp() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme !== 'light'
  const { name, Content } = usePage(first)
  const asScreen = useSettings((s) => s.docsAsScreen)

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 h-14 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-2 px-6 text-sm">
          <a href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-6" /> Frag
          </a>
          <span className="text-muted-foreground">/</span>
          <a href="/docs" className="text-muted-foreground hover:text-foreground">
            Docs
          </a>
          <span className="ml-auto" />
          {Content ? (
            <Button
              size="sm"
              variant={asScreen ? 'secondary' : 'ghost'}
              aria-pressed={asScreen}
              title="Strips clamp to 0…1, like a real screen, instead of hatching what is outside"
              onClick={() => useSettings.setState({ docsAsScreen: !asScreen })}
            >
              As on screen
            </Button>
          ) : null}
          <Button variant="ghost" size="icon-sm" aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
            {dark ? <Sun /> : <Moon />}
          </Button>
          <a href="/app" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Open Frag
          </a>
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl">
        <Nav current={name} />
        <main className="min-w-0 flex-1 px-6 pt-10 pb-32 lg:px-12">
          <div className="mx-auto max-w-3xl">{Content ? <Content key={name} components={components} /> : <Index />}</div>
        </main>
      </div>
    </div>
  )
}

/** Finds functions by name and by what they are for. */
function Nav({ current }: { current: string }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const groups = GROUPS.map((g) => ({ ...g, names: `${g.title} ${g.text}`.toLowerCase().includes(q) ? g.names : g.names.filter((n) => n.toLowerCase().includes(q)) })).filter((g) => g.names.length)
  return (
    <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r px-4 py-6 md:block">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="sin, repeat…" aria-label="Search" className="pl-8" />
      </div>
      <nav aria-label="Functions">
        {groups.map((g) => (
          <div key={g.title} className="mt-5">
            <p className="px-2 text-xs font-medium text-muted-foreground">{g.title}</p>
            {g.names.map((n) => (
              <Name key={n} name={n} current={n === current} className="mt-0.5 block rounded-md px-2 py-1 text-sm" />
            ))}
          </div>
        ))}
        {groups.length ? null : <p className="mt-5 px-2 text-sm text-muted-foreground">Nothing found.</p>}
      </nav>
    </aside>
  )
}

function Name({ name, current, className }: { name: string; current?: boolean; className?: string }) {
  if (!hasPage(name))
    return (
      <span title="Not written yet" className={cn('font-mono text-muted-foreground/50', className)}>
        {name}
      </span>
    )
  return (
    <a href={pagePath(name)} aria-current={current ? 'page' : undefined} className={cn('font-mono hover:bg-muted aria-[current=page]:bg-muted', className)}>
      {name}
    </a>
  )
}

function Index() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">What do you need?</h1>
      <p className="mt-2 text-lg leading-8 text-muted-foreground">Small pieces that shaders are made of. See what each one does, then put them together yourself.</p>
      <ul className="mt-8 divide-y border-y">
        {GROUPS.map((g) => (
          <li key={g.title} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3">
            <div className="w-72">
              <p className="font-medium">{g.title}</p>
              <p className="text-sm text-muted-foreground">{g.text}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {g.names.map((n) => (
                <Name key={n} name={n} className="rounded-md border px-2 py-1 text-sm" />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
